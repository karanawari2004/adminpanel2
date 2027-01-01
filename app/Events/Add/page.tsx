// @ts-nocheck
"use client";

import {
  Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useMemo,
} from "react";
import { createPortal } from "react-dom";
import {
  Bold, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, ImagePlus, Italic, List, Trash2, Underline, ArrowRight, Copy, Eye, LayoutGrid, MapPin, MoreVertical, Plus, Search, User, UsersRound, X, ArrowLeft, Building2, Percent, RotateCcw, Save, Ticket, Pencil,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import { useAuth } from "@/Components/Auth/AuthProvider";
import "./Add.css";

/* "light" matches your sidebar. Use "dark" or "auto" if you prefer. */
const PAGE_THEME = "light";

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

const NO_CLUB = "None / Platform-Wide";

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

/* Time of day picked on a clock face: hour first, then minutes */
function TimeSelect({ value, onChange, disabled, ariaLabel }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("hour");

  const anchorRef = useRef(null);
  const popRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const pos = usePopover(open, close, anchorRef, popRef, { width: 264, preferBelow: true });

  const [h24, minute] = (value || "20:00").split(":").map(Number);
  const hour = h24 % 12 || 12;
  const pm = h24 >= 12;

  const set = (h, m, isPm) =>
    onChange(`${pad2((h % 12) + (isPm ? 12 : 0))}:${pad2(m)}`);

  const pickHour = (h) => {
    set(h, minute, pm);
    setMode("minute");
  };

  /* a click anywhere on the dial picks the nearest hour / exact minute */
  const onDial = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2;
    const y = e.clientY - r.top - r.height / 2;
    const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;

    if (mode === "hour") pickHour(Math.round(turn * 12) || 12);
    else set(hour, Math.round(turn * 60) % 60, pm);
  };

  const numbers = Array.from({ length: 12 }, (_, i) =>
    mode === "hour" ? i || 12 : i * 5
  );
  const angle = mode === "hour" ? (hour % 12) * 30 : minute * 6;

  return (
    <div className="ux-select" ref={anchorRef}>
      <button
        type="button"
        className={`ux-trigger${open ? " is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          setMode("hour");
          setOpen((o) => !o);
        }}
      >
        <span className="ux-icon">
          <Clock size={15} />
        </span>
        <span className={`ux-value${value ? "" : " is-placeholder"}`}>
          {value ? time12(value) : "Time"}
        </span>
      </button>

      {open &&
        createPortal(
          <div ref={popRef} role="dialog" aria-label="Choose time" className="ux-pop ae-clock" style={popStyle(pos)}>
            <div className="ae-clock-head">
              <button type="button" className={mode === "hour" ? "is-on" : ""} onClick={() => setMode("hour")}>
                {pad2(hour)}
              </button>
              <b>:</b>
              <button type="button" className={mode === "minute" ? "is-on" : ""} onClick={() => setMode("minute")}>
                {pad2(minute)}
              </button>

              <span className="ae-clock-ampm">
                {["AM", "PM"].map((x) => (
                  <button
                    key={x}
                    type="button"
                    className={pm === (x === "PM") ? "is-on" : ""}
                    onClick={() => set(hour, minute, x === "PM")}
                  >
                    {x}
                  </button>
                ))}
              </span>
            </div>

            <div className="ae-clock-face" onClick={onDial}>
              <i className="ae-clock-hand" style={{ transform: `rotate(${angle}deg)` }} />

              {numbers.map((n, i) => (
                <button
                  key={n}
                  type="button"
                  className={n === (mode === "hour" ? hour : minute) ? "is-on" : ""}
                  style={{
                    left: `${50 + 39 * Math.sin((i * Math.PI) / 6)}%`,
                    top: `${50 - 39 * Math.cos((i * Math.PI) / 6)}%`,
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (mode === "hour") pickHour(n);
                    else set(hour, n, pm);
                  }}
                >
                  {mode === "hour" ? n : pad2(n)}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="ae-clock-done"
              onClick={() => {
                if (!value) set(hour, minute, pm);
                setOpen(false);
              }}
            >
              Done
            </button>
          </div>,
          portalHost(anchorRef.current)
        )}
    </div>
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

function ImageUpload({ image, onPick, onClear, label, hint, ratio, iconsOnImage }) {
  return (
    <div className="ae-upload">
      {image ? (
        <>
          <div className="ae-upload-preview" style={{ aspectRatio: ratio }}>
            <img src={image.preview} alt={`${label} preview`} />

            {iconsOnImage && (
              <div className="ae-cover-icons">
                <label title="Edit image">
                  <Pencil size={15} />
                  <input type="file" accept="image/*" hidden aria-label="Edit image" onChange={onPick} />
                </label>
                <button type="button" title="Delete image" aria-label="Delete image" onClick={onClear}>
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>

          {!iconsOnImage && (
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
          )}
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

/* Multi-select dropdown. The complete list always stays visible:
   chosen items are ticked, and clicking one again removes it.
   Type to filter. allowCustom lets you add a new value (artists). */
function PickList({ id, options, value, onChange, placeholder, allowCustom, invalid }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(-1); // row highlighted by the keyboard

  const anchorRef = useRef(null);
  const popRef = useRef(null);
  const listId = useId();
  const close = useCallback(() => setOpen(false), []);
  const pos = usePopover(open, close, anchorRef, popRef, { minWidth: 200 });

  const lower = (x) => String(x).toLowerCase();
  const typed = text.trim();
  const needle = lower(typed);

  // every option, plus chosen values that are not in the preset list
  const all = [
    ...options,
    ...value.filter((v) => !options.some((o) => lower(o) === lower(v))),
  ];
  const shown = all.filter((o) => lower(o).includes(needle));
  const isNew = allowCustom && typed && !all.some((o) => lower(o) === needle);
  const rows = isNew ? [...shown, typed] : shown;

  const isPicked = (item) => value.some((v) => lower(v) === lower(item));

  const toggle = (item) => {
    onChange(
      isPicked(item)
        ? value.filter((v) => lower(v) !== lower(item))
        : [...value, item]
    );
    setText("");
    setActive(-1);
  };

  // keep the highlighted row in view
  useEffect(() => {
    if (!open || active < 0) return;
    popRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!rows.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) =>
        i < 0
          ? step > 0 ? 0 : rows.length - 1
          : (i + step + rows.length) % rows.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (rows[active] !== undefined) {
        toggle(rows[active]);
      } else if (typed) {
        // typed text + Enter only adds, it never removes
        const match =
          rows.find((o) => lower(o) === needle) ||
          rows.find((o) => !isPicked(o));
        if (match && !isPicked(match)) toggle(match);
        else setText("");
      }
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <>
      <div className="ae-pick" ref={anchorRef}>
        <input
          id={id}
          className={`ae-input${invalid ? " has-error" : ""}`}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          autoComplete="off"
          placeholder={value.length ? `${value.length} selected` : placeholder}
          value={text}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        <ChevronDown size={16} aria-hidden="true" />
      </div>

      {open &&
        createPortal(
          <ul
            id={listId}
            ref={popRef}
            role="listbox"
            aria-multiselectable="true"
            className="ux-pop ux-menu ae-pick-menu"
            style={popStyle(pos)}
          >
            {rows.map((item, index) => {
              const picked = isPicked(item);
              const adding = isNew && index === rows.length - 1;

              return (
                <li
                  key={item}
                  role="option"
                  aria-selected={picked}
                  data-index={index}
                  className={`ux-option${picked ? " is-selected" : ""}${
                    index === active ? " is-active" : ""
                  }`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggle(item)}
                >
                  <span className="ae-pick-box" aria-hidden="true">
                    {picked && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span>{adding ? `Add "${item}"` : item}</span>
                </li>
              );
            })}
            {!rows.length && <li className="ae-pick-empty">No matches</li>}
          </ul>,
          portalHost(anchorRef.current)
        )}

      {value.length > 0 && (
        <div className="ae-chips ae-chips-gap">
          {value.map((item) => (
            <button
              key={item}
              type="button"
              className="ae-chip is-removable"
              aria-label={`Remove ${item}`}
              onClick={() => onChange(value.filter((x) => x !== item))}
            >
              {item}
              <X size={13} />
            </button>
          ))}
        </div>
      )}
    </>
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
  SECTIONS, TICKET_TYPES, GST_OPTIONS, num, money, formatWhen,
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

const detailsUrl = (key) =>
  `/Events/Details?id=${encodeURIComponent(key)}`;

/* =====================================================
   API
===================================================== */

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

async function api(path, { method = "GET", body } = {}) {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing in .env.local");

  const token = localStorage.getItem("accessToken");
  const isFile = body instanceof FormData;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body && !isFile ? { "Content-Type": "application/json" } : {}),
      },
      body: isFile ? body : body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("Could not reach the server. Please try again.");
  }

  const json = await res.json().catch(() => null);

  if (!res.ok || json?.success === false) {
    throw new Error(
      json?.message || json?.error || `Request failed (${res.status})`
    );
  }

  return json;
}

/* the list can be the response itself or sit inside data / result */
const rowsOf = (json) => {
  const boxes = [json, json?.data, json?.result, json?.data?.data];
  const direct = boxes.find(Array.isArray);
  if (direct) return direct;

  for (const box of boxes) {
    const inner = box && Object.values(box).find(Array.isArray);
    if (inner) return inner;
  }

  return [];
};

const idOf = (x) => String((typeof x === "object" && x ? x._id ?? x.id : x) ?? "");

const nameOf = (x) => {
  if (typeof x !== "object" || !x) return String(x ?? "").trim();

  const full = [x.firstname, x.lastname].filter(Boolean).join(" ");

  return String(
    x.name || x.title || x.genre || x.genrename || x.category ||
    x.categoryname || x.language || x.lan || x.lanname || x.artistname ||
    x.clubname || x.organizername || x.fullname || full || x.username ||
    x.email || ""
  ).trim();
};

/* [{ id, name }] with unique names */
const toOptions = (rows) => {
  const seen = new Set();

  return rows
    .map((row) => ({ id: idOf(row), name: nameOf(row), row }))
    .filter((o) => o.name && o.row?.isactive !== false && o.row?.active !== false)
    .map((o) => {
      const name = seen.has(o.name) ? `${o.name} (${o.id.slice(-4)})` : o.name;
      seen.add(name);
      return { ...o, name };
    });
};

const EMPTY_OPTIONS = {
  languages: [], genres: [], categories: [], artists: [], organisers: [], clubs: [],
};

const OPTION_APIS = [
  ["languages", "/lan/list"],
  ["genres", "/genre/list"],
  ["categories", "/category/list"],
  ["artists", "/artist/getAllArtist"],
  ["organisers", "/organiser/list"], // ADMIN only
  ["clubs", "/club/list"],
];

async function loadOptions() {
  const results = await Promise.allSettled(OPTION_APIS.map(([, path]) => api(path)));
  const options = { ...EMPTY_OPTIONS };
  const failed = [];

  results.forEach((result, i) => {
    const [key] = OPTION_APIS[i];

    if (result.status === "fulfilled") {
      options[key] = toOptions(rowsOf(result.value));
    } else {
      failed.push(`${key}: ${result.reason?.message}`);
    }
  });

  return { options, failed };
}

/* employees + operators of one club */
async function loadStaff(clubId) {
  if (!clubId) return [];

  const id = encodeURIComponent(clubId);
  const results = await Promise.allSettled([
    api(`/club/employee/club/${id}/employees`),
    api(`/club/operator/club/${id}/operators`),
  ]);

  const seen = new Set();

  return results.flatMap((result, i) => {
    if (result.status !== "fulfilled") return [];

    return rowsOf(result.value)
      .map((row) => {
        const person = typeof row?.userId === "object" ? row.userId : row?.user || row;
        const userId = idOf(row?.userId ?? row?.user ?? row);
        let name = nameOf(person);
        if (seen.has(name)) name = `${name} (${userId.slice(-4)})`;
        seen.add(name);
        return { id: userId, name, kind: i === 0 ? "employee" : "operator" };
      })
      .filter((p) => p.id && p.name);
  });
}

/* ---------- API event -> the shape this form uses ---------- */

const first = (obj, keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined && v !== null);

/* name of an option from an id, an object or a plain name */
const labelFrom = (list, value) => {
  if (value === undefined || value === null || value === "") return "";
  const id = idOf(value);
  return list.find((o) => o.id === id)?.name || nameOf(value) || id;
};

const labelsFrom = (list, value) =>
  [].concat(value ?? []).map((v) => labelFrom(list, v)).filter(Boolean);

/* ticket field names the server may use; the first one is used for new tickets */
const TICKET_API_KEYS = {
  type: ["tickettype", "type", "name", "ticketname"],
  price: ["ticketprice", "price"],
  total: ["noofticket", "total", "quantity", "totaltickets"],
  gst: ["gst"],
  passes: ["passesPerUnit", "passes"],
  cover: ["coverAmount", "cover"],
  CatagoryDescription: ["description", "CatagoryDescription", "categorydescription"],
  online: ["onlineSoldOut", "soldout"],
  offline: ["offlineSoldOut"],
};

const ticketFromApi = (t, i) => ({
  raw: t,
  id: idOf(t) || `ticket-${i}`,
  type: String(first(t, TICKET_API_KEYS.type) ?? ""),
  price: first(t, TICKET_API_KEYS.price) ?? "",
  total: first(t, TICKET_API_KEYS.total) ?? "",
  gst: String(first(t, TICKET_API_KEYS.gst) ?? "0"),
  passes: first(t, TICKET_API_KEYS.passes) ?? 1,
  cover: first(t, TICKET_API_KEYS.cover) ?? 0,
  CatagoryDescription: String(first(t, TICKET_API_KEYS.CatagoryDescription) ?? ""),
  online: !!first(t, TICKET_API_KEYS.online),
  offline: !!first(t, TICKET_API_KEYS.offline),
  sold: first(t, ["sold", "soldtickets", "ticketsold"]),
});

/* keeps the saved ticket (and its _id) and writes the form values on it */
const ticketToApi = (t) => {
  const out = { ...(t.raw || {}) };
  const values = {
    type: t.type,
    price: num(t.price),
    total: num(t.total),
    gst: num(t.gst),
    passes: num(t.passes),
    cover: num(t.cover),
    CatagoryDescription: t.CatagoryDescription || "",
    online: !!t.online,
    offline: !!t.offline,
  };

  Object.entries(values).forEach(([field, value]) => {
    const names = TICKET_API_KEYS[field];
    out[names.find((n) => t.raw && n in t.raw) || names[0]] = value;
  });

  return out;
};

const eventFromApi = (raw, options, staff) => {
  const club = raw.clubid ?? raw.clubId ?? raw.club;
  const staffIds = [
    ...[].concat(raw.offlineAssignedUserIds ?? []),
    ...[].concat(raw.onGroundAssignedUserIds ?? []),
  ].map(idOf);
  const tickets = Array.isArray(raw.tickets) ? raw.tickets : [];

  return {
    _id: idOf(raw),
    id: idOf(raw),
    number: raw.number ?? raw.eventnumber,
    status: raw.status || "",
    sold: raw.sold ?? raw.ticketsold,
    name: raw.title ?? raw.name ?? "",
    location: raw.location || "",
    eventStart: raw.startdatetime || "",
    eventEnd: raw.enddatetime || "",
    bookingStart: raw.bookingstart || "",
    bookingEnd: raw.bookingend || "",
    language: labelsFrom(options.languages, raw.language),
    genres: labelsFrom(options.genres, raw.genreid ?? raw.genre),
    categories: labelsFrom(options.categories, raw.categoryid ?? raw.category),
    artists: labelsFrom(options.artists, raw.artists),
    organiser: labelFrom(options.organisers, raw.organizerid ?? raw.organizer),
    club: labelFrom(options.clubs, club),
    employees: dedupe(staffIds.map((id) => staff.find((p) => p.id === id)?.name).filter(Boolean)),
    description: raw.aboutevent || "",
    terms: raw.terms || "",
    bookingPercentage: raw.bookingpercentage ?? "",
    fixedTableFee: raw.tableBookingFixedFee,
    venueAnnouncement: !!raw.venuetobeanounced,
    sponsored: !!raw.sponsored,
    eighteenthEvent: !!raw.is18plus,
    clubTableBooking: !!(raw.tableBookingEnabled ?? raw.table_booking_enabled),
    layoutDescription: raw.layoutdesc || "",
    ticketDetails: tickets.filter((t) => t && typeof t === "object").map(ticketFromApi),
    image: raw.image || null,
    layoutImage: raw.layoutimage || null,
  };
};

/* ---------- form -> API body ---------- */

async function uploadImage(file) {
  const data = new FormData();
  data.append("image", file);

  const json = await api("/event/uploadImage", { method: "POST", body: data });

  const url = [
    json?.url, json?.imageUrl, json?.image, json?.location, json?.data,
    json?.data?.url, json?.data?.imageUrl, json?.data?.image, json?.data?.location,
  ].find((v) => typeof v === "string" && /^https?:\/\//.test(v));

  if (!url) throw new Error("Image uploaded, but the server did not return its URL.");

  return url;
}

/* Only the keys present in `fields` are sent, so an update sends only changes */
async function toBody(fields, files, options, staff) {
  const body = {};
  const has = (key) => fields[key] !== undefined;
  const idFor = (list, name) => {
    const hit = list.find((o) => o.name === name);
    if (hit) return hit.id;
    if (/^[a-f\d]{24}$/i.test(name)) return name;
    throw new Error(`"${name}" was not found on the server. Reload the page.`);
  };
  const iso = (value) => (value ? new Date(value).toISOString() : "");

  const copy = {
    title: "title",
    location: "location",
    description: "aboutevent",
    terms: "terms",
    language: "language",
    artists: "artists",
    venueAnnouncement: "venuetobeanounced",
    sponsored: "sponsored",
    eighteenthEvent: "is18plus",
    layoutDescription: "layoutdesc",
  };

  Object.entries(copy).forEach(([from, to]) => {
    if (has(from)) body[to] = fields[from];
  });

  if (has("eventStart")) body.startdatetime = iso(fields.eventStart);
  if (has("eventEnd")) body.enddatetime = iso(fields.eventEnd);
  if (has("bookingStart")) body.bookingstart = iso(fields.bookingStart);
  if (has("bookingEnd")) body.bookingend = iso(fields.bookingEnd);
  if (has("genres")) body.genreid = fields.genres.map((n) => idFor(options.genres, n));
  if (has("categories")) body.categoryid = fields.categories.map((n) => idFor(options.categories, n));
  if (has("organiser") && fields.organiser) body.organizerid = idFor(options.organisers, fields.organiser);
  if (has("club")) {
    body.clubid = !fields.club || fields.club === NO_CLUB ? null : idFor(options.clubs, fields.club);
  }
  if (has("employees")) {
    const picked = staff.filter((p) => fields.employees.includes(p.name));
    body.offlineAssignedUserIds = picked.filter((p) => p.kind === "employee").map((p) => p.id);
    body.onGroundAssignedUserIds = picked.filter((p) => p.kind === "operator").map((p) => p.id);
  }
  if (has("bookingPercentage")) body.bookingpercentage = num(fields.bookingPercentage);
  if (has("fixedTableFee")) body.tableBookingFixedFee = num(fields.fixedTableFee);
  if (has("clubTableBooking")) {
    body.tableBookingEnabled = fields.clubTableBooking;
    body.table_booking_enabled = fields.clubTableBooking;
  }
  if (has("ticketDetails")) body.tickets = fields.ticketDetails.map(ticketToApi);

  // picked files are uploaded first; the event stores the returned URL
  if (files.imageFile) body.image = await uploadImage(files.imageFile);
  else if (fields.image === null) body.image = "";

  if (files.layoutImageFile) body.layoutimage = await uploadImage(files.layoutImageFile);
  else if (fields.layoutImage === null) body.layoutimage = "";

  return body;
}


/* =====================================================
   EDIT MODE  (Update Event)

   Shows
   - every field the Event Details page shows: all languages, genres,
     categories, artists, dates, venue, layout, about, terms, organiser,
     booking %, every ticket type (with how many are already sold),
     plus a read-only summary (ID, status, tickets sold).

   Saves
   - only the fields you changed are written onto the saved event.
     Everything else (id, number, sold, extra backend fields ...) stays
     exactly as it was.
   - onUpdate(updatedEvent, changes): `changes` holds just the changed
     fields (handy for a PATCH request).

   Validates
   - only the sections you edited can block saving, so an older event
     with an empty optional-looking section can still be updated.
     Publishing a draft still needs every required section.
===================================================== */

const BLANK_FORM = {
  title: "",
  location: "",
  eventStart: "",
  eventEnd: "",
  bookingStart: "",
  bookingEnd: "",
  language: [],
  genres: [],
  organiser: "",
  club: NO_CLUB,
  employees: [],
  artists: [],
  categories: [],
  description: "",
  terms: "",
  bookingPercentage: "",
  fixedTableFee: "200",
  venueAnnouncement: false,
  sponsored: false,
  eighteenthEvent: false,
  clubTableBooking: false,
  layoutDescription: "",
};

const TICKET_KEYS = [
  "ticketDetails",
  "tickets",
  "ticketTypes",
  "ticket_types",
  "ticketCategories",
];

const TBA_VENUE = "Venue to be announced";

/* Which form fields belong to which section */
const SECTION_FIELDS = {
  "ae-basics": ["title", "club", "language", "genres", "categories", "artists"],
  "ae-schedule": ["eventStart", "eventEnd", "bookingStart", "bookingEnd"],
  "ae-venue": ["location", "venueAnnouncement", "layoutDescription"],
  "ae-details": ["description", "terms"],
  "ae-team": ["organiser", "employees"],
  "ae-fees": ["sponsored", "eighteenthEvent", "bookingPercentage", "fixedTableFee"],
  "ae-table": ["clubTableBooking"],
};

const FIELD_LABELS = {
  title: "Title",
  language: "Language",
  genres: "Genres",
  categories: "Categories",
  artists: "Artists",
  eventStart: "Event start",
  eventEnd: "Event end",
  bookingStart: "Booking opens",
  bookingEnd: "Booking closes",
  location: "Location",
  venueAnnouncement: "Venue to be announced",
  layoutDescription: "Layout description",
  description: "About",
  terms: "Terms",
  organiser: "Organiser",
  club: "Club",
  employees: "Employees",
  sponsored: "Sponsored",
  eighteenthEvent: "18+ event",
  bookingPercentage: "Booking %",
  fixedTableFee: "Table booking fee",
  clubTableBooking: "Club table booking",
};

/* "a, b" | ["a", { name: "b" }] -> ["a", "b"] */
const listOf = (...values) => {
  const name = (x) =>
    typeof x === "object" && x
      ? String(x.name || x.title || x.label || x.value || "")
      : String(x ?? "");

  for (const v of values) {
    if (Array.isArray(v) && v.length) {
      const list = v.map(name).map((x) => x.trim()).filter(Boolean);
      if (list.length) return list;
    }

    if (typeof v === "string" && v.trim()) {
      return v
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    }
  }

  return [];
};

/* Option strings of a list (options can be strings or { value }) */
const optionValues = (options) =>
  (options || []).map((o) => (typeof o === "object" && o ? o.value : o));

/* Use the option's own spelling when the value matches it (any case) */
const canon = (options, value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";

  const hit = optionValues(options).find(
    (o) => String(o).toLowerCase() === text.toLowerCase()
  );

  return hit !== undefined ? String(hit) : text;
};

/* Preset options + any extra values from the event that are not in them */
const withExtras = (options, extras) => {
  const base = options || [];
  const have = optionValues(base).map((o) => String(o).toLowerCase());
  const add = [];

  extras.filter(Boolean).forEach((x) => {
    const key = String(x).toLowerCase();

    if (!have.includes(key)) {
      have.push(key);
      add.push(String(x));
    }
  });

  return add.length ? [...base, ...add] : base;
};

const localInput = (d) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;

/* Value for the schedule pickers, always "YYYY-MM-DDTHH:mm".
   - values saved by this form are kept as they are
   - "2026-12-08" gets midnight as the time
   - UTC / offset values ("...Z", "+05:30") become local time
   - any other readable text ("Dec 8, 2026 8 PM") is parsed */
const whenOf = (value) => {
  if (!value) return "";

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : localInput(value);
  }

  const text = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${text}T00:00`;

  const hasZone = /(Z|[+-]\d\d:?\d\d)$/.test(text);

  if (!hasZone && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) {
    return text.slice(0, 16);
  }

  const d = new Date(text);

  return Number.isNaN(d.getTime()) ? "" : localInput(d);
};

/* Some events store the range in eventStart ("14 Nov, 7 PM to 21 Nov, 11 PM") */
const rangeOf = (event) => {
  const start = event.eventStart || event.date || "";
  const end = event.eventEnd || "";

  if (!end && typeof start === "string" && / to /i.test(start)) {
    const [a, ...rest] = start.split(/ to /i);
    return { start: a.trim(), end: rest.join(" to ").trim() };
  }

  return { start, end };
};

const textOf = (v) => (v === undefined || v === null ? "" : String(v));

const dedupe = (list) => Array.from(new Set(list));

const buildSeed = (event, makeTicket, data) => {
  if (!event) {
    return {
      form: { ...BLANK_FORM },
      tickets: [makeTicket()],
      eventImage: null,
      layoutImage: null,
    };
  }

  const range = rangeOf(event);

  const rawArtists = Array.isArray(event.artists)
    ? event.artists
    : Array.isArray(event.artist)
    ? event.artist
    : listOf(event.artists, event.artist);

  const artists = rawArtists
    .map((a) =>
      typeof a === "object" && a ? String(a.name || a.title || "") : String(a || "")
    )
    .map((a) => a.trim())
    .filter((a) => a && a !== "Not Assigned");

  const venueRaw = textOf(event.venue).trim();
  const isTba = !!event.venueAnnouncement || venueRaw === TBA_VENUE;
  const venueText = venueRaw && venueRaw !== TBA_VENUE ? venueRaw : "";

  const clubRaw = textOf(
    typeof event.club === "object" && event.club ? event.club.name : event.club
  ).trim();

  const form = {
    ...BLANK_FORM,
    title: textOf(event.name ?? event.title),
    location: textOf(event.location || venueText),
    eventStart: whenOf(range.start),
    eventEnd: whenOf(range.end),
    bookingStart: whenOf(event.bookingStart),
    bookingEnd: whenOf(event.bookingEnd),
    language: dedupe(
      listOf(event.language).map((l) => canon(data.LANGUAGES, l))
    ),
    genres: dedupe(
      listOf(event.genres, event.genre, event.type).map((g) =>
        canon(data.GENRES, g)
      )
    ),
    organiser: canon(data.ORGANISERS, textOf(event.organiser)),
    club: clubRaw ? canon(data.CLUBS, clubRaw) : BLANK_FORM.club,
    employees: dedupe(
      listOf(event.employees).map((x) => canon(data.EMPLOYEES, x))
    ),
    artists: dedupe(artists),
    categories: dedupe(
      listOf(event.categories, event.category).map((c) =>
        canon(data.CATEGORIES, c)
      )
    ),
    description: textOf(event.description),
    terms: textOf(event.terms),
    bookingPercentage: textOf(event.bookingPercentage),
    fixedTableFee:
      event.fixedTableFee === undefined || event.fixedTableFee === null
        ? BLANK_FORM.fixedTableFee
        : String(event.fixedTableFee),
    venueAnnouncement: isTba,
    sponsored: !!event.sponsored,
    eighteenthEvent: !!event.eighteenthEvent,
    clubTableBooking: !!event.clubTableBooking,
    layoutDescription: textOf(event.layoutDescription),
  };

  const key = TICKET_KEYS.find((k) => Array.isArray(event[k]) && event[k].length);

  const tickets = (key ? event[key] : [])
    .filter((t) => t && typeof t === "object")
    .map((t, i) => {
      const blank = makeTicket();

      return {
        ...blank,
        ...t,
        id: t.id ?? t._id ?? `${blank.id}-${i}`,
        type: canon(
          data.TICKET_TYPES,
          t.type ?? t.name ?? t.ticketType ?? t.category ?? ""
        ),
        gst: String(t.gst ?? blank.gst).replace("%", "").trim(),
        price: t.price ?? "",
        total:
          t.total ?? t.totalTickets ?? t.quantity ?? t.totalQuantity ?? t.capacity ?? "",
        passes: t.passes ?? blank.passes,
        cover: t.cover ?? blank.cover,
        CatagoryDescription:
          t.CatagoryDescription ?? t.description ?? t.ticketDescription ?? "",
        online: t.online ?? blank.online,
        offline: t.offline ?? blank.offline,
      };
    });

  return {
    form,
    tickets: tickets.length ? tickets : [makeTicket()],
    eventImage: event.image ? { file: null, preview: String(event.image) } : null,
    layoutImage: event.layoutImage
      ? { file: null, preview: String(event.layoutImage) }
      : null,
  };
};

const signatureOf = (form, tickets, eventImage, layoutImage) =>
  JSON.stringify({
    form,
    tickets,
    a: eventImage?.preview || "",
    b: layoutImage?.preview || "",
  });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const previewOf = (img) => img?.preview || "";


/* =====================================================
   CLUB ACCESS (from the logged-in user)
   - club user with 1 club   : that club is applied, field is locked
   - club user with 2+ clubs : only those clubs can be picked
   - other users             : all clubs + "None / Platform-Wide"
   This only controls the screen. The API must check it too.
===================================================== */

const sameClub = (a, b) =>
  String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

const clubNameOf = (club) =>
  String((typeof club === "object" && club ? club.name : club) || "").trim();

function useClubAccess(apiClubs) {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();

  const own = (accessibleClubs || []).map(clubNameOf).filter(Boolean);
  if (isClubRestricted && !own.length && user?.club) {
    own.push(clubNameOf(user.club));
  }

  // names come from GET /club/list; club users only get their own
  const names = isClubRestricted
    ? apiClubs.filter((n) => own.some((o) => sameClub(o, n)))
    : apiClubs;

  const restricted = !!isClubRestricted;
  const locked = restricted && names.length === 1;
  const picked = names.find((n) => sameClub(n, selectedClub));

  return {
    ready: !!user,
    restricted,
    locked,
    options: restricted ? names : [NO_CLUB, ...names],
    // club filled in on a new event (follows the sidebar selection)
    defaultClub: locked ? names[0] : picked || (restricted ? "" : NO_CLUB),
    canOpen: (club) =>
      !restricted || names.some((n) => sameClub(n, clubNameOf(club))),
  };
}

/* Props
     clubAccess              - result of useClubAccess()
     onBack, onSave(event)   - create flow (unchanged)
     event                   - pass an event to open the page in EDIT mode
     onUpdate(event, changes)- called when the edit is saved (async is fine).
                               `event` is the saved event with only the changed
                               fields applied, `changes` holds just those fields.
                               Falls back to onSave when not passed.
     theme, data, ui         - unchanged */
function AddEventForm({
  onBack,
  onSave,
  onUpdate,
  onClubChange,
  event,
  theme = "auto",
  data,
  ui,
  clubAccess,
}) {
  useLocaleChange();
  const {
    SECTIONS, LANGUAGES, GENRES, CATEGORIES, ORGANISERS, EMPLOYEES,
    ARTIST_SUGGESTIONS, TICKET_TYPES, GST_OPTIONS, num, money, formatWhen,
    makeTicket, scrollToId,
  } = data;
  const {
    PageTop, Select, ScheduleRange, Switch, ToggleRow, Field, ChipGroup,
    SectionCard, ImageUpload, RichField,
  } = ui;
  const rootRef = useRef(null);
  const dark = useDarkMode(theme, rootRef);

  useHostFlush(rootRef);

  const isEdit = !!event;
  const isDraftEvent = isEdit && String(event.status || "").toLowerCase() === "draft";

  /* Update mode: only the sections you edited can block saving.
     Create mode and "Publish draft": every required section counts. */
  const scoped = isEdit && !isDraftEvent;

  const seed = useRef(null);
  if (!seed.current) {
    const first = buildSeed(event, makeTicket, { ...data, CLUBS: clubAccess.options });
    if (!event) first.form.club = clubAccess.defaultClub;
    seed.current = first;
  }

  const [form, setForm] = useState(seed.current.form);
  const [eventImage, setEventImage] = useState(seed.current.eventImage);
  const [layoutImage, setLayoutImage] = useState(seed.current.layoutImage);
  const [tickets, setTickets] = useState(seed.current.tickets);
  const [tried, setTried] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  /* Options = presets + whatever the event already uses, so every saved
     value shows as selected even when it is not in the preset lists. */
  const loaded = seed.current;

  const languageOptions = withExtras(LANGUAGES, [
    ...loaded.form.language,
    ...form.language,
  ]);
  const genreOptions = withExtras(GENRES, [...loaded.form.genres, ...form.genres]);
  const categoryOptions = withExtras(CATEGORIES, [
    ...loaded.form.categories,
    ...form.categories,
  ]);
  const organiserOptions = withExtras(ORGANISERS, [loaded.form.organiser, form.organiser]);
  // club users never get a club outside their own list
  const clubOptions = clubAccess.restricted
    ? clubAccess.options
    : withExtras(clubAccess.options, [loaded.form.club, form.club]);
  const employeeOptions = withExtras(EMPLOYEES, [
    ...loaded.form.employees,
    ...form.employees,
  ]);
  const ticketTypeOptions = withExtras(TICKET_TYPES, [
    ...loaded.tickets.map((t) => t.type),
    ...tickets.map((t) => t.type),
  ]);

  /* what the form looked like when it opened, to detect unsaved changes */
  const baseline = useRef(
    signatureOf(
      seed.current.form,
      seed.current.tickets,
      seed.current.eventImage,
      seed.current.layoutImage
    )
  );

  const dirty =
    signatureOf(form, tickets, eventImage, layoutImage) !== baseline.current;

  /* a different event arrives (for example it loaded late): fill the form again */
  const eventKey = event ? String(event._id ?? event.id ?? event.number ?? "") : "";
  const lastKey = useRef(eventKey);

  useEffect(() => {
    if (lastKey.current === eventKey) return;
    lastKey.current = eventKey;

    const next = buildSeed(event, makeTicket, { ...data, CLUBS: clubAccess.options });
    if (!event) next.form.club = clubAccess.defaultClub;

    seed.current = next;

    setForm(next.form);
    setTickets(next.tickets);
    setEventImage(next.eventImage);
    setLayoutImage(next.layoutImage);
    setTried(false);

    baseline.current = signatureOf(
      next.form,
      next.tickets,
      next.eventImage,
      next.layoutImage
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventKey]);

  /* new event: apply the login / sidebar club, also if it loads late */
  useEffect(() => {
    if (isEdit) return;
    setForm((prev) => ({ ...prev, club: clubAccess.defaultClub }));
  }, [isEdit, clubAccess.defaultClub]);

  /* employees / operators depend on the club */
  useEffect(() => {
    onClubChange?.(form.club);
  }, [form.club, onClubChange]);

  /* warn before closing the tab with unsaved edits */
  useEffect(() => {
    if (!isEdit || !dirty) return undefined;

    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isEdit, dirty]);

  /* ---------- updaters ---------- */

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const updateFields = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const toggleIn = (name, value) => {
    setForm((prev) => ({
      ...prev,
      [name]: prev[name].includes(value)
        ? prev[name].filter((x) => x !== value)
        : [...prev[name], value],
    }));
  };

  const handleTicketChange = (id, field, value) => {
    setTickets((prev) =>
      prev.map((ticket) =>
        ticket.id === id ? { ...ticket, [field]: value } : ticket
      )
    );
  };

  /* what is still empty in a ticket card */
  const missingIn = (t) =>
    [
      !t.type && "Ticket Type",
      t.price === "" && "Ticket Price",
      !(num(t.total) > 0) && "Total Tickets",
      !(num(t.passes) > 0) && "Passes Per Ticket",
    ].filter(Boolean);

  const unfinished = tickets.findIndex((t) => missingIn(t).length > 0);

  const addTicket = () => {
    if (unfinished >= 0) return;
    setTickets((prev) => [...prev, makeTicket()]);
  };

  const removeTicket = (id) =>
    setTickets((prev) => prev.filter((ticket) => ticket.id !== id));

  const handleImage = (e, setter) => {
    const file = e.target.files?.[0];

    if (file) {
      setter({ file, preview: URL.createObjectURL(file) });
    }

    e.target.value = "";
  };

  /* put every field back to how the event was when the page opened */
  const undoAll = () => {
    const first = seed.current;

    setForm(first.form);
    setTickets(first.tickets);
    setEventImage(first.eventImage);
    setLayoutImage(first.layoutImage);
    setTried(false);
  };

  /* ---------- what changed (update mode) ---------- */

  const was = seed.current;

  const fieldChanged = (k) => !same(form[k], was.form[k]);

  const imageChanged = previewOf(eventImage) !== previewOf(was.eventImage);
  const layoutImageChanged = previewOf(layoutImage) !== previewOf(was.layoutImage);
  const ticketsChanged = !same(tickets, was.tickets);

  const changed = {
    "ae-basics":
      SECTION_FIELDS["ae-basics"].some(fieldChanged) || imageChanged,
    "ae-schedule": SECTION_FIELDS["ae-schedule"].some(fieldChanged),
    "ae-venue":
      SECTION_FIELDS["ae-venue"].some(fieldChanged) || layoutImageChanged,
    "ae-details": SECTION_FIELDS["ae-details"].some(fieldChanged),
    "ae-team": SECTION_FIELDS["ae-team"].some(fieldChanged),
    "ae-fees": SECTION_FIELDS["ae-fees"].some(fieldChanged),
    "ae-tickets": ticketsChanged,
    "ae-table": SECTION_FIELDS["ae-table"].some(fieldChanged),
  };

  const changeLabels = [
    ...Object.keys(FIELD_LABELS)
      .filter(fieldChanged)
      .map((k) => FIELD_LABELS[k]),
    ...(imageChanged ? ["Cover image"] : []),
    ...(layoutImageChanged ? ["Layout image"] : []),
    ...(ticketsChanged ? ["Tickets"] : []),
  ];

  /* an error or a blocking check only counts for sections you edited */
  const on = (id) => !scoped || changed[id];

  /* ---------- validation ---------- */

  const start = new Date(form.eventStart);
  const end = new Date(form.eventEnd);
  const bookingOpen = new Date(form.bookingStart);
  const bookingClose = new Date(form.bookingEnd);

  const endBad =
    !Number.isNaN(end.getTime()) &&
    !Number.isNaN(start.getTime()) &&
    end <= start;

  const bookingBad =
    !Number.isNaN(bookingClose.getTime()) &&
    !Number.isNaN(end.getTime()) &&
    bookingClose > end;

  const belowSold = (t) => num(t.sold) > 0 && num(t.total) < num(t.sold);

  const ticketsValid =
    tickets.length > 0 &&
    tickets.every(
      (t) =>
        t.type &&
        t.price !== "" &&
        num(t.total) > 0 &&
        num(t.passes) > 0 &&
        !belowSold(t)
    );

  const clubOk = !clubAccess.restricted || clubAccess.canOpen(form.club);

  const done = {
    "ae-basics": !!(
      clubOk &&
      form.title.trim() &&
      form.language.length &&
      form.genres.length &&
      form.categories.length &&
      form.artists.length
    ),
    "ae-schedule": !!(
      form.eventStart &&
      form.eventEnd &&
      form.bookingStart &&
      form.bookingEnd &&
      !endBad &&
      !bookingBad
    ),
    "ae-venue": form.venueAnnouncement || !!form.location.trim(),
    "ae-details": !!(form.description.trim() && form.terms.trim()),
    "ae-team": !!form.organiser || !ORGANISERS.length,
    "ae-fees": form.bookingPercentage !== "" && form.fixedTableFee !== "",
    "ae-tickets": ticketsValid,
  };

  const requiredIds = Object.keys(done);
  const doneCount = requiredIds.filter((id) => done[id]).length;
  const progress = Math.round((doneCount / requiredIds.length) * 100);

  /* sections that stop the save */
  const blocking = requiredIds.filter((id) => !done[id] && on(id));
  const missing = blocking.length;

  const show = (id, condition) => tried && on(id) && condition;

  const err = {
    club:
      show("ae-basics", !clubOk) &&
      (clubAccess.options.length
        ? "Select a club."
        : "No club is assigned to your account."),
    title: show("ae-basics", !form.title.trim()) && "Enter an event title.",
    language:
      show("ae-basics", !form.language.length) && "Choose at least one language.",
    genres: show("ae-basics", !form.genres.length) && "Choose at least one genre.",
    categories:
      show("ae-basics", !form.categories.length) && "Choose at least one category.",
    artists: show("ae-basics", !form.artists.length) && "Add at least one artist.",
    eventDates:
      (show("ae-schedule", !form.eventStart || !form.eventEnd) &&
        "Choose the event start and end dates.") ||
      (on("ae-schedule") && endBad && "End time must be after the start."),
    bookingDates:
      (show("ae-schedule", !form.bookingStart || !form.bookingEnd) &&
        "Choose when booking opens and closes.") ||
      (on("ae-schedule") && bookingBad && "Booking must close before the event ends."),
    location:
      show("ae-venue", !form.venueAnnouncement && !form.location.trim()) &&
      "Enter the location, or mark the venue as to be announced.",
    description:
      show("ae-details", !form.description.trim()) && "This field is required.",
    terms: show("ae-details", !form.terms.trim()) && "This field is required.",
    organiser:
      show("ae-team", !form.organiser && ORGANISERS.length > 0) &&
      "Select an organiser.",
    bookingPercentage:
      show("ae-fees", form.bookingPercentage === "") && "Enter a booking percentage.",
    fixedTableFee:
      show("ae-fees", form.fixedTableFee === "") && "Enter the fixed fee.",
  };

  /* ---------- derived values ---------- */

  const hours =
    end > start && !Number.isNaN(end.getTime()) && !Number.isNaN(start.getTime())
      ? (end - start) / 36e5
      : 0;

  const windowDays =
    bookingClose > bookingOpen &&
    !Number.isNaN(bookingClose.getTime()) &&
    !Number.isNaN(bookingOpen.getTime())
      ? Math.round((bookingClose - bookingOpen) / 864e5)
      : 0;

  const capacity = tickets.reduce((sum, t) => sum + num(t.total), 0);

  const potentialRevenue = tickets.reduce(
    (sum, t) => sum + num(t.total) * num(t.price),
    0
  );

  const prices = tickets.filter((t) => t.price !== "").map((t) => num(t.price));
  const fromPrice = prices.length ? money(Math.min(...prices)) : "—";

  /* read-only summary (same facts the details page shows) */
  const idText = isEdit
    ? String(event.number ?? "").startsWith("EV-")
      ? event.number
      : `#${event.number ?? event.id ?? "—"}`
    : "";

  const mongoId = isEdit && typeof event._id === "string" ? event._id : "";

  const soldTotal = isEdit
    ? event.sold != null
      ? num(event.sold)
      : was.tickets.reduce((sum, t) => sum + num(t.sold), 0)
    : 0;

  /* ---------- save ---------- */

  /* CREATE: a brand new event with every field */
  const buildEvent = (status) => {
    const artistText = form.artists.join(", ");
    const genreText = form.genres.join(", ");

    return {
      id: Date.now(),
      number: `EV-${Date.now()}`,
      sold: 0,
      name: form.title,
      artist: artistText || "Not Assigned",
      venue: form.venueAnnouncement ? TBA_VENUE : form.location,
      type: genreText || "General",
      date: form.eventStart,
      tickets: tickets.length,
      status,
      ...form,
      genre: genreText,
      ticketDetails: tickets,
      image: eventImage?.preview || null,
      layoutImage: layoutImage?.preview || null,
      // newly picked files, so the parent can upload them
      imageFile: eventImage?.file || null,
      layoutImageFile: layoutImage?.file || null,
    };
  };

  /* UPDATE: start from the saved event and write ONLY the fields that were
     changed. Returns the updated event and `changes` (just those fields). */
  const buildUpdate = (status) => {
    const patch = {};

    Object.keys(form).forEach((k) => {
      if (!same(form[k], was.form[k])) patch[k] = form[k];
    });

    const next = { ...event };
    const changes = { ...patch };

    Object.keys(patch).forEach((k) => {
      switch (k) {
        case "title":
          next.name = patch.title;
          break;

        case "artists": {
          // keep artist objects ({ name, image }) of the saved event
          const known = new Map(
            (Array.isArray(event.artists) ? event.artists : [])
              .filter((a) => a && typeof a === "object")
              .map((a) => [String(a.name || a.title || ""), a])
          );

          next.artists = patch.artists.map((name) => known.get(name) || name);
          next.artist = patch.artists.join(", ") || "Not Assigned";
          break;
        }

        case "genres":
          next.genres = patch.genres;
          next.genre = patch.genres.join(", ");
          next.type = patch.genres.join(", ") || "General";
          break;

        case "eventStart":
          next.eventStart = patch.eventStart;
          next.date = patch.eventStart;
          break;

        case "location":
        case "venueAnnouncement":
          next[k] = patch[k];
          next.venue = form.venueAnnouncement ? TBA_VENUE : form.location;
          break;

        default:
          next[k] = patch[k];
      }
    });

    if (ticketsChanged) {
      next.ticketDetails = tickets;
      changes.ticketDetails = tickets;
    }

    if (imageChanged) {
      next.image = eventImage?.preview || null;
      next.imageFile = eventImage?.file || null;
      changes.image = next.image;
    }

    if (layoutImageChanged) {
      next.layoutImage = layoutImage?.preview || null;
      next.layoutImageFile = layoutImage?.file || null;
      changes.layoutImage = next.layoutImage;
    }

    if (status !== event.status) {
      next.status = status;
      changes.status = status;
    }

    return { next, changes };
  };

  const flash = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 5000);
  };

  const commit = async (payload, changes) => {
    if (saving) return;

    setSaving(true);

    try {
      await (isEdit ? onUpdate || onSave : onSave)?.(payload, changes);

      // saved: this is the new starting point
      baseline.current = signatureOf(form, tickets, eventImage, layoutImage);
      seed.current = {
        form: { ...form },
        tickets: tickets.map((t) => ({ ...t })),
        eventImage,
        layoutImage,
      };
    } catch (error) {
      flash(error?.message || "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (isEdit && dirty && !window.confirm("Discard your changes?")) return;
    onBack?.();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setTried(true);

    if (!clubOk) {
      scrollToId("ae-basics");
      flash("Select one of your clubs");
      return;
    }

    if (missing > 0) {
      scrollToId(blocking[0]);
      flash(
        `${missing} ${scoped ? "edited " : ""}${
          missing === 1 ? "section needs" : "sections need"
        } attention`
      );
      return;
    }

    if (isEdit && !dirty && !isDraftEvent) {
      flash("No changes to save");
      return;
    }

    if (isEdit) {
      // publishing a draft -> Upcoming; editing keeps the status
      const status = isDraftEvent ? "Upcoming" : event.status;
      const { next, changes } = buildUpdate(status);
      commit(next, changes);
      return;
    }

    commit(buildEvent("Upcoming"));
  };

  /* ---------- status line in the action bar ---------- */

  const statusText =
    missing > 0
      ? scoped
        ? `${missing} edited ${missing === 1 ? "section needs" : "sections need"} attention`
        : `${missing} required ${missing === 1 ? "section" : "sections"} left`
      : isEdit
      ? isDraftEvent
        ? "Everything required is filled in. Ready to publish."
        : changeLabels.length
        ? `${changeLabels.length} ${
            changeLabels.length === 1 ? "change" : "changes"
          } ready to save.`
        : "No changes yet."
      : "Everything required is filled in. Ready to create.";

  /* ---------- render ---------- */

  return (
    <div
      ref={rootRef}
      className={`rz-page add-event-page${dark ? " rz-dark is-dark" : ""}`}
    >
      <div className="rz-app">
        {/* HEADER */}

        <PageTop
          title={isEdit ? "Update" : "Add"}
          accent="Event"
          subtitle={
            isEdit
              ? "Change only what you need, then save. Everything else stays as it is"
              : "Fill in the required sections, then create the event"
          }
        />

        <div className="add-event-header">
          <button type="button" className="event-back-button" onClick={handleBack}>
            <ArrowLeft size={15} />
            Back
          </button>

          {/* <span
            className={`ae-draft-pill${isEdit && !isDraftEvent ? " is-live" : ""}`}
          >
            {isEdit ? event.status || "Event" : "Draft"}
          </span> */}

          <div className="event-breadcrumb">
            Events <span>/</span> Events List <span>/</span>{" "}
            {isEdit ? "Update Event" : "Add Event"}
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* PROGRESS BAR (stays at the top) */}

          <nav className="ae-topbar" aria-label="Form sections">
            <div className="ae-topbar-head">
              <b>Progress</b>
              <span>{doneCount} of {requiredIds.length} done</span>
            </div>

            <div className="ae-progress">
              <i style={{ width: `${progress}%` }} />
            </div>

            <div className="ae-topbar-steps">
              {SECTIONS.map((section, index) => {
                const isDone = !!done[section.id];
                const edited = isEdit && changed[section.id];

                return (
                  <button key={section.id} type="button" className="ae-step" onClick={() => scrollToId(section.id)}>
                    <span className={`ae-dot${isDone ? " is-done" : ""}`}>
                      {isDone ? <Check size={12} strokeWidth={3} /> : index + 1}
                    </span>
                    <span>{section.label}</span>
                    {edited && <span className="ae-step-edited">Edited</span>}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="ae-layout">
            {/* MAIN FORM */}

            <div className="ae-main">
              {/* EVENT SUMMARY + CHANGES (update mode only) */}

              {isEdit && (
                <>
                  <section className="ae-card ae-info" aria-label="Event summary">
                    <div className="ae-info-grid">
                      <div className="ae-info-item">
                        <small>Event ID</small>
                        <strong>{idText}</strong>
                      </div>

                      <div className="ae-info-item">
                        <small>Status</small>
                        <strong>{event.status || "—"}</strong>
                      </div>

                      <div className="ae-info-item">
                        <small>Tickets sold</small>
                        <strong>
                          {formatNumber(soldTotal)}
                          {capacity > 0 && ` / ${formatNumber(capacity)}`}
                        </strong>
                      </div>

                      {mongoId && (
                        <div className="ae-info-item is-wide">
                          <small>Record ID</small>
                          <code>{mongoId}</code>
                        </div>
                      )}
                    </div>
                  </section>

                  <div
                    className={`ae-changes${changeLabels.length ? " has-changes" : ""}`}
                    role="status"
                  >
                    <div className="ae-changes-text">
                      <b>
                        {changeLabels.length
                          ? `${changeLabels.length} ${
                              changeLabels.length === 1 ? "change" : "changes"
                            } to save`
                          : "Nothing changed yet"}
                      </b>

                      <span>
                        {changeLabels.length
                          ? "Only these fields will be updated."
                          : "Only the fields you edit will be updated."}
                      </span>

                      {changeLabels.length > 0 && (
                        <div className="ae-changes-list">
                          {changeLabels.map((label) => (
                            <span key={label}>{label}</span>
                          ))}
                        </div>
                      )}
                    </div>

                    {changeLabels.length > 0 && (
                      <button
                        type="button"
                        className="ae-btn ae-btn-sm"
                        onClick={undoAll}
                        disabled={saving}
                      >
                        <RotateCcw size={14} />
                        Undo all
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* 1 BASICS */}

              <SectionCard
                id="ae-basics"
                number="1"
                title="Event basics"
                subtitle="The first things guests see on the event page."
              >
                <div className="ae-basics-top">
                  <div className="ae-poster">
                    <span className="ae-label">Cover image</span>

                    <ImageUpload
                      image={eventImage}
                      label="Upload Image"
                      hint="JPG or PNG, 4:5"
                      ratio="4 / 5"
                      iconsOnImage
                      onPick={(e) => handleImage(e, setEventImage)}
                      onClear={() => setEventImage(null)}
                    />
                  </div>

                  <div className="ae-stack">
                    <Field
                      label="Title"
                      required
                      htmlFor="ae-title"
                      error={err.title}
                    >
                      <input
                        id="ae-title"
                        className={`ae-input${err.title ? " has-error" : ""}`}
                        placeholder="Enter Event Title"
                        value={form.title}
                        onChange={(e) => updateField("title", e.target.value)}
                      />
                    </Field>

                    <Field
                      label="Club"
                      required={clubAccess.restricted}
                      optional={!clubAccess.restricted}
                      htmlFor="ae-club"
                      error={err.club}
                      hint={clubAccess.locked ? "Assigned to your login." : undefined}
                    >
                      <Select
                        id="ae-club"
                        icon={<Building2 size={15} />}
                        options={clubOptions}
                        placeholder="Select club"
                        invalid={!!err.club}
                        disabled={clubAccess.locked}
                        value={form.club}
                        onChange={(v) => updateField("club", v)}
                      />
                    </Field>

                    <Field label="Language" required htmlFor="ae-language" error={err.language}>
                      <PickList
                        id="ae-language"
                        placeholder="Select language"
                        invalid={!!err.language}
                        options={languageOptions}
                        value={form.language}
                        onChange={(v) => updateField("language", v)}
                      />
                    </Field>

                    <Field label="Genres" required htmlFor="ae-genres" error={err.genres}>
                      <PickList
                        id="ae-genres"
                        placeholder="Select genre"
                        invalid={!!err.genres}
                        options={genreOptions}
                        value={form.genres}
                        onChange={(v) => updateField("genres", v)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="ae-stack ae-gap-top">
                  <Field label="Categories" required htmlFor="ae-categories" error={err.categories}>
                    <PickList
                      id="ae-categories"
                      placeholder="Select category"
                      invalid={!!err.categories}
                      options={categoryOptions}
                      value={form.categories}
                      onChange={(v) => updateField("categories", v)}
                    />
                  </Field>

                  <Field label="Artist/s" required htmlFor="ae-artist" error={err.artists} hint="Pick from the list, or type a new name and press Enter.">
                    <PickList
                      id="ae-artist"
                      placeholder="Select or add artist"
                      allowCustom
                      invalid={!!err.artists}
                      options={ARTIST_SUGGESTIONS}
                      value={form.artists}
                      onChange={(v) => updateField("artists", v)}
                    />
                  </Field>
                </div>
              </SectionCard>

              {/* 2 SCHEDULE */}

              <SectionCard
                id="ae-schedule"
                number="2"
                title="Date & time"
                subtitle="When the event runs and when guests can book."
              >
                <div className="ae-stack ae-stack-lg">
                  <ScheduleRange
                    label="Event Dates & Timings"
                    required
                    idBase="ae-event"
                    startValue={form.eventStart}
                    endValue={form.eventEnd}
                    defaultStartTime="20:00"
                    defaultEndTime="23:00"
                    error={err.eventDates}
                    onChange={(s, e) =>
                      updateFields({ eventStart: s, eventEnd: e })
                    }
                  />

                  <ScheduleRange
                    label="Booking Window"
                    required
                    idBase="ae-booking"
                    startValue={form.bookingStart}
                    endValue={form.bookingEnd}
                    defaultStartTime="10:00"
                    defaultEndTime="18:00"
                    error={err.bookingDates}
                    onChange={(s, e) =>
                      updateFields({ bookingStart: s, bookingEnd: e })
                    }
                  />
                </div>

                <div className="ae-pills">
                  <div className="ae-pill">
                    <b>{hours ? `${+hours.toFixed(1)} h` : "—"}</b>
                    event length
                  </div>

                  <div className="ae-pill">
                    <b>{windowDays ? `${windowDays} days` : "—"}</b>
                    booking window
                  </div>
                </div>
              </SectionCard>

              {/* 3 VENUE */}

              <SectionCard
                id="ae-venue"
                number="3"
                title="Venue"
                subtitle="Where it happens, and the floor layout guests will see."
              >
                <ToggleRow
                  title="Venue To Be Announced?"
                  description="Hide the address on the event page until you confirm it."
                  checked={form.venueAnnouncement}
                  onChange={(v) => updateField("venueAnnouncement", v)}
                />

                <Field
                  label="Location"
                  required
                  htmlFor="ae-location"
                  error={err.location}
                >
                  <div className="ae-prefix">
                    <MapPin size={16} />

                    <input
                      id="ae-location"
                      className={`ae-input${err.location ? " has-error" : ""}`}
                      placeholder="Enter Event Location"
                      value={form.location}
                      disabled={form.venueAnnouncement}
                      onChange={(e) => updateField("location", e.target.value)}
                    />
                  </div>
                </Field>

                <div className="ae-layout-row">
                  <div className="ae-poster">
                    <span className="ae-label">Layout image</span>

                    <ImageUpload
                      image={layoutImage}
                      label="Upload Layout"
                      hint="Optional"
                      ratio="4 / 3"
                      onPick={(e) => handleImage(e, setLayoutImage)}
                      onClear={() => setLayoutImage(null)}
                    />
                  </div>

                  <Field label="Layout Description" htmlFor="ae-layout-desc">
                    <textarea
                      id="ae-layout-desc"
                      className="ae-input ae-textarea"
                      placeholder="Layout Description"
                      value={form.layoutDescription}
                      onChange={(e) =>
                        updateField("layoutDescription", e.target.value)
                      }
                    />
                  </Field>
                </div>
              </SectionCard>

              {/* 4 DETAILS */}

              <SectionCard
                id="ae-details"
                number="4"
                title="About & terms"
                subtitle="What guests read before they buy."
              >
                <div className="ae-stack ae-stack-lg">
                  <RichField
                    id="ae-about"
                    label="About"
                    placeholder="Write Description..."
                    hint="Shown on the event page."
                    value={form.description}
                    error={err.description}
                    onChange={(v) => updateField("description", v)}
                  />

                  <RichField
                    id="ae-terms"
                    label="Terms"
                    placeholder="Write Terms..."
                    hint="Guests accept these at checkout."
                    value={form.terms}
                    error={err.terms}
                    onChange={(v) => updateField("terms", v)}
                  />
                </div>
              </SectionCard>

              {/* 5 TEAM */}

              <SectionCard
                id="ae-team"
                number="5"
                title="Organiser & team"
                subtitle="Who runs the event and who can sell tickets for it."
              >
                <div className="ae-grid-2">
                  <Field
                    label="Assign Organiser"
                    required
                    htmlFor="ae-organiser"
                    error={err.organiser}
                  >
                    <Select
                      id="ae-organiser"
                      icon={<User size={15} />}
                      invalid={!!err.organiser}
                      options={organiserOptions}
                      placeholder="Select organiser"
                      value={form.organiser}
                      onChange={(v) => updateField("organiser", v)}
                    />
                  </Field>
                </div>

                <div className="ae-gap-top">
                  <Field label="Assign Employees And Operators" optional>
                    <ChipGroup
                      label="Employees and operators"
                      options={employeeOptions}
                      value={form.employees}
                      onToggle={(v) => toggleIn("employees", v)}
                    />
                  </Field>
                </div>
              </SectionCard>

              {/* 6 SETTINGS & FEES */}

              <SectionCard
                id="ae-fees"
                number="6"
                title="Settings & fees"
                subtitle="Audience rules and platform fees."
              >
                <ToggleRow
                  title="Sponsored Event?"
                  description="Mark the event as sponsored on the listing."
                  checked={form.sponsored}
                  onChange={(v) => updateField("sponsored", v)}
                />

                <ToggleRow
                  title="18+ Event"
                  description="Guests must show a valid ID at the door."
                  checked={form.eighteenthEvent}
                  onChange={(v) => updateField("eighteenthEvent", v)}
                />

                <div className="ae-grid-2 ae-gap-top">
                  <Field
                    label="Booking %"
                    required
                    htmlFor="ae-booking-pct"
                    error={err.bookingPercentage}
                  >
                    <div className="ae-suffix">
                      <input
                        id="ae-booking-pct"
                        type="number"
                        min="0"
                        max="100"
                        className={`ae-input${
                          err.bookingPercentage ? " has-error" : ""
                        }`}
                        placeholder="Enter Booking %"
                        value={form.bookingPercentage}
                        onChange={(e) =>
                          updateField("bookingPercentage", e.target.value)
                        }
                      />
                      <span>%</span>
                    </div>
                  </Field>

                  <Field
                    label="Fixed Table Booking Fee (₹)"
                    required
                    htmlFor="ae-table-fee"
                    error={err.fixedTableFee}
                  >
                    <div className="ae-prefix">
                      <span className="ae-prefix-text">₹</span>

                      <input
                        id="ae-table-fee"
                        type="number"
                        min="0"
                        className={`ae-input${
                          err.fixedTableFee ? " has-error" : ""
                        }`}
                        value={form.fixedTableFee}
                        onChange={(e) =>
                          updateField("fixedTableFee", e.target.value)
                        }
                      />
                    </div>
                  </Field>
                </div>
              </SectionCard>

              {/* 7 TICKETS */}

              <SectionCard
                id="ae-tickets"
                number="7"
                title="Add Ticket"
                subtitle="Add each ticket type with its price, GST and quantity."
                action={
                  <button
                    type="button"
                    className="ae-btn ae-btn-primary"
                    onClick={addTicket}
                    disabled={unfinished >= 0}
                  >
                    <Plus size={15} />
                    Add Ticket
                  </button>
                }
              >
                {unfinished >= 0 && (
                  <p className="ae-callout ae-ticket-lock" role="status">
                    To add another ticket, fill {missingIn(tickets[unfinished]).join(", ")} in ticket {unfinished + 1}.
                  </p>
                )}

                <div className="ae-pills">
                  <div className="ae-pill">
                    <b>{tickets.length}</b>
                    ticket types
                  </div>

                  <div className="ae-pill">
                    <b>{formatNumber(capacity)}</b>
                    total tickets
                  </div>

                  <div className="ae-pill">
                    <b>{money(potentialRevenue)}</b>
                    potential revenue
                  </div>
                </div>

                {tickets.map((ticket, index) => {
                  const price = num(ticket.price);
                  const gst = num(ticket.gst);
                  const gstAmount = Math.round((price * gst) / (100 + gst));
                  const sold = num(ticket.sold);
                  const hasSold = ticket.sold !== undefined && ticket.sold !== null;

                  const bad = (condition) =>
                    tried && on("ae-tickets") && condition ? " has-error" : "";

                  const totalError = belowSold(ticket)
                    ? `Can't be below the ${formatNumber(sold)} already sold.`
                    : undefined;

                  return (
                    <div className="ae-ticket" key={ticket.id}>
                      <div className="ae-ticket-head">
                        <span className="ae-num ae-num-plain">{index + 1}</span>

                        <h4>{ticket.type || "New ticket"}</h4>

                        <button
                          type="button"
                          className="ae-btn ae-btn-sm ae-btn-danger"
                          onClick={() => removeTicket(ticket.id)}
                          disabled={tickets.length === 1 || sold > 0}
                          title={
                            sold > 0
                              ? "This ticket type already has sales"
                              : undefined
                          }
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      </div>

                      <div className="ae-grid-4">
                        <Field label="Ticket Type" required>
                          <Select
                            ariaLabel="Ticket type"
                            icon={<Ticket size={15} />}
                            invalid={tried && on("ae-tickets") && !ticket.type}
                            options={ticketTypeOptions}
                            placeholder="Select type"
                            value={ticket.type}
                            onChange={(v) =>
                              handleTicketChange(ticket.id, "type", v)
                            }
                          />
                        </Field>

                        <Field label="GST (All Inc)">
                          <Select
                            ariaLabel="GST percentage"
                            avatar={false}
                            icon={<Percent size={15} />}
                            options={GST_OPTIONS}
                            value={ticket.gst}
                            onChange={(v) =>
                              handleTicketChange(ticket.id, "gst", v)
                            }
                          />
                        </Field>

                        <Field label="Ticket Price" required>
                          <div className="ae-prefix">
                            <span className="ae-prefix-text">₹</span>

                            <input
                              type="number"
                              min="0"
                              aria-label="Ticket price"
                              className={`ae-input${bad(ticket.price === "")}`}
                              placeholder="0.00"
                              value={ticket.price}
                              onChange={(e) =>
                                handleTicketChange(
                                  ticket.id,
                                  "price",
                                  e.target.value
                                )
                              }
                            />
                          </div>
                        </Field>

                        <Field label="Total Tickets" required error={totalError}>
                          <input
                            type="number"
                            min={sold || 0}
                            aria-label="Total number of tickets"
                            className={`ae-input${
                              totalError ? " has-error" : bad(num(ticket.total) <= 0)
                            }`}
                            placeholder="Enter Total"
                            value={ticket.total}
                            onChange={(e) =>
                              handleTicketChange(ticket.id, "total", e.target.value)
                            }
                          />
                        </Field>

                        <Field label="Passes Per Ticket" required>
                          <input
                            type="number"
                            min="1"
                            aria-label="Passes per ticket"
                            className={`ae-input${bad(num(ticket.passes) <= 0)}`}
                            value={ticket.passes}
                            onChange={(e) =>
                              handleTicketChange(
                                ticket.id,
                                "passes",
                                e.target.value
                              )
                            }
                          />
                        </Field>

                        <Field label="Cover Amount (₹)">
                          <div className="ae-prefix">
                            <span className="ae-prefix-text">₹</span>

                            <input
                              type="number"
                              min="0"
                              aria-label="Cover amount"
                              className="ae-input"
                              value={ticket.cover}
                              onChange={(e) =>
                                handleTicketChange(
                                  ticket.id,
                                  "cover",
                                  e.target.value
                                )
                              }
                            />
                          </div>
                        </Field>

                        <div className="ae-span-2">
                          <Field label="Category Description">
                            <input
                              aria-label="Category description"
                              className="ae-input"
                              placeholder="Category Description"
                              value={ticket.CatagoryDescription}
                              onChange={(e) =>
                                handleTicketChange(
                                  ticket.id,
                                  "CatagoryDescription",
                                  e.target.value
                                )
                              }
                            />
                          </Field>
                        </div>
                      </div>

                      <p className="ae-hint ae-gst-note">
                        {price > 0
                          ? `Guests pay ${money(price)} · includes ${gst}% GST (${money(gstAmount)})`
                          : "Enter a price to see the GST included."}
                      </p>

                      {isEdit && hasSold && (
                        <p className="ae-sold-note">
                          <b>{formatNumber(sold)}</b> sold
                          {num(ticket.total) > 0 && (
                            <>
                              {" "}
                              · <b>{formatNumber(Math.max(num(ticket.total) - sold, 0))}</b>{" "}
                              left
                            </>
                          )}
                        </p>
                      )}

                      <div className="ae-ticket-switches">
                        <label className="ae-inline-switch">
                          <Switch
                            checked={ticket.online}
                            label="Online and queue sold out"
                            onChange={(v) =>
                              handleTicketChange(ticket.id, "online", v)
                            }
                          />
                          Online / Queue Sold Out
                        </label>

                        <label className="ae-inline-switch">
                          <Switch
                            checked={ticket.offline}
                            label="Offline sold out"
                            onChange={(v) =>
                              handleTicketChange(ticket.id, "offline", v)
                            }
                          />
                          Offline Sold Out
                        </label>
                      </div>
                    </div>
                  );
                })}
              </SectionCard>

              {/* 8 TABLE BOOKING */}

              <section className="ae-card" id="ae-table">
                <div className="ae-card-head ae-card-head-row">
                  <span className="ae-num">8</span>

                  <div className="ae-card-title">
                    <h3>
                      Club Table Booking <em>Optional</em>
                    </h3>
                    <p>Let guests reserve tables for this event.</p>
                  </div>

                  <Switch
                    checked={form.clubTableBooking}
                    label="Enable club table booking"
                    onChange={(v) => updateField("clubTableBooking", v)}
                  />
                </div>

                {form.clubTableBooking && (
                  <div className="ae-callout">
                    Table booking is on. A fixed fee of{" "}
                    {money(form.fixedTableFee)} applies to each table booking.
                  </div>
                )}
              </section>
            </div>

            {/* LIVE PREVIEW */}

            <aside className="ae-preview ae-sticky" aria-label="Live preview">
              <span className="ae-preview-label">Live preview</span>

              <div className="ae-card ae-preview-card">
                <div
                  className="ae-preview-poster"
                  style={
                    eventImage
                      ? { backgroundImage: `url("${eventImage.preview}")` }
                      : undefined
                  }
                >
                  <div className="ae-preview-badges">
                    {form.eighteenthEvent && <span>18+</span>}
                    {form.sponsored && <span>Sponsored</span>}
                  </div>

                  <div className="ae-preview-title">
                    {!eventImage && <small>No cover image yet</small>}
                    {form.title.trim() || "Untitled event"}
                  </div>
                </div>

                <div className="ae-preview-body">
                  <div className="ae-meta">
                    <span className="ae-meta-icon">
                      <CalendarDays size={15} />
                    </span>
                    <span>{formatWhen(form.eventStart)}</span>
                  </div>

                  <div className="ae-meta">
                    <span className="ae-meta-icon">
                      <MapPin size={15} />
                    </span>
                    <span>
                      {form.venueAnnouncement
                        ? TBA_VENUE
                        : form.location.trim() || "Location not set"}
                    </span>
                  </div>

                  <div className="ae-meta">
                    <span className="ae-meta-icon">
                      <User size={15} />
                    </span>
                    <span>
                      {form.artists.length
                        ? form.artists.join(", ")
                        : "No artists yet"}
                    </span>
                  </div>

                  {form.genres.length > 0 && (
                    <div className="ae-chips">
                      {form.genres.map((genre) => (
                        <span className="ae-tag" key={genre}>
                          {genre}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="ae-preview-foot">
                    <div>
                      <small>Tickets from</small>
                      <strong>{fromPrice}</strong>
                    </div>

                   
                  </div>
                </div>
              </div>

              <p className="ae-hint ae-preview-hint">
                Updates as you type. This is how the event card looks to guests.
              </p>
            </aside>
          </div>

          {/* ACTION BAR */}

          {notice && (
            <div className="ae-toast" role="status">
              {notice}
            </div>
          )}

          <div className="ae-actionbar">
            <div className="ae-actionbar-inner">
              <div className="ae-status">
                <span className={`ae-dot${missing === 0 ? " is-done" : ""}`}>
                  {missing === 0 ? <Check size={12} strokeWidth={3} /> : missing}
                </span>

                {statusText}
              </div>

              <div className="add-event-actions">
                <button
                  type="button"
                  className="event-cancel-button"
                  onClick={handleBack}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" className="event-save-button" disabled={saving}>
                  {isEdit ? <Save size={16} /> : <Plus size={16} />}
                  {saving
                    ? "Saving…"
                    : isEdit
                    ? isDraftEvent
                      ? "Publish Event"
                      : "Save Changes"
                    : "Create Event"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* /Events/Add          -> create
   /Events/Add?id=123   -> update that event */
function AddEventRoute() {
  const router = useRouter();
  const id = useSearchParams().get("id");

  const [options, setOptions] = useState(null);
  const [rawEvent, setRawEvent] = useState(null);
  const [warning, setWarning] = useState("");
  const [loadError, setLoadError] = useState("");
  const [picked, setPicked] = useState(null); // club chosen in the form
  const [staffState, setStaffState] = useState({ clubId: null, list: [] });

  /* dropdown lists + (in edit mode) the event */
  useEffect(() => {
    let alive = true;

    setOptions(null);
    setRawEvent(null);
    setLoadError("");
    setPicked(null);

    Promise.all([
      loadOptions(),
      id ? api(`/event/event/${encodeURIComponent(id)}`) : null,
    ])
      .then(([loaded, json]) => {
        if (!alive) return;

        if (id) {
          const found = [json?.data?.event, json?.event, json?.data, json]
            .map((x) => (Array.isArray(x) ? x[0] : x))
            .find((x) => x && (x._id || x.id));

          if (!found) throw new Error("Event not found.");
          setRawEvent(found);
        }

        setWarning(loaded.failed.join(" · "));
        setOptions(loaded.options);
      })
      .catch((error) => alive && setLoadError(error.message));

    return () => {
      alive = false;
    };
  }, [id]);

  const lists = options || EMPTY_OPTIONS;
  const clubAccess = useClubAccess(lists.clubs.map((c) => c.name));

  const eventClubId = idOf(rawEvent?.clubid ?? rawEvent?.clubId ?? rawEvent?.club);
  const activeClub = picked ?? (rawEvent ? eventClubId : clubAccess.defaultClub);
  const clubId =
    lists.clubs.find((c) => c.name === activeClub || c.id === activeClub)?.id || "";

  useEffect(() => {
    if (!options) return undefined;

    let alive = true;
    loadStaff(clubId).then((list) => alive && setStaffState({ clubId, list }));

    return () => {
      alive = false;
    };
  }, [options, clubId]);

  const staff = staffState.clubId === clubId ? staffState.list : [];
  const staffReady = staffState.clubId !== null;

  /* built once the first staff list is in, so saved employees show as selected */
  const event = useMemo(
    () => (rawEvent && options && staffReady ? eventFromApi(rawEvent, options, staffState.list) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawEvent, options, staffReady]
  );

  const data = useMemo(
    () => ({
      ...EVENT_FORM_DATA,
      LANGUAGES: lists.languages.map((o) => o.name),
      GENRES: lists.genres.map((o) => o.name),
      CATEGORIES: lists.categories.map((o) => o.name),
      ORGANISERS: lists.organisers.map((o) => o.name),
      ARTIST_SUGGESTIONS: lists.artists.map((o) => o.name),
      EMPLOYEES: staff.map((p) => p.name),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options, staffState]
  );

  // a club user opened another club's event by its URL
  const blocked = clubAccess.ready && !!event && !clubAccess.canOpen(event.club);

  useEffect(() => {
    if (blocked) router.replace("/Events");
  }, [blocked, router]);

  const goBack = () =>
    router.push(event ? detailsUrl(keyOf(event)) : "/Events");

  const handleSave = async (created) => {
    const body = await toBody(created, created, options, staff);

    // a new event does not need empty values
    Object.keys(body).forEach((key) => {
      if (body[key] === null || body[key] === "") delete body[key];
    });

    await api("/event/add", { method: "POST", body });
    router.push("/Events");
  };

  const handleUpdate = async (updated, changes) => {
    const fields = { ...changes };

    // these two decide the venue together
    if ("location" in changes || "venueAnnouncement" in changes) {
      fields.location = updated.location;
      fields.venueAnnouncement = !!updated.venueAnnouncement;
    }

    const files = {
      imageFile: "image" in changes ? updated.imageFile : null,
      layoutImageFile: "layoutImage" in changes ? updated.layoutImageFile : null,
    };

    const body = await toBody(fields, files, options, staff);
    await api(`/event/update/${encodeURIComponent(id)}`, { method: "PUT", body });
    router.push(detailsUrl(id));
  };

  if (loadError) {
    return <p className="ae-callout" role="alert">{loadError}</p>;
  }

  if (!clubAccess.ready || !options || (id && !event)) {
    return <p className="ae-hint" role="status">Loading…</p>;
  }

  if (blocked) return null;

  return (
    <>
      {warning && (
        <p className="ae-callout" role="alert">Some lists did not load. {warning}</p>
      )}

      <AddEventForm
        clubAccess={clubAccess}
        key={id ?? "new"}
        theme={PAGE_THEME}
        data={data}
        ui={EVENT_FORM_UI}
        event={event}
        onBack={goBack}
        onSave={handleSave}
        onUpdate={handleUpdate}
        onClubChange={setPicked}
      />
    </>
  );
}

export default function AddEventPage() {
  if (!useMounted()) return null;

  return (
    <Suspense fallback={null}>
      <AddEventRoute />
    </Suspense>
  );
}
