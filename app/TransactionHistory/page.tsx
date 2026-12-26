"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Bell, Layers, MoreHorizontal, PanelLeft, Plus, Search, X } from "lucide-react";

import "./TransactionHistory.css";

type Tab = "history" | "tapx" | "refunds" | "refundLog";
type Row = Record<string, string> & { id: string };
type Column = { key: string; label: string };

/* ---------- tabs and columns ---------- */

const TABS: { key: Tab; label: string; canAdd: boolean; columns: Column[] }[] = [
  {
    key: "history",
    label: "Transaction History",
    canAdd: false,
    columns: [
      { key: "reference", label: "Reference" },
      { key: "guest", label: "Guest" },
      { key: "amount", label: "Amount" },
      { key: "status", label: "Status" },
      { key: "gateway", label: "Gateway" },
      { key: "ticket", label: "Ticket" },
    ],
  },
  {
    key: "tapx",
    label: "Tapx",
    canAdd: true,
    columns: [
      { key: "ticket", label: "Ticket" },
      { key: "fee", label: "Fee" },
      { key: "status", label: "Status" },
    ],
  },
  {
    key: "refunds",
    label: "Refunds",
    canAdd: true,
    columns: [
      { key: "event", label: "Event" },
      { key: "mode", label: "Mode" },
      { key: "eligibility", label: "Eligibility" },
    ],
  },
  {
    key: "refundLog",
    label: "Refund log",
    canAdd: true,
    columns: [
      { key: "reference", label: "Reference" },
      { key: "amount", label: "Amount" },
      { key: "reason", label: "Reason" },
      { key: "status", label: "Status" },
    ],
  },
];

/* ---------- static data (replace with your API later) ---------- */

const START_DATA: Record<Tab, Row[]> = {
  history: [
    { id: "1", reference: "TX-8421", guest: "Ira D.", amount: "1500", status: "Paid", gateway: "Cashfree", ticket: "RT-2094" },
    { id: "2", reference: "TX-8422", guest: "Mira S.", amount: "2000", status: "Paid", gateway: "Cashfree", ticket: "RT-2100" },
    { id: "3", reference: "TX-8423", guest: "Ravi K.", amount: "500", status: "Failed", gateway: "Cashfree", ticket: "RT-2101" },
  ],
  tapx: [{ id: "1", ticket: "RT-2100", fee: "500", status: "Pending" }],
  refunds: [{ id: "1", event: "Goa Sunsplash", mode: "Full", eligibility: "Cancelled" }],
  refundLog: [
    { id: "1", reference: "TX-8421", amount: "500", reason: "Partial refund", status: "Pending" },
  ],
};

export default function TransactionHistoryPage() {
  const [tab, setTab] = useState<Tab>("history");
  const [data, setData] = useState<Record<Tab, Row[]>>(START_DATA);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  const { columns, label } = current;
  const rows = data[tab];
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

  const openAdd = () =>
    setForm(columns.some((c) => c.key === "status") ? { status: "Pending" } : {});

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
      [tab]: form.id
        ? all[tab].map((r) => (r.id === form.id ? row : r))
        : [...all[tab], row],
    }));

    clearFilter();
    setForm(null);
  };

  const remove = (row: Row) => {
    setMenu(null);
    if (window.confirm(`Delete "${row[mainKey]}"?`)) {
      setData((all) => ({ ...all, [tab]: all[tab].filter((r) => r.id !== row.id) }));
    }
  };

  return (
    <div className="tx-page">
      {/* top bar */}
      <header className="tx-topbar">
        <div className="tx-crumbs">
          <button type="button" className="tx-plain" aria-label="Toggle sidebar">
            <PanelLeft size={18} />
          </button>
          <span>Dashboard / Transaction History</span>
        </div>

        <Link href="/Events" className="tx-btn tx-btn-primary">
          <Layers size={16} />
          Event tools
        </Link>

        <label className="tx-global-search">
          <Search size={16} />
          <input type="search" placeholder="Search anything" aria-label="Search anything" />
        </label>

        <button type="button" className="tx-plain" aria-label="Notifications">
          <Bell size={18} />
        </button>
      </header>

      {/* tabs */}
      <div className="tx-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`tx-tab${tab === t.key ? " is-active" : ""}`}
            onClick={() => changeTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="tx-head">
        <h1>{label}</h1>

        {current.canAdd && (
          <button type="button" className="tx-btn tx-btn-primary" onClick={openAdd}>
            <Plus size={15} />
            Add {columns[0].label}
          </button>
        )}
      </div>

      <section className="tx-card">
        <form className="tx-filters" onSubmit={applyFilters}>
          <input
            className="tx-input"
            placeholder="Search or filter by status"
            aria-label="Search or filter by status"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }}
          />
          <button type="submit" className="tx-btn">
            Apply filters
          </button>
        </form>

        <div className="tx-table-wrap">
          <table className="tx-table">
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

                  <td className="tx-actions">
                    <button
                      type="button"
                      className="tx-plain"
                      aria-label={`Actions for ${row[mainKey]}`}
                      aria-expanded={menu === row.id}
                      onClick={() => setMenu(menu === row.id ? null : row.id)}
                    >
                      <MoreHorizontal size={18} />
                    </button>

                    {menu === row.id && (
                      <>
                        <div className="tx-menu-back" onClick={() => setMenu(null)} />
                        <div className="tx-menu">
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
                  <td className="tx-empty" colSpan={columns.length + 1}>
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
        <div className="tx-overlay" onClick={() => setForm(null)}>
          <div
            className="tx-modal"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tx-modal-head">
              <h2>{label}</h2>
              <button type="button" className="tx-close" aria-label="Close" onClick={() => setForm(null)}>
                <X size={18} />
              </button>
            </div>

            <form className="tx-form" onSubmit={save}>
              {columns.map((c, i) => (
                <label key={c.key}>
                  <span>{c.label}</span>
                  <input
                    className="tx-input"
                    value={form[c.key] || ""}
                    required={i === 0}
                    autoFocus={i === 0}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                  />
                </label>
              ))}

              <button type="submit" className="tx-btn tx-btn-primary tx-save">
                Save
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
