"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft, Bold, Camera, Home, ImagePlus, Italic, List, MoreHorizontal, Pencil, Plus, Power,
  Search, Trash2, Underline, X,
} from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./Library.css";

type Row = { id: number } & Record<string, string | number>;
type TabKey = "artists" | "categories" | "genres";
type Data = Record<TabKey, Row[]>;

type Field = {
  key: string;
  label: string;
  from?: TabKey; // suggest names saved in this tab
};

// One entry per tab. The first field is the name of the item.
const TABS: {
  key: TabKey;
  tab: string;
  title: string;
  item: string;
  fields: Field[];
}[] = [
  {
    key: "artists",
    tab: "Library",
    title: "Library",
    item: "Artist",
    fields: [
      { key: "name", label: "Artist" },
      { key: "club", label: "Club" },
      { key: "instagram", label: "Instagram" },
      { key: "about", label: "About Artist" },
    ],
  },
  {
    key: "categories",
    tab: "Categories",
    title: "Categories",
    item: "Category",
    fields: [
      { key: "name", label: "Category" },
      { key: "club", label: "Club" },
      { key: "description", label: "Description" },
    ],
  },
  {
    key: "genres",
    tab: "Genres",
    title: "Genres",
    item: "Genre",
    fields: [
      { key: "name", label: "Genre" },
      { key: "club", label: "Club" },
      { key: "category", label: "Category", from: "categories" },
    ],
  },
];

// Sample data. Change it, or replace it with your API.
const SAMPLE: Data = {
  artists: [
    { id: 1, name: "Mira Sol", club: "Thalaasa", image: "", instagram: "", about: "House DJ from Goa." },
    { id: 2, name: "Indigo Tide", club: "Goa Club", image: "", instagram: "", about: "Techno act from Mumbai." },
    { id: 3, name: "Nova Beat", club: "Sunset Lounge", image: "", instagram: "", about: "Commercial DJ from Pune." },
  ],
  categories: [
    { id: 1, name: "Music", club: "Thalaasa", description: "Live and DJ events" },
    { id: 2, name: "Music", club: "Goa Club", description: "Live and DJ events" },
    { id: 3, name: "Music", club: "Sunset Lounge", description: "Live and DJ events" },
  ],
  genres: [
    { id: 1, name: "House", club: "Thalaasa", category: "Music" },
    { id: 2, name: "Techno", club: "Goa Club", category: "Music" },
    { id: 3, name: "Commercial", club: "Sunset Lounge", category: "Music" },
  ],
};

/* data saved before clubs were added: sample rows get their sample club back */
const withSampleClubs = <T extends { id: number; name?: unknown; club?: unknown }>(rows: T[], sample: T[]): T[] =>
  rows.map((row) =>
    row.club !== undefined
      ? row
      : { ...row, club: sample.find((s) => s.id === row.id && s.name === row.name)?.club ?? "" }
  );

const upgrade = (saved: Data): Data => ({
  artists: withSampleClubs(saved.artists, SAMPLE.artists),
  categories: withSampleClubs(saved.categories, SAMPLE.categories),
  genres: withSampleClubs(saved.genres, SAMPLE.genres),
});

const STORE_KEY = "rz-library";

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedData: Data = SAMPLE;

const subscribeLibrary = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

const getLibrarySnapshot = (): Data => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedData = raw ? upgrade(JSON.parse(raw) as Data) : SAMPLE;
    }
    return cachedData;
  } catch {
    return cachedData;
  }
};

const writeLibrary = (next: Data) => {
  cachedData = next;
  let saved = true;
  try {
    const serialized = JSON.stringify(next);
    localStorage.setItem(STORE_KEY, serialized);
    cachedRaw = serialized;
  } catch {
    saved = false; // storage blocked or full: the change stays until reload
  }
  listeners.forEach((cb) => cb());
  return saved;
};

const ABOUT_LIMIT = 500;
const MAX_IMAGE_MB = 10;

/* keeps only bold, italic, underline, lists and line breaks */
const ALLOWED = new Set(["B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "BR", "DIV", "P"]);

const cleanHtml = (html: string) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.body.querySelectorAll("script,style").forEach((el) => el.remove());
  Array.from(doc.body.querySelectorAll("*")).forEach((el) => {
    if (!ALLOWED.has(el.tagName)) el.replaceWith(...Array.from(el.childNodes));
    else Array.from(el.attributes).forEach((a) => el.removeAttribute(a.name));
  });
  return doc.body.innerHTML;
};

const plainText = (html: string) =>
  html
    .replace(/<(br|\/div|\/p|\/li)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/* crops to 4:3 and shrinks, so the picture fits browser storage */
const cropImage = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = Math.min(img.width, (img.height * 4) / 3);
      const height = (width * 3) / 4;
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 600;
      canvas
        .getContext("2d")
        ?.drawImage(img, (img.width - width) / 2, (img.height - height) / 2, width, height, 0, 0, 800, 600);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/webp", 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });

const TOOLS = [
  { command: "bold", label: "Bold", Icon: Bold },
  { command: "italic", label: "Italic", Icon: Italic },
  { command: "underline", label: "Underline", Icon: Underline },
  { command: "insertUnorderedList", label: "Bullet list", Icon: List },
];

function AboutEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [initial] = useState(value);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.innerHTML = cleanHtml(initial);

    // stop typing once the limit is reached
    const limit = (e: InputEvent) => {
      const adding = e.inputType === "insertText" || e.inputType === "insertParagraph";
      const replacing = !window.getSelection()?.isCollapsed;
      const next = (box.textContent?.length ?? 0) + (e.data?.length ?? 1);
      if (adding && !replacing && next > ABOUT_LIMIT) e.preventDefault();
    };
    box.addEventListener("beforeinput", limit);
    return () => box.removeEventListener("beforeinput", limit);
  }, [initial]);

  const sync = () => onChange(boxRef.current?.innerHTML ?? "");
  const count = plainText(value).length;

  return (
    <>
      <div className="lb-editor">
        <div className="lb-toolbar">
          {TOOLS.map(({ command, label, Icon }) => (
            <button
              key={command}
              type="button"
              aria-label={label}
              title={label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                boxRef.current?.focus();
                document.execCommand(command);
                sync();
              }}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>
        <div
          ref={boxRef}
          className={`lb-rich${count || value.includes("<li") ? "" : " is-empty"}`}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="About artist"
          aria-required="true"
          data-placeholder="Enter description"
          onInput={sync}
          onDrop={(e) => e.preventDefault()}
          onPaste={(e) => {
            e.preventDefault();
            const room = ABOUT_LIMIT - (boxRef.current?.textContent?.length ?? 0);
            const pasted = e.clipboardData.getData("text/plain").slice(0, Math.max(0, room));
            document.execCommand("insertText", false, pasted);
          }}
        />
      </div>
      <span className={`lb-count${count > ABOUT_LIMIT ? " is-over" : ""}`}>
        {count}/{ABOUT_LIMIT}
      </span>
    </>
  );
}

/* ---------- club access (from the logged-in user) ----------
   - club user with 1 club   : that club is applied, field is locked
   - club user with 2+ clubs : only those clubs
   - other users             : all clubs, or the one picked in the sidebar
   This only controls the screen. The API must check it too.
------------------------------------------------------------- */

function useClubAccess() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();

  const names: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
  const locked = restricted && names.length === 1;
  const picked = names.find((n) => Boolean(selectedClub) && clubsMatch(n, selectedClub));
  const activeClub = locked ? names[0] : picked || (restricted ? "" : selectedClub || "");

  const isOwn = (club: string) => !restricted || names.some((n) => clubsMatch(n, club));

  /* should a row of this club be on screen now? */
  const isShown = (club: string) =>
    isOwn(club) && (!activeClub || clubsMatch(club, activeClub));

  return {
    names,
    locked,
    activeClub,
    isOwn,
    isShown,
    title: activeClub || (restricted ? "All my clubs" : "All clubs"),
  };
}

function ClubSelect({ value, names, locked, onChange }: {
  value: string;
  names: string[];
  locked: boolean;
  onChange: (club: string) => void;
}) {
  return (
    <select value={value} required disabled={locked} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select club</option>
      {names.map((name) => (
        <option key={name} value={name}>{name}</option>
      ))}
      {/* a saved club that is spelled differently or is no longer listed */}
      {value && !names.includes(value) && <option value={value}>{value}</option>}
    </select>
  );
}

/* =============== ADDONS TAB (Event Catalog) =============== */

type Kind = "addon" | "preorder";

type Item = {
  id: number;
  kind: Kind;
  club: string;
  name: string;
  description: string;
  image: string;
  price: number;
  sortOrder: number;
  active: boolean;
};

type Form = {
  club: string;
  name: string;
  description: string;
  image: string;
  price: string;
  sortOrder: string;
  active: boolean;
};

const KINDS: { key: Kind; label: string; hint: string }[] = [
  { key: "addon", label: "Add-ons", hint: "Extra items guests can add to their booking." },
  { key: "preorder", label: "Pre-order", hint: "Pre-order items guests can buy before the event." },
];

const item = (id: number, kind: Kind, club: string, name: string, description: string, price: number): Item => ({
  id, kind, club, name, description, price, image: "", sortOrder: 0, active: true,
});

// Sample data. Change it, or replace it with your API.
const CATALOG_SAMPLE: Item[] = [
  item(1, "addon", "Thalaasa", "VIP Table", "Reserved table near the stage", 2500),
  item(2, "addon", "Goa Club", "Welcome Drink", "One drink at entry", 300),
  item(3, "addon", "Sunset Lounge", "Sliders", "Plate of mini burgers", 450),
  item(4, "preorder", "Thalaasa", "Belvedere", "Premium bottle", 50000),
  item(5, "preorder", "Thalaasa", "Blue Label", "Johnnie Walker Blue Label Blended Scotch Whisky", 40000),
  item(6, "preorder", "Goa Club", "Ginger Ale", "Mixer", 500),
  item(7, "preorder", "Goa Club", "Grey Goose", "Premium Vodka", 35000),
  item(8, "preorder", "Sunset Lounge", "Jagermeister", "Premium Crafting Liquor", 55000),
];

/* ---------- browser storage ---------- */
const CATALOG_KEY = "rz-catalog";
const catalogListeners = new Set<() => void>();
let catalogRaw: string | null = null;
let catalogItems: Item[] = CATALOG_SAMPLE;

const subscribe = (cb: () => void) => {
  catalogListeners.add(cb);
  return () => {
    catalogListeners.delete(cb);
  };
};

const getSnapshot = (): Item[] => {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (raw !== catalogRaw) {
      catalogRaw = raw;
      catalogItems = raw ? withSampleClubs(JSON.parse(raw) as Item[], CATALOG_SAMPLE) : CATALOG_SAMPLE;
    }
  } catch {
    // storage blocked: keep what is in memory
  }
  return catalogItems;
};

const writeItems = (next: Item[]) => {
  catalogItems = next;
  let saved = true;
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(CATALOG_KEY, raw);
    catalogRaw = raw;
  } catch {
    saved = false;
  }
  catalogListeners.forEach((cb) => cb());
  if (!saved) window.alert("Browser storage is full or blocked. This change will be lost on reload.");
};

/* square crop, small enough for browser storage */
const cropSquare = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 400;
      canvas
        .getContext("2d")
        ?.drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 400, 400);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/webp", 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });

function EventCatalog({ onBack }: { onBack: () => void }) {
  const { names, locked, activeClub, isOwn, isShown, title } = useClubAccess();
  const items = useSyncExternalStore(subscribe, getSnapshot, () => CATALOG_SAMPLE);
  const [kind, setKind] = useState<Kind>("addon");
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<number | null>(null); // null = new item
  const [form, setForm] = useState<Form | null>(null); // null = popup closed
  const [error, setError] = useState("");

  const current = KINDS.find((k) => k.key === kind)!;
  const clubItems = items.filter((i) => isShown(i.club));

  const needle = search.trim().toLowerCase();
  const rows = clubItems
    .filter((i) => i.kind === kind && `${i.name} ${i.description}`.toLowerCase().includes(needle))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  const openForm = (row?: Item) => {
    setEditId(row?.id ?? null);
    setForm({
      club: row?.club || activeClub,
      name: row?.name ?? "",
      description: row?.description ?? "",
      image: row?.image ?? "",
      price: row ? String(row.price) : "",
      sortOrder: String(row?.sortOrder ?? 0),
      active: row?.active ?? true,
    });
    setError("");
  };

  const change = (patch: Partial<Form>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    setError("");
  };

  const toggle = (row: Item) =>
    writeItems(items.map((i) => (i.id === row.id ? { ...i, active: !i.active } : i)));

  const remove = (row: Item) => {
    if (window.confirm(`Delete ${row.name}?`)) writeItems(items.filter((i) => i.id !== row.id));
  };

  const pickImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      input.value = "";
      return setError("Image must be 10 MB or smaller.");
    }
    try {
      change({ image: await cropSquare(file) });
    } catch {
      setError("Could not read that image. Please choose another one.");
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;

    const name = form.name.trim();
    const price = Number(form.price);
    const sortOrder = Number(form.sortOrder || 0);
    const image = form.image.trim();

    if (!form.club || !isOwn(form.club)) return setError("Select a club.");
    if (!name) return setError("Name is required.");
    if (!form.price.trim() || !(price >= 0)) return setError("Enter a valid unit price.");
    if (!Number.isInteger(sortOrder)) return setError("Sort order must be a whole number.");
    if (image && !/^(https?:\/\/|data:image\/)/i.test(image)) {
      return setError("Image URL must start with http:// or https://");
    }

    const values = {
      kind, club: form.club, name, image, price, sortOrder,
      description: form.description.trim(),
      active: form.active,
    };

    writeItems(
      editId === null
        ? [...items, { id: Math.max(0, ...items.map((i) => i.id)) + 1, ...values }]
        : items.map((i) => (i.id === editId ? { id: editId, ...values } : i))
    );
    setForm(null);
  };

  return (
    <main className="ec-page">
      <div className="ec-top">
        <h1>Event Catalog</h1>
        <p className="ec-crumbs">
          <Home size={14} /> Events <span>/</span> Club Management <span>/</span> Event Catalog
        </p>
      </div>

      <section className="ec-card">
        <header className="ec-head">
          <button type="button" className="ec-round" aria-label="Back to Library" onClick={onBack}>
            <ArrowLeft size={16} />
          </button>
          <div className="ec-title">
            <h2>{title}</h2>
            <p>{current.hint}</p>
          </div>
          <button type="button" className="ec-primary" onClick={() => openForm()}>
            <Plus size={16} /> Add item
          </button>
        </header>

        <div className="ec-bar">
          <div className="ec-switch">
            {KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                aria-pressed={kind === k.key}
                onClick={() => {
                  setKind(k.key);
                  setSearch("");
                }}
              >
                {k.label} <span>{clubItems.filter((i) => i.kind === k.key).length}</span>
              </button>
            ))}
          </div>
          <label className="ec-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search items"
              placeholder="Search items"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        <div className="ec-scroll">
          <div className="ec-list">
            <div className="ec-row ec-labels">
              <div>Item</div>
              <div>Price</div>
              <div>Sort</div>
              <div>Status</div>
              <div>Actions</div>
            </div>

            {rows.map((row) => (
              <div className="ec-row" key={row.id}>
                <div className="ec-item">
                  <span className="ec-thumb">
                    {row.image ? <img src={row.image} alt="" /> : row.name.charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <strong>{row.name}</strong>
                    <small>{row.description}</small>
                    <small className="ec-club">{row.club || "No club"}</small>
                  </div>
                </div>
                <div className="ec-price">₹{row.price.toLocaleString("en-IN")}</div>
                <div>{row.sortOrder}</div>
                <div>
                  <span className={`ec-status${row.active ? "" : " is-off"}`}>
                    {row.active ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="ec-actions">
                  <button type="button" onClick={() => openForm(row)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button type="button" onClick={() => toggle(row)}>
                    <Power size={14} /> {row.active ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    type="button"
                    className="ec-round"
                    aria-label={`Delete ${row.name}`}
                    onClick={() => remove(row)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}

            {!rows.length && <p className="ec-empty">Nothing found.</p>}
          </div>
        </div>
      </section>

      {form && (
        <div
          className="ec-overlay"
          onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}
          onKeyDown={(e) => e.key === "Escape" && setForm(null)}
        >
          <form
            className="ec-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ec-modal-title"
            noValidate
            onSubmit={submit}
          >
            <div className="ec-modal-head">
              <div>
                <h2 id="ec-modal-title">{editId === null ? "Create" : "Edit"} item</h2>
                <p>{current.label}</p>
              </div>
              <button type="button" className="ec-round" aria-label="Close" onClick={() => setForm(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="ec-body">
              <label className="ec-field">
                Club *
                <ClubSelect value={form.club} names={names} locked={locked} onChange={(club) => change({ club })} />
              </label>

              <label className="ec-field">
                Name *
                <input
                  autoFocus
                  placeholder="e.g. Sliders"
                  value={form.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>

              <label className="ec-field">
                Description
                <textarea
                  rows={3}
                  placeholder="Short description"
                  value={form.description}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </label>

              <div className="ec-media">
                <div className="ec-preview">
                  {form.image ? <img src={form.image} alt="Preview" /> : <ImagePlus size={20} />}
                </div>
                <div className="ec-media-inputs">
                  <input
                    type="url"
                    aria-label="Image URL"
                    placeholder="Paste image URL"
                    value={form.image.startsWith("data:") ? "" : form.image}
                    onChange={(e) => change({ image: e.target.value })}
                  />
                  <input type="file" accept="image/*" aria-label="Choose image file" onChange={pickImage} />
                </div>
              </div>

              <div className="ec-two">
                <label className="ec-field">
                  Unit price (₹) *
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={form.price}
                    onChange={(e) => change({ price: e.target.value })}
                  />
                </label>
                <label className="ec-field">
                  Sort order
                  <input
                    type="number"
                    step={1}
                    value={form.sortOrder}
                    onChange={(e) => change({ sortOrder: e.target.value })}
                  />
                </label>
              </div>

              <label className="ec-check">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => change({ active: e.target.checked })}
                />
                Active (guests can buy it)
              </label>

              {error && <p className="ec-error" role="alert">{error}</p>}
            </div>

            <div className="ec-footer">
              <button type="button" className="ec-ghost" onClick={() => setForm(null)}>
                Cancel
              </button>
              <button type="submit" className="ec-primary">Save</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

/* =============== LIBRARY PAGE =============== */

export default function LibraryPage() {
  const data = useSyncExternalStore(subscribeLibrary, getLibrarySnapshot, () => SAMPLE);
  const [active, setActive] = useState<TabKey>("artists");
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null); // null = new item
  const [form, setForm] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [showCatalog, setShowCatalog] = useState(false); // the Addons tab

  const { names, locked, activeClub, isOwn, isShown } = useClubAccess();

  const view = TABS.find((t) => t.key === active)!;

  const saveRows = (rows: Row[]) => {
    if (!writeLibrary({ ...data, [active]: rows })) {
      window.alert("Browser storage is full or blocked. This change will be lost on reload.");
    }
  };

  // the table filters as the user types
  const needle = search.trim().toLowerCase();
  const rows = data[active].filter(
    (row) =>
      isShown(String(row.club ?? "")) &&
      view.fields.some((f) => plainText(String(row[f.key] ?? "")).toLowerCase().includes(needle))
  );

  const changeTab = (key: TabKey) => {
    setActive(key);
    setSearch("");
    setMenuId(null);
  };

  const openForm = (row?: Row) => {
    setEditId(row ? row.id : null);
    const keys = view.fields.map((f) => f.key);
    if (active === "artists") keys.push("image");
    setForm({
      ...Object.fromEntries(keys.map((k) => [k, String(row?.[k] ?? "")])),
      club: String(row?.club || activeClub),
    });
    setError("");
    setMenuId(null);
    setOpen(true);
  };

  const remove = (row: Row) => {
    setMenuId(null);
    if (window.confirm(`Delete ${row.name}?`)) {
      saveRows(data[active].filter((r) => r.id !== row.id));
    }
  };

  const pickImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setError(`Image must be ${MAX_IMAGE_MB} MB or smaller.`);
      return;
    }
    try {
      const image = await cropImage(file);
      setForm((prev) => ({ ...prev, image }));
      setError("");
    } catch {
      setError("Could not read that image. Please choose another one.");
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();

    const club = form.club ?? "";
    if (!club || !isOwn(club)) return setError("Select a club.");

    let values: Record<string, string>;

    if (active === "artists") {
      const name = (form.name ?? "").trim();
      const instagram = (form.instagram ?? "").trim();
      const about = cleanHtml(form.about ?? "");
      const length = plainText(about).length;

      if (!name) return setError("Artist name is required.");
      if (instagram && !/^https:\/\/(www\.)?instagram\.com\/\S+$/i.test(instagram)) {
        return setError("Enter a link like https://instagram.com/username");
      }
      if (!length) return setError("About artist is required.");
      if (length > ABOUT_LIMIT) return setError(`About artist can have ${ABOUT_LIMIT} characters at most.`);

      values = { name, club, image: form.image ?? "", instagram, about };
    } else {
      values = Object.fromEntries(view.fields.map((f) => [f.key, (form[f.key] ?? "").trim()]));
      if (Object.values(values).some((v) => !v)) return;
    }

    const nextId = Math.max(0, ...data[active].map((r) => r.id)) + 1;

    saveRows(
      editId === null
        ? [...data[active], { id: nextId, ...values }]
        : data[active].map((r) => (r.id === editId ? { id: editId, ...values } : r))
    );
    setOpen(false);
  };

  if (showCatalog) return <EventCatalog onBack={() => setShowCatalog(false)} />;

  return (
    <main className="lb-page">
      <nav className="lb-tabs" aria-label="Library sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={t.key === active ? "is-active" : ""}
            aria-current={t.key === active ? "page" : undefined}
            onClick={() => changeTab(t.key)}
          >
            {t.tab}
          </button>
        ))}
        <button type="button" onClick={() => setShowCatalog(true)}>
          Addons
        </button>
      </nav>

      <div className="lb-head">
        <h1>{view.title}</h1>
        <button type="button" className="lb-primary" onClick={() => openForm()}>
          <Plus size={17} /> Add {view.item}
        </button>
      </div>

      <section className="lb-card">
        <div className="lb-filters" role="search">
          <input
            type="search"
            aria-label={`Search ${view.item.toLowerCase()}`}
            placeholder={`Search ${view.item.toLowerCase()}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="lb-scroll">
          <table className="lb-table">
            <thead>
              <tr>
                {view.fields.map((f) => (
                  <th key={f.key}>{f.label}</th>
                ))}
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  {view.fields.map((f, i) => (
                    <td key={f.key}>
                      {active === "artists" && f.key === "name" ? (
                        <span className="lb-artist">
                          {row.image ? (
                            <img src={String(row.image)} alt="" />
                          ) : (
                            <span className="lb-noimg"><Camera size={16} /></span>
                          )}
                          <strong>{row.name}</strong>
                        </span>
                      ) : f.key === "instagram" ? (
                        row.instagram ? (
                          <a href={String(row.instagram)} target="_blank" rel="noreferrer">
                            View profile
                          </a>
                        ) : (
                          "—"
                        )
                      ) : f.key === "about" ? (
                        <span className="lb-about">{plainText(String(row.about ?? "")) || "—"}</span>
                      ) : i === 0 ? (
                        <strong>{row[f.key]}</strong>
                      ) : (
                        row[f.key] || "—"
                      )}
                    </td>
                  ))}
                  <td className="lb-actions">
                    <button
                      type="button"
                      className="lb-icon"
                      aria-label={`Actions for ${row.name}`}
                      aria-expanded={menuId === row.id}
                      onClick={() => setMenuId(menuId === row.id ? null : row.id)}
                    >
                      <MoreHorizontal size={18} />
                    </button>

                    {menuId === row.id && (
                      <>
                        <div className="lb-away" onClick={() => setMenuId(null)} />
                        <div className="lb-menu">
                          <button type="button" onClick={() => openForm(row)}>
                            <Pencil size={14} /> Edit
                          </button>
                          <button type="button" className="is-danger" onClick={() => remove(row)}>
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}

              {!rows.length && (
                <tr>
                  <td colSpan={view.fields.length + 1} className="lb-empty">
                    Nothing found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {open && (
        <div
          className="lb-overlay"
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          <form
            className={`lb-modal${active === "artists" ? " is-artist" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="lb-title"
            noValidate={active === "artists"}
            onSubmit={submit}
            onInput={() => setError("")}
          >
            <div className="lb-modal-head">
              <h2 id="lb-title">
                {editId === null ? "Add" : "Edit"} {view.item}
              </h2>
              <button type="button" className="lb-close" aria-label="Close" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>

            {active === "artists" ? (
              <div className="lb-stack">
                <div>
                  <label className="lb-upload">
                    {form.image ? (
                      <img src={form.image} alt="Artist preview" />
                    ) : (
                      <span className="lb-camera"><Camera size={20} /></span>
                    )}
                    <input type="file" accept="image/*" aria-label="Artist image" onChange={pickImage} />
                  </label>
                  <p className="lb-hint">
                    The image ratio should be 4:3 (max. image size - {MAX_IMAGE_MB} MB)
                  </p>
                </div>

                <label className="lb-field">
                  <span>Club *</span>
                  <ClubSelect
                    value={form.club ?? ""}
                    names={names}
                    locked={locked}
                    onChange={(club) => setForm({ ...form, club })}
                  />
                </label>

                <label className="lb-field">
                  <span>Artist Name *</span>
                  <input
                    autoFocus
                    required
                    placeholder="Enter Artist Name"
                    value={form.name ?? ""}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </label>

                <label className="lb-field">
                  <span>Instagram URL (Optional)</span>
                  <input
                    type="url"
                    placeholder="https://instagram.com/username"
                    value={form.instagram ?? ""}
                    onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                  />
                </label>

                <div className="lb-field">
                  <span>About Artist *</span>
                  <AboutEditor
                    value={form.about ?? ""}
                    onChange={(about) => setForm((prev) => ({ ...prev, about }))}
                  />
                </div>
              </div>
            ) : (
              <div className="lb-grid">
                {view.fields.map((f, i) => (
                  <label key={f.key}>
                    {f.label}
                    {f.key === "club" ? (
                      <ClubSelect
                        value={form.club ?? ""}
                        names={names}
                        locked={locked}
                        onChange={(club) => setForm({ ...form, club })}
                      />
                    ) : (
                      <input
                        required
                        autoFocus={i === 0}
                        list={f.from ? `lb-list-${f.from}` : undefined}
                        value={form[f.key] ?? ""}
                        onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      />
                    )}
                    {f.from && (
                      <datalist id={`lb-list-${f.from}`}>
                        {data[f.from]
                          .filter((r) => isOwn(String(r.club ?? "")))
                          .filter((r) => !form.club || clubsMatch(String(r.club ?? ""), form.club))
                          .map((r) => (
                          <option key={r.id} value={String(r.name)} />
                          ))}
                      </datalist>
                    )}
                  </label>
                ))}
              </div>
            )}

            {error && <p className="lb-error" role="alert">{error}</p>}

            <button type="submit" className="lb-primary lb-save">
              {active === "artists" && editId === null ? "Add Artist" : "Save"}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
