"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import "./Login.css";

/* ---------- Shared storage keys (synced with Team & Access / Sidebar) ---------- */
const STORE_KEY = "rz-rbac-store-v2";
const SESSION_KEY = "rz-session-user-id";
const CHANNEL_NAME = "rz-auth-sync";

/* ---------- Types ---------- */
type RoleLite = {
  id: string;
  name: string;
  permissions?: Record<string, Record<string, boolean>>;
};

type UserLite = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  roleId: string;
  status: "Active" | "Inactive";
};

type AccountOption = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  status: "Active" | "Inactive";
  hasCustomPassword: boolean;
};

/* ---------- Default fallback accounts (only used before Team & Access saves) ---------- */
const DEFAULT_ROLE_NAMES: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  manager: "Manager",
  operator: "Operator",
  cashier: "Cashier",
  employee: "Employee",
  staff: "Staff",
};

const DEFAULT_USERS: UserLite[] = [
  { id: "usr_karan", name: "Karan Awari", email: "karan.awari@gmail.com", passwordHash: "", roleId: "admin", status: "Active" },
  { id: "usr_anya", name: "Anya Rao", email: "anya.rao@rizztix.com", passwordHash: "", roleId: "manager", status: "Active" },
  { id: "usr_ishan", name: "Ishan Joshi", email: "ishan.joshi@rizztix.com", passwordHash: "", roleId: "operator", status: "Active" },
  { id: "usr_ira", name: "Ira Shah", email: "ira.shah@rizztix.com", passwordHash: "", roleId: "cashier", status: "Active" },
  { id: "usr_ravi", name: "Ravi Das", email: "ravi.das@rizztix.com", passwordHash: "", roleId: "employee", status: "Active" },
];

/* ---------- Route permission lookup ---------- */
const ROUTE_RULES: { prefix: string; module: string; action: string }[] = [
  { prefix: "/Events/Add", module: "events", action: "create" },
  { prefix: "/Events/Details", module: "events", action: "view" },
  { prefix: "/Events", module: "events", action: "view" },
  { prefix: "/VenueandTableBooking", module: "bookings", action: "view" },
  { prefix: "/ConformPaidBooking", module: "bookings", action: "view" },
  { prefix: "/TicketHistory", module: "ticketHistory", action: "view" },
  { prefix: "/TransactionHistory", module: "transactions", action: "view" },
  { prefix: "/devices", module: "devices", action: "view" },
  { prefix: "/Clubs", module: "clubs", action: "view" },
  { prefix: "/Report", module: "reports", action: "view" },
  { prefix: "/EventEndRport", module: "reports", action: "view" },
  { prefix: "/Logs", module: "logs", action: "view" },
  { prefix: "/Library", module: "library", action: "view" },
  { prefix: "/TeamAndAccess", module: "users", action: "view" },
  { prefix: "/configurations", module: "settings", action: "view" },
];

const FIRST_ROUTE_ORDER: { path: string; module: string }[] = [
  { path: "/Events", module: "events" },
  { path: "/VenueandTableBooking", module: "bookings" },
  { path: "/TicketHistory", module: "ticketHistory" },
  { path: "/TransactionHistory", module: "transactions" },
  { path: "/devices", module: "devices" },
  { path: "/Clubs", module: "clubs" },
  { path: "/Report", module: "reports" },
  { path: "/Logs", module: "logs" },
  { path: "/Library", module: "library" },
  { path: "/TeamAndAccess", module: "users" },
];

/* ---------- Inline login helpers ---------- */
function readStore(): { users: UserLite[]; roles: RoleLite[] } {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return { users: DEFAULT_USERS, roles: [] };
    const parsed = JSON.parse(raw) as { users?: UserLite[]; roles?: RoleLite[] };
    return {
      users: Array.isArray(parsed.users) ? parsed.users : DEFAULT_USERS,
      roles: Array.isArray(parsed.roles) ? parsed.roles : [],
    };
  } catch {
    return { users: DEFAULT_USERS, roles: [] };
  }
}

function getAccountOptions(): AccountOption[] {
  const { users, roles } = readStore();
  return users.map((u) => {
    const role = roles.find((r) => r.id === u.roleId);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      roleId: u.roleId,
      roleName: role?.name ?? DEFAULT_ROLE_NAMES[u.roleId] ?? u.roleId,
      status: u.status,
      hasCustomPassword: Boolean(u.passwordHash),
    };
  });
}

function resolveUserRoute(
  user: UserLite,
  roles: RoleLite[],
  nextParam: string | null
): string {
  const isSuperAdmin = user.roleId === "super_admin";
  const perms = roles.find((r) => r.id === user.roleId)?.permissions;

  const canDo = (mod: string, act: string) =>
    isSuperAdmin || !perms || Boolean(perms[mod]?.[act]);

  if (
    nextParam &&
    nextParam.startsWith("/") &&
    !nextParam.startsWith("//") &&
    nextParam !== "/Login"
  ) {
    const clean = nextParam.split("?")[0];
    const req = ROUTE_RULES.find(
      (r) => clean === r.prefix || clean.startsWith(`${r.prefix}/`)
    );
    if (!req || canDo(req.module, req.action)) {
      return nextParam;
    }
  }

  const found = FIRST_ROUTE_ORDER.find((item) => canDo(item.module, "view"));
  return found ? found.path : "/ChangePassword";
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt] = stored.split(":");
  if (!salt) return false;
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${salt}:${hex}` === stored;
}

function notifyAuthChange() {
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: "sync", ts: Date.now() });
    ch.close();
  } catch {
    // BroadcastChannel unavailable
  }
}

/* ---------- Login Component ---------- */
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");

  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const sync = () => {
      const list = getAccountOptions();
      setAccounts(list);
      setEmail((prev) => {
        if (prev && list.some((a) => a.email.toLowerCase() === prev.toLowerCase())) {
          return prev;
        }
        return list.find((a) => a.status === "Active")?.email ?? list[0]?.email ?? "";
      });

      // If already signed in with an active account, redirect straight into dashboard
      try {
        const sessionId = window.localStorage.getItem(SESSION_KEY);
        if (sessionId) {
          const { users, roles } = readStore();
          const activeUser = users.find(
            (u) => u.id === sessionId && u.status === "Active"
          );
          if (activeUser) {
            router.replace(resolveUserRoute(activeUser, roles, nextParam));
            return;
          }
        }
      } catch {
        // storage blocked
      }

      setReady(true);
    };

    const timer = window.setTimeout(sync, 0);
    window.addEventListener("storage", sync);

    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = sync;
    } catch {
      // ignore
    }

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
      ch?.close();
    };
  }, [router, nextParam]);

  const selectedAccount = accounts.find(
    (a) => a.email.toLowerCase() === email.trim().toLowerCase()
  );

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setNote("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError("Please select or enter an email address.");
      return;
    }

    setSubmitting(true);
    const { users, roles } = readStore();
    const found = users.find((u) => u.email.toLowerCase() === cleanEmail);

    if (!found) {
      setSubmitting(false);
      setError("No team member found with this email.");
      return;
    }

    if (found.passwordHash) {
      const valid = await verifyPassword(password, found.passwordHash);
      if (!valid) {
        setSubmitting(false);
        setError("Invalid email or password.");
        return;
      }
    } else if (password.length < 8) {
      setSubmitting(false);
      setError("Enter at least 8 characters to sign in with a demo account.");
      return;
    }

    if (found.status !== "Active") {
      setSubmitting(false);
      setError("Your account has been deactivated. Contact an administrator.");
      return;
    }

    try {
      window.localStorage.setItem(SESSION_KEY, found.id);
      window.localStorage.removeItem("rz-user");
    } catch {
      // storage blocked
    }

    notifyAuthChange();
    setSubmitting(false);
    router.replace(resolveUserRoute(found, roles, nextParam));
  };

  if (!ready) {
    return (
      <main className="lg-page">
        <div className="lg-card">
          <div className="lg-logo">
            <img src="/RIZZTIX_LOGO.png" alt="Rizztix" />
          </div>
          <p className="lg-sub">Loading...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="lg-page">
      <form className="lg-card" onSubmit={handleLogin}>
        {/* logo file: public/RIZZTIX_LOGO.png */}
        <div className="lg-logo">
          <img src="/RIZZTIX_LOGO.png" alt="Rizztix" />
        </div>

        <h1>Welcome back</h1>
        <p className="lg-sub">Sign in to manage your clubs and events.</p>

        <label htmlFor="account">Demo account (from Team &amp; Access)</label>
        <select
          id="account"
          value={selectedAccount?.email ?? ""}
          onChange={(e) => {
            setEmail(e.target.value);
            setPassword("");
            setError("");
            setNote("");
          }}
        >
          {!selectedAccount && <option value="">Choose an account</option>}
          {accounts.map((a) => (
            <option key={a.id} value={a.email}>
              {a.name} · {a.roleName}
              {a.status === "Inactive" ? " (Inactive)" : ""}
            </option>
          ))}
        </select>

        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          placeholder="Select an account or enter email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError("");
          }}
        />

        <label htmlFor="password">Password</label>
        <div className="lg-password">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder={
              selectedAccount?.hasCustomPassword
                ? "Enter your password"
                : "Demo · any 8+ characters"
            }
            minLength={8}
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
          />
          <button
            type="button"
            className="lg-toggle"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            title={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff size={20} aria-hidden="true" />
            ) : (
              <Eye size={20} aria-hidden="true" />
            )}
          </button>
        </div>

        {error && (
          <p className="lg-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="lg-submit" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>

        <button
          type="button"
          className="lg-link"
          onClick={() => {
            setError("");
            setNote(
              "Please ask your Admin to reset your password in Team & Access."
            );
          }}
        >
          Forgot password?
        </button>

        {note && (
          <p className="lg-note" role="status">
            {note}
          </p>
        )}
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="lg-page">
          <div className="lg-card">
            <p className="lg-sub">Loading...</p>
          </div>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
