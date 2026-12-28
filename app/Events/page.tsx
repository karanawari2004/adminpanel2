// @ts-nocheck
"use client";

import {
  useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useMemo,
} from "react";
import {
  createPortal,
} from "react-dom";
import {
  Bold, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, ImagePlus, Italic, List, Trash2, Underline, ArrowRight, Copy, Eye, LayoutGrid, MapPin, MoreVertical, Plus, Search, User, UsersRound, X,
} from "lucide-react";
import {
  useRouter,
} from "next/navigation";
import "./Events.css";
/* =====================================================
   SAMPLE DATA
   Change it as you like. Later, replace it with your API.
===================================================== */

const poster = (title, from, to) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
      </linearGradient></defs>
      <rect width="400" height="500" fill="url(#g)"/>
      <text x="200" y="260" text-anchor="middle" font-family="Georgia,serif" font-size="32" fill="#fff">${title}</text>
    </svg>`
  )}`;

// Values that are the same for every sample event.
const common = {
  organiser: "System Admin",
  venue: "Thalassa, Siolim, Goa",
  location: "Thalassa, Vaddy, Siolim, Goa, India",
  language: ["Hindi", "English"],
  genres: ["BollyTech"],
  categories: ["Music"],
  description:
    "**Champagne Showers** is a late-night open-air party by the beach.\n- Live music\n- Premium bar and lounge seating\n- Entry is by QR ticket only",
  terms:
    "- Entry is allowed only with a valid ticket and photo ID\n- Tickets are non-transferable\n- Outside food and drinks are not allowed",
  layoutDescription:
    "Main stage faces the beach. VVIP lounge is on the left of the stage.",
  ticketDetails: [
    { id: 1, type: "VVIP", price: 3000, total: 100, description: "Lounge seating and premium bar" },
    { id: 2, type: "Choose On Spot", price: 1500, total: 100, description: "General entry" },
  ],
};

const make = (id, name, artist, status, eventStart, eventEnd, sold, colors, club = "Thalaasa", type = "Music") => ({
  ...common,
  id,
  number: 260 + id,
  name,
  artist,
  artists: [{ name: artist, image: "" }],
  club,
  venue: VENUES[club] || common.venue,
  type,
  categories: [type],
  status,
  eventStart,
  eventEnd,
  sold,
  bookingPercentage: Math.round(sold / 2), // capacity is 200
  image: poster(name, ...colors),
});

const VENUES = {
  Thalaasa: "Thalassa, Siolim, Goa",
  "Goa Club": "Goa Club, Baga, Goa",
  Rizztixx: "Rizztixx Arena, Anjuna, Goa",
};

const SAMPLE_EVENTS = [
  make(1, "Test Event", "AP Dhillon", "Ongoing", "2026-12-28T12:00", "2026-12-28T23:00", 10, ["#2c1a3a", "#d9788f"]),
  make(7, "Pool Splash", "DJ Chetas", "Ongoing", "2026-12-28T13:00", "2026-12-28T19:00", 142, ["#14304a", "#3fa7a0"], "Goa Club", "Pool Party"),
  make(8, "Indie Live", "Prateek Kuhad", "Ongoing", "2026-12-28T14:00", "2026-12-28T22:00", 96, ["#5a2a14", "#e8a14a"], "Rizztixx", "Concert"),
  make(9, "Day Groove", "Lost Stories", "Ongoing", "2026-12-28T11:00", "2026-12-28T18:00", 64, ["#1f2a1c", "#7ca864"], "Thalaasa", "Day Party"),
  make(10, "Winter Carnival", "Nikhil Chinapa", "Ongoing", "2026-12-27T16:00", "2026-12-29T02:00", 171, ["#3a1430", "#b04a8a"], "Goa Club", "Festival"),
  make(2, "New Year Bash", "DJ Snake", "Upcoming", "2026-12-31T20:00", "2027-01-01T03:00", 120, ["#14304a", "#3fa7a0"], "Rizztixx", "Nightlife"),
  make(3, "Sunset Sessions", "ARGY", "Upcoming", "2027-01-10T17:00", "2027-01-10T23:00", 45, ["#5a2a14", "#e8a14a"], "Thalaasa", "Music"),
  make(4, "Beach Techno", "&Me", "Draft", "2027-01-24T21:00", "2027-01-25T03:00", 0, ["#1f2a1c", "#7ca864"], "Goa Club", "Nightlife"),
  make(5, "Bollywood Night", "Nucleya", "Completed", "2026-12-05T20:00", "2026-12-06T02:00", 186, ["#3a1430", "#b04a8a"], "Rizztixx", "Nightlife"),
  make(6, "Monsoon Party", "Ritviz", "Cancelled", "2026-11-14T19:00", "2026-11-15T01:00", 30, ["#20262e", "#6b7a90"], "Thalaasa", "Festival"),
];

/* =====================================================
   NUMBER AND MONEY FORMAT
===================================================== */

// Fallback only. If your React project has locale.js, use that file instead.
const getLocale = () => "en-IN";

const formatNumber = (value) =>
  new Intl.NumberFormat(getLocale()).format(value);

const formatCurrency = (value, options = {}) =>
  new Intl.NumberFormat(getLocale(), { style: "currency", currency: "INR", ...options }).format(value);

const useLocaleChange = () => {};

/* =====================================================
   SHARED PARTS
===================================================== */

/* =====================================================
   OPTIONS
===================================================== */

const LANGUAGES = [
  "English",
  "Hindi",
  "Marathi",
  "Punjabi",
  "Multiple Languages",
];

const GENRES = [
  "EDM",
  "House",
  "Techno",
  "Bollywood",
  "Commercial",
  "Hip-Hop",
  "Live Music",
  "Other",
];

const CATEGORIES = [
  "Music",
  "Nightlife",
  "Festival",
  "Concert",
  "Day Party",
  "Pool Party",
];

const ORGANISERS = ["Admin", "Event Manager", "System Admin"];
const CLUBS = ["None / Platform-Wide", "Thalaasa", "Goa Club", "Rizztixx"];
const EMPLOYEES = ["Employee 1", "Employee 2", "Box Office", "Door Staff"];
const ARTIST_SUGGESTIONS = ["ARGY", "&Me", "DJ Snake"];

const TICKET_TYPES = [
  "Early Bird",
  "General",
  "VIP",
  "VVIP",
  "Couple",
  "Table",
];

const GST_OPTIONS = ["0", "5", "12", "18", "28"].map((g) => ({
  value: g,
  title: `${g}%`,
  sub: g === "0" ? "No GST" : "Included in price",
}));

const SECTIONS = [
  { id: "ae-basics", label: "Event basics" },
  { id: "ae-schedule", label: "Date & time" },
  { id: "ae-venue", label: "Venue" },
  { id: "ae-details", label: "About & terms" },
  { id: "ae-team", label: "Organiser & team" },
  { id: "ae-fees", label: "Settings & fees" },
  { id: "ae-tickets", label: "Tickets" },
  { id: "ae-table", label: "Table booking", optional: true },
];

/* =====================================================
   HELPERS
===================================================== */

const num = (v) => Number(v) || 0;

const money = (n) =>
  formatCurrency(n, { maximumFractionDigits: 0 });

const formatWhen = (value) => {
  if (!value) return "Date not set";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Date not set";

  return d.toLocaleString(getLocale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

// NOTE: the field name "CatagoryDescription" is kept as is, because
// saved events (and EventDetails) may already read it by that name.
const makeTicket = () => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  type: "",
  gst: "0",
  price: "",
  total: "",
  passes: "1",
  cover: "0",
  CatagoryDescription: "",
  online: false,
  offline: false,
});

const scrollToId = (id) => {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
};

// Same key is used for the table rows and for opening the details page
const keyOf = (event) => event.id ?? event.number;

/* ---------- date helpers ---------- */

const pad2 = (n) => String(n).padStart(2, "0");

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const addDays = (d, n) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const monthOf = (d) => new Date(d.getFullYear(), d.getMonth(), 1);

const sameDay = (a, b) => Boolean(a && b) && a.getTime() === b.getTime();

const fmtDMY = (d) =>
  `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;

const fmtShort = (d) =>
  d.toLocaleDateString(getLocale(), {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

const fmtMonth = (d) =>
  d.toLocaleDateString(getLocale(), { month: "long", year: "numeric" });

// "2026-11-20T20:00"  <->  { date: Date, time: "20:00" }
const splitDT = (value) => {
  if (!value) return { date: null, time: "" };
  const [d, t = ""] = value.split("T");
  const [y, m, day] = d.split("-").map(Number);
  if (!y || !m || !day) return { date: null, time: "" };
  return { date: new Date(y, m - 1, day), time: t.slice(0, 5) };
};

const joinDT = (date, time) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate()
  )}T${time}`;

const time12 = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${pad2(m)} ${h >= 12 ? "PM" : "AM"}`;
};

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const value = `${pad2(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`;
  return { value, title: time12(value) };
});

// Always 6 weeks (42 cells), weeks start on Monday
const buildGrid = (view) => {
  const y = view.getFullYear();
  const m = view.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;

  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(y, m, 1 - offset + i);
    return { date, outside: date.getMonth() !== m };
  });
};

/* Reads the date formats events are saved in:
   2026-12-20T20:00 · 2026-12-20 · 20-12-2026 · 20/12/2026 (day first)
   20 Dec 2026 · Sun, 20 Dec, 8:00 PM · Dec 20, 2026
   A date without a year is read as the current year. */
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

const buildDate = (y, m, d, text) => {
  const t = text.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?/i);
  let h = t ? Number(t[1]) : 0;
  if (t && t[3]) h = (h % 12) + (/p/i.test(t[3]) ? 12 : 0);

  const date = new Date(y, m, d, h, t ? Number(t[2]) : 0);
  return date.getMonth() === m && date.getDate() === d ? date : null;
};

const parseLoose = (value) => {
  if (!value) return null;

  if (value instanceof Date || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const text = String(value).trim();

  // a time zone is given: let the browser convert it to local time
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const d = new Date(text);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]|$)/);
  if (m) return buildDate(+m[1], m[2] - 1, +m[3], text.slice(m[0].length));

  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return buildDate(+m[3], m[2] - 1, +m[1], text.slice(m[0].length));

  const month = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
  const dayFirst = text.match(
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+${month}(?:[\\s,-]+(\\d{4}))?`, "i")
  );
  const monthFirst = text.match(
    new RegExp(`\\b${month}[\\s-]+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:[\\s,-]+(\\d{4}))?`, "i")
  );

  const found = dayFirst
    ? { day: dayFirst[1], name: dayFirst[2], year: dayFirst[3] }
    : monthFirst
    ? { day: monthFirst[2], name: monthFirst[1], year: monthFirst[3] }
    : null;

  if (!found) return null;

  return buildDate(
    Number(found.year) || new Date().getFullYear(),
    MONTHS.indexOf(found.name.toLowerCase()),
    Number(found.day),
    text
  );
};

/* events from the form, the sample data or an API may name these differently */
const rawStartOf = (item) =>
  item.eventStart || item.startDate || item.start_date || item.eventDate || item.date;

const rawEndOf = (item) => item.eventEnd || item.endDate || item.end_date;

/* first and last calendar day of an event */
const daysOf = (item) => {
  const start = parseLoose(rawStartOf(item));
  if (!start) return null;

  const from = startOfDay(start);
  const end = parseLoose(rawEndOf(item));
  if (!end) return { from, to: from };

  // a night that ends before 8 AM still belongs to the previous day
  const early = hasClock(rawEndOf(item)) && end.getHours() < 8;
  const to = early ? addDays(end, -1) : startOfDay(end);

  return { from, to: to < from ? from : to };
};

// Quick ranges shown at the top of the calendar (list filter only)
const DATE_PRESETS = [
  {
    label: "Today",
    range: () => {
      const t = startOfDay(new Date());
      return { start: t, end: t };
    },
  },
  {
    label: "This weekend",
    range: () => {
      const t = startOfDay(new Date());
      const day = t.getDay();
      if (day === 0) return { start: t, end: t };
      const sat = addDays(t, 6 - day);
      return { start: day === 6 ? t : sat, end: addDays(sat, 1) };
    },
  },
  {
    label: "Next 7 days",
    range: () => {
      const t = startOfDay(new Date());
      return { start: t, end: addDays(t, 6) };
    },
  },
  {
    label: "This month",
    range: () => {
      const t = new Date();
      return {
        start: new Date(t.getFullYear(), t.getMonth(), 1),
        end: new Date(t.getFullYear(), t.getMonth() + 1, 0),
      };
    },
  },
];

/* ---------- option helpers ---------- */

const TONES = ["mint", "amber", "lavender", "sky", "rose"];

const normOptions = (options) =>
  options.map((o, i) =>
    typeof o === "string"
      ? { value: o, title: o, tone: TONES[i % TONES.length] }
      : { tone: TONES[i % TONES.length], ...o }
  );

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

/* =====================================================
   THEME DETECTION (light / dark)
   Order of checks:
   1. data-theme / data-bs-theme / data-mode / data-color-scheme
   2. class names such as "dark", "dark-mode", "light"
   3. the real background colour of the layout around this page
   4. the page text colour
   5. the system setting
   Pass theme="light" or theme="dark" to force one.
===================================================== */

const THEME_ATTRS = [
  "data-theme",
  "data-bs-theme",
  "data-mode",
  "data-color-scheme",
];

const parseColor = (value) => {
  const m = String(value || "").match(/[\d.]+/g);
  if (!m || m.length < 3) return null;
  const [r, g, b] = m.slice(0, 3).map(Number);
  const a = m.length >= 4 ? Number(m[3]) : 1;
  return { r, g, b, a };
};

const luminanceOf = ({ r, g, b }) =>
  (0.299 * r + 0.587 * g + 0.114 * b) / 255;

const ancestorsOf = (startEl) => {
  const list = [];

  for (
    let n = startEl ? startEl.parentElement : null;
    n && n.nodeType === 1;
    n = n.parentElement
  ) {
    list.push(n);
  }

  [document.body, document.documentElement].forEach((e) => {
    if (e && !list.includes(e)) list.push(e);
  });

  return list;
};

const detectDark = (startEl) => {
  if (typeof document === "undefined") return false;

  const roots = ancestorsOf(startEl);

  // 1 + 2. explicit attributes and class names (nearest element wins)
  for (const el of roots) {
    for (const attr of THEME_ATTRS) {
      const v = el.getAttribute(attr);
      if (v) return /dark/i.test(v);
    }

    const cls = typeof el.className === "string" ? el.className : "";

    if (/(^|\s)(dark|dark-mode|dark-theme|theme-dark)(\s|$)/i.test(cls))
      return true;

    if (/(^|\s)(light|light-mode|light-theme|theme-light)(\s|$)/i.test(cls))
      return false;
  }

  // 3. the first visible background around the page
  for (const el of roots) {
    const c = parseColor(getComputedStyle(el).backgroundColor);

    if (c && c.a > 0.6) return luminanceOf(c) < 0.45;
  }

  // 4. the page text colour
  const text = parseColor(getComputedStyle(document.body).color);

  if (text) return luminanceOf(text) > 0.55;

  // 5. the system setting
  return Boolean(
    window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
  );
};

function useDarkMode(theme, rootRef) {
  const [dark, setDark] = useState(false);

  // Layout effect: the theme is known before the first paint, so there is
  // no flash of the wrong colours when the page opens.
  useLayoutEffect(() => {
    if (theme === "light" || theme === "dark") return undefined;

    const update = () => setDark(detectDark(rootRef.current));

    update();

    // Theme toggles usually flip a class a moment after the click
    const onClick = () => {
      setTimeout(update, 60);
      setTimeout(update, 400);
    };

    window.addEventListener("click", onClick);

    const observer = new MutationObserver(update);

    ancestorsOf(rootRef.current).forEach((el) => {
      observer.observe(el, {
        attributes: true,
        attributeFilter: ["class", "style", ...THEME_ATTRS],
      });
    });

    const mq = window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;

    if (mq && mq.addEventListener) mq.addEventListener("change", update);

    return () => {
      observer.disconnect();
      window.removeEventListener("click", onClick);
      if (mq && mq.removeEventListener) mq.removeEventListener("change", update);
    };
  }, [theme, rootRef]);

  if (theme === "dark") return true;
  if (theme === "light") return false;

  return dark;
}

/* =====================================================
   HOST FLUSH
   Adds .rz-host to every wrapper between this page and the shell,
   and .rz-shell to the element that holds the sidebar + page, so the
   page frame sits right next to the sidebar (no blue strip / gap).
   The classes are removed again when the page unmounts.
===================================================== */

const SIDEBAR_SELECTOR =
  "aside, nav, [class*='sidebar' i], [class*='side-bar' i], [class*='sidenav' i]";

function useHostFlush(rootRef, watch) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const added = [];

    const add = (el, cls) => {
      if (!el.classList.contains(cls)) {
        el.classList.add(cls);
        added.push([el, cls]);
      }
    };

    let node = root.parentElement;

    while (node && node !== document.body && node !== document.documentElement) {
      const hasSidebar = Array.from(node.children).some(
        (child) => !child.contains(root) && child.matches(SIDEBAR_SELECTOR)
      );

      if (hasSidebar) {
        add(node, "rz-shell");
        break;
      }

      add(node, "rz-host");
      node = node.parentElement;
    }

    return () => added.forEach(([el, cls]) => el.classList.remove(cls));
  }, [rootRef, watch]);
}

/* =====================================================
   POPOVER (shared by the select, the calendar and the row menu)
   Rendered directly under <body>, so no parent transform,
   filter or overflow can shift or clip it. The wrapper copies
   the page classes, so light/dark variables still apply.
===================================================== */

const portalHost = (anchor) => {
  const page = anchor?.closest(".add-event-page, .admin-events-page");
  if (!page) return document.body;

  let host = document.getElementById("ux-portal");

  if (!host) {
    host = document.createElement("div");
    host.id = "ux-portal";
    document.body.appendChild(host);
  }

  const cls = `${page.className} ux-portal`;
  if (host.className !== cls) host.className = cls;

  return host;
};

const POP_GAP = 8; // space between field and popup
const POP_EDGE = 8; // minimum space from screen edge
const LIST_MAX = 300; // tallest dropdown list

// Scroll just enough for the popup to fit under its field. Works for the
// window and for a scrolling wrapper around the page.
const makeRoomBelow = (anchor, pop, width) => {
  pop.style.width = `${width}px`;

  const r = anchor.getBoundingClientRect();
  let need = Math.min(
    Math.ceil(pop.offsetHeight + POP_GAP + POP_EDGE - (window.innerHeight - r.bottom)) + 4,
    r.top - POP_EDGE // never push the field off the screen
  );

  for (let el = anchor.parentElement; el && need > 0; el = el.parentElement) {
    const isPage = el === document.body || el === document.documentElement;
    if (isPage || !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;

    const before = el.scrollTop;
    el.scrollBy({ top: need, behavior: "instant" });
    need -= el.scrollTop - before;
  }

  if (need > 0) window.scrollBy({ top: need, behavior: "instant" });
};

function usePopover(open, close, anchorRef, popRef, options = {}) {
  const { width, minWidth = 0, align = "left", preferBelow = false } = options;
  const [pos, setPos] = useState(null);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!anchor || !pop) return;

    const r = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const isList = !width; // selects have no fixed width

    const w = Math.min(width || Math.max(r.width, minWidth), vw - POP_EDGE * 2);

    // set the width first, so the measured height is correct
    pop.style.width = `${w}px`;
    const natural = pop.scrollHeight + pop.offsetHeight - pop.clientHeight;

    let h = Math.min(natural, isList ? LIST_MAX : natural, vh - POP_EDGE * 2);

    const below = vh - r.bottom - POP_GAP - POP_EDGE;
    const above = r.top - POP_GAP - POP_EDGE;

    let top;
    let side = null; // left position when placed beside the field

    if (h <= below) {
      top = r.bottom + POP_GAP;
    } else if (h <= above) {
      top = r.top - POP_GAP - h;
    } else if (isList) {
      // use the bigger side and let the list scroll
      const down = below >= above;
      h = Math.max(down ? below : above, Math.min(h, 160));
      top = down ? r.bottom + POP_GAP : r.top - POP_GAP - h;
    } else {
      // no room above or below: sit beside the field, never on top of it
      top = r.top + r.height / 2 - h / 2;
      if (r.left - POP_GAP - POP_EDGE >= w) side = r.left - POP_GAP - w;
      else if (vw - r.right - POP_GAP - POP_EDGE >= w) side = r.right + POP_GAP;
    }

    top = Math.max(POP_EDGE, Math.min(top, vh - POP_EDGE - h));

    const wanted = align === "right" ? r.right - w : r.left;
    const left = side ?? Math.max(POP_EDGE, Math.min(wanted, vw - w - POP_EDGE));

    setPos({ left, top, width: w, maxHeight: h });
  }, [anchorRef, popRef, width, minWidth, align]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }

    if (preferBelow && anchorRef.current && popRef.current) {
      makeRoomBelow(anchorRef.current, popRef.current, width);
    }

    place();

    // measure once more after the browser has finished laying out
    const frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [open, place, preferBelow, width, anchorRef, popRef]);

  useEffect(() => {
    if (!open) return undefined;

    const onDown = (e) => {
      if (
        anchorRef.current?.contains(e.target) ||
        popRef.current?.contains(e.target)
      ) {
        return;
      }
      close();
    };

    const onKey = (e) => {
      if (e.key === "Escape") close();
    };

    // ignore scrolling inside the popup itself
    const onScroll = (e) => {
      if (popRef.current?.contains(e.target)) return;
      place();
    };

    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, close, place, anchorRef, popRef]);

  return pos;
}

const popStyle = (pos) =>
  pos
    ? {
        left: pos.left,
        top: pos.top,
        width: pos.width,
        maxHeight: pos.maxHeight,
      }
    : { left: 0, top: 0, visibility: "hidden" };

/* =====================================================
   CUSTOM SELECT
   size: "md" (forms) · "compact" (toolbar) · "mini" (dense filters)
===================================================== */

function Select({
  id,
  value,
  onChange,
  options,
  placeholder = "Select",
  icon,
  avatar = true,
  size = "md",
  invalid = false,
  disabled = false,
  ariaLabel,
}) {
  const items = normOptions(options);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const anchorRef = useRef(null);
  const popRef = useRef(null);
  const listId = useId();

  const close = useCallback(() => setOpen(false), []);

  const pos = usePopover(open, close, anchorRef, popRef, {
    minWidth: size === "md" ? 0 : 190,
  });

  const selected = items.find((i) => i.value === value);

  // Keep the highlighted option in view
  useEffect(() => {
    if (!open || !popRef.current) return;
    popRef.current
      .querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open, pos]);

  const openMenu = () => {
    if (disabled) return;
    setActive(Math.max(0, items.findIndex((i) => i.value === value)));
    setOpen(true);
  };

  const choose = (item) => {
    onChange(item.value);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (items[active]) choose(items[active]);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className={`ux-select is-${size}`} ref={anchorRef}>
      <button
        id={id}
        type="button"
        className={`ux-trigger${open ? " is-open" : ""}${
          invalid ? " has-error" : ""
        }${icon ? "" : " no-icon"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        {icon && <span className="ux-icon">{icon}</span>}

        <span className={`ux-value${selected ? "" : " is-placeholder"}`}>
          {selected ? selected.title : placeholder}
        </span>

        <ChevronDown size={16} className="ux-chevron" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <ul
            id={listId}
            ref={popRef}
            role="listbox"
            className={`ux-pop ux-menu is-${size}`}
            style={popStyle(pos)}
          >
            {items.map((item, index) => {
              const isSelected = item.value === value;

              return (
                <li
                  key={`${item.value}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  data-index={index}
                  className={`ux-option${isSelected ? " is-selected" : ""}${
                    index === active ? " is-active" : ""
                  }`}
                  onClick={() => choose(item)}
                  onMouseEnter={() => setActive(index)}
                >
                  {avatar && (
                    <span className={`ux-avatar tone-${item.tone}`}>
                      {initialsOf(item.title)}
                    </span>
                  )}

                  <span className="ux-option-text">
                    <strong>{item.title}</strong>
                    {item.sub && <small>{item.sub}</small>}
                  </span>

                  {isSelected && (
                    <Check size={16} strokeWidth={2.5} className="ux-check" />
                  )}
                </li>
              );
            })}
          </ul>,
          portalHost(anchorRef.current)
        )}
    </div>
  );
}

/* Time of day, every 30 minutes, in the same select style */
function TimeSelect({ value, onChange, disabled, ariaLabel }) {
  const options =
    value && !TIME_OPTIONS.some((o) => o.value === value)
      ? [...TIME_OPTIONS, { value, title: time12(value) }].sort((a, b) =>
          a.value.localeCompare(b.value)
        )
      : TIME_OPTIONS;

  return (
    <Select
      ariaLabel={ariaLabel}
      avatar={false}
      disabled={disabled}
      icon={<Clock size={15} />}
      onChange={onChange}
      options={options}
      placeholder="Time"
      value={value}
    />
  );
}

/* =====================================================
   DATE RANGE CALENDAR
===================================================== */

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

function DateRangePicker({
  id,
  start,
  end,
  onChange,
  placeholder = "Select dates",
  size = "md",
  invalid = false,
  ariaLabel,
  clearable = false,
  presets = false,
  align = "left",
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => monthOf(start || new Date()));

  const anchorRef = useRef(null);
  const popRef = useRef(null);

  const close = useCallback(() => setOpen(false), []);

  const pos = usePopover(open, close, anchorRef, popRef, {
    width: 300,
    align,
    preferBelow: true,
  });

  const today = startOfDay(new Date());

  const toggle = () => {
    if (!open) setView(monthOf(start || new Date()));
    setOpen((o) => !o);
  };

  const shiftMonth = (delta) =>
    setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));

  const pick = (day) => {
    if (!start || end || day < start) {
      onChange({ start: day, end: null });
      return;
    }

    onChange({ start, end: day });
    setOpen(false);
  };

  const applyPreset = (preset) => {
    const range = preset.range();
    onChange(range);
    setView(monthOf(range.start));
    setOpen(false);
  };

  const triggerText = start
    ? `${fmtDMY(start)} → ${end ? fmtDMY(end) : "…"}`
    : placeholder;

  const footer = !start
    ? "Pick a start date"
    : !end
    ? `${fmtShort(start)} – pick an end date`
    : sameDay(start, end)
    ? `${fmtShort(start)}, ${start.getFullYear()}`
    : `${fmtShort(start)} – ${fmtShort(end)}, ${end.getFullYear()}`;

  return (
    <div className={`ux-select is-${size}`} ref={anchorRef}>
      <button
        id={id}
        type="button"
        className={`ux-trigger${open ? " is-open" : ""}${
          invalid ? " has-error" : ""
        }`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggle}
      >
        <span className="ux-icon">
          <CalendarDays size={15} />
        </span>

        <span className={`ux-value${start ? "" : " is-placeholder"}`}>
          {triggerText}
        </span>

        <ChevronDown size={16} className="ux-chevron" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label="Choose dates"
            className="ux-pop ux-cal"
            style={popStyle(pos)}
          >
            {presets && (
              <div className="ux-cal-presets" role="group" aria-label="Quick ranges">
                {DATE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="ux-cal-preset"
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}

            <div className="ux-cal-nav">
              <button
                type="button"
                className="ux-cal-arrow"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
              >
                <ChevronLeft size={16} />
              </button>

              <strong aria-live="polite">{fmtMonth(view)}</strong>

              <button
                type="button"
                className="ux-cal-arrow"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="ux-cal-weekdays" aria-hidden="true">
              {WEEKDAYS.map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>

            <div className="ux-cal-grid">
              {buildGrid(view).map(({ date, outside }) => {
                const single = sameDay(start, end);
                const isStart = sameDay(date, start);
                const isEnd = !single && sameDay(date, end);
                const hasRange = Boolean(start && end) && !single;
                const inRange = hasRange && date > start && date < end;

                const cellClass = [
                  "ux-cal-cell",
                  inRange && "in-range",
                  hasRange && isStart && "range-start",
                  hasRange && isEnd && "range-end",
                ]
                  .filter(Boolean)
                  .join(" ");

                const dayClass = [
                  "ux-cal-day",
                  outside && "is-outside",
                  sameDay(date, today) && "is-today",
                  (isStart || (single && sameDay(date, start))) && "is-start",
                  isEnd && "is-end",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <div className={cellClass} key={date.getTime()}>
                    <button
                      type="button"
                      className={dayClass}
                      aria-label={date.toDateString()}
                      aria-pressed={isStart || isEnd}
                      onClick={() => pick(date)}
                    >
                      {date.getDate()}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="ux-cal-footer">
              <span>{footer}</span>

              {clearable && start && (
                <button
                  type="button"
                  className="ux-cal-clear"
                  onClick={() => {
                    onChange({ start: null, end: null });
                    setOpen(false);
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>,
          portalHost(anchorRef.current)
        )}
    </div>
  );
}

/* A date range plus a start time and an end time.
   Keeps the "YYYY-MM-DDTHH:mm" strings the form already uses. */
function ScheduleRange({
  label,
  required,
  idBase,
  startValue,
  endValue,
  onChange,
  defaultStartTime,
  defaultEndTime,
  error,
}) {
  const s = splitDT(startValue);
  const e = splitDT(endValue);

  const setDates = ({ start, end }) =>
    onChange(
      start ? joinDT(start, s.time || defaultStartTime) : "",
      end ? joinDT(end, e.time || defaultEndTime) : ""
    );

  return (
    <Field
      label={label}
      required={required}
      htmlFor={`${idBase}-dates`}
      error={error}
    >
      <div className="ux-range-row">
        <div className="ux-range-cell ux-range-dates">
          <span className="ux-mini-label">Dates</span>

          <DateRangePicker
            id={`${idBase}-dates`}
            ariaLabel={`${label} dates`}
            invalid={!!error}
            start={s.date}
            end={e.date}
            onChange={setDates}
          />
        </div>

        <div className="ux-range-cell">
          <span className="ux-mini-label">Starts</span>

          <TimeSelect
            ariaLabel={`${label} start time`}
            disabled={!s.date}
            value={s.time}
            onChange={(t) => onChange(joinDT(s.date, t), endValue)}
          />
        </div>

        <div className="ux-range-cell">
          <span className="ux-mini-label">Ends</span>

          <TimeSelect
            ariaLabel={`${label} end time`}
            disabled={!e.date}
            value={e.time}
            onChange={(t) => onChange(startValue, joinDT(e.date, t))}
          />
        </div>
      </div>
    </Field>
  );
}

/* =====================================================
   SMALL FORM PIECES
===================================================== */

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`ae-switch${checked ? " is-on" : ""}`}
      onClick={() => onChange(!checked)}
    />
  );
}

function ToggleRow({ title, description, checked, onChange }) {
  return (
    <div className="ae-row">
      <div>
        <b>{title}</b>
        {description && <span>{description}</span>}
      </div>

      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

function Field({ label, required, optional, error, hint, htmlFor, children }) {
  return (
    <div className="ae-field">
      {label && (
        <label className="ae-label" htmlFor={htmlFor}>
          {label}
          {required && <i>*</i>}
          {optional && <em>Optional</em>}
        </label>
      )}

      {children}

      {error ? (
        <p className="ae-error">{error}</p>
      ) : (
        hint && <p className="ae-hint">{hint}</p>
      )}
    </div>
  );
}

function ChipGroup({ options, value, onToggle, label }) {
  return (
    <div className="ae-chips" role="group" aria-label={label}>
      {options.map((option) => {
        const on = value.includes(option);

        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            className={`ae-chip${on ? " is-on" : ""}`}
            onClick={() => onToggle(option)}
          >
            {on && <Check size={13} />}
            {option}
          </button>
        );
      })}
    </div>
  );
}

function SectionCard({ id, number, title, subtitle, action, children }) {
  return (
    <section className="ae-card" id={id}>
      <div className="ae-card-head">
        <span className="ae-num">{number}</span>

        <div className="ae-card-title">
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>

        {action}
      </div>

      {children}
    </section>
  );
}

function ImageUpload({ image, onPick, onClear, label, hint, ratio }) {
  return (
    <div className="ae-upload">
      {image ? (
        <>
          <div className="ae-upload-preview" style={{ aspectRatio: ratio }}>
            <img src={image.preview} alt={`${label} preview`} />
          </div>

          <div className="ae-upload-actions">
            <label className="ae-btn ae-btn-sm">
              <ImagePlus size={14} />
              Change
              <input type="file" accept="image/*" hidden onChange={onPick} />
            </label>

            <button
              type="button"
              className="ae-btn ae-btn-sm ae-btn-danger"
              onClick={onClear}
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
        </>
      ) : (
        <label className="ae-dropzone" style={{ aspectRatio: ratio }}>
          <ImagePlus size={26} />
          <b>{label}</b>
          <span>{hint}</span>
          <input type="file" accept="image/*" hidden onChange={onPick} />
        </label>
      )}
    </div>
  );
}

/* Text area with a working B / I / U / list toolbar */
function RichField({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
  hint,
  max = 2000,
}) {
  const ref = useRef(null);

  const format = (kind) => {
    const el = ref.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const picked = value.slice(start, end) || "text";

    const wraps = {
      bold: ["**", "**"],
      italic: ["_", "_"],
      underline: ["<u>", "</u>"],
      list: ["- ", ""],
    };

    const [before, after] = wraps[kind];
    const next =
      value.slice(0, start) + before + picked + after + value.slice(end);

    onChange(next.slice(0, max));

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        start + before.length,
        start + before.length + picked.length
      );
    });
  };

  return (
    <div className="ae-field">
      <label className="ae-label" htmlFor={id}>
        {label}
        <i>*</i>
      </label>

      <div className={`ae-editor${error ? " has-error" : ""}`}>
        <div className="ae-editor-bar" role="toolbar" aria-label="Formatting">
          <button type="button" aria-label="Bold" onClick={() => format("bold")}>
            <Bold size={15} />
          </button>
          <button
            type="button"
            aria-label="Italic"
            onClick={() => format("italic")}
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            aria-label="Underline"
            onClick={() => format("underline")}
          >
            <Underline size={15} />
          </button>
          <button
            type="button"
            aria-label="Bulleted list"
            onClick={() => format("list")}
          >
            <List size={15} />
          </button>
        </div>

        <textarea
          id={id}
          ref={ref}
          maxLength={max}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>

      <div className="ae-count-row">
        {error ? (
          <span className="ae-error">{error}</span>
        ) : (
          <span className="ae-hint">{hint}</span>
        )}

        <span className="ae-hint">
          {value.length}/{max}
        </span>
      </div>
    </div>
  );
}

/* Page header: title with a lilac accent word and a subtitle */
function PageTop({ title, accent, subtitle }) {
  return (
    <header className="rz-top">
      <div>
        <h1>
          {title} {accent && <em>{accent}</em>}
        </h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </header>
  );
}

/* =====================================================
   ADD EVENT FORM
===================================================== */

const EVENT_FORM_DATA = {
  SECTIONS, LANGUAGES, GENRES, CATEGORIES, ORGANISERS, CLUBS, EMPLOYEES,
  ARTIST_SUGGESTIONS, TICKET_TYPES, GST_OPTIONS, num, money, formatWhen,
  makeTicket, scrollToId,
};

const EVENT_FORM_UI = {
  PageTop, Select, ScheduleRange, Switch, ToggleRow, Field, ChipGroup,
  SectionCard, ImageUpload, RichField,
};


/* =====================================================
   EVENTS LIST · HELPERS
===================================================== */

const isPastStatus = (status) =>
  ["completed", "past", "ended", "cancelled"].includes(
    String(status || "").toLowerCase()
  );

const statusKey = (status) =>
  String(status || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-");

const hashOf = (value) => {
  let h = 0;
  for (const ch of String(value || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
};

const hasClock = (value) => /\d{1,2}:\d{2}/.test(String(value || ""));

const dayLabel = (d) =>
  `${d.toLocaleDateString(getLocale(), { weekday: "short" })} ${formatNumber(d.getDate())} ${d.toLocaleDateString(
    getLocale(),
    { month: "short" }
  )}`;

const clockLabel = (d) =>
  d.toLocaleTimeString(getLocale(), { hour: "numeric", minute: "2-digit" });


/* Pages render only in the browser: they use window, localStorage and the
   visitor's clock, which the server does not have. */
function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/* =====================================================
   EVENT LIST STORE
===================================================== */

// Event list shared by /Events, /Events/Add and /Events/Details.
// Swap these functions for API calls when the backend is ready.

const LIST_KEY = "rz-list"; // the list after you add, edit or delete
const SEED_KEY = "rz-seed"; // the sample events from page.tsx
const LATE_KEY = "rz-late"; // set if a change was made before the samples loaded

const EMPTY = [];
let seed = null;
let cache = null; // the changed list
let cacheRaw = null;
const listeners = new Set();

const load = (key) => {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
};

const save = (key, value) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* no storage (server, or blocked): the list stays in memory */
  }
};

const read = () => {
  let raw = null;
  try {
    raw = sessionStorage.getItem(LIST_KEY);
  } catch {
    /* no storage */
  }
  if (raw && raw !== cacheRaw) {
    cache = JSON.parse(raw);
    cacheRaw = raw;
  }
  if (cache) return cache;
  if (!seed) seed = load(SEED_KEY) || EMPTY;
  return seed;
};

const seedEvents = (events) => {
  seed = events;
  save(SEED_KEY, events);

  /* "Create Event" was used first: add the samples after that new event */
  if (load(LATE_KEY)) {
    save(LIST_KEY, [...(load(LIST_KEY) || []), ...events]);
    save(LATE_KEY, false);
  }
};

const setEvents = (next) => {
  const current = read();
  if (!cache && current === EMPTY) save(LATE_KEY, true);
  cache = typeof next === "function" ? next(current) : next;
  cacheRaw = JSON.stringify(cache);
  save(LIST_KEY, cache);
  listeners.forEach((fn) => fn());
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const useEvents = () =>
  useSyncExternalStore(subscribe, read, () => EMPTY);

/* ids arrive from the URL as text, so compare as text */
const findEvent = (events, id) =>
  id == null ? undefined : events.find((e) => String(keyOf(e)) === id);

const detailsUrl = (key) =>
  `/Events/Details?id=${encodeURIComponent(key)}`;

// Gives the sample events to the list (Add and Details read them too)
seedEvents(SAMPLE_EVENTS);

/* =====================================================
   EVENTS PAGE
===================================================== */

// Everything the "When" column needs, from either the form fields or the sample data
const whenOf = (item) => {
  const rawStart = rawStartOf(item);
  const start = parseLoose(rawStart);

  if (!start) return { fallback: rawStart ? String(rawStart) : "Date not set" };

  const end = parseLoose(rawEndOf(item));
  const sameDate = !end || sameDay(startOfDay(start), startOfDay(end));

  let time = "";

  if (hasClock(rawStart)) {
    time = clockLabel(start);
    if (end && hasClock(rawEndOf(item))) time += ` – ${clockLabel(end)}`;
  }

  return {
    month: start.toLocaleDateString(getLocale(), { month: "short" }),
    day: formatNumber(start.getDate()),
    range: sameDate ? dayLabel(start) : `${dayLabel(start)} - ${dayLabel(end)}`,
    time,
  };
};

// Sold / capacity / price range. Reads the form's ticketDetails first, then
// capacity-style fields. Adjust here if your data uses different names.
const ticketStats = (item) => {
  const list = Array.isArray(item.ticketDetails) ? item.ticketDetails : [];
  const sold = num(item.sold);

  let capacity = num(
    item.capacity ?? item.totalTickets ?? item.totalCapacity ?? item.ticketsTotal
  );

  let priceText = typeof item.tickets === "string" ? item.tickets : "";

  if (list.length) {
    capacity = capacity || list.reduce((sum, t) => sum + num(t.total), 0);

    const prices = list
      .filter((t) => t.price !== "" && t.price != null)
      .map((t) => num(t.price));

    if (prices.length) {
      const lo = Math.min(...prices);
      const hi = Math.max(...prices);
      priceText = lo === hi ? money(lo) : `${money(lo)} – ${money(hi)}`;
    }
  }

  const pct = capacity ? Math.min(100, (sold / capacity) * 100) : 0;

  return { sold, capacity, priceText, pct };
};

const artistsOf = (item) =>
  String(item.artist || "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

/* Three-dot menu at the end of each row */
function RowMenu({ name, onView, onDuplicate, onDelete }) {
  const [open, setOpen] = useState(false);

  const anchorRef = useRef(null);
  const popRef = useRef(null);

  const close = useCallback(() => setOpen(false), []);

  const pos = usePopover(open, close, anchorRef, popRef, {
    width: 184,
    align: "right",
  });

  const run = (fn) => {
    setOpen(false);
    fn();
  };

  // Clicks and keys here must not open the row's details page
  return (
    <div
      className="ev-menu"
      ref={anchorRef}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`ev-kebab${open ? " is-open" : ""}`}
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreVertical size={17} />
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            role="menu"
            className="ux-pop ev-menu-pop"
            style={popStyle(pos)}
          >
            <button
              type="button"
              role="menuitem"
              className="ev-menu-item"
              onClick={() => run(onView)}
            >
              <Eye size={15} />
              View details
            </button>

            <button
              type="button"
              role="menuitem"
              className="ev-menu-item"
              onClick={() => run(onDuplicate)}
            >
              <Copy size={15} />
              Duplicate
            </button>

            <button
              type="button"
              role="menuitem"
              className="ev-menu-item is-danger"
              onClick={() => run(onDelete)}
            >
              <Trash2 size={15} />
              Delete event
            </button>
          </div>,
          portalHost(anchorRef.current)
        )}
    </div>
  );
}

/* One event in the Cards view */
function EventCard({ item, index, onView, onDuplicate, onDelete }) {
  const when = whenOf(item);
  const tix = ticketStats(item);
  const artists = artistsOf(item);
  const artistText = artists[0]
    ? `${artists[0]}${artists.length > 1 ? ` +${artists.length - 1}` : ""}`
    : "Not Assigned";

  return (
    <article
      className="ev-card"
      style={{ "--event-index": index }}
      tabIndex={0}
      aria-label={`View ${item.name}`}
      onClick={onView}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onView();
        }
      }}
    >
      <div className={`ev-card-poster g${hashOf(item.name) % 5}`}>
        {item.image && <img src={item.image} alt="" />}

        {!when.fallback && (
          <span className="ev-card-date">
            <small>{when.month}</small>
            <b>{when.day}</b>
          </span>
        )}

        <span className={`admin-status-pill ${statusKey(item.status)}`}>
          <span className="admin-status-dot" />
          {item.status}
        </span>
      </div>

      <div className="ev-card-body">
        <div className="ev-card-head">
          <div className="ev-card-title">
            <strong title={item.name}>{item.name}</strong>
            <small>{[item.club, item.venue].filter(Boolean).join(" · ")}</small>
          </div>

          <RowMenu
            name={item.name}
            onView={onView}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
          />
        </div>

        <p className="ev-card-meta">
          <User size={14} />
          <span>{[artistText, typesOf(item)[0]].filter(Boolean).join(" · ")}</span>
        </p>

        <p className="ev-card-meta">
          <Clock size={14} />
          <span>
            {when.fallback ||
              [when.range, when.time].filter(Boolean).join(" · ")}
          </span>
        </p>

        <div className="ev-card-tickets">
          <div>
            <span className="ev-sold">
              <b>{formatNumber(tix.sold)}</b>
              {tix.capacity > 0 && ` / ${formatNumber(tix.capacity)}`} sold
            </span>

            {tix.priceText && (
              <small className="ev-price">{tix.priceText}</small>
            )}
          </div>

          <div className="ev-progress">
            <i style={{ width: `${tix.pct}%` }} />
          </div>
        </div>
      </div>
    </article>
  );
}

const startOf = (item) => parseLoose(rawStartOf(item));

const daysUntil = (d) =>
  Math.round((startOfDay(d) - startOfDay(new Date())) / 864e5);

/* Event types of one event (form and API data may use either field) */
const typesOf = (item) =>
  Array.from(new Set([item.type, ...[].concat(item.categories || [])].filter(Boolean)));

/* Everything the single search box looks at */
const searchText = (item) =>
  [item.name, item.artist, item.club, item.venue, item.number, ...typesOf(item)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

/* Live events of all clubs, one line per club */
function LiveEvents({ events, onOpen }) {
  const [club, setClub] = useState("");
  const [opened, setOpened] = useState(null); // null = the first club is open

  const groups = {};
  events
    .filter((e) => statusKey(e.status) === "ongoing")
    .forEach((e) => {
      const name = e.club || "Platform-wide";
      (groups[name] = groups[name] || []).push(e);
    });

  // busiest club first
  const clubs = Object.keys(groups).sort(
    (a, b) => groups[b].length - groups[a].length || a.localeCompare(b)
  );
  const total = clubs.reduce((sum, name) => sum + groups[name].length, 0);

  // if the chosen club has nothing live any more, show all clubs
  const picked = groups[club] ? club : "";
  const shown = picked ? [picked] : clubs;
  const openName = picked || (opened === null ? clubs[0] : opened);

  return (
    <section className="ev-panel ev-live" aria-label="Live events">
      <div className="ev-live-head">
        <div>
          <h3>
            <span className="ev-live-dot" aria-hidden="true" />
            Live events
          </h3>
          <p>
            {total
              ? `${formatNumber(total)} live now across ${formatNumber(clubs.length)} ${clubs.length === 1 ? "club" : "clubs"}`
              : "No events are live right now"}
          </p>
        </div>

        {clubs.length > 1 && (
          <div className="ev-live-filter">
            <Select
              ariaLabel="Club"
              avatar={false}
              icon={<UsersRound size={15} />}
              onChange={setClub}
              options={[{ value: "", title: "All clubs" }, ...clubs.map((name) => ({ value: name, title: name }))]}
              value={picked}
            />
          </div>
        )}
      </div>

      {total > 0 && (
        <div className="ev-live-list">
          {shown.map((name) => {
            const isOpen = openName === name;

            return (
              <div className="ev-live-group" key={name}>
                <button
                  type="button"
                  className="ev-live-club"
                  aria-expanded={isOpen}
                  onClick={() => setOpened(isOpen ? "" : name)}
                  disabled={Boolean(picked)}
                >
                  {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <b>{name}</b>
                  <span>
                    {formatNumber(groups[name].length)} live ·{" "}
                    {formatNumber(groups[name].reduce((sum, e) => sum + num(e.sold), 0))} sold
                  </span>
                </button>

                {isOpen &&
                  groups[name].map((item) => {
                    const tix = ticketStats(item);
                    const when = whenOf(item);

                    return (
                      <button key={keyOf(item)} type="button" className="ev-live-row" onClick={() => onOpen(item)}>
                        <span className="ev-live-text">
                          <strong>{item.name}</strong>
                          <small>{[item.artist, when.time].filter(Boolean).join(" · ")}</small>
                        </span>

                        <span className="ev-progress">
                          <i style={{ width: `${tix.pct}%` }} />
                        </span>

                        <span className="ev-sold">
                          <b>{formatNumber(tix.sold)}</b>
                          {tix.capacity > 0 && ` / ${formatNumber(tix.capacity)}`} sold
                        </span>
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* The next event + events that are selling slowly */
function Highlights({ events, onOpen }) {
  const statusIs = (e, s) => String(e.status || "").toLowerCase() === s;

  const upcoming = events
    .filter((e) => statusIs(e, "upcoming") && startOf(e) && daysUntil(startOf(e)) >= 0)
    .sort((a, b) => startOf(a) - startOf(b));

  const main = upcoming[0];

  /* slow = less than 30% sold with 7 days or less to go */
  const slow = upcoming
    .filter((e) => {
      const { capacity, pct } = ticketStats(e);
      return capacity > 0 && pct < 30 && daysUntil(startOf(e)) <= 7;
    })
    .slice(0, 3);

  if (!main) return null;

  const tix = ticketStats(main);
  const when = whenOf(main);
  const artists = artistsOf(main);
  const start = startOf(main);

  const away = start ? daysUntil(start) : null;
  const awayText =
    away === null
      ? ""
      : away <= 0
      ? "Starts today"
      : `In ${formatNumber(away)} ${away === 1 ? "day" : "days"}`;

  const meta = [
    main.venue && { Icon: MapPin, text: main.venue },
    artists.length > 0 && { Icon: User, text: artists.join(", ") },
    { Icon: CalendarDays, text: when.fallback || when.range },
    when.time && { Icon: Clock, text: when.time },
  ].filter(Boolean);

  return (
    <div className="ev-highlights">
      <section className="ev-panel ev-spot" aria-label="Next event">
        <div className="ev-spot-info">
          <div className="ev-spot-top">
            <span className="admin-status-pill upcoming">
              <span className="admin-status-dot" />
              Next up
            </span>

            {awayText && <span className="ev-spot-chip">{awayText}</span>}
          </div>

          <h2>{main.name}</h2>

          <ul className="ev-spot-meta">
            {meta.map(({ Icon, text }, i) => (
              <li key={i}>
                <span className="ev-spot-ico">
                  <Icon size={15} />
                </span>
                <span className="ev-spot-txt" title={text}>
                  {text}
                </span>
              </li>
            ))}
          </ul>

          <button type="button" className="admin-primary-button" onClick={() => onOpen(main)}>
            Open event
            <ArrowRight size={16} />
          </button>
        </div>

        <div className="ev-spot-sales">
          <span className="ev-spot-kicker">Ticket sales</span>

          <strong>
            {formatNumber(tix.sold)}
            <small>
              {tix.capacity > 0 ? `of ${formatNumber(tix.capacity)} sold` : "sold"}
            </small>
          </strong>

          {tix.capacity > 0 ? (
            <>
              <div
                className="ev-progress"
                role="progressbar"
                aria-label="Tickets sold"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(tix.pct)}
              >
                <i style={{ width: `${tix.pct}%` }} />
              </div>

              <div className="ev-spot-foot">
                <span>
                  <b>{formatNumber(Math.max(tix.capacity - tix.sold, 0))}</b> tickets left
                </span>
                <span>
                  <b>{formatNumber(Math.round(tix.pct))}%</b> sold
                </span>
              </div>
            </>
          ) : (
            <p className="ev-spot-note">Ticket capacity is not set for this event.</p>
          )}
        </div>
      </section>

      <section className="ev-panel ev-attention" aria-label="Needs your attention">
        <h3>Needs your attention</h3>

        {slow.length ? (
          slow.map((e) => {
            const days = daysUntil(startOf(e));

            return (
              <div className="ev-alert" key={keyOf(e)}>
                <div>
                  <b>{e.name}</b>
                  <span>
                    Only {Math.round(ticketStats(e).pct)}% sold,{" "}
                    {days === 0 ? "starts today" : `${days} ${days === 1 ? "day" : "days"} to go`}
                  </span>
                </div>

                <button type="button" className="admin-secondary-button" onClick={() => onOpen(e)}>
                  Review
                </button>
              </div>
            );
          })
        ) : (
          <div className="ev-calm">
            <span className="ev-calm-icon">
              <Check size={20} />
            </span>
            <p>All good. No slow-selling events this week.</p>
          </div>
        )}
      </section>
    </div>
  );
}

/* colour group of an event in the calendar */
const kindOf = (item) => {
  const s = statusKey(item.status);
  if (s === "cancelled") return "cancelled";
  if (isPastStatus(item.status)) return "past";
  return s === "ongoing" || s === "draft" ? s : "upcoming";
};

const CAL_LEGEND = [
  ["ongoing", "Live now"],
  ["upcoming", "Upcoming"],
  ["draft", "Draft"],
  ["past", "Completed"],
  ["cancelled", "Cancelled"],
];

/* Month view + a clear agenda list. Weeks start on Monday. */
function EventCalendar({ events, month, onMonth, onOpen }) {
  const [expanded, setExpanded] = useState(null);

  const cells = buildGrid(month);
  const weeks = cells.slice(35).every((c) => c.outside) ? cells.slice(0, 35) : cells;
  const today = startOfDay(new Date());

  const move = (n) => {
    setExpanded(null);
    onMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  };

  const dated = events.map((event) => ({ event, days: daysOf(event) }));
  const undated = dated.filter((d) => !d.days);

  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);

  const inMonth = dated
    .filter(({ days }) => days && days.from <= monthEnd && days.to >= month)
    .sort((a, b) => a.days.from - b.days.from);

  const kinds = CAL_LEGEND.filter(([k]) =>
    inMonth.some(({ event }) => kindOf(event) === k)
  );

  const count = `${formatNumber(inMonth.length)} ${
    inMonth.length === 1 ? "event" : "events"
  } this month`;

  return (
    <div className="ev-table-card ev-month">
      <div className="ev-month-head">
        <div className="ev-month-title">
          <h3 aria-live="polite">{fmtMonth(month)}</h3>
          <span>{count}</span>
        </div>

        <div className="ev-month-nav">
          <button type="button" className="ev-today-btn" onClick={() => onMonth(monthOf(new Date()))}>
            Today
          </button>
          <button type="button" className="ux-cal-arrow" aria-label="Previous month" onClick={() => move(-1)}>
            <ChevronLeft size={16} />
          </button>
          <button type="button" className="ux-cal-arrow" aria-label="Next month" onClick={() => move(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {kinds.length > 0 && (
        <div className="ev-legend" aria-label="Colour guide">
          {kinds.map(([k, label]) => (
            <span key={k}>
              <i className={`ev-dot k-${k}`} />
              {label}
            </span>
          ))}
        </div>
      )}

      <div className="ev-month-body">
        <div className="ev-month-scroll">
          <div className="ev-month-grid">
            {weeks.slice(0, 7).map(({ date }) => (
              <span className="ev-month-weekday" key={date.getDay()}>
                {date.toLocaleDateString(getLocale(), { weekday: "short" })}
              </span>
            ))}

            {weeks.map(({ date, outside }) => {
              const list = outside
                ? []
                : inMonth.filter(({ days }) => date >= days.from && date <= days.to);

              const open = expanded === date.getTime();
              const weekend = date.getDay() === 0 || date.getDay() === 6;

              return (
                <div
                  key={date.getTime()}
                  className={`ev-day${outside ? " is-outside" : ""}${
                    sameDay(date, today) ? " is-today" : ""
                  }${weekend ? " is-weekend" : ""}`}
                >
                  <span className="ev-day-num">{formatNumber(date.getDate())}</span>

                  <div className="ev-day-events">
                    {list.map(({ event }, i) => (
                      <button
                        key={keyOf(event)}
                        type="button"
                        className={`ev-evt k-${kindOf(event)}${i >= 2 && !open ? " is-extra" : ""}`}
                        title={`${event.name} (${event.status || "No status"})`}
                        onClick={() => onOpen(event)}
                      >
                        <span>{event.name}</span>
                      </button>
                    ))}

                    {list.length > 2 && (
                      <button
                        type="button"
                        className="ev-more"
                        onClick={() => setExpanded(open ? null : date.getTime())}
                      >
                        {open ? "Show less" : `+${list.length - 2} more`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <aside className="ev-agenda" aria-label="Events this month">
          <h4>
            Agenda <small>{fmtMonth(month)}</small>
          </h4>

          {inMonth.length ? (
            inMonth.map(({ event, days }) => {
              const w = whenOf(event);

              return (
                <button
                  key={keyOf(event)}
                  type="button"
                  className={`ev-agenda-item k-${kindOf(event)}`}
                  onClick={() => onOpen(event)}
                >
                  <span className="ev-agenda-date">
                    <small>
                      {days.from.toLocaleDateString(getLocale(), { month: "short" })}
                    </small>
                    <b>{formatNumber(days.from.getDate())}</b>
                  </span>

                  <span className="ev-agenda-text">
                    <strong title={event.name}>{event.name}</strong>
                    <small>
                      {[w.fallback || w.range, w.time, event.venue].filter(Boolean).join(" · ")}
                    </small>
                  </span>

                  <i className="ev-dot" aria-hidden="true" />
                </button>
              );
            })
          ) : (
            <p className="ev-agenda-empty">No events in {fmtMonth(month)}.</p>
          )}
        </aside>
      </div>

      {undated.length > 0 && (
        <div className="ev-month-undated">
          <span>Not on the calendar (date missing or unreadable):</span>
          {undated.map(({ event }) => (
            <button key={keyOf(event)} type="button" onClick={() => onOpen(event)}>
              {event.name} · {String(rawStartOf(event) || "no date")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EventsList({ theme = "auto" }) {
  useLocaleChange();
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const dark = useDarkMode(theme, rootRef);

  const [tab, setTab] = useState("current");
  const [query, setQuery] = useState("");
  const router = useRouter();
  const eventList = useEvents();
  const setEventList = setEvents;
  const openEvent = (key) => router.push(detailsUrl(key));

  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateRange, setDateRange] = useState({ start: null, end: null });

  /* "cards", "list" or "calendar", remembered in this browser */
  const [view, setView] = useState(() => {
    try {
      const saved = localStorage.getItem("ev-view");
      return ["list", "calendar"].includes(saved) ? saved : "cards";
    } catch {
      return "cards";
    }
  });

  const [month, setMonth] = useState(() => monthOf(new Date()));

  /* last deleted event, kept for a few seconds so it can be restored */
  const [deleted, setDeleted] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem("ev-view", view);
    } catch {
      /* storage is blocked: the choice just isn't remembered */
    }
  }, [view]);

  useEffect(() => {
    if (!deleted) return undefined;

    const timer = setTimeout(() => setDeleted(null), 6000);
    return () => clearTimeout(timer);
  }, [deleted]);

  useHostFlush(rootRef);

  // Press "/" anywhere on the list to jump to the search box
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;

      const t = e.target;
      const tag = t && t.tagName;

      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (t && t.isContentEditable)
      ) {
        return;
      }

      if (!searchRef.current) return;

      e.preventDefault();
      searchRef.current.focus();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const typeOptions = useMemo(() => {
    const all = new Set([...CATEGORIES, ...eventList.flatMap(typesOf)]);

    return [
      { value: "", title: "All event types" },
      ...Array.from(all).map((type) => ({ value: type, title: type })),
    ];
  }, [eventList]);

  const counts = useMemo(
    () => ({
      current: eventList.filter((e) => !isPastStatus(e.status)).length,
      past: eventList.filter((e) => isPastStatus(e.status)).length,
    }),
    [eventList]
  );

  const filteredEvents = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return eventList.filter((item) => {
      const isPast = isPastStatus(item.status);

      const matchesTab = tab === "past" ? isPast : !isPast;

      const matchesSearch = searchText(item).includes(needle);

      const matchesType = !typeFilter || typesOf(item).includes(typeFilter);

      const matchesStatus =
        !statusFilter ||
        String(item.status || "").toLowerCase() === statusFilter;

      let matchesDate = true;

      if (dateRange.start) {
        const days = daysOf(item);

        if (days) {
          const to = dateRange.end || dateRange.start;
          matchesDate = days.from <= to && days.to >= dateRange.start;
        }
      }

      return (
        matchesTab &&
        matchesSearch &&
        matchesType &&
        matchesStatus &&
        matchesDate
      );
    });
  }, [eventList, tab, query, typeFilter, statusFilter, dateRange]);

  /* The calendar shows current AND past events, so a date never looks empty
     just because of the selected tab. Search, event type and status still apply.
     The date range only moves the calendar to that month. */
  const calendarEvents = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return eventList.filter(
      (item) =>
        searchText(item).includes(needle) &&
        (!typeFilter || typesOf(item).includes(typeFilter)) &&
        (statusFilter
          ? String(item.status || "").toLowerCase() === statusFilter
          : tab !== "past" || isPastStatus(item.status))
    );
  }, [eventList, tab, query, typeFilter, statusFilter]);

  /* show the month of the picked date range in the calendar */
  useEffect(() => {
    if (dateRange.start) setMonth(monthOf(dateRange.start));
  }, [dateRange.start]);

  const deleteByKey = (key) => {
    const index = eventList.findIndex((e) => keyOf(e) === key);
    if (index < 0) return;

    setDeleted({ item: eventList[index], index });
    setEventList((prev) => prev.filter((e) => keyOf(e) !== key));
  };

  const undoDelete = () => {
    if (!deleted) return;

    setEventList((prev) => {
      const next = [...prev];
      next.splice(deleted.index, 0, deleted.item);
      return next;
    });
    setDeleted(null);
  };

  const duplicateEvent = (item) => {
    const stamp = Date.now();
    const copy = {
      ...item,
      id: stamp,
      number: `EV-${stamp}`,
      name: `${item.name} (copy)`,
      status: "Upcoming",
      sold: 0,
    };
    delete copy._id;

    if (Array.isArray(item.ticketDetails)) {
      copy.ticketDetails = item.ticketDetails.map((t) => ({ ...t, sold: 0 }));
    }

    setEventList((prev) => [copy, ...prev]);
    switchTab("current");
  };

  const switchTab = (next) => {
    setTab(next);
    setStatusFilter("");
  };

  const activeFilters = [
    query.trim(),
    typeFilter,
    dateRange.start,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setQuery("");
    setStatusFilter("");
    setTypeFilter("");
    setDateRange({ start: null, end: null });
  };

  /* ---------- EVENTS LIST ---------- */

  return (
    <div
      ref={rootRef}
      className={`rz-page admin-events-page${dark ? " rz-dark is-dark" : ""}`}
    >
      <div className="rz-app">
        <PageTop
          title="Events"
          accent="List"
          subtitle={`${formatNumber(counts.current)} current · ${formatNumber(counts.past)} past events`}
        />

        <div className="ev-content">
          {/* LIVE EVENTS: ALL CLUBS */}

          <LiveEvents events={eventList} onOpen={(e) => openEvent(keyOf(e))} />

          {/* NEXT EVENT + ATTENTION */}

          <Highlights events={eventList} onOpen={(e) => openEvent(keyOf(e))} />

          {/* ACTIONS */}

          <div className="ev-bar">
            <div className="ev-tabs" role="group" aria-label="Status">
              {[
                { label: "Current", tab: "current", status: "" },
                { label: "Ongoing", tab: "current", status: "ongoing" },
                { label: "Upcoming", tab: "current", status: "upcoming" },
                { label: "Past", tab: "past", status: "" },
                ...(tab === "past"
                  ? [
                      { label: "Completed", tab: "past", status: "completed" },
                      { label: "Cancelled", tab: "past", status: "cancelled" },
                    ]
                  : []),
              ].map((chip) => {
                const on = tab === chip.tab && statusFilter === chip.status;
                const total = eventList.filter(
                  (e) =>
                    isPastStatus(e.status) === (chip.tab === "past") &&
                    (!chip.status || String(e.status || "").toLowerCase() === chip.status)
                ).length;

                return (
                  <button
                    key={chip.label}
                    type="button"
                    aria-pressed={on}
                    className={`ev-tab${on ? " is-active" : ""}`}
                    onClick={() => {
                      setTab(chip.tab);
                      setStatusFilter(chip.status);
                    }}
                  >
                    {chip.label}
                    <span className="ev-tab-count">{formatNumber(total)}</span>
                  </button>
                );
              })}
            </div>

            <div className="ev-bar-actions">
              <div className="ev-view" role="group" aria-label="View">
                {[
                  { id: "cards", label: "Cards", Icon: LayoutGrid },
                  { id: "list", label: "List", Icon: List },
                  { id: "calendar", label: "Calendar", Icon: CalendarDays },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`ev-view-btn${view === id ? " is-on" : ""}`}
                    aria-pressed={view === id}
                    onClick={() => setView(id)}
                  >
                    <Icon size={15} />
                    {label}
                  </button>
                ))}
              </div>

              <button className="admin-secondary-button" type="button">
                <UsersRound size={16} />
                Clubs
              </button>

              <button
                className="admin-primary-button"
                onClick={() => router.push("/Events/Add")}
                type="button"
              >
                <Plus size={16} />
                Add event
              </button>
            </div>
          </div>

          {/* SEARCH + EVENT TYPE + DATES */}

          <section className="ev-toolbar" aria-label="Filters">
            <div className="admin-search-bar ev-search">
              <Search size={17} />

              <input
                ref={searchRef}
                aria-label="Search events"
                placeholder="Search event, artist, club, venue or ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />

              {query ? (
                <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                  <X size={16} />
                </button>
              ) : (
                <kbd className="ev-kbd" aria-hidden="true">
                  /
                </kbd>
              )}
            </div>

            <div className="ev-filter-type">
              <Select
                ariaLabel="Event type"
                avatar={false}
                icon={<LayoutGrid size={15} />}
                onChange={setTypeFilter}
                options={typeOptions}
                value={typeFilter}
              />
            </div>

            <div className="ev-filter-date">
              <DateRangePicker
                ariaLabel="Date range"
                clearable
                presets
                end={dateRange.end}
                onChange={setDateRange}
                placeholder="Any date"
                start={dateRange.start}
              />
            </div>

            {activeFilters > 0 && (
              <button type="button" className="ev-reset" onClick={resetFilters}>
                Reset filters
              </button>
            )}
          </section>

          {view === "calendar" && (
            <EventCalendar
              events={calendarEvents}
              month={month}
              onMonth={setMonth}
              onOpen={(e) => openEvent(keyOf(e))}
            />
          )}

          {/* EVENTS: CARDS */}

          {view === "cards" && (
            <div>
              {filteredEvents.length ? (
                <div className="ev-cards">
                  {filteredEvents.map((item, index) => (
                    <EventCard
                      key={keyOf(item) ?? index}
                      item={item}
                      index={index}
                      onView={() => openEvent(keyOf(item))}
                      onDuplicate={() => duplicateEvent(item)}
                      onDelete={() => deleteByKey(keyOf(item))}
                    />
                  ))}
                </div>
              ) : (
                <div className="ev-table-card ev-cards-empty">
                  No {tab} events match these filters.
                </div>
              )}

              <p className="ev-cards-foot">
                Showing {formatNumber(filteredEvents.length)} of {formatNumber(counts[tab])} {tab} events
              </p>
            </div>
          )}

          {/* EVENTS: TABLE */}

          {view === "list" && (
          <div className="ev-table-card">
            <div className="ev-table-wrap">
              <table className="ev-table">
                <colgroup>
                  <col className="ev-col-event" />
                  <col className="ev-col-when" />
                  <col className="ev-col-artist" />
                  <col className="ev-col-tickets" />
                  <col className="ev-col-status" />
                  <col className="ev-col-menu" />
                </colgroup>

                <thead>
                  <tr>
                    <th>Event</th>
                    <th>When</th>
                    <th>Artist</th>
                    <th>Tickets</th>
                    <th>Status</th>
                    <th>
                      <span className="ev-sr">Actions</span>
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredEvents.map((item, index) => {
                    const when = whenOf(item);
                    const tix = ticketStats(item);
                    const artists = artistsOf(item);
                    const firstArtist = artists[0] || "Not Assigned";
                    const status = statusKey(item.status);

                    const idText = String(item.number ?? "").startsWith("EV-")
                      ? item.number
                      : `#${item.number}`;

                    const sub = [
                      item.number != null && `Event ${idText}`,
                      item.club,
                      item.venue,
                    ]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <tr
                        key={keyOf(item) ?? index}
                        className="is-clickable"
                        style={{ "--event-index": index }}
                        tabIndex={0}
                        aria-label={`View ${item.name}`}
                        onClick={() => openEvent(keyOf(item))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openEvent(keyOf(item));
                          }
                        }}
                      >
                        <td>
                          <div className="ev-event">
                            <span
                              className={`ev-tile g${hashOf(item.name) % 5}`}
                              aria-hidden="true"
                            >
                              {item.image ? (
                                <img src={item.image} alt="" />
                              ) : (
                                String(item.name || "?")
                                  .trim()
                                  .charAt(0)
                                  .toUpperCase()
                              )}
                            </span>

                            <div className="ev-event-text">
                              <strong title={item.name}>{item.name}</strong>
                              <small title={sub}>{sub}</small>
                            </div>
                          </div>
                        </td>

                        <td>
                          {when.fallback ? (
                            <span className="ev-when-fallback">
                              {when.fallback}
                            </span>
                          ) : (
                            <div className="ev-when">
                              <span className="ev-date-badge">
                                <small>{when.month}</small>
                                <b>{when.day}</b>
                              </span>

                              <div className="ev-when-text">
                                <strong>{when.range}</strong>
                                {when.time && <small>{when.time}</small>}
                              </div>
                            </div>
                          )}
                        </td>

                        <td>
                          <div className="ev-artist">
                            <span
                              className={`ev-artist-avatar tone-${
                                TONES[hashOf(firstArtist) % TONES.length]
                              }`}
                              aria-hidden="true"
                            >
                              {initialsOf(firstArtist)}
                            </span>

                            <div className="ev-artist-text">
                              <strong title={artists.join(", ")}>
                                {firstArtist}
                                {artists.length > 1 && (
                                  <em>+{artists.length - 1}</em>
                                )}
                              </strong>
                              <small>{typesOf(item).join(", ")}</small>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="ev-tickets">
                            <span className="ev-sold">
                              <b>{formatNumber(tix.sold)}</b>
                              {tix.capacity > 0 && ` / ${formatNumber(tix.capacity)}`} sold
                            </span>

                            {tix.capacity > 0 && (
                              <div
                                className="ev-progress"
                                role="progressbar"
                                aria-label="Tickets sold"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={Math.round(tix.pct)}
                              >
                                <i style={{ width: `${tix.pct}%` }} />
                              </div>
                            )}

                            {tix.priceText && (
                              <small className="ev-price">{tix.priceText}</small>
                            )}
                          </div>
                        </td>

                        <td>
                          <span className={`admin-status-pill ${status}`}>
                            <span className="admin-status-dot" />
                            {item.status}
                          </span>
                        </td>

                        <td className="ev-cell-menu">
                          <RowMenu
                            name={item.name}
                            onView={() => openEvent(keyOf(item))}
                            onDuplicate={() => duplicateEvent(item)}
                            onDelete={() => deleteByKey(keyOf(item))}
                          />
                        </td>
                      </tr>
                    );
                  })}

                  {filteredEvents.length === 0 && (
                    <tr>
                      <td className="ev-empty" colSpan={6}>
                        No {tab} events match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="ev-table-foot">
              Showing {formatNumber(filteredEvents.length)} of {formatNumber(counts[tab])} {tab} events
            </div>
          </div>
          )}
        </div>

        {deleted && (
          <div className="ev-toast" role="status">
            <span>{deleted.item.name} deleted</span>
            <button type="button" onClick={undoDelete}>
              Undo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function EventsPage() {
  return useMounted() ? <EventsList /> : null;
}
