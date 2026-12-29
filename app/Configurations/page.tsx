"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Bell, Layers, MoreHorizontal, Plus, Search, X } from "lucide-react";
import "./Configurations.css";

type Row = Record<string, string> & { id: string };
type Column = { key: string; label: string; options?: string[] };

type Tab = { noun?: string; columns: Column[]; data: Row[] };

const cols = (...labels: string[]): Column[] =>
  labels.map((label) => ({ key: label.toLowerCase(), label }));

const log = (id: string, date: string, action: string, name = ""): Row =>
  ({ id, date, user: "Karan Awari", action, name });

/* sample data: replace with your own */
const TABS: Record<string, Tab> = {
  Configurations: {
    noun: "Setting",
    columns: cols("Setting", "Value"),
    data: [],
  },
  Entry: {
    noun: "Rule",
    columns: cols("Rule", "Value", "Gate"),
    data: [{ id: "1", rule: "Minimum age", value: "21", gate: "Main" }],
  },
  Integrations: {
    noun: "Service",
    columns: [...cols("Service", "Purpose"), { key: "status", label: "Status", options: ["Connected", "Not connected"] }],
    data: [{ id: "1", service: "Cashfree", purpose: "Payments", status: "Connected" }],
  },
  Activity: {
    columns: cols("Date", "User", "Action", "Name"),
    data: [
      log("1", "27/12/2026, 7:11 pm", "Draft"),
      log("2", "24/12/2026, 10:18 am", "Draft"),
      log("3", "24/12/2026, 10:17 am", "Saved", "iphhihi"),
      log("4", "23/12/2026, 8:51 pm", "Draft"),
      log("5", "23/12/2026, 7:21 pm", "Saved", "iphhihi"),
    ],
  },
};

export default function ConfigurationsPage() {
  const [tab, setTab] = useState("Configurations");
  const [allRows, setAllRows] = useState<Record<string, Row[]>>(() =>
    Object.fromEntries(Object.entries(TABS).map(([name, t]) => [name, t.data]))
  );
  const { noun, columns } = TABS[tab];
  const title = tab === "Activity" ? "Activity log" : tab;
  const rows = allRows[tab];
  const setRows = (change: (list: Row[]) => Row[]) =>
    setAllRows((all) => ({ ...all, [tab]: change(all[tab]) }));
  const [search, setSearch] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const needle = search.trim().toLowerCase();
  const visible = rows.filter((r) =>
    columns.some((c) => (r[c.key] || "").toLowerCase().includes(needle))
  );

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const row: Row = { id: form.id || String(Date.now()) };
    columns.forEach((c) => (row[c.key] = (form[c.key] || c.options?.[0] || "").trim()));
    setRows((list) =>
      form.id ? list.map((r) => (r.id === form.id ? row : r)) : [...list, row]
    );
    setSearch("");
    setForm(null);
  };

  const remove = (row: Row) => {
    setMenu(null);
    if (window.confirm(`Delete "${row[columns[0].key]}"?`)) {
      setRows((list) => list.filter((r) => r.id !== row.id));
    }
  };

  return (
    <div className="cf-page">
      <header className="cf-topbar">
        <span className="cf-crumbs">Dashboard / Configurations</span>
        {/* <Link href="/Events" className="cf-btn cf-primary"><Layers size={16} /> Event tools</Link> */}
        <label className="cf-global">
          <Search size={16} />
          <input type="search" placeholder="Search anything" aria-label="Search anything" />
        </label>
        <Bell size={18} />
      </header>

      <nav className="cf-tabs">
        {Object.keys(TABS).map((name) => (
          <button key={name} type="button" className={tab === name ? "is-active" : ""}
            onClick={() => { setTab(name); setSearch(""); setMenu(null); }}>
            {name}
          </button>
        ))}
      </nav>

      <div className="cf-head">
        <h1>{title}</h1>
        {noun && (
          <button type="button" className="cf-btn cf-primary" onClick={() => setForm({})}>
            <Plus size={16} /> Add {noun}
          </button>
        )}
      </div>

      <section className="cf-card">
        <input type="search" className="cf-input cf-search" placeholder="Search" aria-label="Search"
          value={search} onChange={(e) => setSearch(e.target.value)} />

        <div className="cf-scroll">
          <table>
            <thead>
              <tr>
                {columns.map((c) => <th key={c.key}>{c.label}</th>)}
                {noun && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => <td key={c.key}>{row[c.key] || "—"}</td>)}
                  {noun && (
                    <td className="cf-actions">
                      <button type="button" className="cf-icon" aria-label="Actions"
                        onClick={() => setMenu(menu === row.id ? null : row.id)}>
                        <MoreHorizontal size={18} />
                      </button>
                      {menu === row.id && (
                        <div className="cf-menu">
                          <button type="button" onClick={() => { setMenu(null); setForm({ ...row }); }}>Edit</button>
                          <button type="button" onClick={() => remove(row)}>Delete</button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {visible.length === 0 && (
                <tr><td colSpan={columns.length + 1}>{search ? "Nothing matches your search." : "Nothing added yet."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {form && (
        <div className="cf-overlay" onClick={() => setForm(null)}>
          <div className="cf-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="cf-head">
              <h2>{form.id ? "Edit" : "Add"} {noun}</h2>
              <button type="button" className="cf-icon" aria-label="Close" onClick={() => setForm(null)}><X size={18} /></button>
            </div>
            <form onSubmit={save}>
              {columns.map((c, i) => (
                <label key={c.key}>
                  {c.label}
                  {c.options ? (
                    <select className="cf-input" value={form[c.key] || c.options[0]}
                      onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}>
                      {c.options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input className="cf-input" value={form[c.key] || ""} required={i === 0} autoFocus={i === 0}
                      onChange={(e) => setForm({ ...form, [c.key]: e.target.value })} />
                  )}
                </label>
              ))}
              <button type="submit" className="cf-btn cf-primary">Save</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
