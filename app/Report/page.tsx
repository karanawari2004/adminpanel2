"use client";

import { useState } from "react";
import { Download, IndianRupee, Search, Ticket, Users, Wine, X } from "lucide-react";
import "./Report.css";

/* SAMPLE DATA: replace with your API data */
const CHANNELS = [
  { name: "Online", sub: "Website and app", tickets: 16, color: "#4f35e8" },
  { name: "Offline (Paid)", sub: "Counter payments", tickets: 0, color: "#8b7cf6" },
  { name: "On Ground", sub: "Sold at venue", tickets: 8, color: "#f59e42" },
  { name: "Guestlist", sub: "Complimentary", tickets: 5, color: "#ec6ead" },
];

const TREND: [string, number][] = [
  ["Jan", 18000], ["Feb", 24000], ["Mar", 21000], ["Apr", 32000], ["May", 39000], ["Jun", 46000],
  ["Jul", 54890], ["Aug", 42000], ["Sep", 48000], ["Oct", 36000], ["Nov", 51000], ["Dec", 57000],
];

// name, price, sold, online revenue, online, offline, guestlist
const CATEGORIES: [string, number, number, number, number, number, number][] = [
  ["GA", 0, 6, 0, 6, 10, 0],
  ["VVIP", 1000, 17, 6000, 6, 20, 5],
  ["Couple Entry", 2000, 6, 8000, 4, 15, 0],
  ["Regular", 500, 24, 12000, 16, 8, 0],
  ["Female", 300, 12, 3600, 8, 4, 2],
  ["Stag", 1500, 9, 13500, 5, 4, 0],
];

const ADDONS: [string, number][] = [
  ["Ticket Add-On", 10], ["Table Add-On", 20], ["Preorder", 30], ["Preorder Extra (Online)", 40],
];

// ref, guest, party, deposit, min spend, table, channel, staff ref
const BOOKINGS: [string, string, number, number, number, string, string, string][] = [
  ["XNW7JZK", "Prerana", 1, 50000, 50000, "Dance Floor H10", "Online", ""],
  ["10K93J3", "Rohit", 4, 0, 30000, "Dance Floor H7, H6", "Offline", ""],
  ["P201FLV", "Rohit Jorvekar", 4, 0, 40000, "Cubana D21, D20", "Offline", ""],
  ["JHXW5JT", "Rohit Jorvekar", 4, 0, 1000, "Cubana D8, D7", "Offline", "THEM1594"],
  ["4BEEAP2", "Rohit Jorvekar", 4, 0, 50000, "Sunset c2, c1", "Offline", ""],
  ["TMTE2FG", "Rohit Jorvekar", 4, 0, 30000, "Cubana D2, D1", "Offline", ""],
  ["T727JDW", "Rohit Jorvekar", 4, 0, 30000, "Dance Floor H5, H4", "Offline", "THEM1594"],
];

const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export default function ReportPage() {
  const [tab, setTab] = useState("Overview");
  const [channel, setChannel] = useState("All");
  const [from, setFrom] = useState("2026-11-15");
  const [to, setTo] = useState("2026-11-19");
  const [month, setMonth] = useState(6);
  const [q, setQ] = useState("");

  const show = (name: string) => tab === "Overview" || tab === name;
  const channels = CHANNELS.filter((c) => channel === "All" || c.name === channel);
  const bookings = BOOKINGS.filter((b) => b.join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const addonTotal = ADDONS.reduce((sum, a) => sum + a[1], 0);

  const stats = [
    { label: "Total revenue", value: inr(14000), note: "Commission ₹495.60", Icon: IndianRupee },
    { label: "Tickets sold", value: "200 / 300", note: "66.7% of capacity", Icon: Ticket },
    { label: "Table sales", value: inr(340000), note: "3 bookings", Icon: Wine },
    { label: "Table guests", value: "24", note: "CGST ₹590.44 · SGST ₹590.45", Icon: Users },
  ];

  return (
    <div className="rp">
      <header className="rp-head">
        <div>
          <h1>Sales Report</h1>
          <p>Goa Sunsplash / Thalaasa / {from} to {to}</p>
        </div>
        <button type="button" className="rp-btn" onClick={() => window.print()}>
          <Download size={16} /> Export
        </button>
      </header>

      <section className="rp-card rp-filters">
        <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <label>
          Sale channel
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option>All</option>
            {CHANNELS.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
        </label>
        <nav className="rp-tabs">
          {["Overview", "Tickets", "Tables"].map((t) => (
            <button key={t} type="button" className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
      </section>

      <div className="rp-stats">
        {stats.map(({ label, value, note, Icon }) => (
          <article className="rp-card" key={label}>
            <span className="rp-ico"><Icon size={18} /></span>
            <small>{label}</small>
            <strong>{value}</strong>
            <em>{note}</em>
          </article>
        ))}
      </div>

      {show("Tickets") && (
        <>
          <div className="rp-two">
            <section className="rp-card">
              <h2>Yearly sales trend <b>{TREND[month][0]}: {inr(TREND[month][1])}</b></h2>
              <div className="rp-chart">
                {TREND.map(([m, v], i) => (
                  <button key={m} type="button" className={i === month ? "on" : ""}
                    onClick={() => setMonth(i)} onMouseEnter={() => setMonth(i)} aria-label={`${m} ${inr(v)}`}>
                    <i style={{ height: `${(v / 60000) * 100}%` }} />
                    <span>{m}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rp-card">
              <h2>Tickets by channel</h2>
              {channels.map((c) => (
                <div className="rp-row" key={c.name}>
                  <div><b>{c.name}</b><small>{c.sub}</small></div>
                  <b>{c.tickets}</b>
                  <div className="rp-bar"><i style={{ width: `${(c.tickets / 16) * 100}%`, background: c.color }} /></div>
                </div>
              ))}
            </section>
          </div>

          <section className="rp-card">
            <h2>Category breakdown</h2>
            <div className="rp-cats">
              {CATEGORIES.map(([name, price, sold, rev, on, off, guest]) => (
                <article key={name}>
                  <h3>{name}<span>{inr(price)}</span></h3>
                  <p><strong>{sold}</strong> / 100 sold</p>
                  <div className="rp-bar"><i style={{ width: `${sold}%` }} /></div>
                  <small>Revenue {inr(rev)}</small>
                  <small>Online {on} · Offline {off} · Guest {guest}</small>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="rp-card">
        <h2>Add-ons and preorder <b>{inr(addonTotal)}</b></h2>
        {ADDONS.map(([name, v]) => (
          <div className="rp-row" key={name}>
            <div><b>{name}</b></div>
            <b>{inr(v)}</b>
            <div className="rp-bar"><i style={{ width: `${(v / addonTotal) * 100}%` }} /></div>
          </div>
        ))}
      </section>

      {show("Tables") && (
        <section className="rp-card">
          <h2>
            Table booking details
            <label className="rp-search">
              <Search size={15} />
              <input placeholder="Search ref, guest, table" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" aria-label="Clear" onClick={() => setQ("")}><X size={14} /></button>}
            </label>
          </h2>
          <div className="rp-scroll">
            <table>
              <thead>
                <tr><th>Ref</th><th>Guest</th><th>Party</th><th>Deposit</th><th>Min. spend</th><th>Table</th><th>Channel</th><th>Staff ref</th></tr>
              </thead>
              <tbody>
                {bookings.map(([ref, guest, party, dep, min, table, ch, staff]) => (
                  <tr key={ref}>
                    <td><b>{ref}</b></td><td>{guest}</td><td>{party}</td><td>{inr(dep)}</td><td>{inr(min)}</td>
                    <td>{table}</td><td><span className={`rp-tag ${ch.toLowerCase()}`}>{ch}</span></td><td>{staff || "—"}</td>
                  </tr>
                ))}
                {!bookings.length && <tr><td colSpan={8}>No bookings found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
