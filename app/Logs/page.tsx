"use client";

import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import "./Logs.css";

/* =====================================================
   SIMPLE LOGS PAGE
   One table. Every column holds ONE value only.

   Columns : When · Who · What they did · Item · Before · After
   Filters : All · Price · Pax (guests) · Password · Login / logout · Logged in now
   Data    : static demo data below. Replace LOGS with your API.
   File    : app/Logs/page.tsx  ->  /Logs
===================================================== */

const LOCALE = "en-IN";
const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();

const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));

const initials = (name: string) =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

type Log = {
  id: number;
  ts: string;
  type: string;
  who: string;
  action: string;
  item: string;
  from: string;
  to: string;
};

/* type: price | pax | password | login | logout | failed
   who    = person's name only
   action = what they did (one short phrase)
   item   = the table / ticket / account it was done on */
const LOGS: Log[] = [
  { id: 1, ts: minsAgo(4), type: "login", who: "Thalaasa Employee", action: "Logged in", item: "Admin panel", from: "", to: "" },
  { id: 2, ts: minsAgo(9), type: "pax", who: "System Admin", action: "Changed pax", item: "Table H7", from: "4", to: "6" },
  { id: 3, ts: minsAgo(12), type: "logout", who: "Box Office", action: "Logged out", item: "Admin panel", from: "", to: "" },
  { id: 4, ts: minsAgo(14), type: "price", who: "System Admin", action: "Changed table price", item: "Table H7", from: "₹30,000", to: "₹35,000" },
  { id: 5, ts: minsAgo(21), type: "password", who: "Box Office", action: "Changed password", item: "Own account", from: "Hidden", to: "Hidden" },
  { id: 6, ts: minsAgo(35), type: "price", who: "Thalaasa Employee", action: "Changed ticket price", item: "VIP ticket", from: "₹2,500", to: "₹3,000" },
  { id: 7, ts: minsAgo(45), type: "failed", who: "Unknown", action: "Failed login", item: "admin@thalaasa.in", from: "", to: "" },
  { id: 8, ts: minsAgo(55), type: "pax", who: "Box Office", action: "Changed pax", item: "Table D21", from: "6", to: "4" },
  { id: 9, ts: minsAgo(70), type: "login", who: "System Admin", action: "Logged in", item: "Admin panel", from: "", to: "" },
  { id: 10, ts: minsAgo(120), type: "login", who: "Box Office", action: "Logged in", item: "Admin panel", from: "", to: "" },
  { id: 11, ts: minsAgo(150), type: "price", who: "System Admin", action: "Changed table price", item: "Table V3", from: "₹60,000", to: "₹72,000" },
  { id: 12, ts: minsAgo(200), type: "pax", who: "Thalaasa Employee", action: "Changed pax", item: "Table M9", from: "2", to: "1" },
  { id: 13, ts: minsAgo(300), type: "password", who: "System Admin", action: "Reset password", item: "Thalaasa Employee", from: "Hidden", to: "Hidden" },
  { id: 14, ts: minsAgo(360), type: "login", who: "Door Staff", action: "Logged in", item: "Admin panel", from: "", to: "" },
  { id: 15, ts: minsAgo(1500), type: "price", who: "System Admin", action: "Changed ticket price", item: "Early Bird ticket", from: "₹1,500", to: "₹1,800" },
  { id: 16, ts: minsAgo(2900), type: "pax", who: "System Admin", action: "Changed pax", item: "Table H5", from: "4", to: "8" },
];

const FILTERS = [
  { k: "all", t: "All" },
  { k: "price", t: "Price changes" },
  { k: "pax", t: "Pax (guests)" },
  { k: "password", t: "Password" },
  { k: "login", t: "Login / logout" },
  { k: "online", t: "Logged in now" },
];

const PAGE_SIZE = 10;

/* =====================================================
   THEME HELPERS (light / dark)
===================================================== */
const THEME_ATTRS = ["data-theme", "data-bs-theme", "data-mode", "data-color-scheme"];

const ancestorsOf = (el: HTMLElement | null) => {
  const list: HTMLElement[] = [];
  for (let n = el ? el.parentElement : null; n; n = n.parentElement) list.push(n);
  [document.body, document.documentElement].forEach((e) => e && !list.includes(e) && list.push(e));
  return list;
};

const detectDark = (el: HTMLElement | null) => {
  for (const node of ancestorsOf(el)) {
    for (const attr of THEME_ATTRS) {
      const v = node.getAttribute(attr);
      if (v) return /dark/i.test(v);
    }
    const cls = typeof node.className === "string" ? node.className : "";
    if (/(^|\s)(dark|dark-mode|dark-theme|theme-dark)(\s|$)/i.test(cls)) return true;
    if (/(^|\s)(light|light-mode|light-theme|theme-light)(\s|$)/i.test(cls)) return false;
  }
  return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
};

function useDarkMode(rootRef: RefObject<HTMLDivElement | null>) {
  const [dark, setDark] = useState(false);

  useLayoutEffect(() => {
    const update = () => setDark(detectDark(rootRef.current));
    update();

    const onClick = () => {
      setTimeout(update, 60);
      setTimeout(update, 400);
    };
    window.addEventListener("click", onClick);

    const observer = new MutationObserver(update);
    ancestorsOf(rootRef.current).forEach((el) =>
      observer.observe(el, { attributes: true, attributeFilter: ["class", "style", ...THEME_ATTRS] })
    );

    return () => {
      observer.disconnect();
      window.removeEventListener("click", onClick);
    };
  }, [rootRef]);

  return dark;
}

/* =====================================================
   PAGE
===================================================== */
function LogsView({ logs }: { logs: Log[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dark = useDarkMode(rootRef);

  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  // a new filter or search starts again from page 1
  const showFilter = (k: string) => {
    setFilter(k);
    setPage(1);
  };
  const search = (text: string) => {
    setQuery(text);
    setPage(1);
  };

  const sorted = useMemo(() => [...logs].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)), [logs]);

  /* a person is "logged in now" when their latest login/logout entry is a login */
  const { onlineIds, onlineNames } = useMemo(() => {
    const latest = new Map<string, Log>();
    sorted.forEach((r) => {
      if ((r.type === "login" || r.type === "logout") && !latest.has(r.who)) latest.set(r.who, r);
    });
    const live = [...latest.values()].filter((r) => r.type === "login");
    return { onlineIds: new Set(live.map((r) => r.id)), onlineNames: new Set(live.map((r) => r.who)) };
  }, [sorted]);

  const countOf = (k: string) => {
    if (k === "all") return sorted.length;
    if (k === "online") return onlineIds.size;
    if (k === "login") return sorted.filter((r) => ["login", "logout", "failed"].includes(r.type)).length;
    return sorted.filter((r) => r.type === k).length;
  };

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return sorted.filter((r) => {
      if (filter === "online" && !onlineIds.has(r.id)) return false;
      if (filter === "login" && !["login", "logout", "failed"].includes(r.type)) return false;
      if (["price", "pax", "password"].includes(filter) && r.type !== filter) return false;
      if (needle && !`${r.who} ${r.action} ${r.item} ${r.from} ${r.to}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [sorted, filter, query, onlineIds]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const start = rows.length ? (cur - 1) * PAGE_SIZE : 0;
  const slice = rows.slice(start, start + PAGE_SIZE);

  return (
    <div ref={rootRef} className={`log-page${dark ? " log-dark" : ""}`}>
      <div className="log-app">
        <header className="log-top">
          <h1>
            Activity <em>Logs</em>
          </h1>
          <p>
            Who changed what, and when.{" "}
            <span className="log-now">
              <i /> {onlineNames.size} {onlineNames.size === 1 ? "person is" : "people are"} logged in now
            </span>
          </p>
        </header>

        <div className="log-bar">
          <div className="log-pills" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button
                key={f.k}
                type="button"
                aria-pressed={filter === f.k}
                className={`log-pill${filter === f.k ? " is-on" : ""}`}
                onClick={() => showFilter(f.k)}
              >
                {f.t}
                <span>{countOf(f.k)}</span>
              </button>
            ))}
          </div>

          <label className="log-search">
            <Search size={16} />
            <input
              aria-label="Search logs"
              placeholder="Search name or item"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => search("")}>
                <X size={14} />
              </button>
            )}
          </label>
        </div>

        <section className="log-card">
          <div className="log-wrap">
            <table className="log-table">
              <colgroup>
                <col className="c-when" />
                <col className="c-who" />
                <col className="c-what" />
                <col className="c-item" />
                <col className="c-val" />
                <col className="c-val" />
              </colgroup>

              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>What they did</th>
                  <th>Item</th>
                  <th>Before</th>
                  <th>After</th>
                </tr>
              </thead>

              <tbody>
                {slice.map((r) => (
                  <tr key={r.id} className={`log-row t-${r.type}`}>
                    <td data-label="When">{fmtTime(r.ts)}</td>

                    <td data-label="Who">
                      <div className="log-who">
                        <span className="log-avatar">
                          {initials(r.who)}
                          {onlineNames.has(r.who) && <i title="Logged in now" />}
                        </span>
                        <span className="log-name">{r.who}</span>
                      </div>
                    </td>

                    <td data-label="What they did" className="log-action">
                      {r.action}
                    </td>

                    <td data-label="Item">{r.item}</td>

                    <td data-label="Before">
                      {r.from ? <span className="log-chip old">{r.from}</span> : <span className="log-dash">—</span>}
                    </td>

                    <td data-label="After">
                      {r.to ? <span className="log-chip new">{r.to}</span> : <span className="log-dash">—</span>}
                    </td>
                  </tr>
                ))}

                {slice.length === 0 && (
                  <tr className="log-none">
                    <td colSpan={6}>No logs found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <footer className="log-foot">
            <span>{rows.length ? `Showing ${start + 1}–${start + slice.length} of ${rows.length}` : "0 logs"}</span>

            <div className="log-pager">
              <button type="button" aria-label="Previous page" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span>
                Page {cur} of {pages}
              </span>
              <button type="button" aria-label="Next page" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}
/* The times depend on "now", so draw the page only in the browser */
const noSubscribe = () => () => {};

export default function LogsPage() {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  return mounted ? <LogsView logs={LOGS} /> : null;
}
