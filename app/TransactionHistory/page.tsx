"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, PanelLeft, RefreshCw, Search } from "lucide-react";

import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./TransactionHistory.css";

/* ---------- API settings ---------- */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const HISTORY_API = "/club/reports/sales/bookings";
const PAGE_SIZE = 50;

/* CHECK: use the same place where your login page saves the token */
const getToken = () => localStorage.getItem("accessToken") || "";

type Json = Record<string, unknown>;

async function apiGet(path: string): Promise<unknown> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) throw new Error("Session expired. Please log in again.");
    throw new Error(body?.message || `Request failed (${res.status})`);
  }
  return body;
}

/* ---------- tabs and columns ---------- */

type Tab = "history" | "tapx" | "refunds" | "refundLog";
type Column = { key: string; label: string };
type Row = Record<string, string>;

const TABS: { key: Tab; label: string; hasApi: boolean; columns: Column[] }[] = [
  {
    key: "history",
    label: "Transaction History",
    hasApi: true,
    columns: [
      { key: "reference", label: "Reference" },
      { key: "guest", label: "Guest" },
      { key: "amount", label: "Amount" },
      { key: "status", label: "Status" },
      { key: "gateway", label: "Gateway" },
      { key: "ticket", label: "Ticket" },
    ],
  },
  {
    key: "tapx",
    label: "Tapx",
    hasApi: false,
    columns: [
      { key: "ticket", label: "Ticket" },
      { key: "fee", label: "Fee" },
      { key: "status", label: "Status" },
    ],
  },
  {
    key: "refunds",
    label: "Refunds",
    hasApi: false,
    columns: [
      { key: "event", label: "Event" },
      { key: "mode", label: "Mode" },
      { key: "eligibility", label: "Eligibility" },
    ],
  },
  {
    key: "refundLog",
    label: "Refund log",
    hasApi: false,
    columns: [
      { key: "reference", label: "Reference" },
      { key: "amount", label: "Amount" },
      { key: "reason", label: "Reason" },
      { key: "status", label: "Status" },
    ],
  },
];

/* ---------- read the API response ----------
   CHECK: the Postman file has no sample responses, so these field
   names are guesses. Fix them after you see the real JSON.
-------------------------------------------- */

const LIST_KEYS = ["data", "result", "items", "rows", "bookings", "transactions", "orders", "docs"];

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function findList(body: unknown, depth = 0): Json[] | null {
  if (Array.isArray(body)) return body.filter(isObject);
  if (!isObject(body) || depth > 2) return null;

  for (const key of LIST_KEYS) {
    const list = findList(body[key], depth + 1);
    if (list) return list;
  }
  return null;
}

/* first non-empty value from paths like "buyer.name" */
function pick(item: Json, ...paths: string[]): string {
  for (const path of paths) {
    const value = path
      .split(".")
      .reduce<unknown>((v, k) => (isObject(v) ? v[k] : undefined), item);

    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

function toRow(item: Json): Row {
  return {
    club: pick(item, "clubName", "club.name", "event.clubid.name", "clubid.name"),
    reference: pick(item, "transactionId", "paymentId", "razorpay_payment_id", "cf_payment_id", "bookingRef", "orderNumber", "orderId", "_id"),
    guest: pick(item, "buyername", "buyerName", "guestName", "buyer.name", "user.fullname", "user.name", "userid.name", "name"),
    amount: pick(item, "amount", "totalAmount", "paidAmount"),
    status: pick(item, "paymentStatus", "status", "bookingStatus"),
    gateway: pick(item, "paymentGateway", "gateway", "paymentProvider", "paymentMethod", "offlinepaymentmethod"),
    ticket: pick(item, "ticketNumber", "ticketNo", "ticketId", "tickettype", "ticketType"),
  };
}

/* ---------- club access (from the logged-in user) ----------
   This only controls the screen. The API must check it too.
------------------------------------------------------------- */

type Club = { _id?: string; id?: string; name?: string };

function useClubAccess() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();

  const clubs = (accessibleClubs || []) as unknown as Club[];
  const restricted = Boolean(isClubRestricted);
  const picked = clubs.find(
    (c) => Boolean(selectedClub) && clubsMatch(c.name || "", selectedClub)
  );

  /* a picked club, else every own club (restricted), else all clubs */
  const wanted = picked ? [picked] : restricted ? clubs : [];

  return {
    ready: Boolean(user),
    restricted,
    idKey: wanted.map((c) => c._id || c.id || "").filter(Boolean).join(","),
    nameFilter: !restricted && !picked ? selectedClub || "" : "",
  };
}

const EMPTY = { key: "", page: 0, rows: [] as Row[], hasNext: false };

export default function TransactionHistoryPage() {
  const { ready, restricted, idKey, nameFilter } = useClubAccess();

  const [tab, setTab] = useState<Tab>("history");
  const [data, setData] = useState(EMPTY);
  const [request, setRequest] = useState({ key: "", page: 1 });
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const { columns, label, hasApi } = TABS.find((t) => t.key === tab) ?? TABS[0];

  /* a new key means: start the list again from page 1 */
  const key = `${idKey}|${reload}`;
  if (request.key !== key) {
    setRequest({ key, page: 1 });
    setData(EMPTY);
    setError("");
  }

  const page = request.key === key ? request.page : 1;
  const loading = !error && (data.key !== key || data.page < page);
  const canLoadMore = hasApi && !loading && !error && data.hasNext;

  /* load one page and add it to the list */
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    const load = async () => {
      try {
        const ids = idKey ? idKey.split(",") : [];
        if (restricted && !ids.length) throw new Error("No club is linked to your account.");

        const results = await Promise.all(
          (ids.length ? ids : [""]).map(async (clubId) => {
            const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
            if (clubId) query.set("clubId", clubId);

            const list = findList(await apiGet(`${HISTORY_API}?${query}`));
            if (!list) throw new Error("Unexpected API response. Check it in the Network tab.");

            if (process.env.NODE_ENV === "development") console.log("transaction sample:", list[0]);

            return { full: list.length >= PAGE_SIZE, rows: list.map(toRow) };
          })
        );

        if (cancelled) return;
        const incoming = results.flatMap((r) => r.rows);

        setData((prev) => {
          const old = page === 1 ? [] : prev.rows;
          /* skip repeats, so loading stops if the API ignores "page" */
          const seen = new Set(old.map((r) => JSON.stringify(r)));
          const fresh = incoming.filter((r) => !seen.has(JSON.stringify(r)));

          return {
            key,
            page,
            rows: [...old, ...fresh],
            hasNext: fresh.length > 0 && results.some((r) => r.full),
          };
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load data.");
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [ready, restricted, idKey, key, page]);

  /* load the next page when the end of the list comes on screen */
  useEffect(() => {
    if (!canLoadMore || !endRef.current) return;

    const observer = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      setRequest({ key, page: page + 1 });
    });

    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [canLoadMore, key, page, search]);

  const needle = search.trim().toLowerCase();
  const rows = hasApi && data.key === key ? data.rows : [];
  const visible = rows
    .filter((row) => !nameFilter || !row.club || clubsMatch(row.club, nameFilter))
    .filter((row) => columns.some((c) => (row[c.key] || "").toLowerCase().includes(needle)));

  const busy = hasApi && (loading || canLoadMore);

  let message = "";
  if (!hasApi) message = "API not available yet.";
  else if (busy) message = rows.length ? "Loading more..." : "Loading...";
  else if (!visible.length) message = error ? "Could not load the list." : "No results found.";

  const changeTab = (next: Tab) => {
    setTab(next);
    setSearch("");
  };

  return (
    <div className="tx-page">
      {/* top bar */}
      <header className="tx-topbar">
        <div className="tx-crumbs">
          <button type="button" className="tx-plain" aria-label="Toggle sidebar">
            <PanelLeft size={18} />
          </button>
          <span>Dashboard / Transaction History</span>
        </div>

        <label className="tx-global-search">
          <Search size={16} />
          <input type="search" placeholder="Search anything" aria-label="Search anything" />
        </label>

        <button type="button" className="tx-plain" aria-label="Notifications">
          <Bell size={18} />
        </button>
      </header>

      {/* tabs */}
      <div className="tx-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`tx-tab${tab === t.key ? " is-active" : ""}`}
            onClick={() => changeTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="tx-head">
        <h1>{label}</h1>

        {hasApi && (
          <button
            type="button"
            className="tx-btn tx-btn-primary"
            disabled={loading}
            onClick={() => setReload((n) => n + 1)}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        )}
      </div>

      {hasApi && error && <p role="alert">{error}</p>}

      <section className="tx-card">
        <div className="tx-filters">
          <input
            type="search"
            className="tx-input"
            placeholder="Search"
            aria-label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="tx-table-wrap">
          <table className="tx-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {visible.map((row, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.key}>{row[c.key] || "—"}</td>
                  ))}
                </tr>
              ))}

              {message && (
                <tr>
                  <td className="tx-empty" colSpan={columns.length}>
                    {message}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* when this comes on screen, the next rows load */}
        {hasApi && <div ref={endRef} style={{ height: 1 }} />}
      </section>
    </div>
  );
}
