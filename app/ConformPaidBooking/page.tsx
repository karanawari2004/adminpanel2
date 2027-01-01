"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./ConformPaidBooking.css";

/* =====================================
   TYPES
===================================== */

type Booking = {
  id: string;
  clubId: string;
  ref: string;
  club: string;
  serviceDate: string;
  guests: number;
  table: string;
  guestName: string;
  phone: string;
  amount: number;
  createdAt: string;
};

type ClubOption = {
  v: string;
  d: string;
  ini: string;
};

type Club = { id: string; name: string };

type Message = {
  type: "success" | "error";
  text: string;
};

type IconName = keyof typeof P;

type PopoverOptions = {
  matchAnchor?: boolean;
  align?: "left" | "right";
};

type PopoverStyle = CSSProperties;

const getLocale = () => "en-IN";

const formatNumber = (n: number) =>
  new Intl.NumberFormat(getLocale()).format(n);

const inr = (n: number) =>
  new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

const parseISO = (iso: string): Date => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const fmtDate = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Intl.DateTimeFormat(getLocale(), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(parseISO(iso))
    : "";

const fmtCreated = (iso: string) =>
  Number.isNaN(Date.parse(iso)) ? "—" : new Intl.DateTimeFormat(getLocale(), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date(iso));

const fmtLong = (d: Date) =>
  new Intl.DateTimeFormat(getLocale(), {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(d);

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

const sameDay = (a: Date | null, b: Date | null) =>
  !!a && !!b && toISO(a) === toISO(b);

/* =====================================
   API
===================================== */

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

// Must return the token saved by your login. Change the key if yours is different.
const getToken = () =>
  ["accessToken", "token", "authToken"]
    .map((key) => localStorage.getItem(key) || sessionStorage.getItem(key))
    .find(Boolean) ?? "";

type Json = Record<string, unknown>;

async function api(path: string, options: RequestInit = {}): Promise<unknown> {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing. Add it to .env and restart the app.");
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body) headers.set("Content-Type", "application/json");

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(90000),
  });
  const body = (await res.json().catch(() => null)) as Json | null;

  if (!res.ok || body?.success === false) {
    throw new Error(
      String(
        body?.message ||
          body?.error ||
          (res.status === 401 ? "Not logged in or session expired." : `Request failed (${res.status})`)
      )
    );
  }
  return body;
}

const errorText = (err: unknown) =>
  err instanceof Error && err.name === "TimeoutError"
    ? "The server did not answer in time. Please try again."
    : err instanceof TypeError
      ? "Could not reach the server. Check your internet or the backend CORS settings."
      : err instanceof Error
        ? err.message
        : "Something went wrong.";

const obj = (value: unknown): Json => (value && typeof value === "object" ? (value as Json) : {});

const first = (...values: unknown[]) => {
  const found = values.find((v) => (typeof v === "string" && v) || typeof v === "number");
  return found === undefined ? "" : String(found);
};

/* finds the array in replies like [..], {data: [..]} or {data: {bookings: [..]}} */
const findList = (body: unknown, depth = 0): Json[] => {
  if (Array.isArray(body)) return body as Json[];
  if (!body || typeof body !== "object" || depth > 2) return [];
  for (const key of ["data", "bookings", "clubs", "items", "results", "docs"]) {
    const list = findList((body as Json)[key], depth + 1);
    if (list.length) return list;
  }
  return [];
};

const fetchClubs = async (): Promise<Club[]> =>
  findList(await api("/club/list"))
    .map((c) => ({ id: first(c._id, c.id, c.clubId), name: first(c.name, c.clubName) }))
    .filter((c) => c.id && c.name);

const tableName = (raw: Json) => {
  const tables = (Array.isArray(raw.tables) ? raw.tables : [raw.table])
    .map((t) => (typeof t === "string" ? t : first(obj(t).label, obj(t).code, obj(t).name, obj(t).tableNo)))
    .filter(Boolean)
    .join(", ");
  const area = first(raw.areaName, obj(raw.area).name);
  return [area, tables || first(raw.tableCode, raw.tableLabel, raw.tableNo)].filter(Boolean).join(" · ") || "—";
};

const toBooking = (raw: Json, club: Club): Booking => {
  const guest = obj(raw.guest ?? raw.customer ?? raw.user ?? raw.userId);
  return {
    id: first(raw._id, raw.id, raw.bookingId),
    clubId: club.id,
    club: club.name,
    ref: first(raw.bookingRef, raw.booking_ref, raw.bookingref, raw.ref).toUpperCase(),
    serviceDate: first(raw.serviceDate, raw.service_date).slice(0, 10),
    guests: Number(first(raw.partySize, raw.party_size, raw.pax, raw.guests) || 0),
    table: tableName(raw),
    guestName: first(raw.guestName, raw.customerName, guest.name, guest.fullname, guest.fullName) || "—",
    phone: first(raw.guestPhone, raw.customerPhone, raw.phone, guest.phone, guest.phoneNumber, guest.mobile),
    amount: Number(first(raw.totalAmount, raw.amount, raw.payableAmount, raw.depositAmount) || 0),
    createdAt: first(raw.createdAt, raw.created_at),
  };
};

/* GET expired (HOLD_EXPIRED) bookings of one club, for one service date or any date */
const fetchExpired = async (club: Club, date: string): Promise<Booking[]> => {
  const query = new URLSearchParams({ status: "HOLD_EXPIRED" });
  if (date) {
    query.set("from", date);
    query.set("to", date);
    query.set("dateField", "serviceDate");
  }
  const body = await api(
    `/club/table-booking/manager/club/${encodeURIComponent(club.id)}/bookings?${query}`
  );
  return findList(body)
    .filter((raw) => !raw.status || raw.status === "HOLD_EXPIRED")
    .map((raw) => toBooking(raw, club))
    .filter((b) => b.ref && (!date || !b.serviceDate || b.serviceDate === date));
};

/* the server checks the payment and confirms the booking */
const confirmPayment = (clubId: string, bookingRef: string, bookingId?: string) =>
  api(
    `/club/table-booking/manager/club/${encodeURIComponent(clubId)}/bookings/payment-link/confirm`,
    { method: "POST", body: JSON.stringify({ bookingRef, ...(bookingId ? { bookingId } : {}) }) }
  ) as Promise<Json | null>;

/* =====================================
   CLUB FROM LOGIN AND SIDEBAR
   - club user with 1 club   : that club, field is locked
   - club user with 2+ clubs : only those clubs
   - other users             : all clubs
   The Clubs field follows the sidebar. This only controls
   the screen, the API must check it too.
===================================== */

function useClubFilter() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [picked, setPicked] = useState<string | null>(null); // chosen on this page

  const names: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
  const locked = restricted && names.length === 1;
  const allLabel = restricted ? "All my clubs" : "All clubs";
  const sidebarClub =
    names.find((n) => Boolean(selectedClub) && clubsMatch(n, selectedClub)) ||
    (restricted ? "" : selectedClub || "");

  const club = locked ? names[0] : picked ?? (sidebarClub || allLabel);

  const isOwn = (name: string) => !restricted || names.some((n) => clubsMatch(n, name));

  // does a booking belong to the club shown in the field?
  const inClub = (name: string) =>
    isOwn(name) && (club === allLabel || clubsMatch(name, club));

  // may this user confirm it? (their clubs, and the sidebar club if one is picked)
  const canConfirm = (name: string) =>
    isOwn(name) && (!sidebarClub || clubsMatch(name, sidebarClub));

  const toOption = (name: string): ClubOption => ({
    v: name,
    d: "",
    ini: name.slice(0, 2).toUpperCase(),
  });

  const options: ClubOption[] = locked
    ? [toOption(names[0])]
    : [{ v: allLabel, d: "Every club you can access", ini: "AL" }, ...names.map(toOption)];

  return {
    club,
    sidebarClub,
    locked,
    showClubName: club === allLabel,
    options,
    inClub,
    canConfirm,
    pickClub: setPicked,
  };
}

/* =====================================
   ICONS
===================================== */

const P = {
  store:
    "M4 9l1.2-4.5h13.6L20 9M5 9v11h14V9M9.5 20v-5h5v5M4 9a2.67 2.67 0 005.33 0 2.67 2.67 0 005.34 0A2.67 2.67 0 0020 9",

  cal:
    "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM16 3v4M8 3v4M3 11h18",

  chev: "M6 9l6 6 6-6",
  check: "M5 12l5 5L20 7",
  left: "M15 5l-7 7 7 7",
  right: "M9 6l6 6-6 6",
  arrow: "M5 12h14M13 6l6 6-6 6",
  search: "M4 11a7 7 0 1014 0 7 7 0 10-14 0M21 21l-4.3-4.3",
  shield:
    "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  home: "M4 11l8-7 8 7M6 10v10h12V10",
};

function Icon({
  name,
  size = 18,
  sw = 1.8,
}: {
  name: IconName;
  size?: number;
  sw?: number;
}) {
  return (
    <svg
      className="cp-ico"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={P[name]} />
    </svg>
  );
}

/* =====================================
   DARK MODE
===================================== */

const subscribeSystemDark = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

function useSystemDark() {
  return useSyncExternalStore(
    subscribeSystemDark,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false
  );
}

/* =====================================
   POPOVER
===================================== */

function useAnchoredPopover(
  open: boolean,
  close: () => void,
  anchorRef: RefObject<HTMLElement | null>,
  popRef: RefObject<HTMLElement | null>,
  options: PopoverOptions = {}
) {
  const { matchAnchor = true, align = "left" } = options;

  const [style, setStyle] = useState<PopoverStyle>({
    position: "fixed",
    top: 0,
    left: 0,
  });

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

    const r = anchor.getBoundingClientRect();
    const pop = popRef.current;

    const popW = matchAnchor
      ? r.width
      : pop
        ? pop.offsetWidth
        : 290;

    const popH = pop ? pop.offsetHeight : 0;

    let left = align === "right" ? r.right - popW : r.left;

    left = Math.max(
      8,
      Math.min(left, window.innerWidth - popW - 8)
    );

    let top = r.bottom + 8;

    if (
      popH &&
      top + popH > window.innerHeight - 8 &&
      r.top - popH - 8 > 8
    ) {
      top = r.top - popH - 8;
    }

    setStyle({
      position: "fixed",
      top,
      left,
      right: "auto",
      width: matchAnchor ? r.width : undefined,
      zIndex: 1000,
    });
  }, [anchorRef, popRef, matchAnchor, align]);

  useLayoutEffect(() => {
    if (!open) return;

    place();

    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);

    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;

    const onDown: EventListener = (event) => {
      const target = event.target;

      if (!(target instanceof Node)) return;

      if (
        anchorRef.current?.contains(target) ||
        popRef.current?.contains(target)
      ) {
        return;
      }

      close();
    };

    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);

    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open, close, anchorRef, popRef]);

  return style;
}

function PopoverScope({
  dark,
  children,
}: {
  dark: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`cp-page cp-popover-scope${dark ? " cp-dark" : ""}`}
      style={{ display: "contents" }}
    >
      {children}
    </div>
  );
}

/* =====================================
   CLUB DROPDOWN
===================================== */

function Dropdown({
  label,
  icon,
  value,
  options,
  onChange,
  dark,
  disabled = false,
}: {
  disabled?: boolean;
  label: string;
  icon: IconName;
  value: string;
  options: ClubOption[];
  onChange: (value: string) => void;
  dark: boolean;
}) {
  const [open, setOpen] = useState(false);

  const ref = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => setOpen(false), []);

  const popoverStyle = useAnchoredPopover(
    open,
    close,
    ref,
    popRef
  );

  return (
    <div
      className={`cp-dd${open ? " open" : ""}`}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <span className="cp-dd-label">{label}</span>

      <button
        ref={ref}
        type="button"
        className="cp-dd-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="cp-dd-ico">
          <Icon name={icon} size={16} />
        </span>

        <span className="cp-dd-val">{value}</span>

        <span className="cp-dd-chev">
          <Icon name="chev" size={16} sw={2.2} />
        </span>
      </button>

      {createPortal(
        <PopoverScope dark={dark}>
          <div
            className={`cp-dd-panel${open ? " is-open" : ""}`}
            ref={popRef}
            role="listbox"
            style={open ? popoverStyle : undefined}
          >
            {options.map((o, i) => (
              <div
                key={o.v}
                className={`cp-dd-opt${o.v === value ? " sel" : ""}`}
                role="option"
                aria-selected={o.v === value}
                style={{ "--i": i } as CSSProperties}
                onClick={() => {
                  onChange(o.v);
                  close();
                }}
              >
                <span className="cp-dd-av">{o.ini}</span>

                <span className="cp-dd-txt">
                  <b>{o.v}</b>
                  <span>{o.d}</span>
                </span>

                <span className="cp-dd-tick">
                  <Icon name="check" size={15} sw={2.6} />
                </span>
              </div>
            ))}
          </div>
        </PopoverScope>,
        document.body
      )}
    </div>
  );
}

/* =====================================
   DATE PICKER
===================================== */

function DatePicker({
  initial,
  onPick,
  onClear,
}: {
  initial: Date | null;
  onPick: (date: Date) => void;
  onClear: () => void;
}) {
  const base = initial || new Date();

  const [viewDate, setViewDate] = useState(
    new Date(base.getFullYear(), base.getMonth(), 1)
  );

  const [picked, setPicked] = useState<Date | null>(
    initial ? startOfDay(initial) : null
  );

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const today = startOfDay(new Date());

  const cells = useMemo(() => {
    const offset =
      (new Date(year, month, 1).getDay() + 6) % 7;

    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(year, month, 1 - offset + i);

      return {
        date,
        outside: date.getMonth() !== month,
      };
    });
  }, [year, month]);

  const goToMonth = (delta: number) =>
    setViewDate(new Date(year, month + delta, 1));

  const select = (date: Date) => {
    setPicked(date);
    onPick(date);
  };

  return (
    <div className="cp-dp" role="group" aria-label="Date picker">
      <p className="cp-dp-eyebrow">Select Service Date</p>

      <div className="cp-dp-header">
        <button
          type="button"
          className="cp-dp-nav"
          onClick={() => goToMonth(-1)}
          aria-label="Previous month"
        >
          <Icon name="left" />
        </button>

        <h2 className="cp-dp-title" aria-live="polite">
          {new Intl.DateTimeFormat(getLocale(), {
            month: "long",
            year: "numeric",
          }).format(viewDate)}
        </h2>

        <button
          type="button"
          className="cp-dp-nav"
          onClick={() => goToMonth(1)}
          aria-label="Next month"
        >
          <Icon name="right" />
        </button>
      </div>

      <div className="cp-dp-weekdays" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map(
          (d, i) => (
            <span key={i}>{d}</span>
          )
        )}
      </div>

      <div className="cp-dp-grid" role="grid">
        {cells.map(({ date, outside }) => (
          <button
            key={date.toISOString()}
            type="button"
            role="gridcell"
            className={[
              "cp-dp-day",
              outside && "is-outside",
              sameDay(date, today) && "is-today",
              sameDay(date, picked) && "is-selected",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={() => select(date)}
            aria-selected={sameDay(date, picked)}
            aria-label={fmtLong(date)}
          >
            <span className="cp-dp-num">
              {formatNumber(date.getDate())}
            </span>
          </button>
        ))}
      </div>

      <div className="cp-dp-actions">
        <button type="button" onClick={() => select(today)}>
          Today
        </button>

        <button type="button" onClick={onClear}>
          Clear
        </button>
      </div>

      <p className="cp-dp-footer">
        {picked ? fmtLong(picked) : "No date selected"}
      </p>
    </div>
  );
}

/* =====================================
   DATE FIELD
===================================== */

function DateField({
  label,
  value,
  onChange,
  dark,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  dark: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);

  const ref = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => setOpen(false), []);

  const popoverStyle = useAnchoredPopover(
    open,
    close,
    ref,
    popRef,
    { matchAnchor: false }
  );

  const toggle = () => {
    if (!open) setSession((s) => s + 1);
    setOpen((o) => !o);
  };

  const choose = (next: string) => {
    onChange(next);
    close();
  };

  return (
    <div
      className={`cp-dd${open ? " open" : ""}`}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <span className="cp-dd-label">{label}</span>

      <button
        ref={ref}
        type="button"
        className="cp-dd-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${value ? fmtDate(value) : "not set"}`}
        onClick={toggle}
      >
        <span className="cp-dd-ico">
          <Icon name="cal" size={16} />
        </span>

        <span className={`cp-dd-val${value ? "" : " is-empty"}`}>
          {value ? fmtDate(value) : "Any date"}
        </span>

        <span className="cp-dd-chev">
          <Icon name="chev" size={16} sw={2.2} />
        </span>
      </button>

      {createPortal(
        <PopoverScope dark={dark}>
          <div
            className={`cp-range-pop${open ? " is-open" : ""}`}
            ref={popRef}
            aria-hidden={!open}
            style={open ? popoverStyle : undefined}
          >
            <DatePicker
              key={session}
              initial={value ? parseISO(value) : null}
              onPick={(d) => choose(toISO(d))}
              onClear={() => choose("")}
            />
          </div>
        </PopoverScope>,
        document.body
      )}
    </div>
  );
}

/* =====================================
   MAIN PAGE
===================================== */

function ConfirmPaidBookings() {
  const dark = useSystemDark();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const refInput = useRef<HTMLInputElement | null>(null);

  const [bookingRef, setBookingRef] = useState("");
  const {
    club, sidebarClub, locked, showClubName, options, inClub, canConfirm, pickClub,
  } = useClubFilter();
  const [serviceDate, setServiceDate] = useState(() => toISO(new Date()));

  const [pool, setPool] = useState<Booking[]>([]);

  const [loadedKey, setLoadedKey] = useState(""); // club and date last loaded
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [message, setMessage] = useState<Message | null>(null);

  const filterKey = `${club}|${serviceDate}`;
  const loaded = loadedKey === filterKey;

  const bookings = loaded
    ? pool
    : [];

  /* the sidebar club changed: start fresh with that club */
  const [seenClub, setSeenClub] = useState(sidebarClub);
  if (seenClub !== sidebarClub) {
    setSeenClub(sidebarClub);
    pickClub(null);
    setLoadedKey("");
    setBookingRef("");
    setMessage(null);
  }

  /* Theme */

  useEffect(() => {
    const mode = dark ? "dark" : "light";

    document.documentElement.setAttribute("data-theme", mode);

    document.querySelectorAll("[data-theme]").forEach((node) =>
      node.setAttribute("data-theme", mode)
    );

    try {
      localStorage.setItem("theme", mode);
    } catch {}
  }, [dark]);

  /* Sidebar layout */

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const aside = document.querySelector(".mini-sidebar");

    const hosts: HTMLElement[] = [];
    let shell: HTMLElement | null = null;

    if (aside instanceof HTMLElement) {
      let node: HTMLElement | null = root.parentElement;

      while (
        node &&
        node !== document.body &&
        !node.contains(aside)
      ) {
        node.classList.add("cp-host");
        hosts.push(node);
        node = node.parentElement;
      }

      if (node && node !== document.body) {
        node.classList.add("cp-shell");
        shell = node;
      }
    } else if (root.parentElement) {
      root.parentElement.classList.add("cp-host");
      hosts.push(root.parentElement);
    }

    return () => {
      hosts.forEach((h) => h.classList.remove("cp-host"));
      shell?.classList.remove("cp-shell");
    };
  }, []);

  /* Card spotlight */

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let raf = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;

      const target = e.target;

      if (!(target instanceof Element)) return;

      const card = target.closest(".cp-glass");

      if (!card || !root.contains(card)) return;

      const { clientX, clientY } = e;

      cancelAnimationFrame(raf);

      raf = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();

        (card as HTMLElement).style.setProperty(
          "--mx",
          `${clientX - rect.left}px`
        );

        (card as HTMLElement).style.setProperty(
          "--my",
          `${clientY - rect.top}px`
        );
      });
    };

    root.addEventListener("pointermove", onMove);

    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("pointermove", onMove);
    };
  }, []);

  /* Load bookings from the backend */

  const loadBookings = async () => {
    setMessage(null);
    setLoading(true);

    try {
      const targets = (await fetchClubs()).filter((c) => inClub(c.name));
      if (!targets.length) throw new Error("This club was not found on the server.");

      const lists = await Promise.all(targets.map((c) => fetchExpired(c, serviceDate)));
      setPool(lists.flat());
      setLoadedKey(filterKey);
    } catch (err) {
      setLoadedKey("");
      setMessage({ type: "error", text: errorText(err) });
    } finally {
      setLoading(false);
    }
  };

  /* Confirm booking */

  const confirmBooking = async () => {
    const ref = bookingRef.trim().toUpperCase();
    if (confirming) return;

    if (!ref) {
      setMessage({ type: "error", text: "Enter a booking reference first." });
      return;
    }

    setMessage(null);
    setConfirming(true);

    try {
      const found = bookings.find((b) => b.ref === ref);
      let clubId = found?.clubId ?? "";

      // a typed reference needs one club
      if (!clubId) {
        const matches = (await fetchClubs()).filter((c) => inClub(c.name) && canConfirm(c.name));
        if (matches.length !== 1) throw new Error("Select one club in the Clubs field, then confirm.");
        clubId = matches[0].id;
      } else if (found && !canConfirm(found.club)) {
        throw new Error("You cannot confirm bookings of this club.");
      }

      if (!window.confirm(`Confirm paid booking ${ref}?`)) return;

      const body = await confirmPayment(clubId, ref, found?.id);
      const data = obj(body?.data ?? body);
      const status = first(obj(data.booking).status, data.bookingStatus, data.status).toUpperCase();

      if (["HOLD_EXPIRED", "PENDING", "HOLD", "FAILED", "UNPAID"].includes(status)) {
        throw new Error(first(body?.message) || `Booking ${ref} is not confirmed (status ${status}).`);
      }

      setPool((p) => p.filter((b) => b.ref !== ref));
      setBookingRef("");
      setMessage({
        type: "success",
        text: first(body?.message) || `Booking ${ref} confirmed successfully.`,
      });
    } catch (err) {
      setMessage({ type: "error", text: errorText(err) });
    } finally {
      setConfirming(false);
    }
  };

  /* Select booking */

  const pickBooking = (ref: string) => {
    setBookingRef(ref);
    setMessage(null);
    refInput.current?.focus();
  };

  return (
    <div
      ref={rootRef}
      className={`cp-page${dark ? " cp-dark" : ""}`}
    >
      <div className="cp-app">
        <main className="cp-main">

          {/* Header */}

          <header className="cp-top">
            <div className="cp-top-l">
              <h1>Paid Bookings To Confirm</h1>

              <p>
                Recover table bookings that were paid on Cashfree
                but never confirmed
              </p>
            </div>

            <nav className="cp-crumbs" aria-label="Breadcrumb">
              <span className="cp-crumb-link">
                <Icon name="home" size={15} />
                Venue &amp; Table Booking
              </span>

              <span className="cp-crumb-sep">/</span>

              <span className="cp-crumb-now">
                Paid Bookings To Confirm
              </span>
            </nav>
          </header>

          {/* Alerts */}

          {message && (
            <div
              className={`cp-alert cp-alert-${message.type}`}
              role="status"
            >
              <Icon
                name={
                  message.type === "success"
                    ? "check"
                    : "shield"
                }
                size={17}
                sw={2.2}
              />

              <span>{message.text}</span>

              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setMessage(null)}
              >
                ×
              </button>
            </div>
          )}

          {/* STEP 1 */}

          <section
            className="cp-glass cp-pad"
            style={{ "--d": ".06s" } as CSSProperties}
          >
            <div className="cp-step">
              <span className="cp-step-n">1</span>

              <div>
                <h3>Confirm A Paid Table Booking</h3>

                <p>
                  Use this when a guest paid on Cashfree but
                  the booking is still HOLD_EXPIRED because
                  the app never confirmed it. Cashfree is
                  checked first; nothing changes unless the
                  order is PAID.
                </p>
              </div>
            </div>

            <div className="cp-row">
              <div className="cp-field cp-field-ref">
                <label className="cp-label" htmlFor="cp-ref">
                  Booking Reference
                </label>

                <input
                  id="cp-ref"
                  ref={refInput}
                  className="cp-input"
                  value={bookingRef}
                  placeholder="e.g. YL8IROJ"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) =>
                    setBookingRef(e.target.value.toUpperCase())
                  }
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    !confirming &&
                    confirmBooking()
                  }
                />
              </div>

              <button
                type="button"
                className="cp-cta"
                onClick={confirmBooking}
                disabled={confirming}
              >
                {confirming
                  ? "Checking..."
                  : "Confirm paid booking"}

                {!confirming && (
                  <Icon name="arrow" size={16} sw={2} />
                )}
              </button>
            </div>
          </section>

          {/* STEP 2 */}

          <section
            className="cp-glass cp-pad cp-filters"
            style={{ "--d": ".12s" } as CSSProperties}
          >
            <div className="cp-step">
              <span className="cp-step-n">2</span>

              <div>
                <h3>Pick From Expired Online Bookings</h3>

                <p>
                  Lists online bookings in HOLD_EXPIRED for a
                  club and service date. Picking one only fills
                  the box above; nothing is confirmed until
                  you click the button.
                </p>
              </div>
            </div>

            <div className="cp-filter-grid">
              <Dropdown
                label="Clubs"
                icon="store"
                value={club}
                options={options}
                disabled={locked}
                onChange={(value: string) => {
                  pickClub(value);
                  setLoadedKey("");
                }}
                dark={dark}
              />

              <DateField
                label="Service date"
                value={serviceDate}
                onChange={(value: string) => {
                  setServiceDate(value);
                  setLoadedKey("");
                }}
                dark={dark}
              />

              <div className="cp-field cp-load">
                <button
                  type="button"
                  className="cp-btn-o cp-btn-lg"
                  onClick={loadBookings}
                  disabled={loading}
                >
                  {loading ? "Loading..." : "Load bookings"}
                </button>
              </div>
            </div>

            {/* Initial Empty State */}

            {!loaded && !loading && (
              <div className="cp-empty">
                <span className="cp-empty-ico">
                  <Icon name="search" size={22} sw={1.9} />
                </span>

                <h3>No bookings loaded yet</h3>

                <p>
                  Choose a club and date, then click Load bookings.
                </p>
              </div>
            )}

            {/* No Results */}

            {loaded && bookings.length === 0 && (
              <div className="cp-empty">
                <span className="cp-empty-ico">
                  <Icon name="check" size={22} sw={2.2} />
                </span>

                <h3>Nothing to confirm</h3>

                <p>
                  No HOLD_EXPIRED online bookings for this
                  club and date.
                </p>
              </div>
            )}

            {/* Booking Table */}

            {loaded && bookings.length > 0 && (
              <div className="cp-tbl">
                <table>
                  <thead>
                    <tr>
                      <th>Ref</th>
                      <th>Service date</th>
                      <th>Table</th>
                      <th>Guest</th>
                      <th>Amount</th>
                      <th>Created</th>
                      <th aria-label="Action" />
                    </tr>
                  </thead>

                  <tbody>
                    {bookings.map((b) => {
                      const selected = bookingRef === b.ref;

                      return (
                        <tr
                          key={b.ref}
                          className={
                            selected ? "is-selected" : ""
                          }
                        >
                          <td data-label="Ref">
                            <span className="cp-ref">
                              {b.ref}
                            </span>
                          </td>

                          <td data-label="Service date">
                            <div className="cp-cell2">
                              <span>{b.serviceDate || "—"}</span>

                              <small>
                                {formatNumber(b.guests)}{" "}
                                {b.guests === 1
                                  ? "guest"
                                  : "guests"}
                              </small>
                            </div>
                          </td>

                          <td
                            data-label="Table"
                            className="cp-tbl-table"
                          >
                            {showClubName ? (
                              <div className="cp-cell2">
                                <span>{b.table}</span>
                                <small>{b.club}</small>
                              </div>
                            ) : (
                              b.table
                            )}
                          </td>

                          <td data-label="Guest">
                            <div className="cp-cell2">
                              <span>{b.guestName}</span>
                              <small>{b.phone}</small>
                            </div>
                          </td>

                          <td data-label="Amount">
                            {inr(b.amount)}
                          </td>

                          <td data-label="Created">
                            {fmtCreated(b.createdAt)}
                          </td>

                          <td
                            data-label="Action"
                            className="cp-act"
                          >
                            <button
                              type="button"
                              className={
                                selected
                                  ? "cp-btn-s is-on"
                                  : "cp-btn-s"
                              }
                              onClick={() => pickBooking(b.ref)}
                            >
                              {selected ? "Selected" : "Select"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

/* =====================================
   NEXT.JS PAGE EXPORT
===================================== */

const emptySubscribe = () => () => {};

export default function Page() {
  const { user } = useAuth();
  const ready = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // wait for the logged-in user before reading their clubs
  if (!ready || !user) return null;

  return <ConfirmPaidBookings />;
}
