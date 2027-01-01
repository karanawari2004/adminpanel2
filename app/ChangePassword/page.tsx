"use client";

import { FormEvent, useState } from "react";
import { Check, CheckCircle2, CircleAlert, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import "./ChangePassword.css";

/* ---------- API ---------- */
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

// Must return the token saved by your login. Change the key if yours is different.
const getToken = () =>
  ["accessToken", "token", "authToken"]
    .map((key) => localStorage.getItem(key) || sessionStorage.getItem(key))
    .find(Boolean) ?? "";

/* POST /admin/changeAdminPassword  { oldPassword, newPassword } */
async function changePassword(oldPassword: string, newPassword: string) {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing. Add it to .env and restart the app.");
  const token = getToken();
  if (!token) throw new Error("No login token found. Please log in again.");

  const res = await fetch(`${API_URL}/admin/changeAdminPassword`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ oldPassword, newPassword }),
    signal: AbortSignal.timeout(90000),
  });
  const body = (await res.json().catch(() => null)) as
    | { success?: boolean; message?: string; error?: string }
    | null;

  if (!res.ok || body?.success === false) {
    throw new Error(
      body?.message ||
        body?.error ||
        (res.status === 401 ? "Session expired. Please log in again." : `Request failed (${res.status})`)
    );
  }
  return body?.message || "Password updated successfully.";
}

/* ---------- page ---------- */
type Name = "current" | "next" | "confirm";

const FIELDS: { name: Name; label: string; placeholder: string; auto: string }[] = [
  { name: "current", label: "Current password", placeholder: "Enter current password", auto: "current-password" },
  { name: "next", label: "New password", placeholder: "Enter new password", auto: "new-password" },
  { name: "confirm", label: "Confirm new password", placeholder: "Re-enter new password", auto: "new-password" },
];

const EMPTY: Record<Name, string> = { current: "", next: "", confirm: "" };

const RULES = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "Uppercase and lowercase letters", test: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { label: "At least one number", test: (p: string) => /\d/.test(p) },
  { label: "At least one special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

const STRENGTH = ["Too weak", "Weak", "Fair", "Good", "Strong"];

export default function ChangePassword() {
  const { user } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [visible, setVisible] = useState<Partial<Record<Name, boolean>>>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const score = RULES.filter((r) => r.test(values.next)).length;

  const fail = (text: string) => setStatus({ ok: false, text });

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    if (!user) return fail("Please sign in first.");
    if (!values.current || !values.next || !values.confirm) return fail("Please fill in all fields.");
    if (values.next.length < 8) return fail("New password must be at least 8 characters.");
    if (values.next === values.current) return fail("New password must be different from the current one.");
    if (values.next !== values.confirm) return fail("New password and confirm password do not match.");

    setSubmitting(true);
    setStatus(null);
    try {
      const text = await changePassword(values.current, values.next);
      setValues(EMPTY);
      setVisible({});
      setStatus({ ok: true, text });
    } catch (err) {
      fail(
        err instanceof TypeError
          ? "Could not reach the server. Check your internet or the backend CORS settings."
          : err instanceof Error && err.name === "TimeoutError"
            ? "The server did not answer in time. Please try again."
            : err instanceof Error
              ? err.message
              : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="cp-page">
      <div className="cp-card">
        <aside className="cp-side">
          <span className="cp-badge"><ShieldCheck size={28} /></span>
          <h2>Keep your account safe</h2>
          <p>A strong password protects your bookings, events and club data.</p>

          <ul className="cp-rules">
            {RULES.map((rule) => {
              const done = rule.test(values.next);
              return (
                <li key={rule.label} className={done ? "is-done" : ""}>
                  <span><Check size={12} strokeWidth={3} /></span>
                  {rule.label}
                </li>
              );
            })}
          </ul>
        </aside>

        <section className="cp-main">
          <span className="cp-icon"><KeyRound size={22} /></span>
          <h1>Change Password</h1>
          <p className="cp-subtitle">Update your password to keep your account secure.</p>

          <form onSubmit={handleSubmit} noValidate>
            {FIELDS.map((field) => (
              <div className="cp-field" key={field.name}>
                <label htmlFor={`cp-${field.name}`}>{field.label}</label>
                <div className="cp-input">
                  <LockKeyhole size={17} />
                  <input
                    id={`cp-${field.name}`}
                    type={visible[field.name] ? "text" : "password"}
                    autoComplete={field.auto}
                    placeholder={field.placeholder}
                    value={values[field.name]}
                    onChange={(e) => {
                      setValues({ ...values, [field.name]: e.target.value });
                      setStatus(null);
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`${visible[field.name] ? "Hide" : "Show"} ${field.label.toLowerCase()}`}
                    onClick={() => setVisible({ ...visible, [field.name]: !visible[field.name] })}
                  >
                    {visible[field.name] ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>

                {field.name === "next" && values.next && (
                  <div className={`cp-strength is-${score}`}>
                    <div><i /><i /><i /><i /></div>
                    <span>{STRENGTH[score]}</span>
                  </div>
                )}
                {field.name === "confirm" && values.confirm && (
                  <small className={values.confirm === values.next ? "cp-match" : "cp-nomatch"}>
                    {values.confirm === values.next ? "Passwords match" : "Passwords do not match"}
                  </small>
                )}
              </div>
            ))}

            {status && (
              <div className={`cp-message${status.ok ? " is-ok" : ""}`} role={status.ok ? "status" : "alert"}>
                {status.ok ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}
                {status.text}
              </div>
            )}

            <button type="submit" className="cp-submit" disabled={submitting}>
              {submitting ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
