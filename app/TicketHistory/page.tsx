"use client";

import { useEffect, useState, type CSSProperties, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { Bell, Layers, MoreHorizontal, PanelLeft, Plus, Search, X } from "lucide-react";

import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./TicketHistory.css";

type Tab = "history" | "tables" | "recovery";
type DataKey = "tickets" | "tables";
type Row = Record<string, string> & { id: string };
type Column = { key: string; label: string };

/* ---------- tabs and columns ---------- */

const TICKET_COLUMNS: Column[] = [
  { key: "ticket", label: "Ticket" },
  { key: "club", label: "Club" },
  { key: "guest", label: "Guest" },
  { key: "category", label: "Category" },
  { key: "status", label: "Status" },
  { key: "amount", label: "Amount" },
  { key: "event", label: "Event" },
];

const TABLE_COLUMNS: Column[] = [
  { key: "table", label: "Table" },
  { key: "club", label: "Club" },
  { key: "guest", label: "Guest" },
  { key: "seats", label: "Seats" },
  { key: "date", label: "Date" },
  { key: "amount", label: "Amount" },
  { key: "status", label: "Status" },
];

const TABS: {
  key: Tab;
  label: string;
  source: DataKey;
  columns: Column[];
}[] = [
  { key: "history", label: "Ticket History", source: "tickets", columns: TICKET_COLUMNS },
  { key: "tables", label: "Tables", source: "tables", columns: TABLE_COLUMNS },
  /* Recovery shows only the expired tickets */
  { key: "recovery", label: "Recovery", source: "tickets", columns: TICKET_COLUMNS },
];

/* ---------- static data (replace with your API later) ---------- */

const START_DATA: Record<DataKey, Row[]> = {
  tickets: [
    { id: "1", ticket: "RT-2094", club: "Thalaasa", guest: "Ira D.", category: "General", status: "Paid", amount: "1500", event: "Goa Sunsplash" },
    { id: "2", ticket: "RT-2100", club: "Thalaasa", guest: "Mira S.", category: "VIP", status: "Paid", amount: "2000", event: "Goa Sunsplash" },
    { id: "3", ticket: "RT-2101", club: "Thalaasa", guest: "Ravi K.", category: "General", status: "Expired", amount: "500", event: "Goa Sunsplash" },
    { id: "4", ticket: "RT-2102", club: "Goa Club", guest: "Neha P.", category: "VIP", status: "Paid", amount: "2000", event: "Goa Sunsplash" },
    { id: "5", ticket: "RT-2103", club: "Goa Club", guest: "Arjun M.", category: "General", status: "Expired", amount: "500", event: "Goa Sunsplash" },
    { id: "6", ticket: "RT-2104", club: "Sunset Lounge", guest: "Kabir T.", category: "VIP", status: "Paid", amount: "2500", event: "Sunset Sessions" },
    { id: "7", ticket: "RT-2105", club: "Sunset Lounge", guest: "Sana R.", category: "General", status: "Expired", amount: "800", event: "Sunset Sessions" },
  ],
  tables: [
    { id: "1", table: "T01", club: "Thalaasa", guest: "Rhea S.", seats: "4", date: "2026-12-20", amount: "8000", status: "Paid" },
    { id: "2", table: "T02", club: "Goa Club", guest: "Neha P.", seats: "6", date: "2026-12-31", amount: "12000", status: "Paid" },
    { id: "3", table: "T03", club: "Thalaasa", guest: "Arjun M.", seats: "2", date: "2026-12-31", amount: "4000", status: "Expired" },
    { id: "4", table: "T04", club: "Sunset Lounge", guest: "Kabir T.", seats: "4", date: "2026-12-31", amount: "10000", status: "Paid" },
  ],
};

/* keeps the column names visible while the rows scroll */
const stickyHead: CSSProperties = { position: "sticky", top: 0, zIndex: 1, background: "#f4f4fa" };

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

  return { names, locked, activeClub, isOwn, isShown };
}

export default function TicketHistoryPage() {
  const { names: clubNames, locked, activeClub, isOwn, isShown } = useClubAccess();
  const [tab, setTab] = useState<Tab>("history");
  const [data, setData] = useState<Record<DataKey, Row[]>>(START_DATA);
  const [search, setSearch] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  const { columns, label, source } = current;
  const clubRows = data[source].filter((row) => isShown(row.club));
  const rows =
    tab === "recovery"
      ? clubRows.filter((row) => row.status.toLowerCase() === "expired")
      : clubRows;
  const mainKey = columns[0].key;

  const needle = search.trim().toLowerCase();
  const visible = rows.filter((row) =>
    columns.some((c) => (row[c.key] || "").toLowerCase().includes(needle))
  );

  /* Escape closes the popup and the row menu */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setForm(null);
      setMenu(null);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* the menu is fixed on screen, so close it when anything scrolls */
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);

    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  /* fixed position keeps the menu from being cut off by the table scroll area */
  const toggleMenu = (id: string, e: MouseEvent<HTMLButtonElement>) => {
    if (menu === id) {
      setMenu(null);
      return;
    }

    const box = e.currentTarget.getBoundingClientRect();
    const openUp = window.innerHeight - box.bottom < 150;

    setMenuStyle({
      position: "fixed",
      top: openUp ? "auto" : box.bottom + 4,
      bottom: openUp ? window.innerHeight - box.top + 4 : "auto",
      right: document.documentElement.clientWidth - box.right,
      left: "auto",
    });
    setMenu(id);
  };

  const changeTab = (next: Tab) => {
    setTab(next);
    setMenu(null);
    setSearch("");
  };

  /* a new recovery entry starts as Expired, so it shows in this tab */
  const openAdd = () => setForm({ status: "Expired", club: activeClub });

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.club || !isOwn(form.club)) return;

    const row: Row = { id: form.id || `${Date.now()}` };
    columns.forEach((c) => (row[c.key] = (form[c.key] || "").trim()));

    setData((all) => ({
      ...all,
      [source]: form.id
        ? all[source].map((r) => (r.id === form.id ? row : r))
        : [...all[source], row],
    }));

    setSearch("");
    setForm(null);
  };

  const remove = (row: Row) => {
    setMenu(null);
    if (window.confirm(`Delete "${row[mainKey]}"?`)) {
      setData((all) => ({
        ...all,
        [source]: all[source].filter((r) => r.id !== row.id),
      }));
    }
  };

  /* brings an expired ticket back */
  const recover = (row: Row) => {
    setMenu(null);
    setData((all) => ({
      ...all,
      tickets: all.tickets.map((r) => (r.id === row.id ? { ...r, status: "Paid" } : r)),
    }));
  };

  return (
    <div className="th-page">
      {/* top bar */}
      <header className="th-topbar">
        <div className="th-crumbs">
          <button type="button" className="th-plain" aria-label="Toggle sidebar">
            <PanelLeft size={18} />
          </button>
          <span>Dashboard / Ticket History</span>
        </div>

        {/* <Link href="/Events" className="th-btn th-btn-primary">
          <Layers size={16} />
          Event tools
        </Link> */}

        <label className="th-global-search">
          <Search size={16} />
          <input type="search" placeholder="Search anything" aria-label="Search anything" />
        </label>

        <button type="button" className="th-plain" aria-label="Notifications">
          <Bell size={18} />
        </button>
      </header>

      {/* tabs */}
      <div className="th-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`th-tab${tab === t.key ? " is-active" : ""}`}
            onClick={() => changeTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="th-head">
        <h1>{label}</h1>

        {tab === "recovery" && (
          <button type="button" className="th-btn th-btn-primary" onClick={openAdd}>
            <Plus size={15} />
            Add Recovery
          </button>
        )}
      </div>

      <section className="th-card">
        <div className="th-filters">
          <input
            type="search"
            className="th-input"
            placeholder="Search"
            aria-label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* scrolls up/down and left/right; change maxHeight to show more rows */}
        <div className="th-table-wrap" style={{ maxHeight: 260, overflow: "auto" }}>
          <table className="th-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} style={stickyHead}>{c.label}</th>
                ))}
                <th aria-label="Actions" style={stickyHead} />
              </tr>
            </thead>

            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => (
                    <td key={c.key}>{row[c.key] || "—"}</td>
                  ))}

                  <td className="th-actions">
                    <button
                      type="button"
                      className="th-plain"
                      aria-label={`Actions for ${row[mainKey]}`}
                      aria-expanded={menu === row.id}
                      onClick={(e) => toggleMenu(row.id, e)}
                    >
                      <MoreHorizontal size={18} />
                    </button>

                    {menu === row.id && (
                      <>
                        <div className="th-menu-back" onClick={() => setMenu(null)} />
                        <div className="th-menu" style={menuStyle}>
                          {tab === "recovery" && (
                            <button type="button" onClick={() => recover(row)}>
                              Recover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setMenu(null);
                              setForm({ ...row });
                            }}
                          >
                            Edit
                          </button>
                          <button type="button" className="is-danger" onClick={() => remove(row)}>
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}

              {visible.length === 0 && (
                <tr>
                  <td className="th-empty" colSpan={columns.length + 1}>
                    No results found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* add / edit popup */}
      {form && (
        <div className="th-overlay" onClick={() => setForm(null)}>
          <div
            className="th-modal"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="th-modal-head">
              <h2>{label}</h2>
              <button type="button" className="th-close" aria-label="Close" onClick={() => setForm(null)}>
                <X size={18} />
              </button>
            </div>

            <form className="th-form" onSubmit={save}>
              {columns.map((c, i) => (
                <label key={c.key}>
                  <span>{c.label}</span>
                  {c.key === "club" ? (
                    <select
                      className="th-input"
                      value={form.club || ""}
                      required
                      disabled={locked}
                      onChange={(e) => setForm({ ...form, club: e.target.value })}
                    >
                      <option value="">Select club</option>
                      {clubNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                      {/* a club that is not in the list, spelled differently or older */}
                      {form.club && !clubNames.includes(form.club) && (
                        <option value={form.club}>{form.club}</option>
                      )}
                    </select>
                  ) : (
                    <input
                      className="th-input"
                      value={form[c.key] || ""}
                      required={i === 0}
                      autoFocus={i === 0}
                      onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                    />
                  )}
                </label>
              ))}

              <button type="submit" className="th-btn th-btn-primary th-save">
                Save
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
