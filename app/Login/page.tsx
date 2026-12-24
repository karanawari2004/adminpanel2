"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import "./Login.css";

// Demo accounts for testing only. Replace with your real sign-in API.
const PASSWORD = "demo1234";

const ACCOUNTS = [
  { name: "Karan Awari", role: "Admin", email: "karan@rizztix.example" },
  { name: "Anya Rao", role: "Manager", email: "anya@rizztix.example" },
  { name: "Ishan Joshi", role: "Operator", email: "ishan@rizztix.example" },
  { name: "Ira Shah", role: "Cashier", email: "ira@rizztix.example" },
  { name: "Ravi Das", role: "Employee", email: "ravi@rizztix.example" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(ACCOUNTS[0].email);
  const [password, setPassword] = useState(PASSWORD);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const account = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase());

  const signIn = (e: FormEvent) => {
    e.preventDefault();
    setNote("");
    setError("");

    if (!account || password !== PASSWORD) {
      setError("Email or password is incorrect.");
      return;
    }

    try {
      localStorage.setItem("rz-user", JSON.stringify(account));
    } catch {
      // storage blocked: continue without remembering the user
    }

    router.push("/Events");
  };

  return (
    <main className="lg-page">
      <form className="lg-card" onSubmit={signIn}>
        {/* logo file: public/RIZZTIX_LOGO.png */}
        <div className="lg-logo">
          <img src="/RIZZTIX_LOGO.png" alt="Rizztix" />
        </div>

        <h1>Welcome back</h1>
        <p className="lg-sub">Sign in to manage your clubs and events.</p>

        <label htmlFor="account">Demo account</label>
        <select
          id="account"
          value={account?.email ?? ""}
          onChange={(e) => {
            setEmail(e.target.value);
            setPassword(PASSWORD);
            setError("");
          }}
        >
          {!account && <option value="">Choose an account</option>}
          {ACCOUNTS.map((a) => (
            <option key={a.email} value={a.email}>
              {a.name} · {a.role}
            </option>
          ))}
        </select>

        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <p className="lg-error" role="alert">{error}</p>}

        <button type="submit" className="lg-submit">Sign in</button>

        <button
          type="button"
          className="lg-link"
          onClick={() => {
            setError("");
            setNote("Please ask your administrator to reset your password.");
          }}
        >
          Forgot password?
        </button>

        {note && <p className="lg-note" role="status">{note}</p>}
      </form>
    </main>
  );
}
