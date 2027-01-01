// @ts-nocheck
"use client";

import {
  useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useMemo,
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
import { useAuth } from "@/Components/Auth/AuthProvider";
import "./Events.css";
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

const buildGrid = (view) => {
  const y = view.getFullYear();
  const m = view.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;

  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(y, m, 1 - offset + i);
    return { date, outside: date.getMonth() !== m };
  });
};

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

const rawStartOf = (item) =>
  item.eventStart || item.startDate || item.start_date || item.eventDate || item.date;

const rawEndOf = (item) => item.eventEnd || item.endDate || item.end_date;

const daysOf = (item) => {
  const start = parseLoose(rawStartOf(item));
  if (!start) return null;

  const from = startOfDay(start);
  const end = parseLoose(rawEndOf(item));
  if (!end) return { from, to: from };

  const early = hasClock(rawEndOf(item)) && end.getHours() < 8;
  const to = early ? addDays(end, -1) : startOfDay(end);

  return { from, to: to < from ? from : to };
};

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

  for (const el of roots) {
    const c = parseColor(getComputedStyle(el).backgroundColor);

    if (c && c.a > 0.6) return luminanceOf(c) < 0.45;
  }

  const text = parseColor(getComputedStyle(document.body).color);

  if (text) return luminanceOf(text) > 0.55;

  return Boolean(
    window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
  );
};

function useDarkMode(theme, rootRef) {
  const [dark, setDark] = useState(false);

  useLayoutEffect(() => {
    if (theme === "light" || theme === "dark") return undefined;

    const update = () => setDark(detectDark(rootRef.current));

    update();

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
   POPOVER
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

const POP_GAP = 8;
const POP_EDGE = 8;
const LIST_MAX = 300;

const makeRoomBelow = (anchor, pop, width) => {
  pop.style.width = `${width}px`;

  const r = anchor.getBoundingClientRect();
  let need = Math.min(
    Math.ceil(pop.offsetHeight + POP_GAP + POP_EDGE - (window.innerHeight - r.bottom)) + 4,
    r.top - POP_EDGE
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
    const isList = !width;

    const w = Math.min(width || Math.max(r.width, minWidth), vw - POP_EDGE * 2);

    pop.style.width = `${w}px`;
    const natural = pop.scrollHeight + pop.offsetHeight - pop.clientHeight;

    let h = Math.min(natural, isList ? LIST_MAX : natural, vh - POP_EDGE * 2);

    const below = vh - r.bottom - POP_GAP - POP_EDGE;
    const above = r.top - POP_GAP - POP_EDGE;

    let top;
    let side = null;

    if (h <= below) {
      top = r.bottom + POP_GAP;
    } else if (h <= above) {
      top = r.top - POP_GAP - h;
    } else if (isList) {
      const down = below >= above;
      h = Math.max(down ? below : above, Math.min(h, 160));
      top = down ? r.bottom + POP_GAP : r.top - POP_GAP - h;
    } else {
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
          <button type="button" aria-label="Italic" onClick={() => format("italic")}>
            <Italic size={15} />
          </button>
          <button type="button" aria-label="Underline" onClick={() => format("underline")}>
            <Underline size={15} />
          </button>
          <button type="button" aria-label="Bulleted list" onClick={() => format("list")}>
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

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("Could not reach the server. Please try again.");
  }

  const json = await res.json().catch(() => null);

  if (!res.ok || json?.success === false) {
    throw new Error(json?.message || json?.error || `Request failed (${res.status})`);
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

const nameOf = (x) =>
  typeof x === "object" && x
    ? String(
        x.name || x.title || x.category || x.categoryname || x.artistname ||
        x.clubname || ""
      ).trim()
    : String(x ?? "").trim();

/* name from a populated object, an id (looked up in `list`) or a plain name */
const labelFrom = (list, value) => {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value === "object") return nameOf(value) || nameOf(list.find((o) => idOf(o) === idOf(value)));

  const found = list.find((o) => idOf(o) === String(value));
  if (found) return nameOf(found);

  // never show a raw database id on screen
  return /^[a-f\d]{24}$/i.test(String(value)) ? "" : String(value);
};

const labelsFrom = (list, value) =>
  [].concat(value ?? []).map((v) => labelFrom(list, v)).filter(Boolean);

/* Ongoing / Upcoming / Completed come from the dates,
   Cancelled and Draft come from the server */
const statusFrom = (raw) => {
  const saved = String(raw.status || "").toLowerCase();

  if (raw.iscancelled || raw.isCancelled || saved.startsWith("cancel")) return "Cancelled";
  if (raw.isdraft || raw.isDraft || saved === "draft") return "Draft";

  const start = new Date(raw.startdatetime || "");
  const last = new Date(raw.enddatetime || "");
  const end = last < start ? start : last;
  const now = new Date();

  if (!Number.isNaN(end.getTime()) && end < now) return "Completed";
  if (!Number.isNaN(start.getTime()) && start <= now) return "Ongoing";

  return "Upcoming";
};

const eventFromApi = (raw, lists) => {
  const artists = labelsFrom(lists.artists, raw.artists);

  const ticketDetails = (Array.isArray(raw.tickets) ? raw.tickets : [])
    .filter((t) => t && typeof t === "object")
    .map((t) => ({
      type: t.tickettype ?? t.type ?? t.name ?? "",
      price: t.ticketprice ?? t.price ?? "",
      total: t.noofticket ?? t.total ?? t.quantity ?? t.totaltickets ?? 0,
      sold: t.sold ?? t.soldtickets ?? t.ticketsold ?? 0,
    }));

  const categories = labelsFrom(lists.categories, raw.categoryid ?? raw.category);
  const location = raw.venuetobeanounced ? "Venue To Be Announced" : raw.location || "";

  return {
    raw,
    id: idOf(raw),
    number: raw.eventnumber ?? raw.number ?? idOf(raw).slice(-6).toUpperCase(),
    name: raw.title || raw.name || "Untitled event",
    status: statusFrom(raw),
    club: labelFrom(lists.clubs, raw.clubid ?? raw.clubId ?? raw.club),
    venue: location,
    eventStart: raw.startdatetime || "",
    eventEnd: raw.enddatetime || "",
    image: raw.image || "",
    artist: artists.join(", "),
    categories,
    type: categories[0] || "",
    sold: num(raw.sold ?? raw.ticketsold) || ticketDetails.reduce((sum, t) => sum + num(t.sold), 0),
    ticketDetails,
  };
};

/* events + the names needed to show them */
async function loadEvents() {
  const [events, ...rest] = await Promise.allSettled([
    api("/event/all-events"),
    api("/club/list"),
    api("/category/list"),
    api("/artist/getAllArtist"),
  ]);

  if (events.status === "rejected") throw events.reason;

  const [clubs, categories, artists] = rest.map((r) =>
    r.status === "fulfilled" ? rowsOf(r.value) : []
  );
  const lists = { clubs, categories, artists };

  return {
    events: rowsOf(events.value)
      .filter((e) => e && !e.isdeleted && !e.isDeleted)
      .map((e) => eventFromApi(e, lists)),
    categories: categories.map(nameOf).filter(Boolean),
  };
}

/* body for POST /event/add, copied from a saved event (nothing sold) */
const copyBody = (raw) => {
  const body = {};

  [
    "image", "startdatetime", "enddatetime", "bookingstart", "bookingend",
    "language", "location", "latlong", "aboutevent", "terms", "is18plus",
    "venuetobeanounced", "sponsored", "layoutimage", "layoutdesc",
    "bookingpercentage", "tableBookingFixedFee", "tableBookingEnabled",
    "table_booking_enabled", "tableBookingLayoutId", "tableBookingViewkey",
    "tableBookingSlotKey", "tableBookingAreaPricing", "tableBookingPriceHike",
    "tableBookingAutoPriceHike",
  ].forEach((key) => {
    if (raw[key] !== undefined && raw[key] !== null && raw[key] !== "") body[key] = raw[key];
  });

  body.title = `${raw.title || raw.name} (copy)`;

  const ids = (value) => [].concat(value ?? []).map(idOf).filter(Boolean);

  body.genreid = ids(raw.genreid);
  body.categoryid = ids(raw.categoryid);
  body.offlineAssignedUserIds = ids(raw.offlineAssignedUserIds);
  body.onGroundAssignedUserIds = ids(raw.onGroundAssignedUserIds);

  const organizer = idOf(raw.organizerid);
  if (organizer) body.organizerid = organizer;

  const club = idOf(raw.clubid ?? raw.clubId);
  if (club) body.clubid = club;

  body.artists = [].concat(raw.artists ?? []).map((a) =>
    typeof a === "object" && a ? nameOf(a) : a
  );

  body.tickets = [].concat(raw.tickets ?? []).map((ticket) => {
    const copy = { ...ticket };
    ["_id", "id", "sold", "soldtickets", "ticketsold"].forEach((key) => delete copy[key]);
    return copy;
  });

  return body;
};

/* =====================================================
   EVENTS PAGE
===================================================== */

const whenOf = (item) => {
  const rawStart = rawStartOf(item);
  const start = parseLoose(rawStart);

  if (!start) return { fallback: rawStart ? String(rawStart) : "Date not set" };

  const found = parseLoose(rawEndOf(item));
  const end = found && found >= start ? found : null;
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

const typesOf = (item) =>
  Array.from(new Set([item.type, ...[].concat(item.categories || [])].filter(Boolean)));

const searchText = (item) =>
  [item.name, item.artist, item.club, item.venue, item.number, ...typesOf(item)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

/* Club picked in the sidebar ("" = all clubs). Same rule as Sidebar.tsx:
   a restricted user only gets one of their own clubs. */
function useSidebarClub() {
  const { user, selectedClub, accessibleClubs, isClubRestricted } = useAuth();

  if (!isClubRestricted) return selectedClub || "";

  const allowed = accessibleClubs.find((c) => c.name === selectedClub);
  return allowed?.name || accessibleClubs[0]?.name || user?.club || "__no-club__";
}

const sameClub = (a, b) =>
  String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

function LiveEvents({ events, onOpen }) {
  const [opened, setOpened] = useState(null);

  const groups = {};
  events
    .filter((e) => statusKey(e.status) === "ongoing")
    .forEach((e) => {
      const name = e.club || "Platform-wide";
      (groups[name] = groups[name] || []).push(e);
    });

  const clubs = Object.keys(groups).sort(
    (a, b) => groups[b].length - groups[a].length || a.localeCompare(b)
  );
  const total = clubs.reduce((sum, name) => sum + groups[name].length, 0);

  // first club is open by default, also after the sidebar club changes
  const openName =
    opened === null || (opened && !groups[opened]) ? clubs[0] : opened;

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
      </div>

      {total > 0 && (
        <div className="ev-live-list">
          {clubs.map((name) => {
            const isOpen = openName === name;

            return (
              <div className="ev-live-group" key={name}>
                <button
                  type="button"
                  className="ev-live-club"
                  aria-expanded={isOpen}
                  onClick={() => setOpened(isOpen ? "" : name)}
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

function Highlights({ events, onOpen }) {
  const statusIs = (e, s) => String(e.status || "").toLowerCase() === s;

  const upcoming = events
    .filter((e) => statusIs(e, "upcoming") && startOf(e) && daysUntil(startOf(e)) >= 0)
    .sort((a, b) => startOf(a) - startOf(b));

  /* slider: events of the next 7 days, or the soonest one if there are none */
  const thisWeek = upcoming.filter((e) => daysUntil(startOf(e)) <= 7);
  const slides = thisWeek.length ? thisWeek : upcoming.slice(0, 1);

  const [picked, setPicked] = useState(null);
  const position = Math.max(0, slides.findIndex((e) => keyOf(e) === picked));
  const main = slides[position];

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
            {main.club && <span className="ev-spot-chip">{main.club}</span>}

            {slides.length > 1 && (
              <div className="ev-spot-nav" role="group" aria-label="Upcoming events">
                <button
                  type="button"
                  className="ux-cal-arrow"
                  aria-label="Previous upcoming event"
                  disabled={position === 0}
                  onClick={() => setPicked(keyOf(slides[position - 1]))}
                >
                  <ChevronLeft size={16} />
                </button>

                <span aria-live="polite">
                  {formatNumber(position + 1)} of {formatNumber(slides.length)}
                </span>

                <button
                  type="button"
                  className="ux-cal-arrow"
                  aria-label="Next upcoming event"
                  disabled={position === slides.length - 1}
                  onClick={() => setPicked(keyOf(slides[position + 1]))}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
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

function EventCalendar({ events, month, onMonth, onOpen }) {
  const cells = buildGrid(month);
  const weeks = cells.slice(35).every((c) => c.outside) ? cells.slice(0, 35) : cells;
  const today = startOfDay(new Date());

  const move = (n) => {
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
                    {list.map(({ event }) => (
                      <button
                        key={keyOf(event)}
                        type="button"
                        className={`ev-evt k-${kindOf(event)}`}
                        title={`${event.name} (${event.status || "No status"})`}
                        onClick={() => onOpen(event)}
                      >
                        <span>{event.name}</span>
                      </button>
                    ))}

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
  const [allEvents, setAllEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState("");
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const data = await loadEvents();
      setAllEvents(data.events);
      setCategories(data.categories);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);
  const club = useSidebarClub();
  // everything on this page follows the club picked in the sidebar
  const eventList = useMemo(
    () => (club ? allEvents.filter((e) => sameClub(e.club, club)) : allEvents),
    [allEvents, club]
  );
  const openEvent = (key) => router.push(detailsUrl(key));

  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateRange, setDateRange] = useState({ start: null, end: null });

  const [view, setView] = useState(() => {
    try {
      const saved = localStorage.getItem("ev-view");
      return ["list", "calendar"].includes(saved) ? saved : "cards";
    } catch {
      return "cards";
    }
  });

  const [month, setMonth] = useState(() => monthOf(new Date()));

  useEffect(() => {
    try {
      localStorage.setItem("ev-view", view);
    } catch {
      /* storage is blocked */
    }
  }, [view]);

  useEffect(() => {
    if (!toast) return undefined;

    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  useHostFlush(rootRef);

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
    const all = new Set([...categories, ...eventList.flatMap(typesOf)]);

    return [
      { value: "", title: "All event types" },
      ...Array.from(all).map((type) => ({ value: type, title: type })),
    ];
  }, [eventList, categories]);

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

  useEffect(() => {
    if (dateRange.start) setMonth(monthOf(dateRange.start));
  }, [dateRange.start]);

  /* one delete / copy at a time, then reload from the server */
  const change = async (work, message) => {
    if (busy.current) return false;
    busy.current = true;

    try {
      await work();
      await refresh();
      setToast(message);
      return true;
    } catch (error) {
      setToast(error.message);
      return false;
    } finally {
      busy.current = false;
    }
  };

  const deleteByKey = (key) => {
    const item = allEvents.find((e) => keyOf(e) === key);
    if (!item || !window.confirm(`Delete "${item.name}"? This cannot be undone here.`)) return;

    change(
      () => api(`/event/deleteEvent/${encodeURIComponent(key)}`, { method: "PUT", body: {} }),
      `${item.name} deleted`
    );
  };

  const duplicateEvent = async (item) => {
    if (!window.confirm(`Create a copy of "${item.name}"?`)) return;

    const done = await change(
      () => api("/event/add", { method: "POST", body: copyBody(item.raw) }),
      `Copy of ${item.name} created`
    );

    if (done) switchTab("current");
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
          {(loading || loadError) && (
            <div className="ev-table-card ev-cards-empty" role="status">
              {loading ? "Loading events…" : loadError}
            </div>
          )}

          <LiveEvents events={eventList} onOpen={(e) => openEvent(keyOf(e))} />

          <Highlights events={eventList} onOpen={(e) => openEvent(keyOf(e))} />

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

              <button
                className="admin-secondary-button"
                type="button"
                onClick={() => router.push("/Clubs")}
              >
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

        {toast && (
          <div className="ev-toast" role="status">
            <span>{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function EventsPage() {
  return useMounted() ? <EventsList /> : null;
}