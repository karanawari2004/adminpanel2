"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Bell, Layers, MoreHorizontal, Pencil, Plus, Search, Trash2, X } from "lucide-react";

import "./Device.css";

type Tab = "devices" | "assignments";
type Row = Record<string, string> & { id: string };
type Column = { key: string; label: string; options?: string[] };

/* ---------- static data (replace with your API later) ---------- */

const START_DEVICES: Row[] = [
  { id: "1", device: "Gate 01", product: "RIZZSCAN", platform: "Android", location: "Main gate", status: "Online", deviceId: "G01" },
  { id: "2", device: "Counter 02", product: "RIZZGROUND", platform: "iOS", location: "Box office", status: "Online", deviceId: "C02" },
  { id: "3", device: "Bar 01", product: "AtomX", platform: "Terminal", location: "Bar", status: "Online", deviceId: "B01" },
  { id: "4", device: "Spare 01", product: "Other", platform: "Android", location: "Storage", status: "Offline", deviceId: "S01" },
];

const START_ASSIGNMENTS: Row[] = [
  { id: "1", device: "Gate 01", club: "Thalaasa", event: "Goa Sunsplash", gate: "Main" },
];

/* ---------- table columns and form fields ---------- */

const DEVICE_COLUMNS: Column[] = [
  { key: "device", label: "Device" },
  { key: "product", label: "Product", options: ["RIZZSCAN", "RIZZGROUND", "AtomX", "Other"] },
  { key: "platform", label: "Platform" },
  { key: "location", label: "Location" },
  { key: "status", label: "Status" },
  { key: "deviceId", label: "Device ID" },
];

/* asked in the Add Device popup only, saved as an assignment */
const EXTRA_FIELDS: Column[] = [
  { key: "club", label: "Club" },
  { key: "event", label: "Event" },
];

const ASSIGNMENT_COLUMNS: Column[] = [
  { key: "device", label: "Device" },
  { key: "club", label: "Club" },
  { key: "event", label: "Event" },
  { key: "gate", label: "Gate" },
];

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export default function DevicesPage() {
  const [tab, setTab] = useState<Tab>("devices");
  const [devices, setDevices] = useState<Row[]>(START_DEVICES);
  const [assignments, setAssignments] = useState<Row[]>(START_ASSIGNMENTS);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");

  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const isDevices = tab === "devices";
  const title = isDevices ? "Devices" : "Assignments";
  const columns = isDevices ? DEVICE_COLUMNS : ASSIGNMENT_COLUMNS;
  const rows = isDevices ? devices : assignments;
  const setRows = isDevices ? setDevices : setAssignments;

  const needle = filter.trim().toLowerCase();
  const visible = rows.filter((row) =>
    columns.some((c) => (row[c.key] || "").toLowerCase().includes(needle))
  );

  const editing = Boolean(form?.id);
  const fields = isDevices && !editing ? [...DEVICE_COLUMNS, ...EXTRA_FIELDS] : columns;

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

  const changeTab = (next: Tab) => {
    setTab(next);
    setSearch("");
    setFilter("");
    setMenu(null);
  };

  const openAdd = () => setForm(isDevices ? { product: "RIZZSCAN" } : {});

  const applyFilters = (e: FormEvent) => {
    e.preventDefault();
    setFilter(search);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;

    const row: Row = { id: form.id || newId() };
    columns.forEach((c) => (row[c.key] = (form[c.key] || "").trim()));

    setRows((list) =>
      form.id ? list.map((r) => (r.id === form.id ? row : r)) : [...list, row]
    );

    if (isDevices && !form.id && (form.club || form.event)) {
      setAssignments((list) => [
        ...list,
        { id: newId(), device: row.device, club: form.club || "", event: form.event || "", gate: "" },
      ]);
    }

    /* show the saved row even if a filter was on */
    setSearch("");
    setFilter("");
    setForm(null);
  };

  const remove = (row: Row) => {
    setMenu(null);
    if (window.confirm(`Delete "${row.device}"?`)) {
      setRows((list) => list.filter((r) => r.id !== row.id));
    }
  };

  return (
    <div className="dv-page">
      {/* top bar */}
      <header className="dv-topbar">
        <span className="dv-crumbs">Dashboard / Devices</span>

        <Link href="/Events" className="dv-btn dv-btn-primary dv-tools">
          <Layers size={16} />
          Event tools
        </Link>

        <label className="dv-global-search">
          <Search size={16} />
          <input type="search" placeholder="Search anything" aria-label="Search anything" />
        </label>

        <button type="button" className="dv-bell" aria-label="Notifications">
          <Bell size={18} />
        </button>
      </header>

      {/* tabs */}
      <div className="dv-tabs" role="tablist">
        {(["devices", "assignments"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`dv-tab${tab === t ? " is-active" : ""}`}
            onClick={() => changeTab(t)}
          >
            {t === "devices" ? "Devices" : "Assignments"}
          </button>
        ))}
      </div>

      <div className="dv-head">
        <h1>{title}</h1>

        <button type="button" className="dv-btn dv-btn-primary" onClick={openAdd}>
          <Plus size={15} />
          Add Device
        </button>
      </div>

      <section className="dv-card">
        <form className="dv-filters" onSubmit={applyFilters}>
          <input
            className="dv-input"
            placeholder="Search or filter by status"
            aria-label="Search or filter by status"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFilter("");
            }}
          />
          <button type="submit" className="dv-btn">
            Apply filters
          </button>
        </form>

        <div className="dv-table-wrap">
          <table className="dv-table">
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
                    <td key={c.key} data-label={c.label}>
                      {row[c.key] || "—"}
                    </td>
                  ))}

                  <td className="dv-actions">
                    <button
                      type="button"
                      className="dv-dots"
                      aria-label={`Actions for ${row.device}`}
                      aria-expanded={menu === row.id}
                      onClick={() => setMenu(menu === row.id ? null : row.id)}
                    >
                      <MoreHorizontal size={18} />
                    </button>

                    {menu === row.id && (
                      <>
                        <div className="dv-menu-back" onClick={() => setMenu(null)} />
                        <div className="dv-menu">
                          <button
                            type="button"
                            onClick={() => {
                              setMenu(null);
                              setForm({ ...row });
                            }}
                          >
                            <Pencil size={14} />
                            Edit
                          </button>
                          <button type="button" className="is-danger" onClick={() => remove(row)}>
                            <Trash2 size={14} />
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
                  <td className="dv-empty" colSpan={columns.length + 1}>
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
        <div className="dv-overlay" onClick={() => setForm(null)}>
          <div
            className="dv-modal"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dv-modal-head">
              <h2>{title}</h2>
              <button type="button" className="dv-close" aria-label="Close" onClick={() => setForm(null)}>
                <X size={18} />
              </button>
            </div>

            <form className="dv-form" onSubmit={save}>
              {fields.map((f, i) => (
                <label key={f.key}>
                  <span>{f.label}</span>

                  {f.options ? (
                    <select
                      className="dv-input"
                      value={form[f.key] || f.options[0]}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    >
                      {f.options.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="dv-input"
                      value={form[f.key] || ""}
                      required={f.key === "device"}
                      autoFocus={i === 0}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                  )}
                </label>
              ))}

              <button type="submit" className="dv-btn dv-btn-primary dv-save">
                Save
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
