"use client";

import { FormEvent, useState, useSyncExternalStore } from "react";
import { MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import "./Club.css";

type Club = {
  id: number;
  name: string;
  city: string;
  venue: string;
  capacity: number;
};

// Sample data (the same list is in Sidebar.tsx)
const SAMPLE_CLUBS: Club[] = [
  { id: 1, name: "Thalaasa", city: "Goa", venue: "Vaddy, Siolim", capacity: 800 },
  { id: 2, name: "Belmarose", city: "Goa", venue: "Anjuna", capacity: 500 },
];

const STORE_KEY = "rz-clubs";
const CHANGED = "rz-clubs-changed";

let cache: Club[] = SAMPLE_CLUBS;
let cacheRaw: string | null = null;

const read = () => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw && raw !== cacheRaw) {
      cache = JSON.parse(raw);
      cacheRaw = raw;
    }
  } catch {
    // storage blocked: use the list in memory
  }
  return cache;
};

const saveClubs = (next: Club[]) => {
  cache = next;
  cacheRaw = JSON.stringify(next);
  try {
    localStorage.setItem(STORE_KEY, cacheRaw);
  } catch {
    // storage blocked: the change stays until reload
  }
  window.dispatchEvent(new Event(CHANGED)); // tell the sidebar dropdown
};

const subscribe = (update: () => void) => {
  window.addEventListener(CHANGED, update);
  window.addEventListener("storage", update); // changes from another tab
  return () => {
    window.removeEventListener(CHANGED, update);
    window.removeEventListener("storage", update);
  };
};

const useClubs = () => useSyncExternalStore(subscribe, read, () => SAMPLE_CLUBS);

const BLANK = { name: "", city: "", venue: "", capacity: "" };

const FIELDS = [
  { key: "name", label: "Club", type: "text" },
  { key: "city", label: "City", type: "text" },
  { key: "venue", label: "Venue", type: "text" },
  { key: "capacity", label: "Capacity", type: "number" },
] as const;

export default function ClubsPage() {
  const clubs = useClubs();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null); // null = new club
  const [form, setForm] = useState(BLANK);
  const [open, setOpen] = useState(false);

  const needle = filter.trim().toLowerCase();
  const rows = clubs.filter((c) =>
    `${c.name} ${c.city} ${c.venue}`.toLowerCase().includes(needle)
  );

  const openAdd = () => {
    setEditId(null);
    setForm(BLANK);
    setOpen(true);
  };

  const openEdit = (c: Club) => {
    setEditId(c.id);
    setForm({ name: c.name, city: c.city, venue: c.venue, capacity: String(c.capacity) });
    setMenuId(null);
    setOpen(true);
  };

  const remove = (c: Club) => {
    setMenuId(null);
    if (window.confirm(`Delete ${c.name}?`)) {
      saveClubs(clubs.filter((x) => x.id !== c.id));
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();

    const data = {
      name: form.name.trim(),
      city: form.city.trim(),
      venue: form.venue.trim(),
      capacity: Number(form.capacity),
    };
    if (!data.name || !data.city || !data.venue) return;

    saveClubs(
      editId === null
        ? [...clubs, { id: Date.now(), ...data }]
        : clubs.map((c) => (c.id === editId ? { id: editId, ...data } : c))
    );
    setOpen(false);
  };

  return (
    <main className="cl-page">
      <div className="cl-head">
        <h1>Clubs</h1>
        <button type="button" className="cl-primary" onClick={openAdd}>
          <Plus size={17} /> Add Club
        </button>
      </div>

      <section className="cl-card">
        <form
          className="cl-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter(search);
          }}
        >
          <input
            aria-label="Search clubs"
            placeholder="Search club, city or venue"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }}
          />
          <button type="submit" className="cl-secondary">Apply filters</button>
        </form>

        <div className="cl-scroll">
          <table className="cl-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>City</th>
                <th>Venue</th>
                <th>Capacity</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.city}</td>
                  <td>{c.venue}</td>
                  <td>{c.capacity}</td>
                  <td className="cl-actions">
                    <button
                      type="button"
                      className="cl-icon"
                      aria-label={`Actions for ${c.name}`}
                      aria-expanded={menuId === c.id}
                      onClick={() => setMenuId(menuId === c.id ? null : c.id)}
                    >
                      <MoreHorizontal size={18} />
                    </button>

                    {menuId === c.id && (
                      <>
                        <div className="cl-away" onClick={() => setMenuId(null)} />
                        <div className="cl-menu">
                          <button type="button" onClick={() => openEdit(c)}>
                            <Pencil size={14} /> Edit
                          </button>
                          <button type="button" className="is-danger" onClick={() => remove(c)}>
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
                  <td colSpan={5} className="cl-empty">No clubs found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {open && (
        <div
          className="cl-overlay"
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          <form className="cl-modal" role="dialog" aria-modal="true" aria-labelledby="cl-title" onSubmit={submit}>
            <div className="cl-modal-head">
              <h2 id="cl-title">{editId === null ? "Add Club" : "Edit Club"}</h2>
              <button type="button" className="cl-close" aria-label="Close" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="cl-grid">
              {FIELDS.map((f, i) => (
                <label key={f.key}>
                  {f.label}
                  <input
                    type={f.type}
                    min={f.type === "number" ? 1 : undefined}
                    required
                    autoFocus={i === 0}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                </label>
              ))}
            </div>

            <button type="submit" className="cl-primary cl-save">Save</button>
          </form>
        </div>
      )}
    </main>
  );
}
