"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/Components/Auth/AuthProvider";
import {
  listLoginAccounts,
  LoginAccountOption,
  loginWithPassword,
  subscribeAuthStore,
} from "@/lib/authStore";
import {
  getFirstPermittedRoute,
  getRouteRequirement,
  hasPermission,
} from "@/lib/rbac";
import "./Login.css";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, refreshSession } = useAuth();

  const [accounts, setAccounts] = useState<LoginAccountOption[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const nextParam = searchParams.get("next");

  const resolveDestination = (
    permissions: Parameters<typeof getFirstPermittedRoute>[0],
    isSuperAdmin: boolean
  ) => {
    if (
      nextParam &&
      nextParam.startsWith("/") &&
      !nextParam.startsWith("//") &&
      nextParam !== "/Login"
    ) {
      const req = getRouteRequirement(nextParam.split("?")[0]);
      if (
        !req ||
        isSuperAdmin ||
        hasPermission(permissions, req.module, req.action)
      ) {
        return nextParam;
      }
    }
    return getFirstPermittedRoute(permissions);
  };

  useEffect(() => {
    const syncAccounts = () => {
      const list = listLoginAccounts();
      setAccounts(list);
      setEmail((prev) => {
        if (prev && list.some((a) => a.email.toLowerCase() === prev.toLowerCase())) {
          return prev;
        }
        return list.find((a) => a.status === "Active")?.email ?? list[0]?.email ?? "";
      });
    };

    const timer = window.setTimeout(syncAccounts, 0);
    const unsub = subscribeAuthStore(syncAccounts);
    window.addEventListener("storage", syncAccounts);

    return () => {
      window.clearTimeout(timer);
      unsub();
      window.removeEventListener("storage", syncAccounts);
    };
  }, []);

  useEffect(() => {
    if (!loading && user) {
      router.replace(resolveDestination(user.permissions, user.isSuperAdmin));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  const selectedAccount = accounts.find(
    (a) => a.email.toLowerCase() === email.trim().toLowerCase()
  );

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setNote("");

    setSubmitting(true);
    const res = await loginWithPassword(email, password);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    refreshSession();
    router.replace(
      resolveDestination(res.user.permissions, res.user.isSuperAdmin)
    );
  };

  if (loading || user) {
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
        <input
          id="password"
          type="password"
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
