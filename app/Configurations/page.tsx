"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bell, MoreHorizontal, Plus, Search, X } from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./Configurations.css";

type Row = Record<string, string> & { id: string };
type Column = { key: string; label: string; options?: string[] };

type Tab = { noun?: string; columns: Column[]; data: Row[] };

type Json = Record<string, unknown>;

const cols = (...labels: string[]): Column[] =>
  labels.map((label) => ({ key: label.toLowerCase(), label }));

/* ---------- API ---------- */
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const PAGE_SIZE = 20;

async function apiGet(path: string): Promise<unknown> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem("accessToken") || ""}` },
  });
  const json = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) throw new Error("Session expired. Please log in again.");
    throw new Error(json?.message || `Request failed (${res.status})`);
  }
  return json;
}

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const LIST_KEYS = ["data", "result", "items", "rows", "docs", "clubs", "activities", "activity", "logs"];

function findList(body: unknown, depth = 0): Json[] | null {
  if (Array.isArray(body)) return body.filter(isObject);
  if (!isObject(body) || depth > 2) return null;
  for (const key of LIST_KEYS) {
    const list = findList(body[key], depth + 1);
    if (list) return list;
  }
  return null;
}

/* first non-empty text from paths like "user.name" */
function pick(item: unknown, ...paths: string[]): string {
  for (const path of paths) {
    const value = path.split(".").reduce<unknown>((v, k) => (isObject(v) ? v[k] : undefined), item);
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

const formatDate = (value: string) => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : value;
};

/* CHECK: these field names are guesses until you see a real response */
const toActivity = (item: Json, index: number): Row => ({
  id: pick(item, "_id", "id") || String(index),
  date: formatDate(pick(item, "createdAt", "timestamp", "date")),
  user: pick(item, "user.fullname", "user.name", "userid.fullname", "userid.name", "actor.name", "userName", "user"),
  action: pick(item, "action", "type", "activityType"),
  name: pick(item, "name", "targetName", "title", "meta.name", "details.name"),
});

/* Configurations, Entry and Integrations have no list API yet: sample data */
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
    data: [], // loaded from the API
  },
};

/* activity log of the club picked in the sidebar */
function useActivity(active: boolean) {
  const { user, selectedClub } = useAuth();
  const loggedIn = Boolean(user);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => setPage(1), [selectedClub]);

  useEffect(() => {
    if (!active || !loggedIn) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setRows([]);

    const load = async () => {
      const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });

      if (selectedClub) {
        const clubs = findList(await apiGet("/club/list")) || [];
        const club = clubs.find((c) => clubsMatch(selectedClub, pick(c, "name")));
        if (club) query.set("clubId", pick(club, "_id", "id"));
      }

      const list = findList(await apiGet(`/club/manager/activity?${query}`));
      if (!list) throw new Error("Unexpected API response. Check it in the Network tab.");
      if (!cancelled) setRows(list.map(toActivity));
    };

    load()
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Something went wrong."))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [active, loggedIn, selectedClub, page, reload]);

  return { rows, loading, error, page, setPage, refresh: () => setReload((n) => n + 1) };
}

export default function ConfigurationsPage() {
  const [tab, setTab] = useState("Configurations");
  const [allRows, setAllRows] = useState<Record<string, Row[]>>(() =>
    Object.fromEntries(Object.entries(TABS).map(([name, t]) => [name, t.data]))
  );
  const isActivity = tab === "Activity";
  const activity = useActivity(isActivity);
  const { noun, columns } = TABS[tab];
  const title = isActivity ? "Activity log" : tab;
  const rows = isActivity ? activity.rows : allRows[tab];
  const setRows = (change: (list: Row[]) => Row[]) =>
    setAllRows((all) => ({ ...all, [tab]: change(all[tab]) }));
  const [search, setSearch] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const needle = search.trim().toLowerCase();
  const visible = rows.filter((r) =>
    columns.some((c) => (r[c.key] || "").toLowerCase().includes(needle))
  );

  const emptyText =
    isActivity && activity.loading ? "Loading..."
      : isActivity && activity.error ? activity.error
      : search ? "Nothing matches your search."
      : isActivity ? "No activity found."
      : "Nothing added yet.";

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
        {isActivity && (
          <button type="button" className="cf-btn cf-primary" disabled={activity.loading} onClick={activity.refresh}>
            Refresh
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
                <tr><td colSpan={columns.length + (noun ? 1 : 0)}>{emptyText}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {isActivity && (
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12, marginTop: 12 }}>
            <button type="button" className="cf-btn" disabled={activity.loading || activity.page === 1}
              onClick={() => activity.setPage((p) => p - 1)}>
              Previous
            </button>
            <span>Page {activity.page}</span>
            <button type="button" className="cf-btn" disabled={activity.loading || activity.rows.length < PAGE_SIZE}
              onClick={() => activity.setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        )}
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
