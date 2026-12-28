// @ts-nocheck
"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft, Ban, CalendarDays, CheckCircle2, Download, LayoutGrid, MapPin,
  Mic2, QrCode, RotateCcw, Trash2, X,
} from "lucide-react";
import "./Details.css";

const TERMS = [
  "Entry is allowed only with a valid ticket and photo ID",
  "Tickets are non-transferable",
  "Outside food and drinks are not allowed",
  "The organiser can refuse entry for safety reasons",
];

const ev = (id, name, status, start, end, venue, artist, genre, vip, general) => ({
  id, name, status, start, end, venue, artist, genre,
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
  ["Ongoing", "Upcoming"].includes(event.status) && event.tickets.length
    ? ["Simran Kaur", "Ankit Joshi"].map((user, i) => {
        const t = event.tickets[i % event.tickets.length];
        return { code: `Q${event.id}${i + 1}`, user, type: t.type, price: t.price, qty: 1, amount: t.price, status: "Pending" };
      })
    : [];

const money = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const fmt = (v, o) => new Date(v).toLocaleString("en-IN", o);
const day = (v) => fmt(v, { day: "2-digit", month: "short", year: "numeric" });
const time = (v) => fmt(v, { hour: "numeric", minute: "2-digit" });
const sum = (list, key) => list.reduce((s, x) => s + x[key], 0);
const percent = (sold, total) => (total ? Math.min(Math.round((sold / total) * 100), 100) : 0);

const Pill = ({ status }) => <span className={`pill ${status.toLowerCase()}`}>{status}</span>;
const Bar = ({ value }) => (
  <div className="bar" role="progressbar" aria-label="Tickets sold" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
    <span style={{ width: `${value}%` }} />
  </div>
);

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
  const past = ["Completed", "Cancelled"].includes(event.status);

  const close = () => { setTicket(null); setLayout(false); };
  const ask = (message, fn) => window.confirm(message) && fn();

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const exportCsv = () => {
    const csv = [
      ["Ticket ID", "User", "Type", "Tickets", "Amount", "Status"],
      ...bookings.map((b) => [b.code, b.user, b.type, b.qty, b.amount, b.status]),
    ]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.name}-bookings.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="row between">
        <button className="btn" onClick={onBack}><ArrowLeft size={16} /> Back to events</button>
        <div className="row">
          <button className="btn" onClick={() => setLayout(true)}><LayoutGrid size={16} /> View layout</button>
          <button className="btn" onClick={exportCsv}><Download size={16} /> Export</button>
          <button className="btn danger" onClick={() => ask(`Delete "${event.name}"?`, onDelete)}><Trash2 size={16} /> Delete</button>
          {past ? (
            <button className="btn primary" onClick={() => ask("Reopen this event?", () => onStatus("Upcoming"))}><RotateCcw size={16} /> Reopen</button>
          ) : (
            <>
              <button className="btn danger" onClick={() => ask("Cancel this event?", () => onStatus("Cancelled"))}><Ban size={16} /> Cancel event</button>
              <button className="btn primary" onClick={() => ask("Close as completed?", () => onStatus("Completed"))}><CheckCircle2 size={16} /> Close event</button>
            </>
          )}
        </div>
      </div>

      {/* hero shaped like a ticket with a tear-off stub */}
      <header className="hero">
        <div className="art">
          {event.image && <img src={event.image} alt={`${event.name} poster`} />}
          <div className="art-text">
            <Pill status={event.status} />
            <h1>{event.name}</h1>
            <p><MapPin size={16} /> {event.venue}</p>
            <p><Mic2 size={16} /> {event.artist}</p>
            <p><CalendarDays size={16} /> {day(event.start)}, {time(event.start)}</p>
          </div>
        </div>
        <div className="stub">
          <span>Revenue</span>
          <strong>{money(revenue)}</strong>
          <Bar value={percent(sold, total)} />
          <span>{sold} of {total} tickets sold ({percent(sold, total)}%)</span>
          <span>{Math.max(total - sold, 0)} left</span>
        </div>
      </header>

      <section className="tiers">
        {event.tickets.map((t, i) => (
          <article className="card tier" key={`${t.type}-${i}`}>
            <div className="row between"><h3>{t.type}</h3><b className="price">{money(t.price)}</b></div>
            <p className="muted">{t.desc}</p>
            <Bar value={percent(t.sold, t.total)} />
            <div className="row between muted"><span>{t.sold} of {t.total} sold</span><span>{Math.max(t.total - t.sold, 0)} left</span></div>
          </article>
        ))}
      </section>

      <div className="two">
        <section className="card">
          <h3>About</h3>
          <p>{event.about}</p>
          <h3>Terms</h3>
          <ul>{TERMS.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
        <section className="card">
          <h3>Event info</h3>
          <dl>
            {[
              ["Event ID", `#${event.id}`],
              ["Starts", `${day(event.start)}, ${time(event.start)}`],
              ["Ends", `${day(event.end)}, ${time(event.end)}`],
              ["Genre", event.genre],
              ["Category", event.category],
              ["Language", event.language],
              ["Organiser", event.organiser],
            ].map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </section>
      </div>

      <section className="card">
        <div className="tabs">
          <button className={tab === "booked" ? "on" : ""} onClick={() => setTab("booked")}>Ticket status ({bookings.length})</button>
          <button className={tab === "queue" ? "on" : ""} onClick={() => setTab("queue")}>In queue ({queue.length})</button>
        </div>
        {rows.length === 0 ? (
          <p className="muted empty">{tab === "booked" ? "No tickets have been booked yet." : "Nobody is waiting in the queue."}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead><tr><th>User</th><th>Tickets</th><th>Type</th><th>Amount</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.code}>
                    <td><div className="user"><i>{b.user[0]}</i>{b.user}</div></td>
                    <td>{b.qty}</td>
                    <td>{b.type}</td>
                    <td>{money(b.amount)}</td>
                    <td><Pill status={b.status} /></td>
                    <td>{b.status !== "Cancelled" && <button className="btn" onClick={() => setTicket(b)}>View</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {(ticket || layout) && (
        <div className="overlay" onClick={close}>
          <div className="card modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h3>{ticket ? "Ticket details" : "Venue layout"}</h3>
              <button className="btn" aria-label="Close" onClick={close}><X size={16} /></button>
            </div>
            {ticket ? (
              <>
                <h2>{event.name}</h2>
                <div className="qr"><QrCode size={130} /><small>Sample only, not scannable</small></div>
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

/* find the selected event: /Events/Details?id=261 */
const matches = (e, id) => [e?._id, e?.id, e?.number].some((v) => v != null && String(v) === id);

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
      const sold = t.sold != null ? Number(t.sold) || 0 : Math.min(left, total);
      if (t.sold == null) left -= sold;
      return { type: t.type || "Ticket", price: Number(t.price) || 0, total, sold, desc: t.description || "" };
    });
  } else {
    base.tickets[0].sold = Math.min(Number(s.sold) || 0, 100);
    base.tickets[1].sold = Math.max(Math.min((Number(s.sold) || 0) - 100, 100), 0);
  }
  return base;
};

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
      <div className="wrap">
        {event ? (
          <Details key={id} event={event} onBack={back} onDelete={back}
            onStatus={(status) => setEvent((e) => ({ ...e, status }))} />
        ) : (
          <div className="card">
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
