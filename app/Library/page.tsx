"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Bold, Camera, Home, ImagePlus, Italic, List, MoreHorizontal, Pencil, Plus, Power,
  Search, Trash2, Underline, X,
} from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./Library.css";

type Row = { id: string } & Record<string, string>;
type TabKey = "artists" | "categories" | "genres";
type Data = Record<TabKey, Row[]>;

const EMPTY: Data = { artists: [], categories: [], genres: [] };

/* Your API collection has no add / edit / delete routes for these three tabs.
   When the backend adds them, put the path here (example: "/artist").
   The page will then use POST path, PUT path/:id and DELETE path/:id. */
const WRITE_API: Record<TabKey, string | null> = {
  artists: null,
  categories: null,
  genres: null,
};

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
    title: "Artist",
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

/* crops to 4:3 and shrinks, to keep the upload small */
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
  id: string;
  kind: Kind;
  clubId: string;
  club: string;
  name: string;
  description: string;
  image: string;
  price: number;
  sortOrder: number;
  active: boolean;
};

type Form = {
  clubId: string;
  name: string;
  description: string;
  image: string;
  price: string;
  sortOrder: string;
  active: boolean;
};

type Club = { id: string; name: string };

const KINDS: { key: Kind; label: string; hint: string }[] = [
  { key: "addon", label: "Add-ons", hint: "Extra items guests can add to their booking." },
  { key: "preorder", label: "Pre-order", hint: "Pre-order items guests can buy before the event." },
];

/* ---------- API ---------- */
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

// The values the backend expects for "kind". Change here if the API rejects them.
const API_KIND: Record<Kind, string> = { addon: "ADDON", preorder: "PREORDER" };

// Must return the token saved by your login. Change the key if yours is different.
const getToken = () =>
  ["accessToken", "token", "authToken"]
    .map((key) => localStorage.getItem(key) || sessionStorage.getItem(key))
    .find(Boolean) ?? "";

type Json = Record<string, unknown>;

async function api(path: string, options: RequestInit = {}): Promise<unknown> {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing. Add it to .env and restart the app.");
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (typeof options.body === "string") headers.set("Content-Type", "application/json");

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(90000),
  });
  const body = (await res.json().catch(() => null)) as Json | null;

  if (!res.ok || body?.success === false) {
    if (res.status === 401) throw new Error("Not logged in or session expired. Please log in again.");
    throw new Error(String(body?.message || body?.error || `Request failed (${res.status})`));
  }
  return body;
}

/* finds the array in replies like [..], {data: [..]} or {data: {items: [..]}} */
const findList = (body: unknown, depth = 0): Json[] => {
  if (Array.isArray(body)) return body as Json[];
  if (!body || typeof body !== "object" || depth > 2) return [];
  const o = body as Json;
  for (const key of ["data", "items", "catalogItems", "clubs", "results", "docs"]) {
    const list = findList(o[key], depth + 1);
    if (list.length) return list;
  }
  return [];
};

const fetchClubs = async (): Promise<Club[]> =>
  findList(await api("/club/list"))
    .map((c) => ({
      id: String(c._id ?? c.id ?? c.clubId ?? ""),
      name: String(c.name ?? c.clubName ?? ""),
    }))
    .filter((c) => c.id && c.name);

const toItem = (raw: Json, club: Club): Item => ({
  id: String(raw._id ?? raw.id ?? ""),
  kind: String(raw.kind ?? "").toLowerCase().includes("pre") ? "preorder" : "addon",
  clubId: club.id,
  club: club.name,
  name: String(raw.name ?? ""),
  description: String(raw.description ?? ""),
  image: String(raw.image || raw.imageUrl || raw.image_url || ""),
  price: Number(raw.unitPrice ?? raw.unit_price ?? raw.price ?? 0),
  sortOrder: Number(raw.sortOrder ?? raw.sort_order ?? 0),
  active: Boolean(raw.isactive ?? raw.isActive ?? true),
});

const fetchItems = async (club: Club): Promise<Item[]> =>
  findList(await api(`/club/${encodeURIComponent(club.id)}/catalog-items?includeInactive=true`))
    .map((raw) => toItem(raw, club));

/* id = null creates a new item, otherwise updates it */
const saveItem = (id: string | null, item: Omit<Item, "id" | "club">) =>
  api(
    `/club/${encodeURIComponent(item.clubId)}/catalog-items${id ? `/${encodeURIComponent(id)}` : ""}`,
    {
      method: id ? "PUT" : "POST",
      body: JSON.stringify({
        kind: API_KIND[item.kind],
        name: item.name,
        description: item.description,
        ...(item.image ? { image: item.image } : {}),
        unitPrice: item.price,
        currency: "INR",
        isactive: item.active,
        sortOrder: item.sortOrder,
      }),
    }
  );

/* uploads a picture and returns its URL */
const uploadImage = async (dataUrl: string) => {
  const blob = await (await fetch(dataUrl)).blob();
  const data = new FormData();
  data.append("image", blob, blob.type === "image/webp" ? "item.webp" : "item.png");

  const body = (await api("/event/uploadImage", { method: "POST", body: data })) as Json | null;
  const inner = (body?.data ?? body) as Json | string | null;
  const url =
    typeof inner === "string"
      ? inner
      : inner?.url ?? inner?.imageUrl ?? inner?.image ?? inner?.location ?? body?.url;
  if (typeof url !== "string" || !url) throw new Error("Image uploaded, but no URL came back.");
  return url;
};

const message = (err: unknown) =>
  err instanceof Error && err.name === "TimeoutError"
    ? "The server did not answer in time. Please reload the page."
    : err instanceof TypeError
    ? "Could not reach the server. Check your internet or the backend CORS settings."
    : err instanceof Error
      ? err.message
      : "Something went wrong.";

/* ---------- Library, Categories, Genres ---------- */
const text = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ");
  if (value && typeof value === "object") {
    const o = value as Json;
    return text(o.name ?? o.title);
  }
  return "";
};

/* finds a list whose key contains the word ("artist", "artistList", "allArtists"...), at any depth */
const pickList = (body: unknown, word: string, depth = 0): unknown[] => {
  if (!body || typeof body !== "object" || depth > 4) return [];
  const entries = Object.entries(body as Json);
  const hit = entries.find(([k, v]) => k.toLowerCase().includes(word) && Array.isArray(v));
  if (hit) return hit[1] as unknown[];
  for (const [, value] of entries) {
    const list = pickList(value, word, depth + 1);
    if (list.length) return list;
  }
  return [];
};

const isId = (value: string) => /^[a-f\d]{24}$/i.test(value);

const toRow = (entry: unknown, index: number): Row => {
  const raw = (typeof entry === "string" ? { name: entry } : entry ?? {}) as Json;
  // any key like name, artistName, fullName or genre_name
  const nameKey = Object.keys(raw).find((k) => /name$|^title$|^artist$|^genre$|^category$/i.test(k) && !/club/i.test(k));
  const club = text(raw.club ?? raw.clubName);
  return {
    id: String(raw._id ?? raw.id ?? index),
    name: text(raw.name) || text(nameKey ? raw[nameKey] : ""),
    // an id is not a club name, so it must not hide the row
    club: isId(club) ? "" : club,
    image: text(raw.image ?? raw.imageUrl ?? raw.profileImage),
    instagram: text(raw.instagram ?? raw.instagramUrl),
    about: text(raw.about ?? raw.description ?? raw.bio),
    description: text(raw.description),
    category: text(raw.category ?? raw.categoryName),
  };
};

const fetchLibrary = async (): Promise<{ data: Data; reply: string }> => {
  const body = await api("/event/ArtistLanGenre");
  const rows = (word: string) => pickList(body, word).map(toRow).filter((r) => r.name);
  const data = { artists: rows("artist"), categories: rows("categor"), genres: rows("genre") };
  console.log("ArtistLanGenre reply:", body);
  return { data, reply: JSON.stringify(body, null, 2) ?? "" };
};

/* square crop, small enough to upload quickly */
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
  const { locked, activeClub, isOwn, isShown, title } = useClubAccess();
  const [kind, setKind] = useState<Kind>("addon");
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<string | null>(null); // null = new item
  const [form, setForm] = useState<Form | null>(null); // null = popup closed
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [clubs, setClubs] = useState<Club[] | null>(null); // null = loading
  const [result, setResult] = useState<{ key: string; items: Item[]; error: string }>({
    key: "", items: [], error: "",
  });
  const [version, setVersion] = useState(0); // add 1 to reload

  useEffect(() => {
    let alive = true;
    fetchClubs()
      .then((list) => alive && setClubs(list))
      .catch((err) => {
        if (!alive) return;
        setClubs([]);
        setResult({ key: "", items: [], error: message(err) });
      });
    return () => {
      alive = false;
    };
  }, []);

  const ownClubs = (clubs ?? []).filter((c) => isOwn(c.name));
  const shownClubs = ownClubs.filter((c) => isShown(c.name));
  const key = JSON.stringify(shownClubs);

  useEffect(() => {
    const targets = JSON.parse(key) as Club[];
    if (!targets.length) return;
    let alive = true;
    Promise.all(targets.map(fetchItems))
      .then((lists) => alive && setResult({ key, items: lists.flat(), error: "" }))
      .catch((err) => alive && setResult({ key, items: [], error: message(err) }));
    return () => {
      alive = false;
    };
  }, [key, version]);

  const loading = clubs === null || (shownClubs.length > 0 && result.key !== key);
  const items = shownClubs.length && result.key === key ? result.items : [];
  const loadError =
    !loading && (result.key === key || !shownClubs.length) ? result.error : "";

  const current = KINDS.find((k) => k.key === kind)!;

  const needle = search.trim().toLowerCase();
  const rows = items
    .filter((i) => i.kind === kind && `${i.name} ${i.description}`.toLowerCase().includes(needle))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  const openForm = (row?: Item) => {
    const preset = ownClubs.find((c) => Boolean(activeClub) && clubsMatch(c.name, activeClub));
    setEditId(row?.id ?? null);
    setForm({
      clubId: row?.clubId ?? preset?.id ?? "",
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

  const toggle = async (row: Item) => {
    setBusy(true);
    try {
      await saveItem(row.id, { ...row, active: !row.active });
      setVersion((v) => v + 1);
    } catch (err) {
      window.alert(message(err));
    } finally {
      setBusy(false);
    }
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || busy) return;

    const name = form.name.trim();
    const price = Number(form.price);
    const sortOrder = Number(form.sortOrder || 0);
    let image = form.image.trim();

    if (!ownClubs.some((c) => c.id === form.clubId)) return setError("Select a club.");
    if (!name) return setError("Name is required.");
    if (!form.price.trim() || !(price >= 0)) return setError("Enter a valid unit price.");
    if (!Number.isInteger(sortOrder)) return setError("Sort order must be a whole number.");
    if (image && !/^(https?:\/\/|data:image\/)/i.test(image)) {
      return setError("Image URL must start with http:// or https://");
    }

    setBusy(true);
    setError("");
    try {
      if (image.startsWith("data:")) image = await uploadImage(image);
      await saveItem(editId, {
        kind, clubId: form.clubId, name, image, price, sortOrder,
        description: form.description.trim(),
        active: form.active,
      });
      setForm(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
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
                {k.label} <span>{items.filter((i) => i.kind === k.key).length}</span>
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
              <div className="ec-row" key={`${row.clubId}-${row.id}`}>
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
                  <button type="button" disabled={busy} onClick={() => toggle(row)}>
                    <Power size={14} /> {row.active ? "Deactivate" : "Activate"}
                  </button>
                </div>
              </div>
            ))}

            {!rows.length && (
              <p className="ec-empty" role={loadError ? "alert" : undefined}>
                {loading ? "Loading... the server can take a minute to wake up." : loadError || "Nothing found."}
              </p>
            )}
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
                <select
                  value={form.clubId}
                  disabled={locked || editId !== null}
                  onChange={(e) => change({ clubId: e.target.value })}
                >
                  <option value="">Select club</option>
                  {ownClubs.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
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
              <button type="submit" className="ec-primary" disabled={busy}>
                {busy ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

/* =============== LIBRARY PAGE =============== */

export default function LibraryPage() {
  const [library, setLibrary] = useState<{ data: Data; loading: boolean; error: string; reply: string }>({
    data: EMPTY, loading: true, error: "", reply: "",
  });
  const [version, setVersion] = useState(0); // add 1 to reload
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<TabKey>("artists");
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null); // null = new item
  const [form, setForm] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [showCatalog, setShowCatalog] = useState(false); // the Addons tab

  const { names, locked, activeClub, isOwn, isShown } = useClubAccess();

  const view = TABS.find((t) => t.key === active)!;

  useEffect(() => {
    let alive = true;
    fetchLibrary()
      .then((next) => alive && setLibrary({ ...next, loading: false, error: "" }))
      .catch((err) => alive && setLibrary({ data: EMPTY, loading: false, error: message(err), reply: "" }));
    return () => {
      alive = false;
    };
  }, [version]);

  const data = library.data;
  const writePath = WRITE_API[active];
  // rows the backend sends without a club are shown for every club
  const inClub = (club: string, check: (c: string) => boolean) => !club || check(club);

  // the table filters as the user types
  const needle = search.trim().toLowerCase();
  const rows = data[active].filter(
    (row) =>
      inClub(row.club, isShown) &&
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

  const remove = async (row: Row) => {
    setMenuId(null);
    if (!writePath || !window.confirm(`Delete ${row.name}?`)) return;
    try {
      await api(`${writePath}/${encodeURIComponent(row.id)}`, { method: "DELETE" });
      setVersion((v) => v + 1);
    } catch (err) {
      window.alert(message(err));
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!writePath || busy) return;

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

    setBusy(true);
    try {
      if (values.image?.startsWith("data:")) values.image = await uploadImage(values.image);
      await api(editId === null ? writePath : `${writePath}/${encodeURIComponent(editId)}`, {
        method: editId === null ? "POST" : "PUT",
        body: JSON.stringify(values),
      });
      setOpen(false);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const tabs = (
    <nav className="lb-tabs" aria-label="Library sections">
      {TABS.map((t) => {
        const selected = !showCatalog && t.key === active;
        return (
          <button
            key={t.key}
            type="button"
            className={selected ? "is-active" : ""}
            aria-current={selected ? "page" : undefined}
            onClick={() => {
              setShowCatalog(false);
              changeTab(t.key);
            }}
          >
            {t.tab}
          </button>
        );
      })}
      <button
        type="button"
        className={showCatalog ? "is-active" : ""}
        aria-current={showCatalog ? "page" : undefined}
        onClick={() => setShowCatalog(true)}
      >
        Addons
      </button>
    </nav>
  );

  if (showCatalog) {
    return (
      <div className="lb-shell">
        <div className="lb-page">{tabs}</div>
        <EventCatalog onBack={() => setShowCatalog(false)} />
      </div>
    );
  }

  return (
    <main className="lb-page">
      {tabs}

      <div className="lb-head">
        <h1>{view.title}</h1>
        <button type="button" className="lb-primary" disabled={!writePath} onClick={() => openForm()}>
          <Plus size={17} /> Add {view.item}
        </button>
      </div>

      {!writePath && (
        <p className="lb-note">View only: the backend has no API yet to add, edit or delete here.</p>
      )}

      {/* helps to match field names when a list is empty */}
      {library.reply && !data[active].length && (
        <details className="lb-note">
          <summary>The server sent no {view.tab === "Library" ? "artist" : view.tab.toLowerCase()} list. Show the reply</summary>
          <pre style={{ maxHeight: 260, overflow: "auto" }}>{library.reply.slice(0, 3000)}</pre>
        </details>
      )}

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
                    {writePath && <button
                      type="button"
                      className="lb-icon"
                      aria-label={`Actions for ${row.name}`}
                      aria-expanded={menuId === row.id}
                      onClick={() => setMenuId(menuId === row.id ? null : row.id)}
                    >
                      <MoreHorizontal size={18} />
                    </button>}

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
                    {library.loading
                      ? "Loading... the server can take a minute to wake up."
                      : library.error || "Nothing found."}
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
                          .filter((r) => inClub(r.club, isOwn))
                          .filter((r) => !r.club || !form.club || clubsMatch(r.club, form.club))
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

            <button type="submit" className="lb-primary lb-save" disabled={busy}>
              {busy ? "Saving..." : active === "artists" && editId === null ? "Add Artist" : "Save"}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
