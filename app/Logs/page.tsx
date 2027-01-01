"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Search, X } from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./Logs.css";

/* =====================================================
   LOGS PAGE (live data)
   API : GET /club/manager/activity?clubId=&page=&limit=
   Env : NEXT_PUBLIC_API_URL (set it in .env.local)
===================================================== */

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "accessToken"; // change if your app saves the token under another name
const API_LIMIT = 100;
const MAX_API_PAGES = 10;
const LOCALE = "en-IN";

const fmtTime = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
};

const initials = (name: string) =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

type Log = {
  id: string;
  ts: string;
  type: string;
  club: string;
  who: string;
  userKey: string;
  action: string;
  item: string;
  from: string;
  to: string;
};

/* =====================================================
   API -> TABLE ROW
   Adjust the field names here to match your response.
===================================================== */
type Rec = Record<string, unknown>;

const obj = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});

const text = (...values: unknown[]) => {
  for (const v of values) {
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
};

const findList = (json: unknown): unknown[] => {
  if (Array.isArray(json)) return json;
  const o = obj(json);
  for (const key of ["data", "activity", "activities", "logs", "items", "docs", "results"]) {
    const list = key in o ? findList(o[key]) : [];
    if (list.length) return list;
  }
  return [];
};

const typeOf = (words: string) => {
  const w = words.toLowerCase();
  if (/password/.test(w)) return "password";
  if (/fail/.test(w) && /log.?in/.test(w)) return "failed";
  if (/log.?out/.test(w)) return "logout";
  if (/log.?in/.test(w)) return "login";
  if (/price|amount/.test(w)) return "price";
  if (/pax|party.?size|guest.?count/.test(w)) return "pax";
  return "other";
};

const toLog = (raw: unknown, clubName: string, clubNames: Map<string, string>): Log => {
  const r = obj(raw);
  const user = obj(r.user || r.actor || r.performedBy || r.userId);
  const club = obj(r.club || r.clubId);
  const meta = obj(r.meta || r.metadata || r.details);

  const message = text(r.action, r.message, r.description, r.title, r.type) || "Activity";
  const type = typeOf(`${text(r.type)} ${message}`);

  /* keep ONE value per column */
  // "Changed price of Table H7 from 30000 to 35000" -> action | item | before | after
  const found = type === "price" || type === "pax" ? message.match(/\s+from\s+(\S+)\s+to\s+(\S+?)[.,]?(?=\s|$)/i) : null;
  const change = found && /\d/.test(found[1]) && /\d/.test(found[2]) ? found : null;
  const table = message.match(/\btable\s+[A-Z]*-?\d+\b/i);

  let action = change ? message.slice(0, change.index) : message;
  if (/^[A-Z0-9_.]+$/.test(action) || /^[a-z0-9]+(_[a-z0-9]+)+$/.test(action)) {
    const words = action.replace(/[_.]+/g, " ").toLowerCase();
    action = words.charAt(0).toUpperCase() + words.slice(1);
  }

  const changes = obj(Array.isArray(r.changes) ? r.changes[0] : r.changes);
  const value = (...values: unknown[]) =>
    text(...values.map((v) => text(v, obj(v).price, obj(v).unitPrice, obj(v).amount, obj(v).partySize, obj(v).pax)));

  const item = text(
    r.item,
    r.target,
    r.entityName,
    meta.item,
    meta.tableLabel,
    meta.ticketType,
    table?.[0],
    r.entityType
  );
  const who =
    text(user.fullname, user.name, r.userName, r.actorName, r.performedByName, user.email) || "Unknown";
  const ts = text(r.createdAt, r.timestamp, r.ts, r.date);
  const clubId = text(club._id, r.clubId, r.clubid);

  return {
    id: text(r._id, r.id) || `${ts}|${who}|${action}|${item}`,
    ts,
    type,
    club: text(club.name, r.clubName, clubNames.get(clubId), clubName),
    who,
    userKey: text(user._id, r.userId, r.actorId, who),
    action,
    item: item || "—",
    from: value(r.from, r.before, r.oldValue, meta.from, meta.before, meta.oldValue, changes.from, changes.before, change?.[1]),
    to: value(r.to, r.after, r.newValue, meta.to, meta.after, meta.newValue, changes.to, changes.after, change?.[2]),
  };
};

type ClubRef = { id: string; name: string };

async function fetchLogs(targets: ClubRef[], clubNames: Map<string, string>, signal: AbortSignal) {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing in .env.local");

  const token = localStorage.getItem(TOKEN_KEY);
  const found = new Map<string, Log>();

  for (const target of targets) {
    for (let page = 1; page <= MAX_API_PAGES; page++) {
      const params = new URLSearchParams({ page: String(page), limit: String(API_LIMIT) });
      if (target.id) params.set("clubId", target.id);

      const res = await fetch(`${API_URL}/club/manager/activity?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal,
        cache: "no-store",
      });
      if (res.status === 401) throw new Error("Session expired. Please log in again.");
      if (res.status === 403) throw new Error("You do not have access to these logs.");
      if (!res.ok) throw new Error(`Could not load logs (${res.status}).`);

      const before = found.size;
      findList(await res.json()).forEach((raw) => {
        const log = toLog(raw, target.name, clubNames);
        found.set(log.id, log);
      });
      if (found.size === before) break; // no more new records
    }
  }

  return [...found.values()];
}

const FILTERS = [
  { k: "all", t: "All" },
  { k: "price", t: "Price changes" },
  { k: "pax", t: "Pax (guests)" },
  { k: "password", t: "Password" },
  { k: "login", t: "Login / logout" },
  { k: "online", t: "Logged in now" },
];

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
   CLUB ACCESS (from the logged-in user)
   This only controls the screen. The API must check it too.
===================================================== */
function useClubFilter() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();

  const clubs: ClubRef[] = (accessibleClubs || [])
    .map((c) => {
      const o = c as unknown as Rec;
      return { id: text(o._id, o.id), name: text(o.name) };
    })
    .filter((c) => c.name);

  const names = clubs.map((c) => c.name);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
  const locked = restricted && names.length === 1;
  const picked = names.find((n) => Boolean(selectedClub) && clubsMatch(n, selectedClub));
  const activeClub = locked ? names[0] : picked || (restricted ? "" : selectedClub || "");

  const isShown = (club: string) => {
    if (restricted && !names.some((n) => clubsMatch(n, club))) return false;
    return !activeClub || clubsMatch(club, activeClub);
  };

  return { ready: Boolean(user), clubs, names, restricted, activeClub, isShown };
}

/* =====================================================
   PAGE
===================================================== */
function LogsView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dark = useDarkMode(rootRef);

  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  const { ready, clubs, names, restricted, activeClub, isShown } = useClubFilter();

  /* ---------- load from backend ---------- */
  const wanted = activeClub ? clubs.filter((c) => clubsMatch(c.name, activeClub)) : restricted ? clubs : [];
  const targets = wanted.length ? wanted : [{ id: "", name: restricted ? activeClub || names[0] || "" : activeClub }];
  const requestKey = JSON.stringify({ targets, clubs });

  const [result, setResult] = useState<{ key: string; logs: Log[]; error: string }>({
    key: "",
    logs: [],
    error: "",
  });

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const request = JSON.parse(requestKey) as { targets: ClubRef[]; clubs: ClubRef[] };
    const clubNames = new Map(request.clubs.map((c) => [c.id, c.name]));

    fetchLogs(request.targets, clubNames, controller.signal)
      .then((logs) => setResult({ key: requestKey, logs, error: "" }))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setResult({ key: requestKey, logs: [], error: e instanceof Error ? e.message : "Could not load logs." });
      });

    return () => controller.abort();
  }, [ready, requestKey]);

  const loading = result.key !== requestKey;

  const clubColumn = !activeClub && (!restricted || names.length > 1);

  const all = useMemo(
    () => [...result.logs].sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0)),
    [result.logs]
  );
  const sorted = loading ? [] : all.filter((r) => isShown(r.club));

  /* a person is "logged in now" when their latest login/logout entry is a login */
  const latest = new Map<string, Log>();
  (loading ? [] : all).forEach((r) => {
    if ((r.type === "login" || r.type === "logout") && !latest.has(r.userKey)) latest.set(r.userKey, r);
  });
  const liveHere = [...latest.values()].filter((r) => r.type === "login" && isShown(r.club));
  const onlineIds = new Set(liveHere.map((r) => r.id));
  const onlineUsers = new Set(liveHere.map((r) => r.userKey));

  const countOf = (k: string) => {
    if (k === "all") return sorted.length;
    if (k === "online") return onlineIds.size;
    if (k === "login") return sorted.filter((r) => ["login", "logout", "failed"].includes(r.type)).length;
    return sorted.filter((r) => r.type === k).length;
  };

  const needle = query.trim().toLowerCase();
  const rows = sorted.filter((r) => {
    if (filter === "online" && !onlineIds.has(r.id)) return false;
    if (filter === "login" && !["login", "logout", "failed"].includes(r.type)) return false;
    if (["price", "pax", "password"].includes(filter) && r.type !== filter) return false;
    if (needle && !`${r.club} ${r.who} ${r.action} ${r.item} ${r.from} ${r.to}`.toLowerCase().includes(needle)) return false;
    return true;
  });

  if (!ready) return <div ref={rootRef} className="log-page" />;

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
              <i /> {onlineUsers.size} {onlineUsers.size === 1 ? "person is" : "people are"} logged in now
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
                onClick={() => setFilter(f.k)}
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
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                <X size={14} />
              </button>
            )}
          </label>
        </div>

        <section className="log-card">
          {/* all rows in one scrolling box; it jumps to the top when the view changes */}
          <div
            key={`${filter}|${query}|${activeClub}`}
            className="log-wrap"
            style={{ maxHeight: "65vh", overflowY: "auto" }}
          >
            <table className="log-table">
              <colgroup>
                <col className="c-when" />
                <col className="c-who" />
                {clubColumn && <col style={{ width: "13%" }} />}
                <col className="c-what" />
                <col className="c-item" />
                <col className="c-val" />
                <col className="c-val" />
              </colgroup>

              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  {clubColumn && <th>Club</th>}
                  <th>What they did</th>
                  <th>Item</th>
                  <th>Before</th>
                  <th>After</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={`log-row t-${r.type}`}>
                    <td data-label="When">{fmtTime(r.ts)}</td>

                    <td data-label="Who">
                      <div className="log-who">
                        <span className="log-avatar">
                          {initials(r.who)}
                          {onlineUsers.has(r.userKey) && <i title="Logged in now" />}
                        </span>
                        <span className="log-name">{r.who}</span>
                      </div>
                    </td>

                    {clubColumn && <td data-label="Club">{r.club || "—"}</td>}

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

                {rows.length === 0 && (
                  <tr className="log-none">
                    <td colSpan={clubColumn ? 7 : 6}>
                      {loading ? "Loading logs..." : result.error || "No logs found."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <footer className="log-foot">
            <span>
              {rows.length} {rows.length === 1 ? "log" : "logs"}
            </span>
          </footer>
        </section>
      </div>
    </div>
  );
}

/* Draw the page only in the browser (token and theme live there) */
const noSubscribe = () => () => {};

export default function LogsPage() {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  return mounted ? <LogsView /> : null;
}
