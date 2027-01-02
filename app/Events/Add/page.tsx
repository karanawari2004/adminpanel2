// @ts-nocheck
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Bold,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ImagePlus,
  Italic,
  List,
  Trash2,
  Underline,
  MapPin,
  Plus,
  User,
  X,
  ArrowLeft,
  Building2,
  Percent,
  Ticket,
  Pencil,
} from "lucide-react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/Components/Auth/AuthProvider";
import "./Add.css";

/* =====================================================
   NUMBER AND MONEY FORMAT
===================================================== */

// Fallback only. If your React project has locale.js, use that file instead.
const getLocale = () => "en-IN";

const formatNumber = (value) =>
  new Intl.NumberFormat(getLocale()).format(value);

const formatCurrency = (value, options = {}) =>
  new Intl.NumberFormat(getLocale(), { style: "currency", currency: "INR", ...options }).format(value);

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

/* Pages render only in the browser: they use window, localStorage and the
   visitor's clock, which the server does not have. */
function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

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

/* ticket in the shape the API wants */
const ticketToApi = (t) => ({
  tickettype: t.type,
  ticketprice: num(t.price),
  noofticket: num(t.total),
  gst: num(t.gst),
  passesPerUnit: num(t.passes),
  coverAmount: num(t.cover),
  description: t.CatagoryDescription || "",
  onlineSoldOut: !!t.online,
  offlineSoldOut: !!t.offline,
});

/* form -> body of POST /event/add */
async function toBody(form, tickets, eventImage, layoutImage, options) {
  const idFor = (list, name) => {
    const hit = list.find((o) => o.name === name);
    if (hit) return hit.id;
    if (/^[a-f\d]{24}$/i.test(name)) return name;
    throw new Error(`"${name}" was not found on the server. Reload the page.`);
  };
  const iso = (value) => (value ? new Date(value).toISOString() : "");

  const body = {
    title: form.title,
    location: form.location,
    aboutevent: form.description,
    terms: form.terms,
    language: form.language,
    artists: form.artists,
    venuetobeanounced: form.venueAnnouncement,
    sponsored: form.sponsored,
    is18plus: form.eighteenthEvent,
    layoutdesc: form.layoutDescription,
    startdatetime: iso(form.eventStart),
    enddatetime: iso(form.eventEnd),
    bookingstart: iso(form.bookingStart),
    bookingend: iso(form.bookingEnd),
    genreid: form.genres.map((n) => idFor(options.genres, n)),
    categoryid: form.categories.map((n) => idFor(options.categories, n)),
    organizerid: form.organiser ? idFor(options.organisers, form.organiser) : "",
    clubid: !form.club || form.club === NO_CLUB ? "" : idFor(options.clubs, form.club),
    offlineAssignedUserIds: [],
    onGroundAssignedUserIds: [],
    bookingpercentage: num(form.bookingPercentage),
    tableBookingFixedFee: num(form.fixedTableFee),
    tableBookingEnabled: form.clubTableBooking,
    table_booking_enabled: form.clubTableBooking,
    tickets: tickets.map(ticketToApi),
  };

  // picked files are uploaded first; the event stores the returned URL
  if (eventImage) body.image = await uploadImage(eventImage.file);
  if (layoutImage) body.layoutimage = await uploadImage(layoutImage.file);

  // a new event does not need empty values
  Object.keys(body).forEach((key) => {
    if (body[key] === "") delete body[key];
  });

  return body;
}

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

const TBA_VENUE = "Venue to be announced";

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

/* =====================================================
   PAGE
===================================================== */

function AddEventForm({ options, clubAccess }) {
  const router = useRouter();
  const rootRef = useRef(null);

  useHostFlush(rootRef);

  const [form, setForm] = useState(() => ({ ...BLANK_FORM, club: clubAccess.defaultClub }));
  const [tickets, setTickets] = useState(() => [makeTicket()]);
  const [eventImage, setEventImage] = useState(null);
  const [layoutImage, setLayoutImage] = useState(null);
  const [tried, setTried] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  /* apply the login / sidebar club, also if it loads late */
  useEffect(() => {
    setForm((prev) => ({ ...prev, club: clubAccess.defaultClub }));
  }, [clubAccess.defaultClub]);

  /* ---------- dropdown options ---------- */

  const namesOf = (list) => list.map((o) => o.name);
  const languageOptions = namesOf(options.languages);
  const genreOptions = namesOf(options.genres);
  const categoryOptions = namesOf(options.categories);
  const artistOptions = namesOf(options.artists);
  const organiserOptions = namesOf(options.organisers);

  /* ---------- updaters ---------- */

  const updateField = (name, value) =>
    setForm((prev) => ({ ...prev, [name]: value }));

  const updateFields = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleTicketChange = (id, field, value) =>
    setTickets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );

  /* what is still empty in a ticket card */
  const missingIn = (t) =>
    [
      !t.type && "Ticket Type",
      t.price === "" && "Ticket Price",
      !(num(t.total) > 0) && "Total Tickets",
      !(num(t.passes) > 0) && "Passes Per Ticket",
    ].filter(Boolean);

  const unfinished = tickets.findIndex((t) => missingIn(t).length > 0);

  const addTicket = () => setTickets((prev) => [...prev, makeTicket()]);

  const removeTicket = (id) =>
    setTickets((prev) => prev.filter((t) => t.id !== id));

  const handleImage = (e, setter) => {
    const file = e.target.files?.[0];
    if (file) setter({ file, preview: URL.createObjectURL(file) });
    e.target.value = "";
  };

  /* ---------- validation ---------- */

  const start = new Date(form.eventStart);
  const end = new Date(form.eventEnd);
  const bookingOpen = new Date(form.bookingStart);
  const bookingClose = new Date(form.bookingEnd);

  // comparing with an empty (invalid) date is always false
  const endBad = end <= start;
  const bookingBad = bookingClose > end;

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
    "ae-team": !!form.organiser || !organiserOptions.length,
    "ae-fees": form.bookingPercentage !== "" && form.fixedTableFee !== "",
    "ae-tickets": unfinished < 0,
  };

  const requiredIds = Object.keys(done);
  const blocking = requiredIds.filter((id) => !done[id]);
  const missing = blocking.length;
  const doneCount = requiredIds.length - missing;
  const progress = Math.round((doneCount / requiredIds.length) * 100);

  /* errors are shown only after the first click on "Create Event" */
  const show = (condition) => tried && condition;

  const err = {
    club:
      show(!clubOk) &&
      (clubAccess.options.length
        ? "Select a club."
        : "No club is assigned to your account."),
    title: show(!form.title.trim()) && "Enter an event title.",
    language: show(!form.language.length) && "Choose at least one language.",
    genres: show(!form.genres.length) && "Choose at least one genre.",
    categories: show(!form.categories.length) && "Choose at least one category.",
    artists: show(!form.artists.length) && "Add at least one artist.",
    eventDates:
      (show(!form.eventStart || !form.eventEnd) &&
        "Choose the event start and end dates.") ||
      (endBad && "End time must be after the start."),
    bookingDates:
      (show(!form.bookingStart || !form.bookingEnd) &&
        "Choose when booking opens and closes.") ||
      (bookingBad && "Booking must close before the event ends."),
    location:
      show(!form.venueAnnouncement && !form.location.trim()) &&
      "Enter the location, or mark the venue as to be announced.",
    description: show(!form.description.trim()) && "This field is required.",
    terms: show(!form.terms.trim()) && "This field is required.",
    organiser:
      show(!form.organiser && organiserOptions.length > 0) &&
      "Select an organiser.",
    bookingPercentage:
      show(form.bookingPercentage === "") && "Enter a booking percentage.",
    fixedTableFee: show(form.fixedTableFee === "") && "Enter the fixed fee.",
  };

  /* ---------- derived values ---------- */

  const hours = end > start ? (end - start) / 36e5 : 0;

  const windowDays =
    bookingClose > bookingOpen
      ? Math.round((bookingClose - bookingOpen) / 864e5)
      : 0;

  const capacity = tickets.reduce((sum, t) => sum + num(t.total), 0);

  const potentialRevenue = tickets.reduce(
    (sum, t) => sum + num(t.total) * num(t.price),
    0
  );

  const prices = tickets.filter((t) => t.price !== "").map((t) => num(t.price));
  const fromPrice = prices.length ? money(Math.min(...prices)) : "—";

  const statusText = missing
    ? `${missing} required ${missing === 1 ? "section" : "sections"} left`
    : "Everything required is filled in. Ready to create.";

  /* ---------- save ---------- */

  const flash = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 5000);
  };

  const goBack = () => router.push("/Events");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTried(true);
    if (saving) return;

    if (missing > 0) {
      scrollToId(blocking[0]);
      flash(
        `${missing} ${missing === 1 ? "section needs" : "sections need"} attention`
      );
      return;
    }

    setSaving(true);

    try {
      const body = await toBody(form, tickets, eventImage, layoutImage, options);
      await api("/event/add", { method: "POST", body });
      router.push("/Events");
    } catch (error) {
      flash(error?.message || "Could not save. Please try again.");
      setSaving(false);
    }
  };

  /* ---------- render ---------- */

  return (
    <div
      ref={rootRef}
      className="rz-page add-event-page"
    >
      <div className="rz-app">
        {/* HEADER */}

        <PageTop
          title="Add"
          accent="Event"
          subtitle="Fill in the required sections, then create the event"
        />

        <div className="add-event-header">
          <button type="button" className="event-back-button" onClick={goBack}>
            <ArrowLeft size={15} />
            Back
          </button>

          <div className="event-breadcrumb">
            Events <span>/</span> Events List <span>/</span>{" "}
            Add Event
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

                return (
                  <button key={section.id} type="button" className="ae-step" onClick={() => scrollToId(section.id)}>
                    <span className={`ae-dot${isDone ? " is-done" : ""}`}>
                      {isDone ? <Check size={12} strokeWidth={3} /> : index + 1}
                    </span>
                    <span>{section.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="ae-layout">
            {/* MAIN FORM */}

            <div className="ae-main">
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
                        options={clubAccess.options}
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
                      options={artistOptions}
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
                subtitle="Who runs the event."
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

                  const bad = (condition) =>
                    tried && condition ? " has-error" : "";

                  return (
                    <div className="ae-ticket" key={ticket.id}>
                      <div className="ae-ticket-head">
                        <span className="ae-num ae-num-plain">{index + 1}</span>

                        <h4>{ticket.type || "New ticket"}</h4>

                        <button
                          type="button"
                          className="ae-btn ae-btn-sm ae-btn-danger"
                          onClick={() => removeTicket(ticket.id)}
                          disabled={tickets.length === 1}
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
                            invalid={tried && !ticket.type}
                            options={TICKET_TYPES}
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

                        <Field label="Total Tickets" required>
                          <input
                            type="number"
                            min="0"
                            aria-label="Total number of tickets"
                            className={`ae-input${bad(num(ticket.total) <= 0)}`}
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
                  onClick={goBack}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" className="event-save-button" disabled={saving}>
                  <Plus size={16} />
                  {saving ? "Saving…" : "Create Event"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* loads the dropdown lists, then shows the form */
function AddEventRoute() {
  const [options, setOptions] = useState(null);
  const [warning, setWarning] = useState("");

  useEffect(() => {
    let alive = true;

    loadOptions().then(({ options, failed }) => {
      if (!alive) return;
      setWarning(failed.join(" · "));
      setOptions(options);
    });

    return () => {
      alive = false;
    };
  }, []);

  const clubAccess = useClubAccess((options?.clubs || []).map((c) => c.name));

  if (!clubAccess.ready || !options) {
    return <p className="ae-hint" role="status">Loading…</p>;
  }

  return (
    <>
      {warning && (
        <p className="ae-callout" role="alert">Some lists did not load. {warning}</p>
      )}

      <AddEventForm options={options} clubAccess={clubAccess} />
    </>
  );
}

export default function AddEventPage() {
  if (!useMounted()) return null;

  return <AddEventRoute />;
}
