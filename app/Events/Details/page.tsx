// @ts-nocheck
"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft, Ban, CheckCircle2, Download, LayoutGrid, QrCode, RotateCcw, Trash2, X,
} from "lucide-react";

/* =====================================================
   STATIC DATA  (used when the event is not found in the browser)
===================================================== */

const TERMS = [
  "Entry is allowed only with a valid ticket and photo ID",
  "Tickets are non-transferable",
  "Outside food and drinks are not allowed",
  "The organiser can refuse entry for safety reasons",
];

const ev = (id, name, status, start, end, venue, artist, genre, vip, general) => ({
  id,
  name,
  status,
  start,
  end,
  venue,
  artist,
  genre,
  organiser: "System Admin",
  language: "Hindi, English",
  category: "Music",
  about: `${name} at ${venue}. Live set by ${artist}, with food and beverage counters. Entry is by QR ticket only.`,
  layout: "Main stage at the front, VVIP lounge on the left, general area behind the sound desk.",
  tickets: [
    { type: "VVIP", price: vip[0], total: vip[1], sold: vip[2], desc: "Lounge seating, premium bar and a dedicated entry lane" },
    { type: "General", price: general[0], total: general[1], sold: general[2], desc: "General entry, pick your spot on the floor" },
  ],
});

/* last two arrays: [price, total tickets, sold] */
const EVENTS = [
  ev(261, "Champagne Showers", "Ongoing", "2026-12-22T19:00", "2026-12-23T01:00", "Thalassa, Siolim, Goa", "AP Dhillon", "BollyTech", [3000, 100, 62], [1500, 200, 140]),
  ev(262, "Sunset Sessions", "Upcoming", "2026-12-26T17:00", "2026-12-26T23:00", "Anjuna Beach, Goa", "Nucleya", "Electronic", [2500, 80, 12], [999, 300, 41]),
  ev(263, "New Year Bash", "Upcoming", "2026-12-31T20:00", "2027-01-01T03:00", "Phoenix Arena, Pune", "DJ Chetas", "Bollywood", [5000, 150, 121], [2000, 500, 388]),
  ev(264, "Indie Night", "Draft", "2027-01-09T19:30", "2027-01-09T23:00", "antiSOCIAL, Mumbai", "Prateek Kuhad", "Indie", [1800, 50, 0], [800, 250, 0]),
  ev(265, "Sufi Evening", "Completed", "2026-12-05T18:00", "2026-12-05T22:00", "Shaniwar Wada Lawns, Pune", "Nooran Sisters", "Sufi", [2000, 100, 96], [700, 400, 372]),
  ev(266, "Retro Friday", "Cancelled", "2026-12-18T21:00", "2026-12-19T01:00", "High Spirits, Pune", "DJ Aqeel", "Retro", [1500, 60, 8], [600, 140, 22]),
];

const GUESTS = ["Rohan Mehta", "Aisha Khan", "Karan Shah", "Neha Kulkarni", "Vikram Rao", "Sana Iyer", "Dev Patel", "Meera Nair"];

/* sample bookings: they add up to the tickets sold */
const bookingsOf = (event) => {
  const rows = [];

  event.tickets.forEach((t) => {
    const count = Math.min(t.sold, 4);

    for (let i = 0; i < count; i++) {
      const qty = Math.floor(t.sold / count) + (i < t.sold % count ? 1 : 0);
      const n = rows.length;

      rows.push({
        code: `TK${event.id}${String(n + 1).padStart(3, "0")}`,
        user: GUESTS[n % GUESTS.length],
        type: t.type,
        price: t.price,
        qty,
        amount: qty * t.price,
        status: event.status === "Cancelled" ? "Cancelled" : "Paid",
      });
    }
  });

  return rows;
};

const queueOf = (event) =>
  ["Ongoing", "Upcoming"].includes(event.status)
    ? ["Simran Kaur", "Ankit Joshi"].map((user, i) => ({
        code: `Q${event.id}${i + 1}`,
        user,
        type: event.tickets[i].type,
        price: event.tickets[i].price,
        qty: 1,
        amount: event.tickets[i].price,
        status: "Pending",
      }))
    : [];

/* =====================================================
   HELPERS
===================================================== */

const money = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const fmt = (v, o) => new Date(v).toLocaleString("en-IN", o);
const day = (v) => fmt(v, { day: "2-digit", month: "short", year: "numeric" });
const time = (v) => fmt(v, { hour: "numeric", minute: "2-digit" });
const sum = (list, key) => list.reduce((s, x) => s + x[key], 0);
const isPast = (e) => ["Completed", "Cancelled"].includes(e.status);

const Pill = ({ status }) => <span className={`pill ${status.toLowerCase()}`}>{status}</span>;

/* =====================================================
   EVENT DETAILS
===================================================== */

function Details({ event, onBack, onStatus, onDelete }) {
  const [tab, setTab] = useState("booked");
  const [ticket, setTicket] = useState(null);
  const [layout, setLayout] = useState(false);

  const bookings = bookingsOf(event);
  const queue = queueOf(event);
  const rows = tab === "booked" ? bookings : queue;

  const sold = sum(event.tickets, "sold");
  const total = sum(event.tickets, "total");
  const revenue = sum(bookings.filter((b) => b.status === "Paid"), "amount");

  const exportCsv = () => {
    const csv = [
      ["Ticket ID", "User", "Type", "Tickets", "Amount", "Status"],
      ...bookings.map((b) => [b.code, b.user, b.type, b.qty, b.amount, b.status]),
    ]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\n");

    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.name}-bookings.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ask = (message, fn) => window.confirm(message) && fn();

  return (
    <>
      <button className="btn" onClick={onBack}><ArrowLeft size={15} /> Back to events</button>

      <div className="card pad row between">
        <Pill status={event.status} />
        <div className="row">
          <button className="btn" onClick={() => setLayout(true)}><LayoutGrid size={15} /> View layout</button>
          <button className="btn" onClick={exportCsv}><Download size={15} /> Export</button>
          <button className="btn danger" onClick={() => ask(`Delete "${event.name}"?`, onDelete)}>
            <Trash2 size={15} /> Delete
          </button>
          {isPast(event) ? (
            <button className="btn primary" onClick={() => ask("Reopen this event?", () => onStatus("Upcoming"))}>
              <RotateCcw size={15} /> Reopen
            </button>
          ) : (
            <>
              <button className="btn danger" onClick={() => ask("Cancel this event?", () => onStatus("Cancelled"))}>
                <Ban size={15} /> Cancel event
              </button>
              <button className="btn primary" onClick={() => ask("Close as completed?", () => onStatus("Completed"))}>
                <CheckCircle2 size={15} /> Close event
              </button>
            </>
          )}
        </div>
      </div>

      <div className="card pad hero">
        {event.image ? (
          <img className="poster big" src={event.image} alt={`${event.name} poster`} />
        ) : (
          <div className="poster big">{event.name}</div>
        )}
        <div>
          <h2>{event.name}</h2>
          <p className="muted">Event ID #{event.id}</p>
          <dl className="facts">
            {[
              ["Venue", event.venue],
              ["Starts", `${day(event.start)}, ${time(event.start)}`],
              ["Ends", `${day(event.end)}, ${time(event.end)}`],
              ["Artist", event.artist],
              ["Genre", event.genre],
              ["Category", event.category],
              ["Language", event.language],
              ["Organiser", event.organiser],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="stats">
        {[
          ["Tickets sold", `${sold} / ${total}`],
          ["Tickets left", total - sold],
          ["Revenue", money(revenue)],
          ["Sold so far", `${Math.round((sold / total) * 100)}%`],
        ].map(([k, v]) => (
          <div className="card pad" key={k}>
            <span className="muted">{k}</span>
            <h2>{v}</h2>
          </div>
        ))}
      </div>

      <div className="two">
        <div className="card pad">
          <h3>About</h3>
          <p>{event.about}</p>
        </div>
        <div className="card pad">
          <h3>Terms</h3>
          <ul>{TERMS.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </div>

      <div className="card pad">
        <h3>Ticket types</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Type</th><th>Price</th><th>Total</th><th>Sold</th><th>Left</th><th>Description</th></tr>
            </thead>
            <tbody>
              {event.tickets.map((t) => (
                <tr key={t.type}>
                  <td><b>{t.type}</b></td>
                  <td>{money(t.price)}</td>
                  <td>{t.total}</td>
                  <td>{t.sold}</td>
                  <td>{t.total - t.sold}</td>
                  <td>{t.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card pad">
        <div className="row">
          <button className={`btn${tab === "booked" ? " on" : ""}`} onClick={() => setTab("booked")}>Ticket status</button>
          <button className={`btn${tab === "queue" ? " on" : ""}`} onClick={() => setTab("queue")}>In queue ({queue.length})</button>
        </div>

        {rows.length === 0 ? (
          <p className="muted">No entries yet.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr><th>User</th><th>Tickets</th><th>Type</th><th>Amount</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.code}>
                    <td>{b.user}</td>
                    <td>{b.qty}</td>
                    <td>{b.type}</td>
                    <td>{money(b.amount)}</td>
                    <td><Pill status={b.status} /></td>
                    <td>
                      {b.status !== "Cancelled" && (
                        <button className="btn" onClick={() => setTicket(b)}>View</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(ticket || layout) && (
        <div className="overlay" onClick={() => { setTicket(null); setLayout(false); }}>
          <div className="card pad modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h3>{ticket ? "Ticket details" : "Venue layout"}</h3>
              <button className="btn" aria-label="Close" onClick={() => { setTicket(null); setLayout(false); }}>
                <X size={16} />
              </button>
            </div>

            {ticket ? (
              <>
                <h2>{event.name}</h2>
                <div className="qr"><QrCode size={120} /><small>Sample only, not scannable</small></div>
                <p><b>Ticket ID:</b> {ticket.code}</p>
                <p><b>Name:</b> {ticket.user}</p>
                <p><b>Ticket:</b> {ticket.type}, {ticket.qty} × {money(ticket.price)}</p>
                <p><b>Total:</b> {money(ticket.amount)}</p>
              </>
            ) : (
              <p>{event.layout}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* =====================================================
   FIND THE SELECTED EVENT   (/Events/Details?id=261)
===================================================== */

const matches = (e, id) => [e._id, e.id, e.number].some((v) => v != null && String(v) === id);

/* your All Events page saves its events in the browser: read them if present */
const savedEvent = (id) => {
  for (const name of ["localStorage", "sessionStorage"]) {
    for (const key of ["rz-list", "rz-seed"]) {
      try {
        const list = JSON.parse(window[name].getItem(key));
        const found = Array.isArray(list) && list.find((e) => matches(e, id));
        if (found) return found;
      } catch {
        /* storage blocked or unreadable: use the static data */
      }
    }
  }
  return null;
};

const validDate = (v, fallback) => (v && !Number.isNaN(new Date(v).getTime()) ? v : fallback);

/* turns a saved event into the shape this page shows; static values fill gaps */
const fromSaved = (s) => {
  const base = ev(
    s.number ?? s.id ?? s._id,
    s.name || "Untitled event",
    s.status || "Upcoming",
    validDate(s.eventStart || s.date, "2026-12-26T19:00"),
    "",
    s.location || s.venue || "Venue to be announced",
    s.artist || "To be announced",
    s.type || "Live Music",
    [3000, 100, 0],
    [1500, 100, 0]
  );

  base.end = validDate(s.eventEnd, new Date(new Date(base.start).getTime() + 4 * 36e5).toISOString());
  base.image = s.image;
  base.organiser = s.organiser || base.organiser;
  base.about = s.description || base.about;

  if (Array.isArray(s.ticketDetails) && s.ticketDetails.length) {
    let left = Number(s.sold) || 0;

    base.tickets = s.ticketDetails.map((t) => {
      const total = Number(t.total) || 0;
      const sold = t.sold != null ? Number(t.sold) : Math.min(left, total);
      if (t.sold == null) left -= sold;
      return { type: t.type || "Ticket", price: Number(t.price) || 0, total, sold, desc: t.description || "" };
    });
  } else {
    base.tickets[0].sold = Math.min(Number(s.sold) || 0, 100);
    base.tickets[1].sold = Math.max(Math.min((Number(s.sold) || 0) - 100, 100), 0);
  }

  return base;
};

/* =====================================================
   PAGE
===================================================== */

function DetailsRoute() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [event, setEvent] = useState(undefined); // undefined = still loading

  useEffect(() => {
    const saved = id && savedEvent(id);
    setEvent(saved ? fromSaved(saved) : EVENTS.find((e) => matches(e, id)) || null);
  }, [id]);

  if (event === undefined) return null;

  const back = () => router.push("/Events");

  return (
    <main className="evp">
      <style>{CSS}</style>

      <div className="wrap">
        {event ? (
          <Details
            key={id}
            event={event}
            onBack={back}
            onStatus={(status) => setEvent((e) => ({ ...e, status }))}
            onDelete={back}
          />
        ) : (
          <div className="card pad">
            <p>Event not found. Select an event from the All Events page.</p>
            <button className="btn" onClick={back}>Back to events</button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function EventDetailsPage() {
  return (
    <Suspense fallback={null}>
      <DetailsRoute />
    </Suspense>
  );
}

/* =====================================================
   STYLES
===================================================== */

const CSS = `
.evp{width:100%;min-height:100vh;color:#1f1b2d;background:#f6f5fa;font-family:system-ui,sans-serif;font-size:14px}
.evp .wrap{max-width:1100px;margin:0 auto;padding:20px 16px;display:flex;flex-direction:column;gap:14px}
.evp *{box-sizing:border-box}
.evp h1,.evp h2,.evp h3{margin:4px 0;line-height:1.25;font-weight:700}
.evp ul{list-style:disc;padding-left:20px}
.evp h2{font-size:21px}.evp h3{font-size:16px}
.evp p{margin:8px 0}
.evp .wrap>.btn{align-self:flex-start}
.evp .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.evp .between{justify-content:space-between}
.evp .card{background:#fff;border:1px solid #e6e3ef;border-radius:12px;overflow:hidden}
.evp .pad{padding:16px}
.evp .muted{color:#6f6a82}
.evp .btn{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border:1px solid #ddd8ea;border-radius:8px;background:#fff;color:inherit;cursor:pointer;font:inherit}
.evp .btn.on,.evp .btn.primary{background:#6d3fb0;border-color:#6d3fb0;color:#fff}
.evp .btn.danger{color:#b4232f}
.evp .poster{height:130px;display:flex;align-items:center;justify-content:center;text-align:center;padding:12px;color:#fff;font:italic 22px Georgia,serif;background:linear-gradient(135deg,#2c1a3a,#7b449a,#d9788f)}
.evp .poster.big{height:100%;min-height:220px;border-radius:10px}
.evp .pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;background:#eee;color:#555}
.evp .ongoing,.evp .paid{background:#dcf5e5;color:#146c3a}
.evp .upcoming{background:#e3ecff;color:#2448a8}
.evp .draft,.evp .pending{background:#fff1d6;color:#8a5a00}
.evp .cancelled{background:#fde2e4;color:#a31c28}
.evp .scroll{overflow-x:auto}
.evp table{width:100%;border-collapse:collapse}
.evp th,.evp td{text-align:left;padding:10px 12px;border-bottom:1px solid #eeebf5}
.evp th{font-size:12px;color:#6f6a82}
.evp .hero{display:grid;grid-template-columns:240px 1fr;gap:18px}
.evp .facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin:12px 0 0}
.evp dt{font-size:12px;color:#6f6a82}.evp dd{margin:2px 0 0;font-weight:600}
.evp .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px}
.evp .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}
.evp .overlay{position:fixed;inset:0;background:rgba(20,12,35,.6);display:flex;align-items:center;justify-content:center;padding:16px;z-index:1000}
.evp .modal{width:100%;max-width:380px;max-height:90vh;overflow:auto}
.evp .qr{display:flex;flex-direction:column;align-items:center;gap:4px;margin:12px 0}
@media (max-width:650px){.evp .hero{grid-template-columns:1fr}}
`;
