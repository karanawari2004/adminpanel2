"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Bell,
  Layers,
  MonitorSmartphone,
  MoreHorizontal,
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

/* ---------- API ---------- */

const BASE = process.env.NEXT_PUBLIC_API_URL || "https://riztix-backend.onrender.com";

// Change these keys if your login saves the token under a different name.
const getToken = () =>
  localStorage.getItem("accessToken") ||
  localStorage.getItem("token") ||
  sessionStorage.getItem("accessToken") ||
  sessionStorage.getItem("token") ||
  "";

async function api(path: string, body?: object): Promise<any> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `Request failed (${res.status})`);
  }

  return json;
}

const listOf = (json: any): any[] => {
  const d = json?.data ?? json?.result ?? json;
  if (Array.isArray(d)) return d;
  return (
    ["devices", "clubDevices", "clubs", "docs", "data", "results", "list"]
      .map((k) => d?.[k])
      .find(Array.isArray) || []
  );
};

type Club = { id: string; name: string };

const toRow = (d: any, club: Club): Row => ({
  id: `${club.id}-${d.deviceId ?? d._id}`,
  clubId: club.id,
  club: club.name,
  deviceId: String(d.deviceId ?? ""),
  device: d.deviceName || d.name || `Device ${d.deviceId ?? ""}`,
  platform: d.platform || "",
  operatorName: d.operatorName || "",
  appVersion: d.appVersion || "",
  status: (d.active ?? d.isActive ?? d.isactive) === false ? "Inactive" : "Active",
});

/* ---------- table columns and form fields ---------- */

const DEVICE_COLUMNS: Column[] = [
  { key: "device", label: "Device" },
  { key: "club", label: "Club" },
  { key: "platform", label: "Platform" },
  { key: "operatorName", label: "Operator" },
  { key: "appVersion", label: "App version" },
  { key: "status", label: "Status" },
  { key: "deviceId", label: "Device ID" },
];

const FORM_FIELDS: Column[] = [
  { key: "device", label: "Device name" },
  { key: "deviceId", label: "Device ID (number)" },
  { key: "operatorName", label: "Operator name" },
  { key: "platform", label: "Platform", options: ["android", "ios"] },
  { key: "appVersion", label: "App version" },
  { key: "club", label: "Club" },
];

const ASSIGNMENT_COLUMNS: Column[] = [
  { key: "device", label: "Device" },
  { key: "club", label: "Club" },
  { key: "event", label: "Event" },
  { key: "gate", label: "Gate" },
];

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
  const [clubs, setClubs] = useState<Club[]>([]);
  const [devices, setDevices] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);

  const [search, setSearch] = useState("");

  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const isDevices = tab === "devices";
  const title = isDevices ? "Devices" : "Assignments";
  const columns = isDevices ? DEVICE_COLUMNS : ASSIGNMENT_COLUMNS;

  const ownClubs = clubs.filter((c) => isOwn(c.name));
  const shownClubs = ownClubs.filter((c) => isShown(c.name));
  /* text key so the effects run only when the clubs really change */
  const shownKey = JSON.stringify(shownClubs);
  const accessKey = `${restricted}|${clubNames.join("|")}`;

  useEffect(() => {
    let live = true;
    api("/club/list")
      .then((json) => {
        if (!live) return;
        const list = listOf(json).map((c) => ({ id: String(c._id || c.id), name: String(c.name) }));
        setClubs(list);
        if (!list.length) setLoading(false);
      })
      .catch((e) => {
        if (!live) return;
        setError(`Clubs not loaded: ${e.message}`);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [accessKey]);

  useEffect(() => {
    if (!clubs.length) return;

    let live = true;
    const targets: Club[] = JSON.parse(shownKey);
    setLoading(true);
    setError("");

    Promise.allSettled(
      targets.map(async (club) => {
        const query = `clubId=${encodeURIComponent(club.id)}&includeInactive=true`;
        const json = await api(`/scanner-admin/club-devices?${query}`);
        return listOf(json).map((d) => toRow(d, club));
      })
    ).then((results) => {
      if (!live) return;
      setDevices(results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])));
      const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (failed) setError(`Some devices not loaded: ${failed.reason.message}`);
      setLoading(false);
    });

    return () => {
      live = false;
    };
  }, [clubs, shownKey, reload]);

  /* there is no assignment API yet, so this tab stays empty */
  const rows = isDevices ? devices : [];

  const needle = search.trim().toLowerCase();
  const visible = rows.filter((row) =>
    columns.some((c) => (row[c.key] || "").toLowerCase().includes(needle))
  );

  const activeCount = devices.filter((d) => d.status === "Active").length;
  const inactiveCount = devices.length - activeCount;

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

  const openAdd = () => {
    const current = ownClubs.find((c) => Boolean(activeClub) && clubsMatch(c.name, activeClub));
    setForm({ platform: "android", club: current?.id || "" });
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || saving) return;

    const clubId = locked ? shownClubs[0]?.id : form.club;
    if (!clubId) {
      window.alert("Select a club.");
      return;
    }

    setSaving(true);
    try {
      await api("/scanner-admin/club-devices", {
        clubId,
        deviceId: Number(form.deviceId),
        deviceName: (form.device || "").trim(),
        operatorName: (form.operatorName || "").trim(),
        platform: form.platform,
        appVersion: (form.appVersion || "").trim(),
      });
      setSearch("");
      setForm(null);
      setReload((n) => n + 1);
    } catch (err) {
      window.alert((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (row: Row) => {
    setMenu(null);
    if (!window.confirm(`Deactivate "${row.device}"?`)) return;

    try {
      await api("/scanner-admin/club-devices/deactivate", {
        clubId: row.clubId,
        deviceId: Number(row.deviceId),
        reason: "Deactivated from admin panel",
      });
      setReload((n) => n + 1);
    } catch (err) {
      window.alert((err as Error).message);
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
              ? `${activeCount} active · ${inactiveCount} inactive`
              : "Not available yet"}
          </p>
        </div>

        {isDevices && can("devices", "create") && (
          <button type="button" className="dv-btn dv-btn-primary" onClick={openAdd}>
            <Plus size={16} />
            Add Device
          </button>
        )}
      </div>

      {error && isDevices && <p className="dv-summary" role="alert">{error}</p>}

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
                          className={`dv-status${row.status === "Active" ? " is-online" : ""}`}
                        >
                          {row.status}
                        </span>
                      ) : (
                        row[c.key] || "—"
                      )}
                    </td>
                  ))}

                  <td className="dv-actions">
                    {row.status === "Active" && can("devices", "delete") && (
                      <button
                        type="button"
                        className="dv-dots"
                        aria-label={`Actions for ${row.device}`}
                        aria-expanded={menu === row.id}
                        onClick={() => setMenu(menu === row.id ? null : row.id)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    )}

                    {menu === row.id && (
                      <>
                        <div className="dv-menu-back" onClick={() => setMenu(null)} />
                        <div className="dv-menu">
                          <button type="button" className="is-danger" onClick={() => deactivate(row)}>
                            <Trash2 size={14} />
                            Deactivate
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
                    {!isDevices
                      ? "Assignments will show here when the API is ready."
                      : loading
                      ? "Loading devices..."
                      : needle
                      ? "No devices match your search."
                      : "No devices found."}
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
            aria-label="Add Device"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dv-modal-head">
              <h2>Add Device</h2>
              <button type="button" className="dv-close" aria-label="Close" onClick={() => setForm(null)}>
                <X size={18} />
              </button>
            </div>

            <form className="dv-form" onSubmit={save}>
              {FORM_FIELDS.map((f, i) => (
                <label key={f.key}>
                  <span>{f.label}</span>

                  {f.key === "club" ? (
                    <select
                      className="dv-input"
                      value={locked ? shownClubs[0]?.id || "" : form.club || ""}
                      required
                      disabled={locked}
                      onChange={(e) => setForm({ ...form, club: e.target.value })}
                    >
                      <option value="">Select club</option>
                      {ownClubs.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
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
                      type={f.key === "deviceId" ? "number" : "text"}
                      min={f.key === "deviceId" ? 1 : undefined}
                      value={form[f.key] || ""}
                      required={f.key !== "appVersion"}
                      autoFocus={i === 0}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    />
                  )}
                </label>
              ))}

              <button type="submit" className="dv-btn dv-btn-primary dv-save" disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
