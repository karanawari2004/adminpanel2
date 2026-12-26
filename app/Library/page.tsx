"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Bold, Camera, Italic, List, MoreHorizontal, Pencil, Plus, Trash2, Underline, X,
} from "lucide-react";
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
      { key: "category", label: "Category", from: "categories" },
    ],
  },
];

// Sample data. Change it, or replace it with your API.
const SAMPLE: Data = {
  artists: [
    { id: 1, name: "Mira Sol", image: "", instagram: "", about: "House DJ from Goa." },
    { id: 2, name: "Indigo Tide", image: "", instagram: "", about: "Techno act from Mumbai." },
  ],
  categories: [{ id: 1, name: "Music", description: "Live and DJ events" }],
  genres: [
    { id: 1, name: "House", category: "Music" },
    { id: 2, name: "Techno", category: "Music" },
  ],
};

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
      cachedData = raw ? (JSON.parse(raw) as Data) : SAMPLE;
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

export default function LibraryPage() {
  const data = useSyncExternalStore(subscribeLibrary, getLibrarySnapshot, () => SAMPLE);
  const [active, setActive] = useState<TabKey>("artists");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null); // null = new item
  const [form, setForm] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  const view = TABS.find((t) => t.key === active)!;

  const saveRows = (rows: Row[]) => {
    if (!writeLibrary({ ...data, [active]: rows })) {
      window.alert("Browser storage is full or blocked. This change will be lost on reload.");
    }
  };

  const needle = filter.trim().toLowerCase();
  const rows = data[active].filter((row) =>
    view.fields.some((f) => plainText(String(row[f.key] ?? "")).toLowerCase().includes(needle))
  );

  const changeTab = (key: TabKey) => {
    setActive(key);
    setSearch("");
    setFilter("");
    setMenuId(null);
  };

  const openForm = (row?: Row) => {
    setEditId(row ? row.id : null);
    const keys = view.fields.map((f) => f.key);
    if (active === "artists") keys.push("image");
    setForm(Object.fromEntries(keys.map((k) => [k, String(row?.[k] ?? "")])));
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

      values = { name, image: form.image ?? "", instagram, about };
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
      </nav>

      <div className="lb-head">
        <h1>{view.title}</h1>
        <button type="button" className="lb-primary" onClick={() => openForm()}>
          <Plus size={17} /> Add {view.item}
        </button>
      </div>

      <section className="lb-card">
        <form
          className="lb-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter(search);
          }}
        >
          <input
            aria-label="Search"
            placeholder={`Search ${view.item.toLowerCase()}`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }}
          />
          <button type="submit" className="lb-secondary">Apply filters</button>
        </form>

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
                        row[f.key]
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
                    <input
                      required
                      autoFocus={i === 0}
                      list={f.from ? `lb-list-${f.from}` : undefined}
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                    {f.from && (
                      <datalist id={`lb-list-${f.from}`}>
                        {data[f.from].map((r) => (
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
