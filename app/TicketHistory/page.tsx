"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Bell, Layers, MoreHorizontal, PanelLeft, Plus, Search, X } from "lucide-react";

import "./TicketHistory.css";

type Tab = "history" | "tables" | "recovery";
type DataKey = "tickets" | "tables";
type Row = Record<string, string> & { id: string };
type Column = { key: string; label: string };

/* ---------- tabs and columns ---------- */

const TICKET_COLUMNS: Column[] = [
  { key: "ticket", label: "Ticket" },
  { key: "guest", label: "Guest" },
  { key: "category", label: "Category" },
  { key: "status", label: "Status" },
  { key: "amount", label: "Amount" },
  { key: "event", label: "Event" },
];

const TABLE_COLUMNS: Column[] = [
  { key: "table", label: "Table" },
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
    { id: "1", ticket: "RT-2094", guest: "Ira D.", category: "General", status: "Paid", amount: "1500", event: "Goa Sunsplash" },
    { id: "2", ticket: "RT-2100", guest: "Mira S.", category: "VIP", status: "Paid", amount: "2000", event: "Goa Sunsplash" },
    { id: "3", ticket: "RT-2101", guest: "Ravi K.", category: "General", status: "Expired", amount: "500", event: "Goa Sunsplash" },
  ],
  tables: [
    { id: "1", table: "T01", guest: "Rhea S.", seats: "4", date: "2026-12-20", amount: "8000", status: "Paid" },
  ],
};

export default function TicketHistoryPage() {
  const [tab, setTab] = useState<Tab>("history");
  const [data, setData] = useState<Record<DataKey, Row[]>>(START_DATA);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  const { columns, label, source } = current;
  const rows =
    tab === "recovery"
      ? data[source].filter((row) => row.status.toLowerCase() === "expired")
      : data[source];
  const mainKey = columns[0].key;

  const needle = filter.trim().toLowerCase();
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

  const clearFilter = () => {
    setSearch("");
    setFilter("");
  };

  const changeTab = (next: Tab) => {
    setTab(next);
    setMenu(null);
    clearFilter();
  };

  /* a new recovery entry starts as Expired, so it shows in this tab */
  const openAdd = () => setForm({ status: "Expired" });

  const applyFilters = (e: FormEvent) => {
    e.preventDefault();
    setFilter(search);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;

    const row: Row = { id: form.id || `${Date.now()}` };
    columns.forEach((c) => (row[c.key] = (form[c.key] || "").trim()));

    setData((all) => ({
      ...all,
      [source]: form.id
        ? all[source].map((r) => (r.id === form.id ? row : r))
        : [...all[source], row],
    }));

    clearFilter();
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

        <Link href="/Events" className="th-btn th-btn-primary">
          <Layers size={16} />
          Event tools
        </Link>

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
        <form className="th-filters" onSubmit={applyFilters}>
          <input
            className="th-input"
            placeholder="Search or filter by status"
            aria-label="Search or filter by status"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }}
          />
          <button type="submit" className="th-btn">
            Apply filters
          </button>
        </form>

        <div className="th-table-wrap">
          <table className="th-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
                <th aria-label="Actions" />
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
                      onClick={() => setMenu(menu === row.id ? null : row.id)}
                    >
                      <MoreHorizontal size={18} />
                    </button>

                    {menu === row.id && (
                      <>
                        <div className="th-menu-back" onClick={() => setMenu(null)} />
                        <div className="th-menu">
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
                  <input
                    className="th-input"
                    value={form[c.key] || ""}
                    required={i === 0}
                    autoFocus={i === 0}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                  />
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
