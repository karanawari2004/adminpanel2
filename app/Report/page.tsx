"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./Report.css";

/* SAMPLE DATA: replace with your API data */
const FILTERS: [string, string[]][] = [
  ["Club (admin)", []], // options come from the login, see useClubFilter
  ["Event type", ["All Types", "Ongoing", "Upcoming", "Past"]],
  ["Event", ["GOA SUNSPLASH", "Starly", "After Dark"]],
  ["Sale channel", ["All Channels", "Online", "Offline", "On Ground", "Guestlist"]],
  ["Sold by (employee)", ["All Employees", "System Admin", "Thalaasa Employee", "Box Office"]],
];
const DEFAULTS = FILTERS.map((f) => f[1][0] ?? "");
/* DEMO ONLY: each club's part of the sample figures, so a club change is visible.
   Remove this when the API returns real figures for the selected club. */
const CLUB_SHARE: [string, number][] = [["Thalaasa", 0.5], ["Goa Club", 0.3], ["Sunset Lounge", 0.2]];
const CHANNELS: [string, string, number, string][] = [
  ["Online", "Website and app", 16, "#d9a3d6"], ["On Ground", "Sold at venue", 8, "#f4bb92"],
  ["Guestlist", "Complimentary", 5, "#a8a2f5"], ["Offline (Paid)", "Counter payments", 0, "#f2a0b8"],
];
// month, sales, online, offline, on ground, guestlist
const TREND: [string, number, number, number, number, number][] = [
  ["Jan",18000,12000,3000,2000,1000],["Feb",24000,16000,4000,3000,1000],["Mar",21000,13000,4000,3000,1000],
  ["Apr",32000,22000,4000,4000,2000],["May",39000,27000,5000,5000,2000],["Jun",46000,32000,6000,6000,2000],
  ["Jul",54890,38000,7000,7500,2390],["Aug",42000,29000,5000,6000,2000],["Sep",48000,33000,6000,7000,2000],
  ["Oct",36000,24000,5000,5000,2000],["Nov",51000,35000,7000,7000,2000],["Dec",57000,39000,8000,8000,2000],
];
// name, price, sold, revenue, online, offline, guestlist
const CATS: [string, number, number, number, number, number, number][] = [
  ["GA",0,6,0,6,10,0],["VVIP",1000,17,6000,6,20,5],["Couple Entry",2000,6,8000,4,15,0],
  ["Regular",500,24,12000,16,8,0],["Female",300,12,3600,8,4,2],["Stag",1500,9,13500,5,4,0],
];
const ADDONS: [string, number, string][] = [
  ["Ticket Add-On",10,"#d9a3d6"],["Table Add-On",20,"#f2a0b8"],["Preorder",30,"#f4bb92"],["Preorder Extra (Online)",40,"#a8a2f5"],
];
// ref, guest, party, deposit, min spend, table, channel, staff
const BOOKINGS = [
  ["XNW7JZK","Prerana",1,50000,50000,"Dance Floor H10","Online","—","Thalaasa"],
  ["10K93J3","Rohit",4,0,30000,"Dance Floor H7, H6","Offline","—","Goa Club"],
  ["P201FLV","Rohit Jorvekar",4,0,40000,"Cubana D21, D20","Offline","—","Goa Club"],
  ["JHXW5JT","Rohit Jorvekar",4,0,1000,"Cubana D8, D7","Offline","THEM1594","Thalaasa"],
  ["4BEEAP2","Rohit Jorvekar",4,0,50000,"Sunset c2, c1","Offline","—","Sunset Lounge"],
  ["TMTE2FG","Rohit Jorvekar",4,0,30000,"Cubana D2, D1","Offline","—","Sunset Lounge"],
  ["T727JDW","Rohit Jorvekar",4,0,30000,"Dance Floor H5, H4","Offline","THEM1594","Thalaasa"],
];

const inr = (n: number, d = 0) =>
  "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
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
   - club user with 1 club   : that club, field is locked
   - club user with 2+ clubs : only those clubs
   - other users             : all clubs
   The Club filter follows the sidebar. This only controls the screen,
   the API must check it too.
------------------------------------------------------ */

function useClubFilter() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [picked, setPicked] = useState<string | null>(null); // chosen on this page

  const names: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
  const locked = restricted && names.length === 1;
  const allLabel = restricted ? "All my clubs" : "All clubs";
  const sideClub =
    names.find((n) => Boolean(selectedClub) && clubsMatch(n, selectedClub)) ||
    (restricted ? "" : selectedClub) || allLabel;

  // a new sidebar club replaces whatever was chosen on this page
  const [seen, setSeen] = useState(sideClub);
  if (seen !== sideClub) {
    setSeen(sideClub);
    setPicked(null);
  }

  const club = locked ? names[0] : picked ?? sideClub;
  const shareOf = (name: string) => CLUB_SHARE.find(([c]) => clubsMatch(c, name))?.[1] ?? 0;
  const share = club !== allLabel ? shareOf(club)
    : restricted ? names.reduce((sum, n) => sum + shareOf(n), 0) : 1;

  return {
    ready: Boolean(user),
    club,
    share,
    locked,
    allLabel,
    options: locked ? names : [allLabel, ...names],
    includes: (name: string) =>
      club === allLabel
        ? !restricted || names.some((n) => clubsMatch(n, name))
        : clubsMatch(name, club),
    pickClub: setPicked,
  };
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

function Trend({ share }: { share: number }) {
  const [span, setSpan] = useState(12);
  const [act, setAct] = useState(6);
  const data = TREND.slice(-span).map(
    (r) => r.map((v) => (typeof v === "number" ? Math.round(v * share) : v)) as (typeof TREND)[number]
  );
  const a = Math.min(act, data.length - 1);
  const x = (i: number) => 60 + (i / (data.length - 1)) * 1120;
  const y = (v: number) => 250 - (v / 60000) * 230;
  const line = data.map((r, i) => {
    if (!i) return `M${x(0)} ${y(r[1])}`;
    const c = (x(i - 1) + x(i)) / 2;
    return `C${c} ${y(data[i - 1][1])},${c} ${y(r[1])},${x(i)} ${y(r[1])}`;
  }).join(" ");
  const cur = data[a];

  return (
    <Card title="Yearly Sales Trends" side={
      <div className="rp-pills">
        {[3, 6, 12].map((n) => (
          <button key={n} className={span === n ? "on" : ""} onClick={() => { setSpan(n); setAct(n - 1); }}>
            {n === 12 ? "1Y" : `${n}M`}
          </button>
        ))}
      </div>
    }>
      <div className="rp-chart">
        <svg viewBox="0 0 1200 280">
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <g key={n}>
              <line x1="60" x2="1180" y1={y(n * 10000)} y2={y(n * 10000)} />
              <text x="48" y={y(n * 10000) + 4} textAnchor="end">₹{n * 10}k</text>
            </g>
          ))}
          <path className="area" d={`${line} L1180 250 L60 250Z`} />
          <path className="line" d={line} />
          {data.map((r, i) => (
            <g key={r[0]} onMouseEnter={() => setAct(i)} onClick={() => setAct(i)}>
              <rect x={x(i) - 560 / (data.length - 1)} y="0" width={1120 / (data.length - 1)} height="280" />
              <text x={x(i)} y="272" textAnchor="middle">{r[0]}</text>
            </g>
          ))}
          <circle cx={x(a)} cy={y(cur[1])} r="7" />
        </svg>
        <div className="rp-tip" style={{ left: `${Math.min(82, Math.max(2, x(a) / 12 - 8))}%` }}>
          <small>{cur[0]} 2026</small>
          <strong>{inr(cur[1])}</strong>
          {["Online", "Offline", "On Ground", "Guestlist"].map((l, i) => (
            <p key={l}><span>{l}</span><b>{inr(cur[i + 2] as number)}</b></p>
          ))}
        </div>
      </div>
    </Card>
  );
}

export default function ReportPage() {
  const [filters, setFilters] = useState(DEFAULTS);
  const [from, setFrom] = useState("2026-11-15");
  const [to, setTo] = useState("2026-11-19");
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("Overview");
  const [q, setQ] = useState("");
  const [popup, setPopup] = useState(false);
  const [open, setOpen] = useState<string | null>(null); // which dropdown or calendar is open

  /* clicking anywhere else closes the open popup */
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-field]")) setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const { ready, club, share, locked, allLabel, options: clubOptions, includes, pickClub } = useClubFilter();
  const count = (v: number) => Math.round(v * share);
  const money = (v: number, d = 2) => inr(Math.round(v * share * 100) / 100, d);
  const sold = count(200);
  const capacity = count(300);

  const escape = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") return;
    setOpen(null);
    e.currentTarget.querySelector("button")?.focus();
  };

  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const tickets = tab !== "Tables";
  const tables = tab !== "Tickets";
  const applied = filters.filter((v, i) => i > 0 && v !== DEFAULTS[i]).length + (club !== allLabel ? 1 : 0);

  if (!ready) return <div className="rp" />;
  return (
    <div className="rp">
      <header>
        <h1>Sales Report</h1>
        <p>{filters[2]} · {shortDate(from)} to {shortDate(to)} · {club}</p>
      </header>

      <Card title="Filters" className="rp-filter-card" side={<small>{applied ? `${applied} applied` : "No filters applied"}</small>}>
        <div className="rp-filters">
          {FILTERS.map(([label, list], i) => {
            const value = i === 0 ? club : filters[i];
            const options = i === 0 ? clubOptions : list;
            return (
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
                <Menu label={label} options={options} value={value} onPick={(picked) => {
                  if (i === 0) pickClub(picked);
                  else setFilters(filters.map((v, j) => (j === i ? picked : v)));
                  setOpen(null);
                }} />
              )}
            </div>
            );
          })}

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
            <button onClick={() => { setFilters(DEFAULTS); pickClub(null); setFrom("2026-11-15"); setTo("2026-11-19"); setOpen(null); }}>Reset filters</button>
            <button className="on" onClick={() => { setLoaded(true); setOpen(null); }}>Load report →</button>
          </div>
        </div>
      </Card>

      {!loaded ? (
        <Card className="rp-empty">
          <h3>No report loaded yet</h3>
          <small>Choose your filters above and click Load report to see the sales data.</small>
        </Card>
      ) : (
        <>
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
                  <Card title="Total Revenue" side={<small>5 days</small>}>
                    <div className="rp-big">{money(14000, 0)}</div>
                    <small>Commission (2%) {money(495.6)} · CGST {money(37.8)} · SGST {money(37.8)}</small>
                  </Card>
                  <Card className="rp-sold">
                    <small>TICKETS SOLD</small>
                    <div className="rp-ring"><div><strong>{sold}</strong><small>{sold} of {capacity}</small></div></div>
                    <small>{capacity ? ((sold / capacity) * 100).toFixed(1) : 0}% of capacity filled. VVIP is the top-selling category.</small>
                    <div className="rp-pills"><button className="on" onClick={() => setTab("Tickets")}>View ticket breakdown</button></div>
                  </Card>
                </div>
                <Card title="Tickets By Channel">
                  {CHANNELS.map(([n, sub, t, c]) => (
                    <div className="rp-row" key={n}>
                      <div>{n}<small>{sub}</small></div>
                      <div>{count(t)} tickets<i><b style={{ width: `${share ? (t / 16) * 100 : 0}%`, background: c }} /></i></div>
                    </div>
                  ))}
                </Card>
              </>
            )}
            {tables && (
              <Card title="Table Bookings" side={<div className="rp-pills"><button onClick={() => setTab("Tables")}>See all</button></div>}>
                <div className="rp-minis">
                  {[[count(3), "Bookings"], [count(24), "Guests"], [money(340000, 0), "Collected"], [money(340000, 0), "Min. spend"]].map(([v, l]) => (
                    <div key={l}><strong>{v}</strong><small>{l}</small></div>
                  ))}
                </div>
                {[["Commission", money(7741.39)], ["CGST (9%)", money(590.44)], ["SGST (9%)", money(590.45)]].map(([l, v]) => (
                  <div className="rp-row" key={l}><span>{l}</span><span>{v}</span></div>
                ))}
              </Card>
            )}
          </div>

          {tickets && <Trend share={share} />}

          {tables && (
            <div className="rp-two">
              <Card title="Add-Ons & Preorder" side={<small>Booking snapshots</small>}>
                <div className="rp-addon">
                  <div className="rp-donut"><div><strong>{money(100, 0)}</strong><small>Total revenue</small></div></div>
                  <div>
                    {ADDONS.map(([n, v, c]) => (
                      <div className="rp-row" key={n}>
                        <div><span style={{ color: c }}>● </span>{n}<small>{v}%</small></div><span>{money(v, 0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
              <Card title="Guestlist">
                <div className="rp-big">₹0</div>
                <small>{count(5)} tickets · Complimentary</small>
                <i><b style={{ width: "55%", background: "#a8a2f5" }} /></i>
              </Card>
            </div>
          )}

          {tickets && (
            <>
              <Card title="Sales By Event" side={<small>Ticket sales for the selected event</small>}>
                <Table head={["Event", "When", "Ticket orders", "Tickets sold", "Online revenue", "Commission (2%)", "CGST (9%)", "SGST (9%)", "Status"]}
                  rows={match("GOA SUNSPLASH 17 Nov 2026 Ended") ? [["GOA SUNSPLASH", "17 Nov 2026", count(29), `${sold} / ${capacity}`, money(14000), money(495.6), money(37.8), money(37.8), <span className="rp-tag" key="s">● ENDED</span>]] : []} />
              </Card>
              <Card title="Category Breakdown" side={<small>All tiers, even with zero sales</small>}>
                <div className="rp-cats">
                  {CATS.filter((c) => match(c[0])).map(([n, price, sold, rev, on, off, g]) => (
                    <article key={n}>
                      <div className="rp-title"><h3>{n}</h3><span className="rp-tag">{inr(price)}</span></div>
                      <div className="rp-title">
                        <div><small>TICKETS SOLD</small><strong>{count(sold)}</strong> / {count(100)}</div>
                        <div><small>ONLINE REVENUE</small>{money(rev)}</div>
                      </div>
                      <i><b style={{ width: `${share ? sold : 0}%` }} /></i>
                      <div className="rp-three">
                        {[[count(on), "Online"], [count(off), "Offline"], [count(g) || "—", "Guestlist"]].map(([v, l]) => <div key={l}>{v}<small>{l}</small></div>)}
                      </div>
                    </article>
                  ))}
                </div>
              </Card>
            </>
          )}

          {tables && (
            <>
              <Card title="Table Booking Details">
                <Table head={["Bookings", "Guests", "Table revenue", "Min. spend", "Commission", "CGST (9%)", "SGST (9%)", "Action"]}
                  rows={[[count(3), count(24), money(340000), money(340000), money(7741.39), money(590.44), money(590.45),
                    <div className="rp-pills" key="a"><button onClick={() => setPopup(true)}>View table bookings</button></div>]]} />
              </Card>
              <Card title="Bookings By Staff Reference" side={<small>Referred table bookings only</small>}>
                <Table head={["Staff", "Emp ref", "Bookings", "Guests", "Total revenue", "Min. spend"]}
                  rows={includes("Thalaasa") && match("Thalaasa Employee THEM1594") ? [["Thalaasa Employee", "THEM1594", 2, 14, inr(140000, 2), inr(140000, 2)], ["Total", "—", 2, 14, inr(140000, 2), inr(140000, 2)]] : []} />
              </Card>
            </>
          )}
        </>
      )}

      {popup && (
        <div className="rp-back" onClick={() => setPopup(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <Card title="Table Booking Details" side={<div className="rp-pills"><button onClick={() => setPopup(false)}>Close</button></div>}>
              <Table head={["Ref", "Guest", "Party", "Deposit", "Min. spend", "Table", "Channel", "Staff ref"]}
                rows={BOOKINGS.filter((b) => includes(b[8] as string)).map((b) => b.slice(0, 8).map((v, i) => (i === 3 || i === 4 ? inr(v as number, 2) : v)))} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
