"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Bell,
  Layers,
  MonitorSmartphone,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";

import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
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
  { key: "status", label: "Status", options: ["Online", "Offline"] },
  { key: "deviceId", label: "Device ID" },
];

/* asked in the Add Device popup only, saved as an assignment */
const EXTRA_FIELDS: Column[] = [{ key: "club", label: "Club" }];

const ASSIGNMENT_COLUMNS: Column[] = [
  { key: "device", label: "Device" },
  { key: "club", label: "Club" },
  { key: "event", label: "Event" },
  { key: "gate", label: "Gate" },
];

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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

  return { names, restricted, locked, activeClub, isOwn, isShown };
}

export default function DevicesPage() {
  const { can } = useAuth();
  const { names: clubNames, restricted, locked, activeClub, isOwn, isShown } = useClubAccess();
  const [tab, setTab] = useState<Tab>("devices");
  const [devices, setDevices] = useState<Row[]>(START_DEVICES);
  const [assignments, setAssignments] = useState<Row[]>(START_ASSIGNMENTS);

  const [search, setSearch] = useState("");

  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const isDevices = tab === "devices";
  const title = isDevices ? "Devices" : "Assignments";
  const noun = isDevices ? "Device" : "Assignment";
  const columns = isDevices ? DEVICE_COLUMNS : ASSIGNMENT_COLUMNS;
  const scopedAssignments = assignments.filter((a) => isShown(a.club));

  /* a device belongs to a club through its assignment */
  const scopedDevices =
    restricted || activeClub
      ? devices.filter((d) => scopedAssignments.some((a) => a.device === d.device))
      : devices;

  const rows = isDevices ? scopedDevices : scopedAssignments;
  const setRows = isDevices ? setDevices : setAssignments;

  const needle = search.trim().toLowerCase();
  const visible = rows.filter((row) =>
    columns.some((c) => (row[c.key] || "").toLowerCase().includes(needle))
  );

  const onlineCount = scopedDevices.filter((d) => d.status === "Online").length;
  const offlineCount = scopedDevices.filter((d) => d.status === "Offline").length;

  /* a club user cannot change a device that another club also uses */
  const isSharedDevice = (name: string) =>
    assignments.some((a) => a.device === name && !isOwn(a.club));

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
    setMenu(null);
  };

  const openAdd = () =>
    setForm(
      isDevices
        ? { product: "RIZZSCAN", status: "Online", club: activeClub }
        : { club: activeClub }
    );

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;

    const row: Row = { id: form.id || newId() };
    columns.forEach(
      (c) => (row[c.key] = (form[c.key] || c.options?.[0] || "").trim())
    );

    const oldName = devices.find((d) => d.id === form.id)?.device;

    if (isDevices) {
      /* clubs are linked by device name, so names must be unique */
      const taken = devices.some(
        (d) => d.id !== form.id && d.device.toLowerCase() === row.device.toLowerCase()
      );
      if (taken) {
        window.alert("A device with this name already exists.");
        return;
      }
      if (oldName && isSharedDevice(oldName)) {
        window.alert("Another club also uses this device. Ask an admin to change it.");
        return;
      }
    } else if (row.club && !isOwn(row.club)) {
      return;
    }

    setRows((list) =>
      form.id ? list.map((r) => (r.id === form.id ? row : r)) : [...list, row]
    );

    /* renamed device: keep its club assignments */
    if (isDevices && oldName && oldName !== row.device) {
      setAssignments((list) =>
        list.map((a) => (a.device === oldName ? { ...a, device: row.device } : a))
      );
    }

    if (isDevices && !form.id && form.club) {
      setAssignments((list) => [
        ...list,
        { id: newId(), device: row.device, club: form.club, event: "", gate: "" },
      ]);
    }

    /* show the saved row even if a search was on */
    setSearch("");
    setForm(null);
  };

  const remove = (row: Row) => {
    setMenu(null);
    if (isDevices && isSharedDevice(row.device)) {
      window.alert("Another club also uses this device. Ask an admin to delete it.");
      return;
    }
    if (window.confirm(`Delete "${row.device}"?`)) {
      setRows((list) => list.filter((r) => r.id !== row.id));
      if (isDevices) {
        setAssignments((list) => list.filter((a) => a.device !== row.device));
      }
    }
  };

  return (
    <div className="dv-page">
      {/* top bar */}
      <header className="dv-topbar">
        <span className="dv-crumbs">Dashboard / Devices</span>

        {/* <Link href="/Events" className="dv-btn dv-btn-primary dv-tools">
          <Layers size={16} />
          Event tools
        </Link> */}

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
        <div>
          <h1>{title}</h1>
          <p className="dv-summary">
            {isDevices
              ? `${onlineCount} online · ${offlineCount} offline`
              : `${scopedAssignments.length} total`}
          </p>
        </div>

        {can("devices", "create") && (
          <button type="button" className="dv-btn dv-btn-primary" onClick={openAdd}>
            <Plus size={16} />
            {isDevices ? "Add Device" : "Add Assignment"}
          </button>
        )}
      </div>

      <section className="dv-card">
        <div className="dv-filters">
          <input
            type="search"
            className="dv-input"
            placeholder="Search"
            aria-label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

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
                      {c.key === "device" ? (
                        <span className="dv-name">
                          <span className="dv-icon">
                            {isDevices ? (
                              <Smartphone size={19} />
                            ) : (
                              <MonitorSmartphone size={19} />
                            )}
                          </span>
                          {row.device || "—"}
                        </span>
                      ) : c.key === "status" && row.status ? (
                        <span
                          className={`dv-status${row.status === "Online" ? " is-online" : ""}`}
                        >
                          {row.status}
                        </span>
                      ) : (
                        row[c.key] || "—"
                      )}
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
                    No {title.toLowerCase()} match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="dv-footer">
          Showing {visible.length} of {rows.length} {title.toLowerCase()}
        </div>
      </section>

      {/* add / edit popup */}
      {form && (
        <div className="dv-overlay" onClick={() => setForm(null)}>
          <div
            className="dv-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${editing ? "Edit" : "Add"} ${noun}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dv-modal-head">
              <h2>{editing ? "Edit" : "Add"} {noun}</h2>
              <button type="button" className="dv-close" aria-label="Close" onClick={() => setForm(null)}>
                <X size={18} />
              </button>
            </div>

            <form className="dv-form" onSubmit={save}>
              {fields.map((f, i) => (
                <label key={f.key}>
                  <span>{f.label}</span>

                  {f.key === "club" ? (
                    <select
                      className="dv-input"
                      value={locked ? clubNames[0] : form.club || ""}
                      required={restricted}
                      disabled={locked}
                      onChange={(e) => setForm({ ...form, club: e.target.value })}
                    >
                      <option value="">{restricted ? "Select club" : "No club"}</option>
                      {clubNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                      {/* keep a saved club that is not in the list (admin only) */}
                      {!restricted && form.club && !clubNames.includes(form.club) && (
                        <option value={form.club}>{form.club}</option>
                      )}
                    </select>
                  ) : f.key === "device" && !isDevices ? (
                    <select
                      className="dv-input"
                      value={form.device || ""}
                      required
                      autoFocus={i === 0}
                      onChange={(e) => setForm({ ...form, device: e.target.value })}
                    >
                      <option value="">Select device</option>
                      {scopedDevices.map((d) => (
                        <option key={d.id} value={d.device}>{d.device}</option>
                      ))}
                      {form.device && !scopedDevices.some((d) => d.device === form.device) && (
                        <option value={form.device}>{form.device}</option>
                      )}
                    </select>
                  ) : f.options ? (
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
