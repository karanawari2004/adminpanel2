"use client";

import { FormEvent, useState, useSyncExternalStore } from "react";
import { MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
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
      { key: "genre", label: "Genre", from: "genres" },
      { key: "city", label: "City" },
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
    { id: 1, name: "Mira Sol", genre: "House", city: "Goa" },
    { id: 2, name: "Indigo Tide", genre: "Techno", city: "Mumbai" },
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
  try {
    const serialized = JSON.stringify(next);
    cachedRaw = serialized;
    localStorage.setItem(STORE_KEY, serialized);
  } catch {
    // storage blocked: the change stays until reload
  }
  listeners.forEach((cb) => cb());
};

export default function LibraryPage() {
  const data = useSyncExternalStore(subscribeLibrary, getLibrarySnapshot, () => SAMPLE);
  const [active, setActive] = useState<TabKey>("artists");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null); // null = new item
  const [form, setForm] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);

  const view = TABS.find((t) => t.key === active)!;

  const saveRows = (rows: Row[]) => {
    writeLibrary({ ...data, [active]: rows });
  };

  const needle = filter.trim().toLowerCase();
  const rows = data[active].filter((row) =>
    view.fields.some((f) => String(row[f.key]).toLowerCase().includes(needle))
  );

  const changeTab = (key: TabKey) => {
    setActive(key);
    setSearch("");
    setFilter("");
    setMenuId(null);
  };

  const openForm = (row?: Row) => {
    setEditId(row ? row.id : null);
    setForm(
      Object.fromEntries(view.fields.map((f) => [f.key, row ? String(row[f.key]) : ""]))
    );
    setMenuId(null);
    setOpen(true);
  };

  const remove = (row: Row) => {
    setMenuId(null);
    if (window.confirm(`Delete ${row.name}?`)) {
      saveRows(data[active].filter((r) => r.id !== row.id));
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();

    const values = Object.fromEntries(
      view.fields.map((f) => [f.key, (form[f.key] ?? "").trim()])
    );
    if (Object.values(values).some((v) => !v)) return;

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
                      {i === 0 ? <strong>{row[f.key]}</strong> : row[f.key]}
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
          <form className="lb-modal" role="dialog" aria-modal="true" aria-labelledby="lb-title" onSubmit={submit}>
            <div className="lb-modal-head">
              <h2 id="lb-title">
                {editId === null ? "Add" : "Edit"} {view.item}
              </h2>
              <button type="button" className="lb-close" aria-label="Close" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>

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

            <button type="submit" className="lb-primary lb-save">Save</button>
          </form>
        </div>
      )}
    </main>
  );
}
