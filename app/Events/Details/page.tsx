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

/* =====================================================
   API
===================================================== */

const BASE = process.env.NEXT_PUBLIC_API_URL || "https://riztix-backend.onrender.com";

// Change these keys if your login saves the token under a different name.
const getToken = () =>
  localStorage.getItem("accessToken") ||
  localStorage.getItem("token") ||
  sessionStorage.getItem("accessToken") ||
  sessionStorage.getItem("token") ||
  "";

const api = async (path, { method = "GET", body } = {}) => {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `Request failed (${res.status})`);
  }

  return json;
};

const unwrapEvent = (json) => {
  let d = json?.data ?? json?.result ?? json;
  if (Array.isArray(d)) d = d[0];
  return d?.event || d?.eventDetails || d || null;
};

const unwrapList = (json) => {
  const d = json?.data ?? json?.result ?? json;
  if (Array.isArray(d)) return d;
  return (
    ["bookings", "orders", "queue", "docs", "data", "results", "list"]
      .map((k) => d?.[k])
      .find(Array.isArray) || []
  );
};

// Names from populated objects or plain strings; raw database IDs are hidden.
const namesOf = (value) =>
  [value]
    .flat()
    .map((v) =>
      v && typeof v === "object" ? v.title || v.name || v.titleenglish || v.titlelang : v
    )
    .filter((v) => v && !/^[a-f0-9]{24}$/i.test(String(v)));

const eventStatusOf = (e) => {
  const s = String(e.status ?? e.eventstatus ?? "").toLowerCase();

  if (e.iscancelled || e.isCancelled || s.startsWith("cancel")) return "Cancelled";
  if (["completed", "closed", "past", "ended"].includes(s)) return "Completed";
  if (s === "draft") return "Draft";

  const start = parseLoose(e.startdatetime);
  const end = parseLoose(e.enddatetime);

  if (end && end < new Date()) return "Completed";
  if (start && start > new Date()) return "Upcoming";
  return "Ongoing";
};

const toEvent = (e) => ({
  _id: e._id || e.id,
  number: e.eventnumber ?? e.eventNumber ?? e.number,
  name: e.title || e.name || "Untitled event",
  status: eventStatusOf(e),
  image: e.image || "",
  eventStart: e.startdatetime,
  eventEnd: e.enddatetime,
  organiser: namesOf(e.organizerid ?? e.organizer ?? []).join(", "),
  bookingPercentage: e.bookingpercentage,
  location: e.location || "",
  venueAnnouncement: e.venuetobeanounced,
  language: namesOf(e.language ?? []),
  genres: namesOf(e.genreid ?? e.genres ?? []),
  categories: namesOf(e.categoryid ?? e.categories ?? []),
  artists: [e.artists ?? []]
    .flat()
    .map((a) => a?.artistid || a)
    .filter((a) => a && typeof a === "object"),
  description: e.aboutevent || "",
  terms: e.terms || "",
  layoutImage: e.layoutimage || "",
  layoutDescription: e.layoutdesc || "",
  ticketDetails: (e.tickets || [])
    .filter((x) => x && typeof x === "object")
    .map((x, i) => ({
      id: x._id ?? i,
      type: x.tickettype || x.type || x.title || x.name || "Ticket",
      price: x.price ?? x.ticketprice,
      total: x.totalticket ?? x.totaltickets ?? x.noofticket ?? x.total ?? x.quantity,
      sold: x.soldticket ?? x.ticketsold ?? x.sold,
      description: x.description || x.ticketdesc || x.CatagoryDescription || "",
    })),
});

const bookingStatusOf = (value) => {
  const s = String(value ?? "").toLowerCase();

  if (/cancel|refund|fail|inactive/.test(s)) return "Cancelled";
  if (/pend|queue|hold|init/.test(s)) return "Pending";
  if (/paid|success|confirm|complete|active/.test(s)) return "Paid";
  return value ? String(value) : "Pending";
};

const toBooking = (b) => {
  const buyer = [b.buyeruserid, b.userid, b.user].find((u) => u && typeof u === "object") || {};
  const lines = b.ticketlines || [];
  const gst = Number(b.gst) || 0;

  return {
    id: b._id || b.id,
    user: b.buyername || buyer.fullname || buyer.name || b.buyerphone || buyer.phone || "Guest",
    tickets:
      b.noofticket ?? (lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0) || 1),
    type: b.tickettype || lines.map((l) => l.tickettype).filter(Boolean).join(", "),
    unitPrice: b.ticketprice,
    amount: b.amount,
    addOns: b.addons || b.addOns || [],
    status: bookingStatusOf(b.paymentstatus ?? b.paymentStatus ?? b.status),
    bookedAt: b.createdAt || b.createdat,
    ticketId: b.bookingref || b.bookingRef || b._id,
    qr: b.qr || b.qrcode || b.qrCode,
    deliveryAddress: b.address,
    bookingFee: b.bookingfee ?? b.bookingFee,
    deliveryCharge: b.deliveryprice,
    basePrice: b.baseamount ?? b.baseprice,
    cgst: b.cgst ?? gst / 2,
    sgst: b.sgst ?? gst / 2,
  };
};

const fetchBookings = async (id) => {
  const all = new Map();

  for (let page = 1; page <= 50; page++) {
    const list = unwrapList(await api(`/order/event/${id}/bookings?page=${page}&limit=100`));
    const before = all.size;
    list.forEach((b, i) => all.set(b._id || b.id || `${page}-${i}`, b));
    if (!list.length || all.size === before) break;
  }

  return [...all.values()].map(toBooking);
};

const fetchQr = async (booking) => {
  const json = await api(`/order/viewTicketsGuest/${booking.id}`);
  const d = json?.data ?? json;
  const first = Array.isArray(d) ? d[0] : d?.tickets?.[0] || d;
  return first?.qr || first?.qrcode || first?.qrCode || first?.qrimage || "";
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
  event,
  bookings = [],
  queue = [],
  onBack,
  onDelete,
  onStatusChange,
  onEdit,
  onExport,
  onOpenBooking,
  fetchQr,
  notice,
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

      {notice && <p className="ed-empty">{notice}</p>}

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
  const [data, setData] = useState({ loading: true });

  useEffect(() => {
    let live = true;

    const load = async () => {
      setData({ loading: true });

      if (!id) {
        setData({ error: "Event not found. Select an event from All Events." });
        return;
      }

      try {
        const raw = unwrapEvent(await api(`/event/eventDetails/${encodeURIComponent(id)}`));
        if (!raw?._id && !raw?.id) throw new Error("Event not found.");

        const [bookings, queue] = await Promise.allSettled([
          fetchBookings(encodeURIComponent(id)),
          api(`/event/queueStatus/${encodeURIComponent(id)}`).then((j) =>
            unwrapList(j).map(toBooking)
          ),
        ]);

        if (!live) return;

        setData({
          event: toEvent(raw),
          bookings: bookings.value || [],
          queue: queue.value || [],
          notice: [
            bookings.reason && `Bookings not loaded: ${bookings.reason.message}`,
            queue.reason && `Queue not loaded: ${queue.reason.message}`,
          ]
            .filter(Boolean)
            .join(" | "),
        });
      } catch (e) {
        if (live) setData({ error: e.message });
      }
    };

    load();

    return () => {
      live = false;
    };
  }, [id]);

  const goBack = () => router.push("/Events");
  const { event } = data;

  if (data.loading) {
    return (
      <div className="ed-page">
        <div className="ed-card">
          <p className="ed-empty">Loading event...</p>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="ed-page">
        <div className="ed-card">
          <p className="ed-empty">{data.error}</p>
          <button type="button" className="ed-btn" onClick={goBack} style={{ marginTop: 14 }}>
            <ArrowLeft size={15} />
            Back to events
          </button>
        </div>
      </div>
    );
  }

  const handleStatusChange = async (status) => {
    try {
      if (status === "Cancelled") {
        await api(`/event/cancelEvent/${event._id}`, { method: "PUT", body: {} });
      } else if (status === "Completed") {
        await api(`/club/reports/event-summary/${event._id}/close`, {
          method: "POST",
          body: { setEndTimeToNow: true },
        });
      } else {
        window.alert("Reopen is not available: the backend has no API for it yet.");
        return;
      }

      setData((prev) => ({ ...prev, event: { ...prev.event, status } }));
    } catch (e) {
      window.alert(e.message);
    }
  };

  const handleDelete = async () => {
    try {
      await api(`/event/deleteEvent/${event._id}`, { method: "PUT", body: {} });

      const list = readStoredEvents();
      if (list) writeStoredEvents(list.filter((item) => !matchesId(item, id)));

      goBack();
    } catch (e) {
      window.alert(e.message);
    }
  };

  const handleEdit = () => {
    router.push(`/Events/Add?id=${encodeURIComponent(String(id))}`);
  };

  return (
    <EventDetails
      key={id}
      event={event}
      bookings={data.bookings}
      queue={data.queue}
      notice={data.notice}
      fetchQr={fetchQr}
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
