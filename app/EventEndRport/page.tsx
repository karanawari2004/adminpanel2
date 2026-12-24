"use client";

import { useState } from "react";
import "./EventEndReport.css";

// sample data: replace with your API response
const EVENTS = [
  { id: 255, club: "Thalaasa", name: "Goa Sunsplash", date: "2026-12-01", sales: [0, 57000, 0, 33000], fees: [0, 1608], links: [23000, 606], pending: "" },
  { id: 256, club: "Thalaasa", name: "After Dark", date: "2026-12-03", sales: [24500, 18000, 12000, 9000], fees: [735, 540], links: [0, 0], pending: "VIP Entry" },
  { id: 257, club: "Goa Club", name: "Sunset Sessions", date: "2026-12-02", sales: [41000, 22000, 15500, 0], fees: [1230, 660], links: [0, 0], pending: "" },
  { id: 258, club: "Rizztixx", name: "Bass Night", date: "2026-12-03", sales: [32000, 15000, 8000, 11000], fees: [960, 450], links: [0, 0], pending: "" },
];

type EventItem = (typeof EVENTS)[number];
type Line = [string, string | number];

const CLUBS = [...new Set(EVENTS.map((e) => e.club))];
const TABS = ["Event Summary", "Invoice", "Payslip"];

const rupees = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(n);

const summary = (e: EventItem): Line[] => [
  ["Online ticket sales", rupees(e.sales[0])],
  ["Online table sales", rupees(e.sales[1] - e.links[0])],
  ["Payment links", rupees(e.links[0])],
  ["On-ground ticket sales", rupees(e.sales[2])],
  ["On-ground table sales", rupees(e.sales[3])],
  ["Total collected by Rizztix", rupees(e.sales[0] + e.sales[1])],
];

function downloadCsv(e: EventItem) {
  const rows: Line[] = [["Event", e.name], ["Club", e.club], ["Date", e.date], ...summary(e)];
  const text = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `event-${e.id}-summary.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const Lines = ({ rows }: { rows: Line[] }) => (
  <div className="er-panel">
    {rows.map(([label, value]) => (
      <div className="er-line" key={label}>
        <span>{label}</span>
        <b>{value}</b>
      </div>
    ))}
  </div>
);

function Invoice({ e }: { e: EventItem }) {
  const sales = e.sales[0] + e.sales[1];
  const fee = e.fees[0] + e.fees[1];
  const tax = Math.round(fee * 18) / 100;
  return (
    <Lines
      rows={[
        ["Online sales", rupees(sales)],
        ["Booking fee", rupees(fee)],
        [e.club === "Rizztixx" ? "CGST 9% + SGST 9%" : "IGST 18%", rupees(tax)],
        ["Net payable", rupees(sales + fee + tax)],
      ]}
    />
  );
}

function Payslip({ e }: { e: EventItem }) {
  const [manpower, setManpower] = useState("");
  const [mdr, setMdr] = useState("");
  const net = e.sales[0] + e.sales[1];
  const gross = net + e.sales[2] + e.sales[3];
  const sub = Number(manpower) + Number(mdr) + e.fees[0] + e.fees[1];
  const charges = Math.round(sub * 118) / 100;

  const input = (label: string, value: string, set: (v: string) => void) => (
    <label className="er-field">
      <span className="er-label">{label}</span>
      <input className="er-formula" type="number" min="0" placeholder="0" value={value} onChange={(x) => set(x.target.value)} />
    </label>
  );

  return (
    <>
      <div className="er-date-fields">
        {input("Manpower cost", manpower, setManpower)}
        {input("MDR charges", mdr, setMdr)}
      </div>
      <Lines
        rows={[
          ["Gross collection", rupees(gross)],
          ["Net collection for client", rupees(net)],
          ["Charges including 18% GST", rupees(charges)],
          ["Amount payable to client", rupees(net - charges)],
        ]}
      />
    </>
  );
}

export default function EventEndReportPage() {
  const [club, setClub] = useState("");
  const [from, setFrom] = useState("2026-12-01");
  const [to, setTo] = useState("2026-12-31");
  const [selected, setSelected] = useState(0);
  const [tab, setTab] = useState(TABS[0]);
  const [checked, setChecked] = useState(0);

  const list = EVENTS.filter((e) => e.club === club && e.date >= from && e.date <= to);
  const current = list.find((e) => e.id === selected) ?? list[0];
  const isChecked = current && checked === current.id;

  return (
    <div className="event-end-page">
      <header className="er-header">
        <h2>Event End <span>Report</span></h2>
        <p className="er-subtitle">{club || "Choose a club to begin"}</p>
      </header>

      <section className="er-card er-filters">
        <label className="er-field er-club-field">
          <span className="er-label">Club</span>
          <select className="er-control" value={club} onChange={(x) => setClub(x.target.value)}>
            <option value="">Select club</option>
            {CLUBS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="er-date-fields">
          <label className="er-field">
            <span className="er-label">From</span>
            <input className="er-control" type="date" value={from} onChange={(x) => setFrom(x.target.value)} />
          </label>
          <label className="er-field">
            <span className="er-label">To</span>
            <input className="er-control" type="date" value={to} onChange={(x) => setTo(x.target.value)} />
          </label>
        </div>
      </section>

      {club && (
        <div className="er-layout">
          <section className="er-card er-list">
            <h3>Completed Events</h3>
            {list.map((e) => (
              <button key={e.id} type="button" className="er-event" aria-pressed={current?.id === e.id} onClick={() => setSelected(e.id)}>
                <span><b>{e.name}</b><small>{e.date}</small></span>
              </button>
            ))}
            {!list.length && <p className="er-note">No completed events in this date range.</p>}
          </section>

          {current && (
            <section className="er-card er-report">
              <div className="er-tabs">
                {TABS.map((t) => (
                  <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>
                ))}
              </div>

              {tab === "Event Summary" && (
                <div className="er-view">
                  <div className="er-view-head">
                    <h3>{current.name}</h3>
                    <div className="er-view-actions">
                      <button type="button" className="er-action" onClick={() => setChecked(current.id)}>Check Scanner Status</button>
                      <button type="button" className="er-download-button" disabled={!isChecked || !!current.pending} onClick={() => downloadCsv(current)}>Download CSV</button>
                    </div>
                  </div>
                  {isChecked && (
                    <p className={`er-scan ${current.pending ? "is-bad" : "is-ok"}`}>
                      {current.pending ? `Scanner not ready: ${current.pending}` : "All scanners are ready."}
                    </p>
                  )}
                  <Lines rows={summary(current)} />
                </div>
              )}
              {tab === "Invoice" && <Invoice e={current} />}
              {tab === "Payslip" && <Payslip key={current.id} e={current} />}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
