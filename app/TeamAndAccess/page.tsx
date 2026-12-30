"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch, useClubs } from "@/lib/clubStore";
import {
  addTeamMember,
  createCustomRole,
  deleteCustomRole,
  deleteTeamMember,
  readFrontendStore,
  saveRolePermissions,
  subscribeAuthStore,
  toPublicUser,
  updateTeamMember,
} from "@/lib/authStore";
import {
  ACTION_LABELS,
  ACTIONS,
  Action,
  emptyActionMap,
  fullActionMap,
  getPermittedModules,
  MODULE_LABEL_MAP,
  ModuleKey,
  MODULES,
  PermissionMatrix,
  PublicUser,
  ROLE_COLORS,
  RoleRecord,
} from "@/lib/rbac";
import "./TeamAndAccess.css";

type Tab = "users" | "perms";

type MemberForm = {
  editingId: string | null;
  name: string;
  email: string;
  password: string;
  roleId: string;
  club: string;
  status: "Active" | "Inactive";
  error: string;
};

type RoleForm = {
  name: string;
  description: string;
  color: string;
  error: string;
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span className="ta-avatar" style={{ background: color }}>
      {initials(name)}
    </span>
  );
}

function roleChipClass(roleId: string): string {
  if (roleId === "super_admin") return "super_admin";
  if (roleId === "admin") return "admin";
  if (roleId === "manager") return "manager";
  if (roleId === "operator") return "operator";
  if (roleId === "cashier") return "cashier";
  if (roleId === "employee") return "employee";
  if (roleId === "staff") return "staff";
  return "custom";
}

function cloneMatrix(m: PermissionMatrix): PermissionMatrix {
  return JSON.parse(JSON.stringify(m)) as PermissionMatrix;
}

function countMatrixDiff(a: PermissionMatrix, b: PermissionMatrix): number {
  let diff = 0;
  for (const mod of MODULES) {
    for (const act of ACTIONS) {
      if (Boolean(a[mod.key]?.[act]) !== Boolean(b[mod.key]?.[act])) {
        diff += 1;
      }
    }
  }
  return diff;
}

export default function TeamAndAccessPage() {
  const {
    user: currentUser,
    can,
    refreshSession,
    isClubRestricted,
    selectedClub,
    canAccessClub,
  } = useAuth();
  const liveClubs = useClubs();
  const clubChoices = isClubRestricted
    ? [currentUser?.club || selectedClub]
    : ["All Clubs", ...liveClubs.map((c) => c.name)];
  const [tab, setTab] = useState<Tab>("users");
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState("manager");
  const [draftPerms, setDraftPerms] = useState<Record<string, PermissionMatrix>>({});

  const [q, setQ] = useState("");
  const [fRole, setFRole] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fModule, setFModule] = useState("");
  const [toast, setToast] = useState("");
  const [memberForm, setMemberForm] = useState<MemberForm | null>(null);
  const [roleForm, setRoleForm] = useState<RoleForm | null>(null);
  const [busy, setBusy] = useState(false);

  const canCreateUser = can("users", "create");
  const canEditUser = can("users", "edit") || can("users", "manage");
  const canDeleteUser = can("users", "delete");
  const canManageRoles = can("users", "manage");

  const loadFromStore = () => {
    const store = readFrontendStore();
    setRoles(store.roles);
    setUsers(store.users.map((u) => toPublicUser(u, store.roles)));
    setDraftPerms(
      Object.fromEntries(
        store.roles.map((r) => [r.id, cloneMatrix(r.permissions)])
      )
    );
    setSelectedRoleId((prev) =>
      store.roles.some((r) => r.id === prev) ? prev : store.roles[0]?.id ?? "super_admin"
    );
  };

  useEffect(() => {
    const timer = window.setTimeout(loadFromStore, 0);
    const unsub = subscribeAuthStore(loadFromStore);
    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  const selectedRole =
    roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;
  const activeMatrix = selectedRole
    ? draftPerms[selectedRole.id] ?? selectedRole.permissions
    : null;
  const locked = !canManageRoles || Boolean(selectedRole?.isLocked);

  const totalUnsaved = roles.reduce((sum, r) => {
    const draft = draftPerms[r.id];
    return draft ? sum + countMatrixDiff(draft, r.permissions) : sum;
  }, 0);

  const query = q.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (isClubRestricted && !canAccessClub(u.club)) return false;
    if (!isClubRestricted && selectedClub && u.club !== "All Clubs" && !clubsMatch(u.club, selectedClub)) {
      return false;
    }
    if (fRole && u.roleId !== fRole) return false;
    if (fStatus && u.status !== fStatus) return false;
    if (fModule && !u.permissions[fModule as ModuleKey]?.view) return false;
    if (query && !`${u.name} ${u.email} ${u.roleName}`.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });

  const flipCell = (mod: ModuleKey, act: Action) => {
    if (!selectedRole || locked || !activeMatrix) return;
    setDraftPerms((prev) => {
      const current = cloneMatrix(prev[selectedRole.id] ?? selectedRole.permissions);
      current[mod][act] = !current[mod][act];
      // Ticking any action automatically enables View for usability
      if (act !== "view" && current[mod][act]) {
        current[mod].view = true;
      }
      // Unticking View clears the remaining actions on that module
      if (act === "view" && !current[mod].view) {
        current[mod] = emptyActionMap();
      }
      return { ...prev, [selectedRole.id]: current };
    });
  };

  const toggleModuleAll = (mod: ModuleKey) => {
    if (!selectedRole || locked || !activeMatrix) return;
    const allChecked = ACTIONS.every((a) => activeMatrix[mod]?.[a]);
    setDraftPerms((prev) => {
      const current = cloneMatrix(prev[selectedRole.id] ?? selectedRole.permissions);
      current[mod] = allChecked ? emptyActionMap() : fullActionMap();
      return { ...prev, [selectedRole.id]: current };
    });
  };

  const setRoleAll = (grant: boolean) => {
    if (!selectedRole || locked) return;
    setDraftPerms((prev) => {
      const next = {} as PermissionMatrix;
      for (const m of MODULES) {
        next[m.key] = grant ? fullActionMap() : emptyActionMap();
      }
      return { ...prev, [selectedRole.id]: next };
    });
  };

  const saveAllPermissions = () => {
    if (!canManageRoles) return;
    let savedCount = 0;
    for (const r of roles) {
      if (r.isLocked) continue;
      const draft = draftPerms[r.id];
      if (!draft || countMatrixDiff(draft, r.permissions) === 0) continue;
      const res = saveRolePermissions(r.id, draft);
      if (!res.ok) {
        setToast(res.error);
        return;
      }
      savedCount += 1;
    }
    loadFromStore();
    refreshSession();
    setToast(
      savedCount > 0
        ? `Saved permission changes for ${savedCount} role(s). Applied immediately.`
        : "No changes to save."
    );
  };

  const discardPermissions = () => {
    setDraftPerms(
      Object.fromEntries(roles.map((r) => [r.id, cloneMatrix(r.permissions)]))
    );
    setToast("Unsaved permission changes discarded.");
  };

  const handleToggleUserStatus = async (target: PublicUser) => {
    if (!currentUser || !canEditUser) return;
    const nextStatus = target.status === "Active" ? "Inactive" : "Active";
    const res = await updateTeamMember(currentUser, target.id, {
      status: nextStatus,
    });
    if (!res.ok) {
      setToast(res.error);
      return;
    }
    loadFromStore();
    refreshSession();
    setToast(`${target.name} is now ${nextStatus.toLowerCase()}.`);
  };

  const handleDeleteUser = (target: PublicUser) => {
    if (!currentUser || !canDeleteUser) return;
    if (!window.confirm(`Remove ${target.name} from the team?`)) return;
    const res = deleteTeamMember(currentUser, target.id);
    if (!res.ok) {
      setToast(res.error);
      return;
    }
    loadFromStore();
    refreshSession();
    setToast(`${target.name} removed.`);
  };

  const handleSubmitMember = async () => {
    if (!memberForm || !currentUser) return;
    setBusy(true);

    if (memberForm.editingId) {
      const res = await updateTeamMember(currentUser, memberForm.editingId, {
        name: memberForm.name,
        email: memberForm.email,
        roleId: memberForm.roleId,
        club: memberForm.club,
        status: memberForm.status,
        password: memberForm.password || undefined,
      });
      setBusy(false);
      if (!res.ok) {
        setMemberForm({ ...memberForm, error: res.error });
        return;
      }
      setToast(`${res.user.name} updated.`);
    } else {
      const res = await addTeamMember(currentUser, {
        name: memberForm.name,
        email: memberForm.email,
        password: memberForm.password,
        roleId: memberForm.roleId,
        club: memberForm.club,
        status: memberForm.status,
      });
      setBusy(false);
      if (!res.ok) {
        setMemberForm({ ...memberForm, error: res.error });
        return;
      }
      setToast(`${res.user.name} added. They can sign in immediately.`);
    }

    setMemberForm(null);
    loadFromStore();
    refreshSession();
  };

  const handleCreateRole = () => {
    if (!roleForm) return;
    const base = selectedRole
      ? cloneMatrix(selectedRole.permissions)
      : Object.fromEntries(
          MODULES.map((m) => [m.key, emptyActionMap()])
        ) as PermissionMatrix;
    const res = createCustomRole({
      name: roleForm.name,
      description: roleForm.description,
      color: roleForm.color,
      permissions: base,
    });
    if (!res.ok) {
      setRoleForm({ ...roleForm, error: res.error });
      return;
    }
    setRoleForm(null);
    loadFromStore();
    setSelectedRoleId(res.role.id);
    setTab("perms");
    setToast(`Custom role "${res.role.name}" created. Adjust its permissions below.`);
  };

  const handleDeleteRole = () => {
    if (!selectedRole || selectedRole.isSystem) return;
    if (!window.confirm(`Delete custom role "${selectedRole.name}"?`)) return;
    const res = deleteCustomRole(selectedRole.id);
    if (!res.ok) {
      setToast(res.error);
      return;
    }
    loadFromStore();
    refreshSession();
    setToast(`Role "${selectedRole.name}" deleted.`);
  };

  // Admin can pick Super Admin only while adding the very first one
  const canAddFirstSuperAdmin =
    currentUser?.roleId === "admin" &&
    !memberForm?.editingId &&
    !users.some((u) => u.roleId === "super_admin");

  const assignableRoles = roles.filter(
    (r) =>
      r.id !== "super_admin" ||
      currentUser?.isSuperAdmin ||
      canAddFirstSuperAdmin
  );

  return (
    <div className="ta-page">
      <main className="ta-main">
        <header className="ta-header">
          <div>
            <h1>Team &amp; Access</h1>
            <p>Manage team members, roles, and module permissions</p>
          </div>
          {canCreateUser && (
            <button
              type="button"
              className="ta-btn-primary ta-invite"
              onClick={() =>
                setMemberForm({
                  editingId: null,
                  name: "",
                  email: "",
                  password: "",
                  roleId: assignableRoles.find((r) => r.id === "staff")?.id ?? assignableRoles[0]?.id ?? "staff",
                  club: "All Clubs",
                  status: "Active",
                  error: "",
                })
              }
            >
              + Add Member
            </button>
          )}
        </header>

        <div className="ta-tabs">
          <button
            type="button"
            className="ta-tab"
            aria-pressed={tab === "users"}
            onClick={() => {
              setTab("users");
              setToast("");
            }}
          >
            Team Members
            <span className="ta-count">{users.length}</span>
          </button>
          <button
            type="button"
            className="ta-tab"
            aria-pressed={tab === "perms"}
            onClick={() => {
              setTab("perms");
              setToast("");
            }}
          >
            Roles &amp; Permissions
            <span className="ta-count">{roles.length}</span>
          </button>
        </div>

        {toast && (
          <div className="ta-toast" role="status">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast("")}>
              Dismiss
            </button>
          </div>
        )}

        {tab === "users" && (
          <section className="ta-card">
            <div className="ta-filters">
              <input
                className="ta-search"
                aria-label="Search by name or email"
                placeholder="Search by name, email, or role..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <select
                aria-label="Filter by role"
                value={fRole}
                onChange={(e) => setFRole(e.target.value)}
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by module"
                value={fModule}
                onChange={(e) => setFModule(e.target.value)}
              >
                <option value="">All Modules</option>
                {MODULES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={fStatus}
                onChange={(e) => setFStatus(e.target.value)}
              >
                <option value="">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
              {(q || fRole || fStatus || fModule) && (
                <button
                  type="button"
                  className="ta-clear"
                  onClick={() => {
                    setQ("");
                    setFRole("");
                    setFStatus("");
                    setFModule("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="ta-result">
              Showing {filteredUsers.length} of {users.length} member(s)
            </div>

            <div className="ta-scroll">
              <div className="ta-users ta-users-wide">
                <div className="ta-user-row ta-user-row-wide ta-head">
                  <div>Member</div>
                  <div>Role</div>
                  <div>Club</div>
                  <div>Module Access</div>
                  <div>Status</div>
                  <div>Actions</div>
                </div>
                {filteredUsers.map((u) => {
                  const mods = getPermittedModules(u.permissions);
                  const shown = mods.slice(0, 3);
                  const extra = mods.length - shown.length;
                  const canTouch =
                    u.roleId !== "super_admin" || Boolean(currentUser?.isSuperAdmin);

                  return (
                    <div className="ta-user-row ta-user-row-wide" key={u.id}>
                      <div className="ta-member">
                        <Avatar name={u.name} color={u.color} />
                        <div>
                          <strong>
                            {u.name}
                            {u.id === currentUser?.id ? " (You)" : ""}
                          </strong>
                          <small>{u.email}</small>
                        </div>
                      </div>
                      <div>
                        <span className={`ta-chip ${roleChipClass(u.roleId)}`}>
                          {u.roleName}
                        </span>
                      </div>
                      <div>{u.club}</div>
                      <div>
                        {u.isSuperAdmin || mods.length === MODULES.length ? (
                          <span className="ta-mod-tag">All modules</span>
                        ) : mods.length === 0 ? (
                          <small>No modules</small>
                        ) : (
                          <div className="ta-mod-list">
                            {shown.map((m) => (
                              <span key={m} className="ta-mod-tag">
                                {MODULE_LABEL_MAP[m]}
                              </span>
                            ))}
                            {extra > 0 && (
                              <span
                                className="ta-mod-more"
                                title={mods.map((m) => MODULE_LABEL_MAP[m]).join(", ")}
                              >
                                +{extra} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div>
                        <span className={`ta-chip ${u.status.toLowerCase()}`}>
                          {u.status}
                        </span>
                      </div>
                      <div className="ta-actions">
                        {canEditUser && canTouch && (
                          <button
                            type="button"
                            className="ta-btn ta-edit"
                            onClick={() =>
                              setMemberForm({
                                editingId: u.id,
                                name: u.name,
                                email: u.email,
                                password: "",
                                roleId: u.roleId,
                                club: u.club,
                                status: u.status,
                                error: "",
                              })
                            }
                          >
                            Edit
                          </button>
                        )}
                        {canEditUser && canTouch && u.id !== currentUser?.id && (
                          <button
                            type="button"
                            className="ta-btn"
                            onClick={() => void handleToggleUserStatus(u)}
                          >
                            {u.status === "Active" ? "Deactivate" : "Activate"}
                          </button>
                        )}
                        {canDeleteUser && canTouch && u.id !== currentUser?.id && (
                          <button
                            type="button"
                            className="ta-btn ta-delete-btn"
                            onClick={() => handleDeleteUser(u)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <div className="ta-empty">
                    No members match the selected filters.
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === "perms" && selectedRole && activeMatrix && (
          <section className="ta-card">
            <div className="ta-roles-bar">
              <div>
                <h2>Permission Management</h2>
                <p className="ta-sub">
                  Select a role to configure module access. Changes apply immediately.
                </p>
              </div>
              {canManageRoles && (
                <button
                  type="button"
                  className="ta-btn-primary"
                  onClick={() =>
                    setRoleForm({
                      name: "",
                      description: "",
                      color: ROLE_COLORS[roles.length % ROLE_COLORS.length],
                      error: "",
                    })
                  }
                >
                  + New Custom Role
                </button>
              )}
            </div>

            <div className="ta-roles">
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="ta-role-btn"
                  aria-pressed={selectedRole.id === r.id}
                  onClick={() => setSelectedRoleId(r.id)}
                >
                  {r.name}
                  {!r.isSystem ? " · Custom" : ""}
                </button>
              ))}
            </div>

            <div className="ta-note ta-note-row">
              <span>
                {selectedRole.isLocked
                  ? "Super Admin has full unrestricted access and cannot be modified."
                  : !canManageRoles
                    ? `Viewing ${selectedRole.name} (read-only).`
                    : `Editing ${selectedRole.name} · ${
                        users.filter((u) => u.roleId === selectedRole.id).length
                      } member(s) assigned`}
              </span>
              {canManageRoles && !selectedRole.isLocked && (
                <div className="ta-perm-tools">
                  <button
                    type="button"
                    className="ta-btn"
                    onClick={() => setRoleAll(true)}
                  >
                    Grant all
                  </button>
                  <button
                    type="button"
                    className="ta-btn"
                    onClick={() => setRoleAll(false)}
                  >
                    Clear all
                  </button>
                  {!selectedRole.isSystem && (
                    <button
                      type="button"
                      className="ta-btn ta-delete-btn"
                      onClick={handleDeleteRole}
                    >
                      Delete role
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="ta-scroll">
              <div className="ta-matrix">
                <div className="ta-perm-row ta-head">
                  <div>Module</div>
                  {ACTIONS.map((a) => (
                    <div key={a}>{ACTION_LABELS[a]}</div>
                  ))}
                </div>
                {MODULES.map((mod) => (
                  <div className="ta-perm-row" key={mod.key}>
                    <div>
                      {locked ? (
                        mod.label
                      ) : (
                        <button
                          type="button"
                          className="ta-row-toggle"
                          title={`Toggle all permissions for ${mod.label}`}
                          onClick={() => toggleModuleAll(mod.key)}
                        >
                          {mod.label}
                        </button>
                      )}
                    </div>
                    {ACTIONS.map((act) => (
                      <label key={act}>
                        <input
                          type="checkbox"
                          aria-label={`${mod.label}: ${ACTION_LABELS[act]}`}
                          checked={Boolean(activeMatrix[mod.key]?.[act])}
                          disabled={locked}
                          onChange={() => flipCell(mod.key, act)}
                        />
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="ta-save-bar">
              <span>
                {totalUnsaved === 0
                  ? "No unsaved changes"
                  : `${totalUnsaved} unsaved change(s)`}
              </span>
              <button
                type="button"
                className="ta-btn ta-discard"
                disabled={totalUnsaved === 0}
                onClick={discardPermissions}
              >
                Discard changes
              </button>
              <button
                type="button"
                className="ta-btn-primary"
                disabled={totalUnsaved === 0 || !canManageRoles}
                onClick={saveAllPermissions}
              >
                Save Changes
              </button>
            </div>
          </section>
        )}

        {memberForm && (
          <div className="ta-overlay" onClick={() => setMemberForm(null)}>
            <div
              className="ta-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={memberForm.editingId ? "Edit member" : "Add member"}
              onClick={(e) => e.stopPropagation()}
            >
              <h2>{memberForm.editingId ? "Edit Member" : "Add Team Member"}</h2>
              <label>
                Name
                <input
                  value={memberForm.name}
                  placeholder="Full name"
                  onChange={(e) =>
                    setMemberForm({ ...memberForm, name: e.target.value, error: "" })
                  }
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={memberForm.email}
                  placeholder="name@company.com"
                  onChange={(e) =>
                    setMemberForm({ ...memberForm, email: e.target.value, error: "" })
                  }
                />
              </label>
              <label>
                {memberForm.editingId
                  ? "New Password (leave blank to keep current)"
                  : "Password (optional · blank = any 8+ chars demo login)"}
                <input
                  type="password"
                  value={memberForm.password}
                  placeholder={
                    memberForm.editingId ? "Optional reset password" : "Set login password"
                  }
                  onChange={(e) =>
                    setMemberForm({
                      ...memberForm,
                      password: e.target.value,
                      error: "",
                    })
                  }
                />
              </label>
              <label>
                Role
                <select
                  value={memberForm.roleId}
                  disabled={memberForm.editingId === currentUser?.id}
                  onChange={(e) =>
                    setMemberForm({ ...memberForm, roleId: e.target.value, error: "" })
                  }
                >
                  {assignableRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Club
                <select
                  value={memberForm.club}
                  disabled={isClubRestricted}
                  onChange={(e) =>
                    setMemberForm({ ...memberForm, club: e.target.value, error: "" })
                  }
                >
                  {!clubChoices.includes(memberForm.club) && memberForm.club && (
                    <option value={memberForm.club}>{memberForm.club}</option>
                  )}
                  {clubChoices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={memberForm.status}
                  disabled={memberForm.editingId === currentUser?.id}
                  onChange={(e) =>
                    setMemberForm({
                      ...memberForm,
                      status: e.target.value as "Active" | "Inactive",
                      error: "",
                    })
                  }
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
              <div className="ta-error" role="alert">
                {memberForm.error}
              </div>
              <div className="ta-drawer-actions">
                <button
                  type="button"
                  className="ta-btn"
                  onClick={() => setMemberForm(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ta-btn-primary"
                  disabled={busy}
                  onClick={() => void handleSubmitMember()}
                >
                  {busy
                    ? "Saving..."
                    : memberForm.editingId
                      ? "Save Member"
                      : "Add Member"}
                </button>
              </div>
            </div>
          </div>
        )}

        {roleForm && (
          <div className="ta-overlay" onClick={() => setRoleForm(null)}>
            <div
              className="ta-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Create custom role"
              onClick={(e) => e.stopPropagation()}
            >
              <h2>Create Custom Role</h2>
              <label>
                Role Name
                <input
                  value={roleForm.name}
                  placeholder="e.g. Gate Operator, Accountant"
                  onChange={(e) =>
                    setRoleForm({ ...roleForm, name: e.target.value, error: "" })
                  }
                />
              </label>
              <label>
                Description
                <input
                  value={roleForm.description}
                  placeholder="What can this role do?"
                  onChange={(e) =>
                    setRoleForm({ ...roleForm, description: e.target.value })
                  }
                />
              </label>
              <label>
                Badge Color
                <select
                  value={roleForm.color}
                  onChange={(e) =>
                    setRoleForm({ ...roleForm, color: e.target.value })
                  }
                >
                  {ROLE_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <div className="ta-error" role="alert">
                {roleForm.error}
              </div>
              <div className="ta-drawer-actions">
                <button
                  type="button"
                  className="ta-btn"
                  onClick={() => setRoleForm(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ta-btn-primary"
                  onClick={handleCreateRole}
                >
                  Create Role
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}