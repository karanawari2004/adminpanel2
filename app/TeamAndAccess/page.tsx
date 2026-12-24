"use client";

import { useEffect, useState } from "react";
import { Inter } from "next/font/google";
import "./TeamAndAccess.css";

const inter = Inter({ subsets: ["latin"] });

/* Set to true only if your app layout does NOT already have a sidebar */
const SHOW_SIDEBAR = false;

const ROLES = ["Admin", "Manager", "Operator", "Cashier", "Employee"] as const;
const CLUBS = ["Thalassa", "All Clubs"];
const MODULES = ["Events", "Devices", "Configurations", "Ticket-History", "Reports"];
const COLS = ["View", "Create", "Edit", "Delete", "Manage", "Approve", "Export"];
const STORAGE_KEY = "rz-team-v2";

type Role = (typeof ROLES)[number];
type Tab = "users" | "perms" | "inv";
type Perms = Record<Role, boolean[][]>;
type User = {
  name: string; email: string; role: Role; club: string;
  status: "Active" | "Inactive"; joined: string; color: string;
};
type Invite = {
  name: string; email: string; role: Role; club: string;
  status: "Pending" | "Expired"; sent: string; color: string;
};
type Form = {
  editing: string | null; name: string; email: string;
  role: Role; club: string; error: string;
};

const rows = (list: string[]) => list.map((r) => r.split("").map((x) => x === "1"));

const START: Perms = {
  Admin: rows(["1111111", "1111111", "1111111", "1111111", "1111111"]),
  Manager: rows(["1111111", "1110000", "1010100", "1000001", "1000001"]),
  Operator: rows(["1010000", "1010000", "0000000", "1000000", "0000000"]),
  Cashier: rows(["1000000", "0000000", "0000000", "1000001", "0000000"]),
  Employee: rows(["1000000", "0000000", "0000000", "0000000", "0000000"]),
};

const START_USERS: User[] = [
  { name: "Karan Awari", email: "karan.awari@gmail.com", role: "Admin", club: "All Clubs", status: "Active", joined: "15 Nov 2026", color: "#6d28d9" },
  { name: "Anya Rao", email: "anya.rao@rizztix.com", role: "Manager", club: "Thalassa", status: "Active", joined: "10 Nov 2026", color: "#1565c0" },
  { name: "Ishan Joshi", email: "ishan.joshi@rizztix.com", role: "Operator", club: "Thalassa", status: "Active", joined: "08 Nov 2026", color: "#15803d" },
  { name: "Ira Shah", email: "ira.shah@rizztix.com", role: "Cashier", club: "Thalassa", status: "Active", joined: "05 Nov 2026", color: "#b45309" },
  { name: "Ravi Das", email: "ravi.das@rizztix.com", role: "Employee", club: "Thalassa", status: "Inactive", joined: "01 Nov 2026", color: "#5b6178" },
];

const START_INVITES: Invite[] = [
  { name: "Sneha Patil", email: "sneha.patil@rizztix.com", role: "Employee", club: "Thalassa", status: "Pending", sent: "2 days ago", color: "#4c1dd1" },
  { name: "Mayur Vichare", email: "mayur.vichare@rizztix.com", role: "Employee", club: "Thalassa", status: "Pending", sent: "3 days ago", color: "#1565c0" },
  { name: "Devansh Shinde", email: "devansh.shinde@rizztix.com", role: "Employee", club: "Thalassa", status: "Expired", sent: "5 days ago", color: "#15803d" },
];

const NAV = [
  ["WORKSPACE", ["All Events", "Create Event", "Devices", "Venue & Table Booking", "Configurations"]],
  ["OPERATIONS", ["Activity Logs", "Ticket History", "Transaction History", "Reports", "Event End Report"]],
  ["MANAGEMENT", ["Library", "Team & Access", "Clubs", "Change Password", "Confirm Paid Booking", "Logout"]],
] as const;

const initials = (name: string) =>
  name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function Avatar({ name, color }: { name: string; color: string }) {
  return <span className="ta-avatar" style={{ background: color }}>{initials(name)}</span>;
}

export default function TeamAndAccessPage() {
  const [tab, setTab] = useState<Tab>("users");
  const [q, setQ] = useState("");
  const [fRole, setFRole] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [role, setRole] = useState<Role>("Manager");
  const [toast, setToast] = useState("");
  const [undo, setUndo] = useState<{ users: User[]; invites: Invite[] } | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState<Perms>(START);
  const [draft, setDraft] = useState<Perms>(START);
  const [users, setUsers] = useState<User[]>(START_USERS);
  const [invites, setInvites] = useState<Invite[]>(START_INVITES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        setUsers(data.users);
        setInvites(data.invites);
        setSaved(data.saved);
        setDraft(data.saved);
      }
    } catch {
      /* unreadable storage: keep the defaults */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ users, invites, saved }));
    } catch {
      setToast("Could not save in this browser.");
    }
  }, [loaded, users, invites, saved]);

  /* Show a message and remember the previous lists for Undo */
  const act = (message: string) => {
    setUndo({ users, invites });
    setToast(message);
  };

  const query = q.trim().toLowerCase();
  const list = users.filter(
    (u) =>
      (!fRole || u.role === fRole) &&
      (!fStatus || u.status === fStatus) &&
      (!query || `${u.name} ${u.email}`.toLowerCase().includes(query))
  );

  const locked = role === "Admin";
  const changes = ROLES.reduce(
    (total, r) =>
      total + draft[r].reduce((n, row, a) => n + row.filter((v, b) => v !== saved[r][a][b]).length, 0),
    0
  );
  const clean = changes === 0;

  const flip = (a: number, b: number) =>
    setDraft((d) => ({
      ...d,
      [role]: d[role].map((row, i) => row.map((v, j) => (i === a && j === b ? !v : v))),
    }));

  const toggleUser = (user: User) => {
    const status = user.status === "Active" ? "Inactive" : "Active";
    act(`${user.name} is now ${status.toLowerCase()}.`);
    setUsers(users.map((u) => (u.email === user.email ? { ...u, status } : u)));
  };

  const resend = (invite: Invite) => {
    act(`Invitation sent to ${invite.name}.`);
    setInvites(invites.map((i) => (i.email === invite.email ? { ...i, status: "Pending", sent: "Just now" } : i)));
  };

  const cancelInvite = (invite: Invite) => {
    act(`Invitation for ${invite.name} cancelled.`);
    setInvites(invites.filter((i) => i.email !== invite.email));
  };

  const field = (key: "name" | "email" | "role" | "club", value: string) =>
    setForm((f) => (f ? { ...f, [key]: value, error: "" } : f));

  const submit = () => {
    if (!form) return;
    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
      return setForm({ ...form, error: "Enter a name and a valid email." });
    }
    if ([...users, ...invites].some((x) => x.email === email && x.email !== form.editing)) {
      return setForm({ ...form, error: "This email is already in use." });
    }
    const { role: newRole, club, editing } = form;
    if (editing) {
      act(`${name} updated.`);
      setUsers(users.map((u) => (u.email === editing ? { ...u, name, email, role: newRole, club } : u)));
    } else {
      act(`Invitation sent to ${name}.`);
      setInvites([{ name, email, role: newRole, club, status: "Pending", sent: "Just now", color: "#4c1dd1" }, ...invites]);
      setTab("inv");
    }
    setForm(null);
  };

  const tabs: [Tab, string, number][] = [
    ["users", "Users", users.length],
    ["perms", "Permissions", ROLES.length],
    ["inv", "Pending Invitations", invites.length],
  ];

  return (
    <div className={`ta-page ${inter.className}`}>
      {SHOW_SIDEBAR && (
        <nav className="ta-nav" aria-label="Main">
          <div className="ta-logo">RIZZTIX</div>
          {NAV.map(([title, items]) => (
            <div className="ta-nav-group" key={title}>
              <div className="ta-nav-title">{title}</div>
              {items.map((label) => (
                <div key={label} className={`ta-nav-item ${label === "Team & Access" ? "active" : ""}`}>{label}</div>
              ))}
            </div>
          ))}
        </nav>
      )}

      <main className="ta-main">
        <header className="ta-header">
          <div>
            <h1>Team &amp; Access</h1>
            <p>Manage your team members and their permissions</p>
          </div>
          <button
            type="button"
            className="ta-btn-primary ta-invite"
            onClick={() => setForm({ editing: null, name: "", email: "", role: "Employee", club: "Thalassa", error: "" })}
          >
            + Invite User
          </button>
        </header>

        <div className="ta-tabs">
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              className="ta-tab"
              aria-pressed={tab === key}
              onClick={() => { setTab(key); setToast(""); }}
            >
              {label}
              <span className="ta-count">{count}</span>
            </button>
          ))}
        </div>

        {toast && (
          <div className="ta-toast" role="status">
            <span>{toast}</span>
            {undo && (
              <button
                type="button"
                onClick={() => {
                  setUsers(undo.users);
                  setInvites(undo.invites);
                  setUndo(null);
                  setToast("Change undone.");
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}

        {tab === "users" && (
          <section className="ta-card">
            <div className="ta-filters">
              <input className="ta-search" aria-label="Search by name or email" placeholder="Search by name or email..." value={q} onChange={(e) => setQ(e.target.value)} />
              <select aria-label="Role" value={fRole} onChange={(e) => setFRole(e.target.value)}>
                <option value="">All Roles</option>
                {ROLES.map((r) => <option key={r}>{r}</option>)}
              </select>
              <select aria-label="Status" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
                <option value="">All Status</option>
                <option>Active</option>
                <option>Inactive</option>
              </select>
              {(q || fRole || fStatus) && (
                <button type="button" className="ta-clear" onClick={() => { setQ(""); setFRole(""); setFStatus(""); }}>
                  Clear filters
                </button>
              )}
            </div>

            <div className="ta-result">Showing {list.length} of {users.length} members</div>

            <div className="ta-scroll">
              <div className="ta-users">
                <div className="ta-user-row ta-head">
                  <div>Member</div><div>Role</div><div>Club</div><div>Status</div><div>Joined On</div><div>Actions</div>
                </div>
                {list.map((u) => (
                  <div className="ta-user-row" key={u.email}>
                    <div className="ta-member">
                      <Avatar name={u.name} color={u.color} />
                      <div>
                        <strong>{u.name}</strong>
                        <small>{u.email}</small>
                      </div>
                    </div>
                    <div><span className={`ta-chip ${u.role.toLowerCase()}`}>{u.role}</span></div>
                    <div>{u.club}</div>
                    <div><span className={`ta-chip ${u.status.toLowerCase()}`}>{u.status}</span></div>
                    <div>{u.joined}</div>
                    <div className="ta-actions">
                      <button type="button" className="ta-btn ta-edit" onClick={() => setForm({ editing: u.email, name: u.name, email: u.email, role: u.role, club: u.club, error: "" })}>
                        Edit
                      </button>
                      {u.role !== "Admin" && (
                        <button type="button" className="ta-btn" onClick={() => toggleUser(u)}>
                          {u.status === "Active" ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {list.length === 0 && <div className="ta-empty">No members match. Clear the filters to see everyone.</div>}
              </div>
            </div>
          </section>
        )}

        {tab === "perms" && (
          <section className="ta-card">
            <div>
              <h2>Permission Management</h2>
              <p className="ta-sub">Choose a role, then tick what it can do.</p>
            </div>

            <div className="ta-roles">
              {ROLES.map((r) => (
                <button key={r} type="button" className="ta-role-btn" aria-pressed={role === r} onClick={() => setRole(r)}>
                  {r}
                </button>
              ))}
            </div>

            <div className="ta-note">
              {locked
                ? "Admin has full access and cannot be changed."
                : `Editing ${role} · ${users.filter((u) => u.role === role).length} member(s) affected`}
            </div>

            <div className="ta-scroll">
              <div className="ta-matrix">
                <div className="ta-perm-row ta-head">
                  <div>Module</div>
                  {COLS.map((c) => <div key={c}>{c}</div>)}
                </div>
                {MODULES.map((name, a) => (
                  <div className="ta-perm-row" key={name}>
                    <div>{name}</div>
                    {COLS.map((col, b) => (
                      <label key={col}>
                        <input type="checkbox" aria-label={`${name}: ${col}`} checked={draft[role][a][b]} disabled={locked} onChange={() => flip(a, b)} />
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="ta-save-bar">
              <span>{clean ? "No unsaved changes" : `${changes} unsaved change(s)`}</span>
              <button type="button" className="ta-btn ta-discard" disabled={clean} onClick={() => setDraft(saved)}>
                Discard changes
              </button>
              <button
                type="button"
                className="ta-btn-primary"
                disabled={clean}
                onClick={() => { setSaved(draft); setUndo(null); setToast("Permissions saved."); }}
              >
                Save Changes
              </button>
            </div>
          </section>
        )}

        {tab === "inv" && (
          <section className="ta-card ta-invites">
            <h2>Invitation Status</h2>
            {invites.map((i) => (
              <div className="ta-invite-row" key={i.email}>
                <Avatar name={i.name} color={i.color} />
                <div className="ta-invite-who">
                  <strong>{i.name}</strong>
                  <small>{i.email}</small>
                </div>
                <span className={`ta-chip ${i.status.toLowerCase()}`}>{i.status}</span>
                <span className="ta-sent">{i.sent}</span>
                <button type="button" className="ta-btn ta-resend" onClick={() => resend(i)}>
                  {i.status === "Expired" ? "Send again" : "Resend"}
                </button>
                <button type="button" className="ta-btn ta-cancel" onClick={() => cancelInvite(i)}>Cancel</button>
              </div>
            ))}
            {invites.length === 0 && <div className="ta-empty">No pending invitations. Use Invite User to add someone.</div>}
          </section>
        )}

        {form && (
          <div className="ta-overlay">
            <div className="ta-drawer" role="dialog" aria-label={form.editing ? "Edit member" : "Invite User"}>
              <h2>{form.editing ? "Edit member" : "Invite User"}</h2>
              <label>Name<input value={form.name} onChange={(e) => field("name", e.target.value)} /></label>
              <label>Email<input type="email" value={form.email} onChange={(e) => field("email", e.target.value)} /></label>
              <label>Role
                <select value={form.role} onChange={(e) => field("role", e.target.value)}>
                  {ROLES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </label>
              <label>Club
                <select value={form.club} onChange={(e) => field("club", e.target.value)}>
                  {CLUBS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <div className="ta-error" role="alert">{form.error}</div>
              <div className="ta-drawer-actions">
                <button type="button" className="ta-btn" onClick={() => setForm(null)}>Close</button>
                <button type="button" className="ta-btn-primary" onClick={submit}>
                  {form.editing ? "Save member" : "Send invite"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
