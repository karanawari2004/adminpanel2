"use client";

import { useState, type ReactNode } from "react";
import "./Report.css";

/* SAMPLE DATA: replace with your API data */
const FILTERS: [string, string[]][] = [
  ["Club (admin)", ["Thalaasa", "All Partners", "Goa Club", "Rizztixx"]],
  ["Event type", ["All Types", "Ongoing", "Upcoming", "Past"]],
  ["Event", ["GOA SUNSPLASH", "Starly", "After Dark"]],
  ["Sale channel", ["All Channels", "Online", "Offline", "On Ground", "Guestlist"]],
  ["Sold by (employee)", ["All Employees", "System Admin", "Thalaasa Employee", "Box Office"]],
];
const DEFAULTS = FILTERS.map((f) => f[1][0]);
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
  ["XNW7JZK","Prerana",1,50000,50000,"Dance Floor H10","Online","—"],
  ["10K93J3","Rohit",4,0,30000,"Dance Floor H7, H6","Offline","—"],
  ["P201FLV","Rohit Jorvekar",4,0,40000,"Cubana D21, D20","Offline","—"],
  ["JHXW5JT","Rohit Jorvekar",4,0,1000,"Cubana D8, D7","Offline","THEM1594"],
  ["4BEEAP2","Rohit Jorvekar",4,0,50000,"Sunset c2, c1","Offline","—"],
  ["TMTE2FG","Rohit Jorvekar",4,0,30000,"Cubana D2, D1","Offline","—"],
  ["T727JDW","Rohit Jorvekar",4,0,30000,"Dance Floor H5, H4","Offline","THEM1594"],
];

const inr = (n: number, d = 0) =>
  "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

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

function Trend() {
  const [span, setSpan] = useState(12);
  const [act, setAct] = useState(6);
  const data = TREND.slice(-span);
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

  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const tickets = tab !== "Tables";
  const tables = tab !== "Tickets";
  const applied = filters.filter((v, i) => v !== DEFAULTS[i]).length;
  const preset = (key: string) => {
    const n = new Date();
    const y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
    const range = key === "Today" ? [n, n] : key === "Last 7 days" ? [new Date(y, m, d - 6), n]
      : key === "This month" ? [new Date(y, m, 1), new Date(y, m + 1, 0)]
      : [new Date(y, m - 1, 1), new Date(y, m, 0)];
    setFrom(iso(range[0]));
    setTo(iso(range[1]));
  };

  return (
    <div className="rp">
      <header>
        <h1>Sales Report</h1>
        <p>{filters[2]} · {from} to {to} · {filters[0]}</p>
      </header>

      <Card title="Filters" side={<small>{applied ? `${applied} applied` : "No filters applied"}</small>}>
        <div className="rp-filters">
          {FILTERS.map(([label, options], i) => (
            <label key={label}>{label}
              <select value={filters[i]} onChange={(e) => setFilters(filters.map((v, j) => (j === i ? e.target.value : v)))}>
                {options.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
          <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <div className="rp-foot">
          <div className="rp-pills">
            {["Today", "Last 7 days", "This month", "Last month"].map((p) => <button key={p} onClick={() => preset(p)}>{p}</button>)}
          </div>
          <div className="rp-pills">
            <button onClick={() => { setFilters(DEFAULTS); setFrom("2026-11-15"); setTo("2026-11-19"); }}>Reset filters</button>
            <button className="on" onClick={() => setLoaded(true)}>Load report →</button>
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
                    <div className="rp-big">{inr(14000)}</div>
                    <small>Commission (2%) ₹495.60 · CGST ₹37.80 · SGST ₹37.80</small>
                  </Card>
                  <Card className="rp-sold">
                    <small>TICKETS SOLD</small>
                    <div className="rp-ring"><div><strong>200</strong><small>200 of 300</small></div></div>
                    <small>66.7% of capacity filled. VVIP is the top-selling category.</small>
                    <div className="rp-pills"><button className="on" onClick={() => setTab("Tickets")}>View ticket breakdown</button></div>
                  </Card>
                </div>
                <Card title="Tickets By Channel">
                  {CHANNELS.map(([n, sub, t, c]) => (
                    <div className="rp-row" key={n}>
                      <div>{n}<small>{sub}</small></div>
                      <div>{t} tickets<i><b style={{ width: `${(t / 16) * 100}%`, background: c }} /></i></div>
                    </div>
                  ))}
                </Card>
              </>
            )}
            {tables && (
              <Card title="Table Bookings" side={<div className="rp-pills"><button onClick={() => setTab("Tables")}>See all</button></div>}>
                <div className="rp-minis">
                  {[["3", "Bookings"], ["24", "Guests"], [inr(340000), "Collected"], [inr(340000), "Min. spend"]].map(([v, l]) => (
                    <div key={l}><strong>{v}</strong><small>{l}</small></div>
                  ))}
                </div>
                {[["Commission", "₹7,741.39"], ["CGST (9%)", "₹590.44"], ["SGST (9%)", "₹590.45"]].map(([l, v]) => (
                  <div className="rp-row" key={l}><span>{l}</span><span>{v}</span></div>
                ))}
              </Card>
            )}
          </div>

          {tickets && <Trend />}

          {tables && (
            <div className="rp-two">
              <Card title="Add-Ons & Preorder" side={<small>Booking snapshots</small>}>
                <div className="rp-addon">
                  <div className="rp-donut"><div><strong>₹100</strong><small>Total revenue</small></div></div>
                  <div>
                    {ADDONS.map(([n, v, c]) => (
                      <div className="rp-row" key={n}>
                        <div><span style={{ color: c }}>● </span>{n}<small>{v}%</small></div><span>₹{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
              <Card title="Guestlist">
                <div className="rp-big">₹0</div>
                <small>5 tickets · Complimentary</small>
                <i><b style={{ width: "55%", background: "#a8a2f5" }} /></i>
              </Card>
            </div>
          )}

          {tickets && (
            <>
              <Card title="Sales By Event" side={<small>Ticket sales for the selected event</small>}>
                <Table head={["Event", "When", "Ticket orders", "Tickets sold", "Online revenue", "Commission (2%)", "CGST (9%)", "SGST (9%)", "Status"]}
                  rows={match("GOA SUNSPLASH 17 Nov 2026 Ended") ? [["GOA SUNSPLASH", "17 Nov 2026", 29, "200 / 300", inr(14000, 2), "₹495.60", "₹37.80", "₹37.80", <span className="rp-tag" key="s">● ENDED</span>]] : []} />
              </Card>
              <Card title="Category Breakdown" side={<small>All tiers, even with zero sales</small>}>
                <div className="rp-cats">
                  {CATS.filter((c) => match(c[0])).map(([n, price, sold, rev, on, off, g]) => (
                    <article key={n}>
                      <div className="rp-title"><h3>{n}</h3><span className="rp-tag">{inr(price)}</span></div>
                      <div className="rp-title">
                        <div><small>TICKETS SOLD</small><strong>{sold}</strong> / 100</div>
                        <div><small>ONLINE REVENUE</small>{inr(rev, 2)}</div>
                      </div>
                      <i><b style={{ width: `${sold}%` }} /></i>
                      <div className="rp-three">
                        {[[on, "Online"], [off, "Offline"], [g || "—", "Guestlist"]].map(([v, l]) => <div key={l}>{v}<small>{l}</small></div>)}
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
                  rows={[[3, 24, inr(340000, 2), inr(340000, 2), "₹7,741.39", "₹590.44", "₹590.45",
                    <div className="rp-pills" key="a"><button onClick={() => setPopup(true)}>View table bookings</button></div>]]} />
              </Card>
              <Card title="Bookings By Staff Reference" side={<small>Referred table bookings only</small>}>
                <Table head={["Staff", "Emp ref", "Bookings", "Guests", "Total revenue", "Min. spend"]}
                  rows={match("Thalaasa Employee THEM1594") ? [["Thalaasa Employee", "THEM1594", 2, 14, inr(140000, 2), inr(140000, 2)], ["Total", "—", 2, 14, inr(140000, 2), inr(140000, 2)]] : []} />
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
                rows={BOOKINGS.map((b) => b.map((v, i) => (i === 3 || i === 4 ? inr(v as number, 2) : v)))} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
