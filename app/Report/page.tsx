"use client";

import { startTransition, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./Report.css";

/* =====================================================
   SALES REPORT (live data)
   Env : NEXT_PUBLIC_API_URL (.env.local)
   A value the API does not send is shown as "—".
===================================================== */
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "accessToken"; // change if your app saves the token under another name

/* change the right side if your backend expects other values */
const EVENT_TYPE_PARAM: Record<string, string> = { Ongoing: "ONGOING", Upcoming: "UPCOMING", Past: "PAST" };
const CHANNEL_PARAM: Record<string, string> = {
  Online: "ONLINE", Offline: "OFFLINE", "On Ground": "ON_GROUND", Guestlist: "GUESTLIST",
};

const EVENT_TYPES = ["All Types", "Ongoing", "Upcoming", "Past"];
const CHANNEL_LIST = ["All Channels", "Online", "Offline", "On Ground", "Guestlist"];
const ALL_EVENTS = "All Events";
const ALL_STAFF = "All Employees";
const COLORS = ["#d9a3d6", "#f4bb92", "#a8a2f5", "#f2a0b8"];

/* ---------- reading API responses ---------- */
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const rec = (v: unknown): Rec => (isRec(v) ? v : {});
const norm = (k: string) => k.replace(/[_\s-]/g, "").toLowerCase();

/* looks for the first matching key, nearest level first (does not go inside lists) */
const find = (json: unknown, keys: string[], ok: (v: unknown) => boolean): unknown => {
  const queue: unknown[] = [json];
  while (queue.length) {
    const node = rec(queue.shift());
    for (const key of keys) {
      const hit = Object.keys(node).find((k) => norm(k) === norm(key));
      if (hit && ok(node[hit])) return node[hit];
    }
    queue.push(...Object.values(node).filter(isRec));
  }
  return undefined;
};

const isNum = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v));
const isText = (v: unknown) => (typeof v === "string" && v.trim() !== "") || typeof v === "number";
const num = (json: unknown, ...keys: string[]): number | null => {
  const v = find(json, keys, isNum);
  return v === undefined ? null : Number(v);
};
const str = (json: unknown, ...keys: string[]) => String(find(json, keys, isText) ?? "");

/* a list, or an object such as { online: {...}, offline: {...} } turned into a list */
const list = (json: unknown, ...keys: string[]): Rec[] => {
  const v = find(json, keys, (x) => Array.isArray(x) || isRec(x));
  if (Array.isArray(v)) return v.filter(isRec);
  return Object.entries(rec(v)).map(([name, x]) => (isRec(x) ? { name, ...x } : { name, count: x }));
};
/* the main list of a response */
const rowsOf = (json: unknown, ...keys: string[]): Rec[] => {
  if (Array.isArray(json)) return json.filter(isRec);
  const v = find(json, [...keys, "items", "docs", "results", "data"], Array.isArray);
  return Array.isArray(v) ? v.filter(isRec) : [];
};

/* ---------- requests ---------- */
async function apiGet(path: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<unknown> {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing in .env.local");
  const token = localStorage.getItem(TOKEN_KEY);
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const res = await fetch(`${API_URL}${path}${search ? `?${search}` : ""}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
    signal,
  });
  if (res.status === 401) throw new Error("Session expired. Please log in again.");
  if (res.status === 403) throw new Error("You do not have access to this report.");
  if (!res.ok) throw new Error(`Could not load data (${res.status}).`);
  return res.json();
}

async function getLines(params: Record<string, string>, signal: AbortSignal) {
  const all = new Map<string, Rec>();
  for (let page = 1; page <= 20; page++) {
    const json = await apiGet("/club/reports/table-bookings/lines", { ...params, page: String(page), limit: "100" }, signal);
    const before = all.size;
    rowsOf(json, "lines", "bookings").forEach((r) => all.set(str(r, "_id", "id", "bookingRef") || JSON.stringify(r), r));
    if (all.size === before) break;
  }
  return [...all.values()];
}

type Report = { key: string; error: string; sales: unknown; tables: unknown; lines: Rec[]; ticketStatus: unknown; warn: string };
type Query = { id: number; params: Record<string, string> };

const inr = (n: number | null, d = 0) =>
  n === null ? "—" : "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const show = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-IN"));
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const PRESETS = ["Today", "Last 7 days", "This month", "Last month"];

const toDate = (v: string) => {
  const [y, m, d] = v.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const shortDate = (v: string) => {
  const d = toDate(v);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
};
const presetRange = (key: string): [string, string] => {
  const n = new Date();
  const y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
  const range = key === "Today" ? [n, n] : key === "Last 7 days" ? [new Date(y, m, d - 6), n]
    : key === "This month" ? [new Date(y, m, 1), new Date(y, m + 1, 0)]
    : [new Date(y, m - 1, 1), new Date(y, m, 0)];
  return [iso(range[0]), iso(range[1])];
};

/* keeps a popup inside the page: shifts it sideways, or opens it upwards */
function usePlacement() {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const place = () => {
      el.style.marginLeft = "0px";
      el.classList.remove("up");

      const pop = el.getBoundingClientRect();
      const field = el.parentElement!.getBoundingClientRect();
      const page = (el.closest(".rp") ?? document.body).getBoundingClientRect();

      const over = pop.right - (page.right - 10);
      if (over > 0) el.style.marginLeft = `${-Math.min(over, pop.left - page.left - 10)}px`;

      if (pop.bottom > window.innerHeight - 8) {
        if (field.top > pop.height + 16) el.classList.add("up");
        else el.scrollIntoView({ block: "nearest" });
      }
    };

    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  return ref;
}

/* ---------- club from the sidebar and login ----------
   This only controls the screen, the API must check it too.
------------------------------------------------------ */
type Club = { id: string; name: string };

function useClubFilter() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [picked, setPicked] = useState<string | null>(null);
  const [fetched, setFetched] = useState<Club[]>([]);
  const ready = Boolean(user);

  const toClub = (c: unknown): Club => ({ id: str(rec(c), "_id", "id"), name: str(rec(c), "name") });

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    apiGet("/club/list", {}, controller.signal)
      .then((json) => setFetched(rowsOf(json, "clubs").map(toClub).filter((c) => c.id && c.name)))
      .catch(() => {});
    return () => controller.abort();
  }, [ready]);

  const own = ((accessibleClubs || []) as unknown[]).map(toClub).filter((c) => c.name);
  const names = own.length ? own.map((c) => c.name) : isClubRestricted ? [] : fetched.map((c) => c.name);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
  const locked = restricted && names.length === 1;
  const allLabel = restricted ? "All my clubs" : "All clubs";
  const sideClub =
    names.find((n) => Boolean(selectedClub) && clubsMatch(n, selectedClub)) ||
    (restricted ? "" : selectedClub) || allLabel;

  const [seen, setSeen] = useState(sideClub);
  if (seen !== sideClub) {
    setSeen(sideClub);
    setPicked(null);
  }

  const club = locked ? names[0] : picked ?? sideClub;
  const clubId =
    club === allLabel ? "" : [...own, ...fetched].find((c) => c.id && clubsMatch(c.name, club))?.id ?? "";

  return {
    ready,
    club,
    clubId,
    /* a club is chosen but its id is not known yet: do not load every club by mistake */
    idMissing: club !== allLabel && !clubId,
    locked,
    allLabel,
    options: locked ? names : [allLabel, ...names],
    pickClub: setPicked,
  };
}

type Option = { label: string; id: string };

/* two entries with the same name must still be separate options */
const unique = (options: Option[]) => {
  const seen = new Map<string, number>();
  return options.map((o) => {
    const n = (seen.get(o.label) ?? 0) + 1;
    seen.set(o.label, n);
    return n > 1 ? { ...o, label: `${o.label} (${n})` } : o;
  });
};

function useEvents(ready: boolean, clubId: string, type: string): Option[] {
  const [events, setEvents] = useState<Rec[]>([]);
  const [now, setNow] = useState(0);

  useEffect(() => {
    startTransition(() => setNow(Date.now()));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    Promise.allSettled(
      ["/event/currentEvents", "/event/pastEvents"].map((p) => apiGet(p, {}, controller.signal))
    ).then((results) => {
      if (controller.signal.aborted) return;
      setEvents(
        results.flatMap((r, i) =>
          r.status === "fulfilled" ? rowsOf(r.value, "events").map((e): Rec => ({ ...e, isPast: i === 1 })) : []
        )
      );
    });
    return () => controller.abort();
  }, [ready]);

  return unique(
    events
      .filter((e) => {
        const eventClub = str(rec(e.clubid), "_id") || (typeof e.clubid === "string" ? e.clubid : "");
        if (clubId && eventClub && eventClub !== clubId) return false;
        if (type === "Past") return Boolean(e.isPast);
        if (type === "Upcoming") return !e.isPast && Date.parse(String(e.startdatetime)) > now;
        if (type === "Ongoing") return !e.isPast && !(Date.parse(String(e.startdatetime)) > now);
        return true;
      })
      .map((e) => {
        const start = new Date(String(e.startdatetime));
        const title = String(e.title ?? e.name ?? "Event");
        return {
          id: String(e._id ?? e.id ?? ""),
          label: Number.isNaN(start.getTime()) ? title : `${title} (${shortDate(iso(start))})`,
        };
      })
      .filter((o) => o.id)
  );
}

function useStaff(clubId: string): Option[] {
  const [data, setData] = useState<{ clubId: string; staff: Option[] }>({ clubId: "", staff: [] });

  useEffect(() => {
    if (!clubId) return;
    const controller = new AbortController();
    Promise.allSettled(
      ["employee", "cashier", "operator"].map((role) =>
        apiGet(`/club/${role}/club/${clubId}/${role}s`, {}, controller.signal)
      )
    ).then((results) => {
      if (controller.signal.aborted) return;
      const people = new Map<string, string>();
      results.forEach((r) => {
        if (r.status !== "fulfilled") return;
        rowsOf(r.value, "employees", "cashiers", "operators", "users").forEach((p) => {
          const person = isRec(p.user) ? p.user : p;
          const id = str(person, "_id", "id");
          const name =
            str(person, "fullname", "name") ||
            `${str(person, "firstname")} ${str(person, "lastname")}`.trim() ||
            str(person, "email");
          if (id && name) people.set(id, name);
        });
      });
      setData({ clubId, staff: unique([...people].map(([id, label]) => ({ id, label }))) });
    });
    return () => controller.abort();
  }, [clubId]);

  return clubId && data.clubId === clubId ? data.staff : [];
}

/* ---------- dropdown ---------- */

function Menu({ label, options, value, onPick }: { label: string; options: string[]; value: string; onPick: (v: string) => void }) {
  const ref = usePlacement();

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, [ref]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const items = Array.from(e.currentTarget.querySelectorAll("button"));
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1
      : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next].focus();
  };

  return (
    <div className="rp-pop rp-menu" role="listbox" aria-label={label} ref={ref} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o} type="button" role="option" aria-selected={o === value}
          className={`rp-option${o === value ? " picked" : ""}`} onClick={() => onPick(o)}>
          <span>{o}</span>
          {o === value && <Check size={16} strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}

/* ---------- calendar ---------- */

function Calendar({ side, from, to, onChange, onDone }: {
  side: "from" | "to";
  from: string;
  to: string;
  onChange: (from: string, to: string, next?: "to") => void;
  onDone: () => void;
}) {
  const ref = usePlacement();
  const [month, setMonth] = useState(() => toDate(side === "from" ? from : to));
  const y = month.getFullYear();
  const m = month.getMonth();
  const blanks = (new Date(y, m, 1).getDay() + 6) % 7;

  /* always 6 rows, so the popup does not jump when the month changes */
  const cells = Array.from({ length: 42 }, (_, i) => new Date(y, m, i - blanks + 1));

  const pick = (day: string) => {
    if (side === "from") onChange(day, day > to ? day : to, "to");
    else onChange(day < from ? day : from, day);
  };

  return (
    <div className="rp-pop rp-calendar" role="dialog" aria-label="Choose date" ref={ref}>
      <div className="rp-presets">
        {PRESETS.map((p) => (
          <button key={p} type="button" className="rp-preset" onClick={() => {
            const [a, b] = presetRange(p);
            onChange(a, b);
            setMonth(toDate(a));
          }}>{p}</button>
        ))}
      </div>

      <div className="rp-month">
        <div className="rp-month-head">
          <button type="button" className="rp-nav" aria-label="Previous month" onClick={() => setMonth(new Date(y, m - 1, 1))}>
            <ChevronLeft size={16} />
          </button>
          <strong>{MONTHS[m]} {y}</strong>
          <button type="button" className="rp-nav" aria-label="Next month" onClick={() => setMonth(new Date(y, m + 1, 1))}>
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="rp-week">{WEEK.map((d) => <span key={d}>{d}</span>)}</div>

        <div className="rp-days">
          {cells.map((date) => {
            const day = iso(date);
            const other = date.getMonth() !== m;
            const mark = other ? " other"
              : `${day === from ? " start" : ""}${day === to ? " end" : ""}${day > from && day < to ? " between" : ""}`;
            return (
              <button key={day} type="button" className={`rp-day${mark}`} tabIndex={other ? -1 : 0}
                aria-label={shortDate(day)} aria-pressed={!other && (day === from || day === to)}
                onClick={() => pick(day)}>
                {date.getDate()}
              </button>
            );
          })}
        </div>

        <div className="rp-month-foot">
          <small>{side === "from" ? "Pick the start date" : "Pick the end date"}</small>
          <button type="button" className="rp-done" onClick={onDone}>Done</button>
        </div>
      </div>
    </div>
  );
}

function Card({ title, side, className = "", children }: { title?: string; side?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`rp-card ${className}`}>
      {title && <div className="rp-title"><h3>{title}</h3>{side}</div>}
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="rp-tbl">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
          {!rows.length && <tr><td colSpan={head.length}>Nothing found.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

type Point = { label: string; total: number; parts: (number | null)[] };

function Trend({ data }: { data: Point[] }) {
  const [span, setSpan] = useState(12);
  const [act, setAct] = useState<number | null>(null);
  const shown = data.slice(-span);
  const a = Math.min(act ?? shown.length - 1, shown.length - 1);
  const step = Math.max(1, Math.ceil(Math.max(...shown.map((d) => d.total), 0) / 6));
  const x = (i: number) => (shown.length < 2 ? 620 : 60 + (i / (shown.length - 1)) * 1120);
  const y = (v: number) => 250 - (v / (step * 6)) * 230;
  const line = shown.map((d, i) => {
    if (!i) return `M${x(0)} ${y(d.total)}`;
    const c = (x(i - 1) + x(i)) / 2;
    return `C${c} ${y(shown[i - 1].total)},${c} ${y(d.total)},${x(i)} ${y(d.total)}`;
  }).join(" ");
  const cur = shown[a];
  const band = 1120 / Math.max(1, shown.length - 1);

  return (
    <Card title="Yearly Sales Trends" side={
      <div className="rp-pills">
        {[3, 6, 12].map((n) => (
          <button key={n} className={span === n ? "on" : ""} onClick={() => { setSpan(n); setAct(null); }}>
            {n === 12 ? "1Y" : `${n}M`}
          </button>
        ))}
      </div>
    }>
      {!cur ? (
        <small>No monthly data was returned by the API.</small>
      ) : (
        <div className="rp-chart">
          <svg viewBox="0 0 1200 280">
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <g key={n}>
                <line x1="60" x2="1180" y1={y(n * step)} y2={y(n * step)} />
                <text x="48" y={y(n * step) + 4} textAnchor="end">₹{Intl.NumberFormat("en", { notation: "compact" }).format(n * step)}</text>
              </g>
            ))}
            <path className="area" d={`${line} L${x(shown.length - 1)} 250 L${x(0)} 250Z`} />
            <path className="line" d={line} />
            {shown.map((d, i) => (
              <g key={`${d.label}-${i}`} onMouseEnter={() => setAct(i)} onClick={() => setAct(i)}>
                <rect x={x(i) - band / 2} y="0" width={band} height="280" />
                <text x={x(i)} y="272" textAnchor="middle">{d.label}</text>
              </g>
            ))}
            <circle cx={x(a)} cy={y(cur.total)} r="7" />
          </svg>
          <div className="rp-tip" style={{ left: `${Math.min(82, Math.max(2, x(a) / 12 - 8))}%` }}>
            <small>{cur.label}</small>
            <strong>{inr(cur.total)}</strong>
            {["Online", "Offline", "On Ground", "Guestlist"].map((l, i) => (
              <p key={l}><span>{l}</span><b>{inr(cur.parts[i])}</b></p>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function ReportPage() {
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [eventPick, setEventPick] = useState(ALL_EVENTS);
  const [channel, setChannel] = useState(CHANNEL_LIST[0]);
  const [staffPick, setStaffPick] = useState(ALL_STAFF);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState<Query | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [tab, setTab] = useState("Overview");
  const [q, setQ] = useState("");
  const [popup, setPopup] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const [start, end] = presetRange("This month");
    startTransition(() => {
      setFrom(start);
      setTo(end);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-field]")) setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const { ready, club, clubId, idMissing, locked, allLabel, options: clubOptions, pickClub } = useClubFilter();
  const events = useEvents(ready, clubId, eventType);
  const staff = useStaff(clubId);

  /* a choice that no longer exists falls back to "All" */
  const eventOption = events.find((e) => e.label === eventPick);
  const staffOption = staff.find((s) => s.label === staffPick);
  const eventLabel = eventOption?.label ?? ALL_EVENTS;
  const staffLabel = staffOption?.label ?? ALL_STAFF;

  /* the sidebar club changed: the loaded report belongs to the old club */
  const [shownClub, setShownClub] = useState(club);
  if (shownClub !== club) {
    setShownClub(club);
    setQuery(null);
    setPopup(false);
  }

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const { signal } = controller;
    const key = String(query.id);
    const p = query.params;

    Promise.allSettled([
      apiGet("/club/reports/sales", p, signal),
      apiGet("/club/reports/table-bookings", p, signal),
      getLines(p, signal),
      p.eventId ? apiGet(`/event/ticketStatusByEvent/${p.eventId}`, {}, signal) : Promise.resolve(null),
    ]).then(([sales, tables, lines, ticketStatus]) => {
      if (signal.aborted) return;
      const failed = [sales, tables, lines].find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      const message = failed?.reason instanceof Error ? failed.reason.message : "";
      setReport({
        key,
        error: sales.status === "rejected" && tables.status === "rejected" ? message || "Could not load the report." : "",
        warn: message,
        sales: sales.status === "fulfilled" ? sales.value : null,
        tables: tables.status === "fulfilled" ? tables.value : null,
        lines: lines.status === "fulfilled" ? lines.value : [],
        ticketStatus: ticketStatus.status === "fulfilled" ? ticketStatus.value : null,
      });
    });
    return () => controller.abort();
  }, [query]);

  const load = () => {
    setOpen(null);
    setQuery({
      id: (query?.id ?? 0) + 1 + Date.now(),
      params: {
        clubId,
        eventId: eventOption?.id ?? "",
        eventType: EVENT_TYPE_PARAM[eventType] ?? "",
        saleChannel: CHANNEL_PARAM[channel] ?? "",
        soldByUserId: staffOption?.id ?? "",
        dateFrom: from,
        dateTo: to,
      },
    });
  };

  const reset = () => {
    const [a, b] = presetRange("This month");
    setEventType(EVENT_TYPES[0]);
    setEventPick(ALL_EVENTS);
    setChannel(CHANNEL_LIST[0]);
    setStaffPick(ALL_STAFF);
    pickClub(null);
    setFrom(a);
    setTo(b);
    setQuery(null);
    setOpen(null);
  };

  const escape = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") return;
    setOpen(null);
    e.currentTarget.querySelector("button")?.focus();
  };

  const fields = [
    { label: "Club (admin)", value: club, options: clubOptions, pick: pickClub },
    { label: "Event type", value: eventType, options: EVENT_TYPES, pick: setEventType },
    { label: "Event", value: eventLabel, options: [ALL_EVENTS, ...events.map((e) => e.label)], pick: setEventPick },
    { label: "Sale channel", value: channel, options: CHANNEL_LIST, pick: setChannel },
    { label: "Sold by (employee)", value: staffLabel, options: [ALL_STAFF, ...staff.map((s) => s.label)], pick: setStaffPick },
  ];
  const applied = [
    club !== allLabel,
    eventType !== EVENT_TYPES[0],
    eventLabel !== ALL_EVENTS,
    channel !== CHANNEL_LIST[0],
    staffLabel !== ALL_STAFF,
  ].filter(Boolean).length;

  /* ---------- numbers from the loaded report ---------- */
  const loading = Boolean(query) && report?.key !== String(query?.id);
  const data = query && !loading && report && !report.error ? report : null;
  const sales = data?.sales;
  const tableData = data?.tables;
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const tickets = tab !== "Tables";
  const tables = tab !== "Tickets";

  const revenue = num(sales, "totalRevenue", "revenue", "totalSales", "totalAmount");
  const commission = num(sales, "commission", "totalCommission");
  const cgst = num(sales, "cgst", "totalCgst");
  const sgst = num(sales, "sgst", "totalSgst");
  const sold = num(sales, "ticketsSold", "totalTicketsSold", "totalTickets", "ticketCount");
  const capacity =
    num(sales, "capacity", "totalCapacity") ?? num(data?.ticketStatus, "capacity", "totalCapacity", "totalTickets");
  const filled = sold !== null && capacity ? (sold / capacity) * 100 : null;

  const channels = list(sales, "channels", "byChannel", "saleChannels", "channelBreakdown").map((c) => ({
    name: str(c, "label", "name", "channel", "saleChannel", "_id") || "Other",
    count: num(c, "tickets", "ticketsSold", "quantity", "count"),
  }));
  const maxChannel = Math.max(1, ...channels.map((c) => c.count ?? 0));

  const categories = list(sales, "categories", "categoryBreakdown", "byTicketType", "ticketTypes", "byCategory").map((c) => ({
    name: str(c, "name", "tickettype", "ticketType", "category", "_id") || "Ticket",
    price: num(c, "price", "ticketprice", "unitPrice"),
    sold: num(c, "ticketsSold", "sold", "quantity", "count"),
    capacity: num(c, "capacity", "total", "totalTickets"),
    revenue: num(c, "onlineRevenue", "revenue", "totalRevenue", "amount"),
    online: num(c, "online", "onlineSold", "onlineTickets"),
    offline: num(c, "offline", "offlineSold", "offlineTickets"),
    guest: num(c, "guestlist", "guestlistSold", "guestlistTickets"),
  }));
  const top = [...categories].sort((a, b) => (b.sold ?? 0) - (a.sold ?? 0))[0];

  const eventRows = list(sales, "events", "byEvent", "eventBreakdown", "salesByEvent")
    .map((e) => {
      const when = new Date(str(e, "startdatetime", "eventDate", "date"));
      return {
        name: str(e, "title", "eventName", "name") || "Event",
        when: Number.isNaN(when.getTime()) ? "—" : shortDate(iso(when)),
        orders: num(e, "orders", "ticketOrders", "orderCount"),
        sold: num(e, "ticketsSold", "sold", "tickets"),
        revenue: num(e, "onlineRevenue", "revenue", "totalRevenue"),
        commission: num(e, "commission"),
        cgst: num(e, "cgst"),
        sgst: num(e, "sgst"),
        status: str(e, "status", "eventStatus") || "—",
      };
    })
    .filter((e) => match(`${e.name} ${e.when} ${e.status}`));

  const addons = list(sales, "addons", "addOns", "catalog", "catalogBreakdown", "catalogItems").map((a) => ({
    name: str(a, "name", "label", "title", "kind", "_id") || "Item",
    amount: num(a, "revenue", "amount", "totalRevenue", "total"),
  }));
  const addonTotal = addons.length ? addons.reduce((s, a) => s + (a.amount ?? 0), 0) : null;

  const guestRow = channels.find((c) => /guest/i.test(c.name));
  const guestTickets = guestRow?.count ?? num(sales, "guestlistTickets", "guestlistCount");

  const trend: Point[] = list(sales, "trend", "monthly", "monthlyTrend", "salesTrend")
    .map((t) => ({
      label: str(t, "month", "label", "date", "_id"),
      total: num(t, "total", "sales", "revenue", "amount") ?? 0,
      parts: [num(t, "online"), num(t, "offline"), num(t, "onGround"), num(t, "guestlist")],
    }))
    .filter((t) => t.label);

  const bookingCount = num(tableData, "bookings", "totalBookings", "bookingCount", "count");
  const guests = num(tableData, "guests", "totalGuests", "pax", "partySize");
  const collected = num(tableData, "collected", "totalCollected", "paidAmount", "totalRevenue", "revenue");
  const minSpend = num(tableData, "minimumSpend", "minSpend", "totalMinimumSpend");
  const tCommission = num(tableData, "commission", "totalCommission");
  const tCgst = num(tableData, "cgst", "totalCgst");
  const tSgst = num(tableData, "sgst", "totalSgst");

  const bookings = (data?.lines ?? []).map((b) => [
    str(b, "bookingRef", "ref") || "—",
    str(b, "buyername", "buyerName", "guestName", "customerName") || str(rec(b.buyer), "name", "fullname") || "—",
    num(b, "partySize", "party_size", "pax"),
    num(b, "deposit", "depositAmount", "paidAmount"),
    num(b, "minimumSpend", "minSpend"),
    str(b, "tableLabel", "tableName", "tableCode", "table") || "—",
    str(b, "saleChannel", "channel") || "—",
    str(b, "empref", "employeeRef", "empRef") || "—",
  ] as const);

  const staffRows = list(tableData, "byStaff", "staff", "byEmployee", "byReferrer", "staffReferences").map((s) => [
    str(s, "name", "staffName", "fullname", "employeeName") || "—",
    str(s, "empref", "employeeRef", "empRef") || "—",
    show(num(s, "bookings", "bookingCount", "count")),
    show(num(s, "guests", "pax", "partySize")),
    inr(num(s, "totalRevenue", "revenue", "collected"), 2),
    inr(num(s, "minimumSpend", "minSpend"), 2),
  ]).filter((r) => match(r.join(" ")));

  const days = Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000) + 1;

  if (!ready || !from || !to) return <div className="rp" />;
  return (
    <div className="rp">
      <header>
        <h1>Sales Report</h1>
        <p>{eventLabel} · {shortDate(from)} to {shortDate(to)} · {club}</p>
      </header>

      <Card title="Filters" className="rp-filter-card" side={<small>{applied ? `${applied} applied` : "No filters applied"}</small>}>
        <div className="rp-filters">
          {fields.map(({ label, value, options, pick }, i) => (
            <div className="rp-field" data-field key={label} onKeyDown={escape}>
              <span>{label}</span>
              <button type="button" className={`rp-control${open === label ? " open" : ""}`}
                aria-haspopup="listbox" aria-expanded={open === label} aria-label={`${label}: ${value}`}
                disabled={i === 0 && locked}
                onClick={() => setOpen(open === label ? null : label)}>
                <span>{value}</span>
                <em className="rp-chevron"><ChevronDown size={15} strokeWidth={2.5} /></em>
              </button>
              {open === label && (
                <Menu label={label} options={options} value={value} onPick={(picked) => { pick(picked); setOpen(null); }} />
              )}
            </div>
          ))}

          {(["from", "to"] as const).map((side) => {
            const name = side === "from" ? "From" : "To";
            const value = side === "from" ? from : to;
            return (
              <div className="rp-field" data-field key={side} onKeyDown={escape}>
                <span>{name}</span>
                <button type="button" className={`rp-control${open === side ? " open" : ""}`}
                  aria-haspopup="dialog" aria-expanded={open === side} aria-label={`${name}: ${shortDate(value)}`}
                  onClick={() => setOpen(open === side ? null : side)}>
                  <span>{shortDate(value)}</span>
                  <em className="rp-cal-icon"><CalendarDays size={16} /></em>
                </button>
                {open === side && (
                  <Calendar key={side} side={side} from={from} to={to} onDone={() => setOpen(null)}
                    onChange={(a, b, next) => {
                      setFrom(a);
                      setTo(b);
                      if (next) setOpen(next);
                    }} />
                )}
              </div>
            );
          })}
        </div>
        <div className="rp-foot">
          <div className="rp-pills">
            <button onClick={reset}>Reset filters</button>
            <button className="on" disabled={loading || idMissing} onClick={load}>
              {loading ? "Loading..." : "Load report →"}
            </button>
          </div>
        </div>
      </Card>

      {!data ? (
        <Card className="rp-empty">
          <h3>{loading ? "Loading report..." : query && report?.error ? "Could not load report" : "No report loaded yet"}</h3>
          <small>
            {query && !loading && report?.error
              ? report.error
              : "Choose your filters above and click Load report to see the sales data."}
          </small>
        </Card>
      ) : (
        <>
          {data.warn && <small>Some data could not be loaded: {data.warn}</small>}
          <div className="rp-bar">
            <div className="rp-pills">
              {["Overview", "Tickets", "Tables"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}
            </div>
            <input placeholder="Search events, staff or orders" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          <div className="rp-cols">
            {tickets && (
              <>
                <div className="rp-stack">
                  <Card title="Total Revenue" side={<small>{days} {days === 1 ? "day" : "days"}</small>}>
                    <div className="rp-big">{inr(revenue)}</div>
                    <small>Commission {inr(commission, 2)} · CGST {inr(cgst, 2)} · SGST {inr(sgst, 2)}</small>
                  </Card>
                  <Card className="rp-sold">
                    <small>TICKETS SOLD</small>
                    <div className="rp-ring"><div><strong>{show(sold)}</strong><small>{show(sold)} of {show(capacity)}</small></div></div>
                    <small>
                      {filled === null ? "Capacity not available." : `${filled.toFixed(1)}% of capacity filled.`}
                      {top?.sold ? ` ${top.name} is the top-selling category.` : ""}
                    </small>
                    <div className="rp-pills"><button className="on" onClick={() => setTab("Tickets")}>View ticket breakdown</button></div>
                  </Card>
                </div>
                <Card title="Tickets By Channel">
                  {channels.map((c, i) => (
                    <div className="rp-row" key={c.name}>
                      <div>{c.name}</div>
                      <div>{show(c.count)} tickets<i><b style={{ width: `${((c.count ?? 0) / maxChannel) * 100}%`, background: COLORS[i % 4] }} /></i></div>
                    </div>
                  ))}
                  {!channels.length && <small>No channel data.</small>}
                </Card>
              </>
            )}
            {tables && (
              <Card title="Table Bookings" side={<div className="rp-pills"><button onClick={() => setTab("Tables")}>See all</button></div>}>
                <div className="rp-minis">
                  {[[show(bookingCount), "Bookings"], [show(guests), "Guests"], [inr(collected), "Collected"], [inr(minSpend), "Min. spend"]].map(([v, l]) => (
                    <div key={l}><strong>{v}</strong><small>{l}</small></div>
                  ))}
                </div>
                {[["Commission", inr(tCommission, 2)], ["CGST (9%)", inr(tCgst, 2)], ["SGST (9%)", inr(tSgst, 2)]].map(([l, v]) => (
                  <div className="rp-row" key={l}><span>{l}</span><span>{v}</span></div>
                ))}
              </Card>
            )}
          </div>

          {tickets && <Trend data={trend} />}

          {tables && (
            <div className="rp-two">
              <Card title="Add-Ons & Preorder" side={<small>Booking snapshots</small>}>
                <div className="rp-addon">
                  <div className="rp-donut"><div><strong>{inr(addonTotal)}</strong><small>Total revenue</small></div></div>
                  <div>
                    {addons.map((a, i) => (
                      <div className="rp-row" key={`${a.name}-${i}`}>
                        <div>
                          <span style={{ color: COLORS[i % 4] }}>● </span>{a.name}
                          <small>{addonTotal && a.amount !== null ? `${((a.amount / addonTotal) * 100).toFixed(0)}%` : "—"}</small>
                        </div>
                        <span>{inr(a.amount)}</span>
                      </div>
                    ))}
                    {!addons.length && <small>No add-on data.</small>}
                  </div>
                </div>
              </Card>
              <Card title="Guestlist">
                <div className="rp-big">₹0</div>
                <small>{show(guestTickets)} tickets · Complimentary</small>
                <i><b style={{ width: sold && guestTickets ? `${Math.min(100, (guestTickets / sold) * 100)}%` : "0%", background: "#a8a2f5" }} /></i>
              </Card>
            </div>
          )}

          {tickets && (
            <>
              <Card title="Sales By Event" side={<small>Ticket sales for the selected event</small>}>
                <Table head={["Event", "When", "Ticket orders", "Tickets sold", "Online revenue", "Commission (2%)", "CGST (9%)", "SGST (9%)", "Status"]}
                  rows={eventRows.map((e) => [e.name, e.when, show(e.orders), show(e.sold), inr(e.revenue, 2), inr(e.commission, 2), inr(e.cgst, 2), inr(e.sgst, 2), <span className="rp-tag" key="s">● {e.status.toUpperCase()}</span>])} />
              </Card>
              <Card title="Category Breakdown" side={<small>All tiers, even with zero sales</small>}>
                <div className="rp-cats">
                  {categories.filter((c) => match(c.name)).map((c, i) => (
                    <article key={`${c.name}-${i}`}>
                      <div className="rp-title"><h3>{c.name}</h3><span className="rp-tag">{inr(c.price)}</span></div>
                      <div className="rp-title">
                        <div><small>TICKETS SOLD</small><strong>{show(c.sold)}</strong> / {show(c.capacity)}</div>
                        <div><small>ONLINE REVENUE</small>{inr(c.revenue, 2)}</div>
                      </div>
                      <i><b style={{ width: c.capacity && c.sold ? `${Math.min(100, (c.sold / c.capacity) * 100)}%` : "0%" }} /></i>
                      <div className="rp-three">
                        {[[show(c.online), "Online"], [show(c.offline), "Offline"], [show(c.guest), "Guestlist"]].map(([v, l]) => <div key={l}>{v}<small>{l}</small></div>)}
                      </div>
                    </article>
                  ))}
                  {!categories.length && <small>No category data.</small>}
                </div>
              </Card>
            </>
          )}

          {tables && (
            <>
              <Card title="Table Booking Details">
                <Table head={["Bookings", "Guests", "Table revenue", "Min. spend", "Commission", "CGST (9%)", "SGST (9%)", "Action"]}
                  rows={[[show(bookingCount), show(guests), inr(collected, 2), inr(minSpend, 2), inr(tCommission, 2), inr(tCgst, 2), inr(tSgst, 2),
                    <div className="rp-pills" key="a"><button onClick={() => setPopup(true)}>View table bookings</button></div>]]} />
              </Card>
              <Card title="Bookings By Staff Reference" side={<small>Referred table bookings only</small>}>
                <Table head={["Staff", "Emp ref", "Bookings", "Guests", "Total revenue", "Min. spend"]} rows={staffRows} />
              </Card>
            </>
          )}
        </>
      )}

      {popup && data && (
        <div className="rp-back" onClick={() => setPopup(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <Card title="Table Booking Details" side={<div className="rp-pills"><button onClick={() => setPopup(false)}>Close</button></div>}>
              <Table head={["Ref", "Guest", "Party", "Deposit", "Min. spend", "Table", "Channel", "Staff ref"]}
                rows={bookings.map((b) => [b[0], b[1], show(b[2]), inr(b[3], 2), inr(b[4], 2), b[5], b[6], b[7]])} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
