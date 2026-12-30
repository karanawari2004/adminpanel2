"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import {
  getSessionUserId,
  readFrontendStore,
  StoredUser,
  verifyPasswordClient,
} from "@/lib/authStore";
import { RoleRecord } from "@/lib/rbac";
import "./Login.css";

/* ---------- Same keys as lib/authStore.ts ---------- */
const SESSION_KEY = "rz-session-user-id";
const CHANNEL_NAME = "rz-auth-sync";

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

function resolveUserRoute(
  user: StoredUser,
  roles: RoleRecord[],
  nextParam: string | null
): string {
  const isSuperAdmin = user.roleId === "super_admin";
  const perms = roles.find((r) => r.id === user.roleId)?.permissions as
    | Record<string, Record<string, boolean>>
    | undefined;

  const canDo = (mod: string, act: string) =>
    isSuperAdmin || !perms || Boolean(perms[mod]?.[act]);

  if (
    nextParam &&
    nextParam.startsWith("/") &&
    !nextParam.startsWith("//") &&
    !nextParam.includes("\\") &&
    !nextParam.startsWith("/Login")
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
  const { setSelectedClub } = useAuth();

  const [ready, setReady] = useState(false);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [roleId, setRoleId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const sync = () => {
      const store = readFrontendStore();
      setRoles(store.roles);

      // Already signed in: go straight to the dashboard
      const sessionId = getSessionUserId();
      const activeUser = store.users.find(
        (u) => u.id === sessionId && u.status === "Active"
      );
      if (activeUser) {
        router.replace(resolveUserRoute(activeUser, store.roles, nextParam));
        return;
      }

      setReady(true);
    };

    const timer = window.setTimeout(sync, 0);
    window.addEventListener("storage", sync);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
    };
  }, [router, nextParam]);

  const clearMessages = () => {
    setError("");
    setNote("");
  };

  const fail = (message: string) => {
    setError(message);
    setSubmitting(false);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    clearMessages();

    if (!roleId) return fail("Please select a role.");

    setSubmitting(true);

    try {
      const store = readFrontendStore();
      const cleanEmail = email.trim().toLowerCase();
      const found = store.users.find((u) => u.email.toLowerCase() === cleanEmail);

      if (!found) return fail("Invalid email or password.");

      // 1. Password
      if (found.passwordHash) {
        const valid = await verifyPasswordClient(password, found.passwordHash);
        if (!valid) return fail("Invalid email or password.");
      } else if (password.length < 8) {
        return fail("Enter at least 8 characters to sign in with a demo account.");
      }

      // 2. Status
      if (found.status !== "Active") {
        return fail("Your account is deactivated. Contact an administrator.");
      }

      // 3. Role
      if (found.roleId !== roleId) {
        return fail("This account does not have the selected role.");
      }

      try {
        window.localStorage.setItem(SESSION_KEY, found.id);
        window.localStorage.removeItem("rz-user");
      } catch {
        return fail("Browser storage is blocked. Allow it and try again.");
      }

      // Club comes from the account: AuthProvider limits the user to it
      setSelectedClub("");
      notifyAuthChange();
      // Full page load, so the app starts with the new session
      window.location.replace(resolveUserRoute(found, store.roles, nextParam));
    } catch (err) {
      console.error("Login failed:", err);
      fail("Login failed. Open the browser Console to see the error.");
    }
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

        <label htmlFor="role">Role</label>
        <select
          id="role"
          required
          value={roleId}
          onChange={(e) => {
            setRoleId(e.target.value);
            clearMessages();
          }}
        >
          <option value="">Select role</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>

        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          placeholder="Enter your email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clearMessages();
          }}
        />

        <label htmlFor="password">Password</label>
        <div className="lg-password">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            minLength={8}
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              clearMessages();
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
            setNote("Please ask your Admin to reset your password in Team & Access.");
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
