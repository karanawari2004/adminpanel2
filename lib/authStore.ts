"use client";

import {
  createDefaultRoles,
  fullMatrix,
  normalizeMatrix,
  PublicUser,
  ROLE_COLORS,
  RoleRecord,
} from "./rbac";

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  roleId: string;
  club: string;
  status: "Active" | "Inactive";
  joinedAt: string;
  color: string;
};

export type StoredInvite = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  club: string;
  status: "Pending" | "Expired";
  sent: string;
  color: string;
};

export type FrontendStore = {
  roles: RoleRecord[];
  users: StoredUser[];
  invites: StoredInvite[];
};

const STORE_KEY = "rz-rbac-store-v2";
const SESSION_KEY = "rz-session-user-id";
const CHANNEL_NAME = "rz-auth-sync";

export type LoginAccountOption = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  status: "Active" | "Inactive";
  hasCustomPassword: boolean;
};

const SEEDED_USERS: StoredUser[] = [
  {
    id: "usr_karan",
    name: "Karan Awari",
    email: "karan.awari@gmail.com",
    passwordHash: "",
    roleId: "admin",
    club: "All Clubs",
    status: "Active",
    joinedAt: "15 Nov 2026",
    color: "#6d28d9",
  },
  {
    id: "usr_anya",
    name: "Anya Rao",
    email: "anya.rao@rizztix.com",
    passwordHash: "",
    roleId: "manager",
    club: "Thalaasa",
    status: "Active",
    joinedAt: "10 Nov 2026",
    color: "#1565c0",
  },
  {
    id: "usr_ishan",
    name: "Ishan Joshi",
    email: "ishan.joshi@rizztix.com",
    passwordHash: "",
    roleId: "operator",
    club: "Thalaasa",
    status: "Active",
    joinedAt: "08 Nov 2026",
    color: "#15803d",
  },
  {
    id: "usr_ira",
    name: "Ira Shah",
    email: "ira.shah@rizztix.com",
    passwordHash: "",
    roleId: "cashier",
    club: "Thalaasa",
    status: "Active",
    joinedAt: "05 Nov 2026",
    color: "#b45309",
  },
  {
    id: "usr_ravi",
    name: "Ravi Das",
    email: "ravi.das@rizztix.com",
    passwordHash: "",
    roleId: "employee",
    club: "Thalaasa",
    status: "Active",
    joinedAt: "01 Nov 2026",
    color: "#5b6178",
  },
];

const listeners = new Set<() => void>();

export function subscribeAuthStore(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function emitChange() {
  listeners.forEach((cb) => cb());
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: "sync", ts: Date.now() });
    ch.close();
  } catch {
    // BroadcastChannel unavailable
  }
}

export function formatDisplayDate(date = new Date()): string {
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyStore(): FrontendStore {
  return {
    roles: createDefaultRoles(),
    users: SEEDED_USERS.map((u) => ({ ...u })),
    invites: [],
  };
}

export function listLoginAccounts(): LoginAccountOption[] {
  const store = readFrontendStore();
  return store.users.map((u) => {
    const role = store.roles.find((r) => r.id === u.roleId);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      roleId: u.roleId,
      roleName: role?.name ?? u.roleId,
      status: u.status,
      hasCustomPassword: Boolean(u.passwordHash),
    };
  });
}

export function readFrontendStore(): FrontendStore {
  if (typeof window === "undefined") return createEmptyStore();
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw) as Partial<FrontendStore>;
    const roles =
      Array.isArray(parsed.roles) && parsed.roles.length > 0
        ? parsed.roles
        : createDefaultRoles();
    const superAdmin = roles.find((r) => r.id === "super_admin");
    if (superAdmin) {
      superAdmin.isSystem = true;
      superAdmin.isLocked = true;
      superAdmin.permissions = fullMatrix();
    }
    return {
      roles,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      invites: Array.isArray(parsed.invites) ? parsed.invites : [],
    };
  } catch {
    return createEmptyStore();
  }
}

function writeFrontendStore(store: FrontendStore): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  emitChange();
}

export function getSessionUserId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function setSessionUserId(userId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      window.localStorage.setItem(SESSION_KEY, userId);
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
    // Clear legacy key if present
    window.localStorage.removeItem("rz-user");
  } catch {
    // ignore storage errors
  }
}

export function toPublicUser(user: StoredUser, roles: RoleRecord[]): PublicUser {
  const role = roles.find((r) => r.id === user.roleId);
  const isSuperAdmin = user.roleId === "super_admin";
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleId: user.roleId,
    roleName: role?.name ?? user.roleId,
    roleColor: role?.color ?? "#5b6178",
    isSuperAdmin,
    club: user.club,
    status: user.status,
    joinedAt: user.joinedAt,
    color: user.color,
    permissions: isSuperAdmin
      ? fullMatrix()
      : role?.permissions ?? createDefaultRoles().at(-1)!.permissions,
  };
}

export async function hashPasswordClient(password: string, existingSalt?: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  if (!existingSalt) {
    crypto.getRandomValues(saltBytes);
  }
  const salt =
    existingSalt ||
    Array.from(saltBytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${salt}:${hex}`;
}

export async function verifyPasswordClient(password: string, stored: string): Promise<boolean> {
  const [salt] = stored.split(":");
  if (!salt) return false;
  const computed = await hashPasswordClient(password, salt);
  return computed === stored;
}

export function getAuthSnapshot(): {
  needsSetup: boolean;
  user: PublicUser | null;
} {
  const store = readFrontendStore();
  const needsSetup = store.users.length === 0;
  if (needsSetup) return { needsSetup: true, user: null };

  const sessionId = getSessionUserId();
  if (!sessionId) return { needsSetup: false, user: null };

  const found = store.users.find((u) => u.id === sessionId);
  if (!found || found.status !== "Active") {
    setSessionUserId(null);
    return { needsSetup: false, user: null };
  }

  return { needsSetup: false, user: toPublicUser(found, store.roles) };
}

/* ---------- Auth Actions ---------- */

export async function setupSuperAdmin(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: true; user: PublicUser } | { ok: false; error: string }> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
    return { ok: false, error: "Enter a valid name and email address." };
  }
  if (password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }

  const store = readFrontendStore();
  if (store.users.length > 0) {
    return { ok: false, error: "Initial setup has already been completed." };
  }

  const user: StoredUser = {
    id: makeId("usr"),
    name,
    email,
    passwordHash: await hashPasswordClient(password),
    roleId: "super_admin",
    club: "All Clubs",
    status: "Active",
    joinedAt: formatDisplayDate(),
    color: "#4c1dd1",
  };

  store.users.push(user);
  setSessionUserId(user.id);
  writeFrontendStore(store);

  return { ok: true, user: toPublicUser(user, store.roles) };
}

export async function loginWithPassword(
  emailInput: string,
  password: string
): Promise<{ ok: true; user: PublicUser } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  if (!email) {
    return { ok: false, error: "Please select or enter an email address." };
  }

  const store = readFrontendStore();
  if (store.users.length === 0) {
    return {
      ok: false,
      error: "No team members exist yet. Create an account first.",
    };
  }

  const found = store.users.find((u) => u.email.toLowerCase() === email);
  if (!found) {
    return { ok: false, error: "No team member found with this email." };
  }

  if (found.passwordHash) {
    if (!password) {
      return { ok: false, error: "Please enter your password." };
    }
    const valid = await verifyPasswordClient(password, found.passwordHash);
    if (!valid) {
      return { ok: false, error: "Invalid email or password." };
    }
  } else if (password.length < 8) {
    return {
      ok: false,
      error: "Enter at least 8 characters to sign in with a demo account.",
    };
  }

  if (found.status !== "Active") {
    return {
      ok: false,
      error: "Your account has been deactivated. Contact an administrator.",
    };
  }

  setSessionUserId(found.id);
  emitChange();

  return { ok: true, user: toPublicUser(found, store.roles) };
}

export function logoutUser(): void {
  setSessionUserId(null);
  emitChange();
}

export async function changeCurrentUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!newPassword) {
    return { ok: false, error: "Please fill in all fields." };
  }
  if (newPassword.length < 8) {
    return { ok: false, error: "New password must be at least 8 characters." };
  }

  const store = readFrontendStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: "User not found." };

  if (user.passwordHash) {
    if (!currentPassword) {
      return { ok: false, error: "Current password is required." };
    }
    const valid = await verifyPasswordClient(currentPassword, user.passwordHash);
    if (!valid) {
      return { ok: false, error: "Current password is incorrect." };
    }
  }

  user.passwordHash = await hashPasswordClient(newPassword);
  writeFrontendStore(store);
  return { ok: true };
}

/* ---------- Team Management Actions ---------- */

export async function addTeamMember(
  actor: PublicUser,
  input: {
    name: string;
    email: string;
    password: string;
    roleId: string;
    club: string;
    status?: "Active" | "Inactive";
  }
): Promise<{ ok: true; user: PublicUser } | { ok: false; error: string }> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
    return { ok: false, error: "Enter a valid name and email address." };
  }
  if (input.password.length > 0 && input.password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  const store = readFrontendStore();
  if (input.roleId === "super_admin") {
    // An Admin may create only the FIRST Super Admin
    const hasSuperAdmin = store.users.some((u) => u.roleId === "super_admin");
    if (!actor.isSuperAdmin && (hasSuperAdmin || actor.roleId !== "admin")) {
      return {
        ok: false,
        error: "Only a Super Admin can assign the Super Admin role.",
      };
    }
    if (input.password.length < 8) {
      return { ok: false, error: "Super Admin needs a password (8+ characters)." };
    }
  }

  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, error: "This email is already in use." };
  }
  if (!store.roles.some((r) => r.id === input.roleId)) {
    return { ok: false, error: "Selected role does not exist." };
  }

  const user: StoredUser = {
    id: makeId("usr"),
    name,
    email,
    passwordHash: input.password
      ? await hashPasswordClient(input.password)
      : "",
    roleId: input.roleId,
    club: input.club.trim() || "All Clubs",
    status: input.status === "Inactive" ? "Inactive" : "Active",
    joinedAt: formatDisplayDate(),
    color: ROLE_COLORS[store.users.length % ROLE_COLORS.length],
  };

  store.users.push(user);
  writeFrontendStore(store);
  return { ok: true, user: toPublicUser(user, store.roles) };
}

export async function updateTeamMember(
  actor: PublicUser,
  id: string,
  patch: {
    name?: string;
    email?: string;
    roleId?: string;
    club?: string;
    status?: "Active" | "Inactive";
    password?: string;
  }
): Promise<{ ok: true; user: PublicUser } | { ok: false; error: string }> {
  const store = readFrontendStore();
  const user = store.users.find((u) => u.id === id);
  if (!user) return { ok: false, error: "Team member not found." };

  if (user.roleId === "super_admin" && !actor.isSuperAdmin) {
    return {
      ok: false,
      error: "Only a Super Admin can modify a Super Admin account.",
    };
  }

  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { ok: false, error: "Name cannot be empty." };
    user.name = name;
  }

  if (patch.email !== undefined) {
    const email = patch.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return { ok: false, error: "Enter a valid email address." };
    }
    if (store.users.some((u) => u.id !== id && u.email.toLowerCase() === email)) {
      return { ok: false, error: "This email is already in use." };
    }
    user.email = email;
  }

  if (patch.roleId !== undefined && patch.roleId !== user.roleId) {
    if (patch.roleId === "super_admin" && !actor.isSuperAdmin) {
      return {
        ok: false,
        error: "Only a Super Admin can assign the Super Admin role.",
      };
    }
    if (user.id === actor.id) {
      return { ok: false, error: "You cannot change your own role." };
    }
    if (!store.roles.some((r) => r.id === patch.roleId)) {
      return { ok: false, error: "Selected role does not exist." };
    }
    if (user.roleId === "super_admin") {
      const activeSupers = store.users.filter(
        (u) => u.roleId === "super_admin" && u.status === "Active"
      ).length;
      if (activeSupers <= 1) {
        return {
          ok: false,
          error: "At least one active Super Admin is required.",
        };
      }
    }
    user.roleId = patch.roleId;
  }

  if (patch.club !== undefined && patch.club.trim()) {
    user.club = patch.club.trim();
  }

  if (patch.status !== undefined) {
    if (patch.status === "Inactive" && user.id === actor.id) {
      return { ok: false, error: "You cannot deactivate your own account." };
    }
    if (patch.status === "Inactive" && user.roleId === "super_admin") {
      const activeSupers = store.users.filter(
        (u) => u.roleId === "super_admin" && u.status === "Active"
      ).length;
      if (activeSupers <= 1) {
        return {
          ok: false,
          error: "Cannot deactivate the last active Super Admin.",
        };
      }
    }
    user.status = patch.status;
  }

  if (patch.password && patch.password.length > 0) {
    if (patch.password.length < 8) {
      return { ok: false, error: "New password must be at least 8 characters." };
    }
    user.passwordHash = await hashPasswordClient(patch.password);
  }

  writeFrontendStore(store);
  return { ok: true, user: toPublicUser(user, store.roles) };
}

export function deleteTeamMember(
  actor: PublicUser,
  id: string
): { ok: true } | { ok: false; error: string } {
  const store = readFrontendStore();
  const idx = store.users.findIndex((u) => u.id === id);
  if (idx === -1) return { ok: false, error: "Team member not found." };

  const target = store.users[idx];
  if (target.id === actor.id) {
    return { ok: false, error: "You cannot delete your own account." };
  }
  if (target.roleId === "super_admin") {
    if (!actor.isSuperAdmin) {
      return {
        ok: false,
        error: "Only a Super Admin can delete a Super Admin account.",
      };
    }
    const supers = store.users.filter((u) => u.roleId === "super_admin").length;
    if (supers <= 1) {
      return { ok: false, error: "Cannot delete the last Super Admin." };
    }
  }

  store.users.splice(idx, 1);
  writeFrontendStore(store);
  return { ok: true };
}

/* ---------- Role Management Actions ---------- */

export function createCustomRole(input: {
  name: string;
  description?: string;
  color?: string;
  permissions: unknown;
}): { ok: true; role: RoleRecord } | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Role name is required." };

  const store = readFrontendStore();
  if (store.roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: "A role with this name already exists." };
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 28);

  const role: RoleRecord = {
    id: `${slug || "custom"}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    description: input.description?.trim() || "Custom role",
    color:
      input.color && /^#[0-9a-fA-F]{6}$/.test(input.color)
        ? input.color
        : ROLE_COLORS[store.roles.length % ROLE_COLORS.length],
    isSystem: false,
    permissions: normalizeMatrix(input.permissions),
  };

  store.roles.push(role);
  writeFrontendStore(store);
  return { ok: true, role };
}

export function saveRolePermissions(
  roleId: string,
  permissions: unknown,
  meta?: { name?: string; description?: string; color?: string }
): { ok: true; role: RoleRecord } | { ok: false; error: string } {
  const store = readFrontendStore();
  const role = store.roles.find((r) => r.id === roleId);
  if (!role) return { ok: false, error: "Role not found." };
  if (role.isLocked || role.id === "super_admin") {
    return {
      ok: false,
      error: "Super Admin permissions are locked and cannot be changed.",
    };
  }

  if (meta?.name !== undefined && !role.isSystem) {
    const name = meta.name.trim();
    if (!name) return { ok: false, error: "Role name cannot be empty." };
    if (
      store.roles.some(
        (r) => r.id !== roleId && r.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      return { ok: false, error: "A role with this name already exists." };
    }
    role.name = name;
  }
  if (meta?.description !== undefined) {
    role.description = meta.description.trim();
  }
  if (meta?.color && /^#[0-9a-fA-F]{6}$/.test(meta.color)) {
    role.color = meta.color;
  }

  role.permissions = normalizeMatrix(permissions);
  writeFrontendStore(store);
  return { ok: true, role };
}

export function deleteCustomRole(
  roleId: string
): { ok: true } | { ok: false; error: string } {
  const store = readFrontendStore();
  const idx = store.roles.findIndex((r) => r.id === roleId);
  if (idx === -1) return { ok: false, error: "Role not found." };

  const role = store.roles[idx];
  if (role.isSystem) {
    return { ok: false, error: "Built-in roles cannot be deleted." };
  }

  const count = store.users.filter((u) => u.roleId === roleId).length;
  if (count > 0) {
    return {
      ok: false,
      error: `Cannot delete "${role.name}" while ${count} member(s) are assigned to it.`,
    };
  }

  store.roles.splice(idx, 1);
  writeFrontendStore(store);
  return { ok: true };
}
