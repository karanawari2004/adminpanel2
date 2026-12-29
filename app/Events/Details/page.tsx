// @ts-nocheck
"use client";

import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  IndianRupee,
  LayoutGrid,
  MapPin,
  Pencil,
  QrCode,
  RotateCcw,
  Search,
  Ticket,
  Trash2,
  TrendingUp,
  User,
  Users,
  X,
} from "lucide-react";

import "./Details.css";

/* =====================================================
   LOCALE HELPERS (inline replacement for ../../locale)
===================================================== */

const getLocale = () => "en-IN";

const formatNumber = (value) =>
  new Intl.NumberFormat(getLocale()).format(value);

const formatCurrency = (value, options = {}) =>
  new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: "INR",
    ...options,
  }).format(value);

const useLocaleChange = () => {};

/* =====================================================
   STATIC SAMPLE DATA
===================================================== */

const svgUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const SAMPLE_POSTER = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1b1147"/>
        <stop offset="0.55" stop-color="#5236ED"/>
        <stop offset="1" stop-color="#3b82f6"/>
      </linearGradient>
    </defs>
    <rect width="400" height="500" fill="url(#g)"/>
    <circle cx="320" cy="90" r="120" fill="#ffffff" opacity="0.08"/>
    <circle cx="70" cy="430" r="150" fill="#ffffff" opacity="0.06"/>
    <rect x="30" y="300" width="340" height="150" rx="6" fill="#f6f2ea"/>
    <text x="200" y="365" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="34" fill="#17172e">Champagne Showers</text>
    <text x="200" y="395" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" letter-spacing="3" fill="#17172e">EVERY NIGHT</text>
    <text x="200" y="420" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" letter-spacing="2" fill="#5f6680">SIOLIM, GOA</text>
  </svg>`
);

const sampleQr = (seed) => {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;

  const rand = () => {
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  };

  const n = 25;
  const inFinder = (x, y) =>
    (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);

  let cells = "";

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!inFinder(x, y) && rand() > 0.52) {
        cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
      }
    }
  }

  const finder = (ox, oy) =>
    `<rect x="${ox}" y="${oy}" width="7" height="7" fill="#111"/>` +
    `<rect x="${ox + 1}" y="${oy + 1}" width="5" height="5" fill="#fff"/>` +
    `<rect x="${ox + 2}" y="${oy + 2}" width="3" height="3" fill="#111"/>`;

  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">
      <rect width="${n}" height="${n}" fill="#fff"/>
      <g fill="#111">${cells}</g>
      ${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}
    </svg>`
  );
};

const SAMPLE_EVENT = {
  _id: "6b12fb1b05c6b3d1fc964942",
  number: 261,
  name: "Test Event",
  status: "Ongoing",
  image: SAMPLE_POSTER,
  eventStart: "2026-12-08T23:09:00",
  eventEnd: "2026-12-09T23:09:00",
  organiser: "System Admin",
  bookingPercentage: 5,
  location: "Thalassa, Vaddy, Siolim, Goa, India",
  language: ["Hindi", "English"],
  genres: ["BollyTech"],
  categories: ["Music"],
  artists: [{ name: "AP Dhillon", image: "" }],
  description:
    "**Champagne Showers** is a late-night open-air party by the beach.\n- Live set by AP Dhillon\n- Premium bar and lounge seating\n- Entry is by QR ticket only",
  terms:
    "- Entry is allowed only with a valid ticket and photo ID\n- Tickets are non-transferable\n- Outside food and drinks are not allowed\n- The organiser can refuse entry for safety reasons",
  layoutDescription:
    "Main stage faces the beach. VVIP lounge is on the left of the stage, Choose On Spot area is behind the sound desk.",
  ticketDetails: [
    {
      id: 1,
      type: "VVIP",
      price: 3000,
      total: 100,
      description: "Lounge seating, premium bar and a dedicated entry lane",
    },
    {
      id: 2,
      type: "Choose On Spot",
      price: 1500,
      total: 100,
      description: "General entry, pick your spot on the floor",
    },
  ],
};

const mk = (id, user, type, base, status, bookedAt, ticketId, extra = {}) => {
  const qty = extra.qty || 1;
  const delivery = extra.delivery || 0;
  const fee = Math.round(base * qty * 0.05);
  const cgst = Math.round((fee + delivery) * 0.09);
  const total = base * qty + fee + delivery + cgst + cgst;

  return {
    id,
    user,
    tickets: qty,
    type,
    unitPrice: base,
    amount: total,
    addOns: extra.addOns || [],
    status,
    bookedAt,
    ticketId,
    qr: sampleQr(ticketId),
    deliveryAddress:
      extra.address ||
      (delivery ? "" : "E-ticket, no home delivery"),
    bookingFee: fee,
    deliveryCharge: delivery,
    basePrice: base * qty,
    cgst,
    sgst: cgst,
  };
};

const HOME = "Flat 4B, Palm Residency, Candolim, Goa 403515";

const SAMPLE_BOOKINGS = [
  mk(1, "Rohan Mehta", "VVIP", 3000, "Paid", "2026-12-05T12:49:00", "A91KQ2", { addOns: ["Parking"] }),
  mk(2, "Aisha Khan", "VVIP", 3000, "Paid", "2026-12-05T12:49:00", "B73LM8"),
  mk(3, "Karan Shah", "VVIP", 3000, "Paid", "2026-12-05T12:53:00", "C28XZ4", { delivery: 40, address: HOME }),
  mk(4, "Neha Kulkarni", "VVIP", 3000, "Paid", "2026-12-05T12:53:00", "D56PR1", { addOns: ["Welcome drink"] }),
  mk(5, "Vikram Rao", "VVIP", 3000, "Paid", "2026-12-05T13:47:00", "E40TN9"),
  mk(6, "Prerana", "Choose On Spot", 1500, "Paid", "2026-12-05T13:53:00", "F12WQ6"),
  mk(7, "Prerana", "Choose On Spot", 1500, "Paid", "2026-12-05T13:53:00", "G85HV3", { addOns: ["Cloakroom"] }),
  mk(8, "Sana Iyer", "VVIP", 3000, "Paid", "2026-12-05T14:50:00", "H67CD7"),
  mk(9, "Dev Patel", "Choose On Spot", 1500, "Paid", "2026-12-07T13:07:00", "Y45UJX", { qty: 2 }),
  mk(10, "Meera Nair", "VVIP", 3000, "Paid", "2026-12-07T16:40:00", "J33NB5", { addOns: ["Parking", "Welcome drink"] }),
  mk(11, "Arjun Verma", "VVIP", 3000, "Paid", "2026-12-07T17:31:00", "K94RF2"),
  mk(12, "Isha Bose", "VVIP", 3000, "Cancelled", "2026-12-07T19:32:00", "L18ES8"),
  mk(13, "Rahul Jain", "VVIP", 3000, "Cancelled", "2026-12-07T19:32:00", "M72GA4"),
  mk(14, "Tanvi Desai", "Choose On Spot", 1500, "Paid", "2026-12-07T19:33:00", "N50YT1"),
  mk(15, "Yash Gupta", "Choose On Spot", 1500, "Pending", "2026-12-07T19:33:00", "P29UK6"),
  mk(16, "Prerana", "Choose On Spot", 1500, "Paid", "2026-12-08T19:15:00", "Q81ZW9", { delivery: 40, address: HOME }),
];

const SAMPLE_QUEUE = [
  mk(101, "Simran Kaur", "VVIP", 3000, "Pending", "2026-12-08T20:02:00", "R11AB3"),
  mk(102, "Ankit Joshi", "Choose On Spot", 1500, "Pending", "2026-12-08T20:10:00", "S22CD4"),
];

/* =====================================================
   HELPERS
===================================================== */

const num = (v) => Number(v) || 0;

const money = (n) => formatCurrency(n, { maximumFractionDigits: 0 });

const parseLoose = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const clock = (d) =>
  d.toLocaleTimeString(getLocale(), { hour: "numeric", minute: "2-digit" });

const stamp = (value) => {
  const d = parseLoose(value);
  if (!d) return value ? String(value) : "—";

  const date = d.toLocaleDateString(getLocale(), {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });

  return `${date}, ${clock(d)}`;
};

const hoursBetween = (a, b) => {
  const s = parseLoose(a);
  const e = parseLoose(b);
  if (!s || !e || e < s) return "—";

  const h = Math.round((e - s) / 36e5);
  return h >= 24 && h % 24 === 0
    ? `${h / 24} day${h / 24 > 1 ? "s" : ""}`
    : `${h} hrs`;
};

const rangeOf = (event) => {
  const start = event.eventStart || event.date || "";
  const end = event.eventEnd || "";

  if (!end && typeof start === "string" && / to /i.test(start)) {
    const [a, ...rest] = start.split(/ to /i);
    return { start: a.trim(), end: rest.join(" to ").trim() };
  }

  return { start, end };
};

const asList = (...values) => {
  for (const v of values) {
    if (Array.isArray(v) && v.length) return v.map(String);

    if (typeof v === "string" && v.trim()) {
      return v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  return [];
};

const artistsOf = (event) => {
  const raw = Array.isArray(event.artists)
    ? event.artists
    : Array.isArray(event.artist)
    ? event.artist
    : asList(event.artists, event.artist);

  return raw
    .map((a) =>
      typeof a === "object" && a
        ? { name: String(a.name || a.title || ""), image: a.image || a.photo || "" }
        : { name: String(a || ""), image: "" }
    )
    .filter((a) => a.name && a.name !== "Not Assigned");
};

const initialsOf = (title) => {
  const words = String(title)
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/gi, ""))
    .filter(Boolean);

  if (!words.length) return "·";

  return (
    words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)
  ).toUpperCase();
};

const statusKey = (status) =>
  String(status || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-");

const ticketsOf = (event) => {
  const raw = [
    event.ticketDetails,
    event.tickets,
    event.ticketTypes,
    event.ticket_types,
    event.ticketCategories,
  ].find((v) => Array.isArray(v) && v.length);

  return (raw || [])
    .filter((t) => t && typeof t === "object")
    .map((t, i) => {
      const soldRaw = t.sold ?? t.ticketSold ?? t.soldCount ?? t.booked;

      return {
        key: t.id ?? t._id ?? i,
        type: t.type ?? t.name ?? t.ticketType ?? t.category ?? "Ticket",
        price: num(t.price),
        total: num(
          t.total ?? t.totalTickets ?? t.quantity ?? t.totalQuantity ?? t.capacity
        ),
        desc: t.CatagoryDescription ?? t.description ?? t.ticketDescription ?? "",
        sold: num(soldRaw),
        hasSold: soldRaw != null,
      };
    });
};

const addOnsText = (list) => {
  if (!Array.isArray(list) || !list.length) return "—";
  return list.map((a) => (typeof a === "object" ? a.name : a)).join(", ");
};

const ticketIdOf = (b) =>
  String(b.ticketId ?? b.ticketCode ?? b.code ?? b.bookingId ?? "") || "—";

const rawQrOf = (b) => b.qr ?? b.qrCode ?? b.qrImage ?? b.qrUrl ?? b.qr_code ?? "";

const qrSrc = (raw) => {
  if (!raw) return "";

  const s = String(raw).trim();

  if (/^(data:|https?:|blob:|\/)/i.test(s)) return s;

  if (s.length > 100 && /^[A-Za-z0-9+/=\s]+$/.test(s)) {
    return `data:image/png;base64,${s.replace(/\s/g, "")}`;
  }

  return "";
};

const receiptOf = (b) => {
  const qty = num(b.tickets) || 1;
  const amount = num(b.amount ?? b.total);

  return {
    qty,
    unit: num(b.unitPrice ?? b.price) || amount / qty,
    bookingFee: num(b.bookingFee),
    delivery: num(b.deliveryCharge ?? b.homeDeliveryCharge),
    base: num(b.basePrice),
    cgst: num(b.cgst),
    sgst: num(b.sgst),
    rate: b.gstRate ?? 9,
    total: amount,
    address: String(b.deliveryAddress || b.address || "").trim(),
  };
};

function renderInline(text) {
  return text
    .split(/(\*\*[^*]+\*\*|_[^_]+_|<u>[^<]+<\/u>)/g)
    .filter(Boolean)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }

      if (part.startsWith("<u>") && part.endsWith("</u>")) {
        return <u key={i}>{part.slice(3, -4)}</u>;
      }

      if (part.startsWith("_") && part.endsWith("_") && part.length > 2) {
        return <em key={i}>{part.slice(1, -1)}</em>;
      }

      return <Fragment key={i}>{part}</Fragment>;
    });
}

function RichText({ text }) {
  const value = String(text || "").trim();

  if (!value) return <p className="ed-empty">—</p>;

  const blocks = [];

  value.split("\n").forEach((line) => {
    const item = line.match(/^\s*[-•]\s+(.*)$/);

    if (item) {
      const last = blocks[blocks.length - 1];

      if (last && last.list) last.items.push(item[1]);
      else blocks.push({ list: true, items: [item[1]] });
    } else if (line.trim()) {
      blocks.push({ text: line });
    }
  });

  return (
    <div className="ed-rich">
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i}>
            {b.items.map((it, j) => (
              <li key={j}>{renderInline(it)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{renderInline(b.text)}</p>
        )
      )}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="ed-field">
      <span className="ed-field-label">{label}</span>
      {children}
    </div>
  );
}

function Chips({ items }) {
  if (!items.length) return <span className="ed-empty">—</span>;

  return (
    <div className="ed-chips">
      {items.map((x) => (
        <span className="ed-chip" key={x}>
          {x}
        </span>
      ))}
    </div>
  );
}

function ReceiptRow({ label, value }) {
  return (
    <div className="ed-t-row">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

function Detail({ icon: Icon, label, value, wide }) {
  if (value === undefined || value === null || String(value).trim() === "") return null;

  return (
    <div className={`ed-detail${wide ? " is-wide" : ""}`}>
      <span className="ed-detail-icon" aria-hidden="true">
        <Icon size={16} />
      </span>

      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, hint, tone }) {
  return (
    <article className={`ed-stat${tone ? ` is-${tone}` : ""}`}>
      <span className="ed-stat-icon" aria-hidden="true">
        <Icon size={20} />
      </span>

      <div>
        <span className="ed-stat-label">{label}</span>
        <strong>{value}</strong>
        {hint && <small>{hint}</small>}
      </div>
    </article>
  );
}

/* =====================================================
   EVENT DETAILS VIEW
===================================================== */

function EventDetails({
  event = SAMPLE_EVENT,
  bookings = SAMPLE_BOOKINGS,
  queue = SAMPLE_QUEUE,
  onBack,
  onDelete,
  onStatusChange,
  onEdit,
  onExport,
  onOpenBooking,
  fetchQr,
}) {
  useLocaleChange();
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [tab, setTab] = useState("status");
  const [selected, setSelected] = useState(null);
  const [qr, setQr] = useState({ src: "", state: "idle" });
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const fetchRef = useRef(fetchQr);
  fetchRef.current = fetchQr;

  useEffect(() => {
    if (!layoutOpen && !selected) return undefined;

    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setLayoutOpen(false);
      setSelected(null);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [layoutOpen, selected]);

  useEffect(() => {
    if (!selected && !layoutOpen) return undefined;

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = prev;
    };
  }, [selected, layoutOpen]);

  useEffect(() => {
    if (!selected) return undefined;

    const direct = qrSrc(rawQrOf(selected));

    if (direct) {
      setQr({ src: direct, state: "ready" });
      return undefined;
    }

    if (!fetchRef.current) {
      setQr({ src: "", state: "missing" });
      return undefined;
    }

    let live = true;
    setQr({ src: "", state: "loading" });

    Promise.resolve(fetchRef.current(selected))
      .then((res) => {
        if (!live) return;
        const src = qrSrc(res);
        setQr(src ? { src, state: "ready" } : { src: "", state: "missing" });
      })
      .catch(() => {
        if (live) setQr({ src: "", state: "missing" });
      });

    return () => {
      live = false;
    };
  }, [selected]);

  if (!event) return null;

  const status = statusKey(event.status);
  const isClosed = ["completed", "past", "ended"].includes(status);
  const isCancelled = status === "cancelled";
  const canAct = !isClosed && !isCancelled;

  const idText = String(event.number ?? "").startsWith("EV-")
    ? event.number
    : `#${event.number ?? event.id ?? "—"}`;

  const mongoId = typeof event._id === "string" ? event._id : "";

  const genres = asList(event.genres, event.genre, event.type);
  const categories = asList(event.categories, event.category);
  const artists = artistsOf(event);
  const languages = asList(event.language);
  const range = rangeOf(event);
  const duration = hoursBetween(range.start, range.end);

  const location = event.venueAnnouncement
    ? "Venue to be announced"
    : event.location || event.venue || "—";

  const hasLocation = !!location && location !== "—";
  const hasLayout = !!(event.layoutImage || event.layoutDescription);

  const liveBookings = bookings.filter((b) => statusKey(b.status) !== "cancelled");

  const soldFromBookings = (type) =>
    liveBookings
      .filter((b) => String(b.type).toLowerCase() === String(type).toLowerCase())
      .reduce((s, b) => s + (num(b.tickets) || 1), 0);

  let tickets = ticketsOf(event).map((t) =>
    t.hasSold ? t : { ...t, sold: soldFromBookings(t.type), hasSold: true }
  );

  if (!tickets.length && bookings.length) {
    const seen = new Map();

    bookings.forEach((b) => {
      const name = b.type || "Ticket";

      if (!seen.has(name)) {
        const qty = num(b.tickets) || 1;

        seen.set(name, {
          key: name,
          type: name,
          price: num(b.unitPrice ?? b.price) || num(b.amount) / qty,
          total: 0,
          desc: "",
          sold: soldFromBookings(name),
          hasSold: true,
        });
      }
    });

    tickets = [...seen.values()];
  }

  const sold =
    event.sold != null
      ? num(event.sold)
      : tickets.reduce((s, t) => s + t.sold, 0);

  const capacity =
    tickets.reduce((s, t) => s + t.total, 0) || num(event.capacity);

  const remaining = capacity ? Math.max(capacity - sold, 0) : null;
  const sellPct = capacity ? Math.min(Math.round((sold / capacity) * 100), 100) : 0;

  const ticketTotals = {
    total: tickets.reduce((s, t) => s + t.total, 0),
    sold: tickets.reduce((s, t) => s + t.sold, 0),
  };

  const revenue = liveBookings
    .filter((b) => statusKey(b.status) === "paid")
    .reduce((s, b) => s + num(b.amount), 0);

  const cancelledCount = bookings.length - liveBookings.length;

  const source = tab === "status" ? bookings : queue;
  const q = query.trim().toLowerCase();

  const rows = q
    ? source.filter((b) =>
        [b.user, b.type, ticketIdOf(b), b.status]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
    : source;

  const sel = selected ? receiptOf(selected) : null;

  const change = (next, message) => {
    if (window.confirm(message)) onStatusChange?.(next);
  };

  const remove = () => {
    if (window.confirm(`Delete "${event.name}"? This can't be undone.`)) {
      onDelete?.();
    }
  };

  const openBooking = (b) => {
    setSelected(b);
    onOpenBooking?.(b);
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(mongoId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const exportBookings = () => {
    if (onExport) {
      onExport(bookings);
      return;
    }

    const head = [
      "Ticket ID",
      "User",
      "Tickets",
      "Ticket type",
      "Amount paid",
      "Add-ons",
      "Status",
      "Booking timing",
    ];

    const body = bookings.map((b) => [
      ticketIdOf(b),
      b.user || "",
      b.tickets ?? 1,
      b.type || "",
      b.amount ?? 0,
      addOnsText(b.addOns),
      b.status || "",
      stamp(b.bookedAt),
    ]);

    const csv = [head, ...body]
      .map((row) =>
        row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");

    a.href = url;
    a.download = `${String(event.name || "event").replace(/\s+/g, "-")}-bookings.csv`;
    a.click();

    URL.revokeObjectURL(url);
  };

  return (
    <div className="ed-page">
      {/* HEADER */}
      <header className="ed-header">
        <button type="button" className="ed-back" onClick={onBack}>
          <ArrowLeft size={15} />
          Back
        </button>

        <h1>View Event</h1>

        <nav className="ed-crumbs" aria-label="Breadcrumb">
          <span>Events</span>
          <i>/</i>
          <span>List</span>
          <i>/</i>
          <b>View Event</b>
        </nav>
      </header>

      {/* ACTION BAR */}
      <section className="ed-toolbar" aria-label="Event actions">
        <div className="ed-status">
          <span className="ed-status-label">Event status</span>

          <span className={`admin-status-pill ${status}`}>
            <span className="admin-status-dot" />
            {event.status || "Unknown"}
          </span>
        </div>

        <div className="ed-actions">
          {hasLayout && (
            <button type="button" className="ed-btn" onClick={() => setLayoutOpen(true)}>
              <LayoutGrid size={15} />
              View layout
            </button>
          )}

          <button type="button" className="ed-btn" onClick={exportBookings}>
            <Download size={15} />
            Export booked ticket data
          </button>

          <button
            type="button"
            className="ed-icon-btn is-danger"
            aria-label="Delete event"
            title="Delete event"
            onClick={remove}
          >
            <Trash2 size={16} />
          </button>

          <button
            type="button"
            className="ed-btn ed-btn-update"
            onClick={() => onEdit?.(event)}
          >
            <Pencil size={15} />
            Update event
          </button>

          {canAct ? (
            <>
              <button
                type="button"
                className="ed-btn ed-btn-danger"
                onClick={() =>
                  change(
                    "Cancelled",
                    `Cancel "${event.name}"? Guests will no longer be able to book.`
                  )
                }
              >
                <Ban size={15} />
                Cancel event
              </button>

              <button
                type="button"
                className="ed-btn ed-btn-primary"
                onClick={() =>
                  change("Completed", `Close "${event.name}" as completed?`)
                }
              >
                <CheckCircle2 size={15} />
                Close event
              </button>
            </>
          ) : (
            <button
              type="button"
              className="ed-btn"
              onClick={() =>
                change("Upcoming", `Reopen "${event.name}" as upcoming?`)
              }
            >
              <RotateCcw size={15} />
              Reopen event
            </button>
          )}
        </div>
      </section>

      {/* EVENT HERO */}
      <section className="ed-card ed-hero">
        <div className="ed-poster">
          {event.image ? (
            <img src={event.image} alt={`${event.name} poster`} />
          ) : (
            <span aria-hidden="true">
              {String(event.name || "?").trim().charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className="ed-hero-main">
          <div className="ed-title-block">
            <h2>{event.name}</h2>

            <p className="ed-id">
              Event ID <b>{idText}</b>
            </p>

            {mongoId && (
              <button
                type="button"
                className="ed-mongo"
                onClick={copyId}
                title="Copy ID"
                aria-label="Copy event ID"
              >
                <code>{mongoId}</code>
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            )}
          </div>

          <div className="ed-pills">
            <span className="ed-pill">
              <Calendar size={14} aria-hidden="true" />
              {stamp(range.start)}
            </span>

            <span className="ed-pill">
              <MapPin size={14} aria-hidden="true" />
              {location}
            </span>

            {capacity > 0 && (
              <span className="ed-pill">
                <Users size={14} aria-hidden="true" />
                {formatNumber(capacity)} tickets
              </span>
            )}
          </div>

          <div className="ed-facts">
            <Field label="Language">
              <Chips items={languages} />
            </Field>

            <Field label="Genres">
              <Chips items={genres} />
            </Field>

            <Field label="Category">
              <Chips items={categories} />
            </Field>

            <Field label="Artist">
              {artists.length ? (
                <div className="ed-chips">
                  {artists.map((a) => (
                    <span className="ed-chip ed-chip-artist" key={a.name}>
                      <span className="ed-avatar" aria-hidden="true">
                        {a.image ? <img src={a.image} alt="" /> : initialsOf(a.name)}
                      </span>
                      {a.name}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="ed-empty">—</span>
              )}
            </Field>
          </div>
        </div>
      </section>

      {/* SALES SNAPSHOT */}
      <section className="ed-stats" aria-label="Sales snapshot">
        <StatCard
          icon={Ticket}
          label="Tickets sold"
          value={formatNumber(sold)}
          hint={capacity ? `of ${formatNumber(capacity)} total` : undefined}
        />

        <StatCard
          icon={Users}
          label="Tickets left"
          value={remaining == null ? "—" : formatNumber(remaining)}
          hint="Still available"
        />

        <StatCard
          icon={IndianRupee}
          label="Revenue"
          value={money(revenue)}
          hint="From paid bookings"
          tone="ok"
        />

        <StatCard
          icon={TrendingUp}
          label="Sold so far"
          value={`${sellPct}%`}
          hint="Of all tickets"
        />

        <StatCard
          icon={Ban}
          label="Cancelled"
          value={formatNumber(cancelledCount)}
          hint="Bookings"
          tone="danger"
        />
      </section>

      {/* INFO CARDS */}
      <section className="ed-card ed-details" aria-label="Event details">
        <Detail icon={MapPin} label="Venue" value={hasLocation ? location : ""} wide />
        <Detail icon={Calendar} label="Starts" value={range.start ? stamp(range.start) : ""} />
        <Detail icon={Calendar} label="Ends" value={range.end ? stamp(range.end) : ""} />
        <Detail icon={Clock} label="Duration" value={duration === "—" ? "" : duration} />
        <Detail icon={User} label="Organiser" value={event.organiser} />
        <Detail
          icon={TrendingUp}
          label="Booking %"
          value={
            event.bookingPercentage !== undefined && event.bookingPercentage !== ""
              ? String(event.bookingPercentage)
              : ""
          }
        />
      </section>

      {/* ABOUT / TERMS */}
      <section className="ed-two-cards">
        <article className="ed-card ed-text-card">
          <h3>About</h3>
          <RichText text={event.description} />
        </article>

        <article className="ed-card ed-text-card">
          <h3>Terms</h3>
          <RichText text={event.terms} />
        </article>
      </section>

      {/* TICKET TYPES */}
      {tickets.length > 0 && (
        <section className="ed-card ed-card-flush" aria-label="Ticket types">
          <div className="ed-tt-head">
            <h3>Ticket types</h3>
            <span className="ed-tt-count">
              {formatNumber(tickets.length)} {tickets.length === 1 ? "type" : "types"}
            </span>
          </div>

          <div className="ed-tt-scroll">
            <table className="ed-tt-table">
              <thead>
                <tr>
                  <th>Ticket Type</th>
                  <th className="is-num">Price</th>
                  <th className="is-num">Total Tickets</th>
                  <th>Ticket Description</th>
                  <th className="is-num">Ticket Sold</th>
                  <th className="is-num">Left</th>
                  <th>Sold %</th>
                </tr>
              </thead>

              <tbody>
                {tickets.map((t) => {
                  const pct = t.total
                    ? Math.min(Math.round((t.sold / t.total) * 100), 100)
                    : 0;

                  return (
                    <tr key={t.key}>
                      <td className="ed-tt-name">{t.type}</td>
                      <td className="is-num">{t.price > 0 ? money(t.price) : "Free"}</td>
                      <td className="is-num">{t.total ? formatNumber(t.total) : "—"}</td>
                      <td className="ed-tt-desc">{t.desc || "—"}</td>
                      <td className="is-num">
                        <b>{formatNumber(t.sold)}</b>
                      </td>
                      <td className="is-num">
                        {t.total ? formatNumber(Math.max(t.total - t.sold, 0)) : "—"}
                      </td>
                      <td>
                        {t.total ? (
                          <span className="ed-tt-meter">
                            <span
                              className="ed-bar"
                              role="progressbar"
                              aria-valuenow={pct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label={`${t.type} sold`}
                            >
                              <i style={{ width: `${pct}%` }} />
                            </span>
                            <em>{pct}%</em>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {tickets.length > 1 && (
                <tfoot>
                  <tr>
                    <td className="ed-tt-name">Total</td>
                    <td className="is-num">—</td>
                    <td className="is-num">
                      {ticketTotals.total ? formatNumber(ticketTotals.total) : "—"}
                    </td>
                    <td>—</td>
                    <td className="is-num">
                      <b>{formatNumber(ticketTotals.sold)}</b>
                    </td>
                    <td className="is-num">
                      {ticketTotals.total
                        ? formatNumber(Math.max(ticketTotals.total - ticketTotals.sold, 0))
                        : "—"}
                    </td>
                    <td>—</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      {/* BOOKINGS */}
      <section className="ed-card ed-card-flush">
        <div className="ed-tabs-bar">
          <div className="ed-tabs" role="tablist" aria-label="Bookings">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "status"}
              className={`ed-tab${tab === "status" ? " is-active" : ""}`}
              onClick={() => setTab("status")}
            >
              Ticket Status
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === "queue"}
              className={`ed-tab${tab === "queue" ? " is-active" : ""}`}
              onClick={() => setTab("queue")}
            >
              In Queue
              {queue.length > 0 && <span className="ed-tab-count">{queue.length}</span>}
            </button>
          </div>

          <label className="ed-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder="Search name or ticket ID"
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search bookings"
            />
          </label>
        </div>

        {rows.length === 0 ? (
          <p className="ed-queue-empty">
            {q
              ? "No bookings match your search."
              : tab === "status"
              ? "No tickets have been booked yet."
              : "Nobody is waiting in the queue."}
          </p>
        ) : (
          <div className="ed-bk-scroll">
            <table className="ed-bk-table">
              <thead>
                <tr>
                  <th>User Details</th>
                  <th>
                    <span className="ed-th-count">
                      Tickets
                      <b>{formatNumber(sold)}</b>
                    </span>
                  </th>
                  <th>Ticket Type</th>
                  <th>Amount Paid</th>
                  <th>Add-Ons</th>
                  <th>Status</th>
                  <th>Booking Timing</th>
                  <th aria-label="Open" />
                </tr>
              </thead>

              <tbody>
                {rows.map((b, i) => {
                  const bStatus = statusKey(b.status);

                  return (
                    <tr key={b.id ?? i}>
                      <td>
                        <span className="ed-user">
                          <i className="ed-user-avatar" aria-hidden="true">
                            <User size={16} />
                          </i>
                          <span>{b.user || "Guest"}</span>
                        </span>
                      </td>

                      <td>{num(b.tickets) || 1}</td>
                      <td>{b.type || "—"}</td>
                      <td>{money(num(b.amount))}</td>
                      <td>{addOnsText(b.addOns)}</td>

                      <td>
                        <span className={`ed-pay ${bStatus}`}>{b.status || "—"}</span>
                      </td>

                      <td>{stamp(b.bookedAt)}</td>

                      <td className="ed-go">
                        {bStatus !== "cancelled" && (
                          <button
                            type="button"
                            className="ed-row-btn"
                            aria-label="View ticket"
                            title="View ticket"
                            onClick={() => openBooking(b)}
                          >
                            <ChevronRight size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* TICKET CARD */}
      {selected && sel && (
        <div
          className="ed-ticket-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Ticket details"
          onClick={() => setSelected(null)}
        >
          <article className="ed-ticket" onClick={(e) => e.stopPropagation()}>
            <header className="ed-t-head">
              <div className="ed-t-state">
                <span className={`ed-pay ${statusKey(selected.status)}`}>
                  {selected.status || "—"}
                </span>
                <time>{stamp(selected.bookedAt)}</time>
              </div>

              <button
                type="button"
                className="ed-t-close"
                aria-label="Close ticket"
                onClick={() => setSelected(null)}
              >
                <X size={18} />
              </button>
            </header>

            <h3 className="ed-t-title">{event.name}</h3>

            <div className="ed-t-meta">
              <div className="ed-t-tile">
                <small>Ticket ID</small>
                <strong className="ed-t-code">{ticketIdOf(selected)}</strong>
              </div>

              <div className="ed-t-tile">
                <small>Event timings</small>
                <strong>
                  {stamp(range.start)}
                  {range.end ? ` to ${stamp(range.end)}` : ""}
                </strong>
              </div>
            </div>

            <div className="ed-t-frame">
              <i className="c tl" />
              <i className="c tr" />
              <i className="c bl" />
              <i className="c br" />

              {qr.state === "ready" && (
                <img
                  src={qr.src}
                  alt={`QR code for ticket ${ticketIdOf(selected)}`}
                  onError={() => setQr({ src: "", state: "missing" })}
                />
              )}

              {qr.state === "loading" && <span className="ed-t-skeleton" />}

              {(qr.state === "missing" || qr.state === "idle") && (
                <div className="ed-t-noqr">
                  <QrCode size={34} aria-hidden="true" />
                  <span>QR not available</span>
                </div>
              )}
            </div>

            <div className="ed-t-receipt">
              <div className="ed-t-address">
                <span>Delivery Address</span>
                <p>{sel.address || "—"}</p>
              </div>

              <div className="ed-t-sep" />

              <ReceiptRow label="Ticket Type" value={selected.type || "—"} />
              <ReceiptRow
                label="Ticket Price"
                value={`${formatNumber(sel.qty)} × ${money(sel.unit)}`}
              />
              <ReceiptRow label="Booking Fee" value={`+ ${money(sel.bookingFee)}`} />

              <div className="ed-t-sep" />

              <ReceiptRow
                label="Ticket Home Delivery Charge"
                value={`+ ${money(sel.delivery)}`}
              />
              <ReceiptRow label="Base Price" value={`+ ${money(sel.base)}`} />
              <ReceiptRow label={`Cgst(${sel.rate}%)`} value={money(sel.cgst)} />
              <ReceiptRow label={`Sgst(${sel.rate}%)`} value={money(sel.sgst)} />

              <div className="ed-t-total">
                <span>Total Amount</span>
                <strong>{money(sel.total)}</strong>
              </div>
            </div>
          </article>
        </div>
      )}

      {/* LAYOUT LIGHTBOX */}
      {layoutOpen && (
        <div
          className="ed-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Venue layout"
          onClick={() => setLayoutOpen(false)}
        >
          <div className="ed-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="ed-lightbox-close"
              aria-label="Close layout"
              onClick={() => setLayoutOpen(false)}
            >
              <X size={18} />
            </button>

            <h3>Venue layout</h3>

            {event.layoutImage && <img src={event.layoutImage} alt="Venue layout" />}

            {event.layoutDescription && <p>{event.layoutDescription}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================
   ROUTE WRAPPER (/Events/Details?id=...)
   Reads and updates the same sessionStorage keys as /Events and /Events/Add
===================================================== */

const LIST_KEY = "rz-list";
const SEED_KEY = "rz-seed";

const keyOf = (item) => item?.id ?? item?.number ?? item?._id;
const matchesId = (item, id) =>
  [item?.id, item?.number, item?._id].some(
    (v) => v != null && String(v) === String(id)
  );

const readStoredEvents = () => {
  try {
    const raw =
      sessionStorage.getItem(LIST_KEY) || sessionStorage.getItem(SEED_KEY);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    /* storage blocked */
  }
  return null;
};

const writeStoredEvents = (next) => {
  try {
    sessionStorage.setItem(LIST_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
};

function DetailsRoute() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [event, setEvent] = useState(undefined);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (id == null) {
        setEvent(SAMPLE_EVENT);
        return;
      }
      const list = readStoredEvents();
      const found = list ? list.find((item) => matchesId(item, id)) : null;
      setEvent(found || null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [id]);

  const goBack = () => router.push("/Events");

  if (event === undefined) return null;

  if (!event) {
    return (
      <div className="ed-page">
        <div className="ed-card">
          <p className="ed-empty">Event not found. Select an event from All Events.</p>
          <button type="button" className="ed-btn" onClick={goBack} style={{ marginTop: 14 }}>
            <ArrowLeft size={15} />
            Back to events
          </button>
        </div>
      </div>
    );
  }

  const handleStatusChange = (status) => {
    setEvent((prev) => (prev ? { ...prev, status } : prev));
    const list = readStoredEvents();
    if (list && id != null) {
      writeStoredEvents(
        list.map((item) => (matchesId(item, id) ? { ...item, status } : item))
      );
    }
  };

  const handleDelete = () => {
    const list = readStoredEvents();
    if (list && id != null) {
      writeStoredEvents(list.filter((item) => !matchesId(item, id)));
    }
    goBack();
  };

  const handleEdit = () => {
    const editId = id ?? keyOf(event);
    router.push(
      editId != null
        ? `/Events/Add?id=${encodeURIComponent(String(editId))}`
        : "/Events/Add"
    );
  };

  return (
    <EventDetails
      key={id ?? "sample"}
      event={event}
      onBack={goBack}
      onDelete={handleDelete}
      onStatusChange={handleStatusChange}
      onEdit={handleEdit}
    />
  );
}

export default function EventDetailsPage() {
  return (
    <Suspense fallback={null}>
      <DetailsRoute />
    </Suspense>
  );
}
