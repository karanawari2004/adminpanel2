"use client";

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  ChangeEvent,
  CSSProperties,
  Dispatch,
  FormEvent,
  InputHTMLAttributes,
  MouseEvent as ReactMouseEvent,
  MutableRefObject,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  SetStateAction,
  TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./VenueandTableBooking.css";

/* =====================================================
   LOCAL HELPERS (locale & popover positioning)
   ===================================================== */
const getLocale = () => "en-IN";
const formatNumber = (n: number) => new Intl.NumberFormat(getLocale()).format(n);
const useLocaleChange = () => {};

function useAnchoredPopover(
  open: boolean,
  close: () => void,
  anchorRef: { current: HTMLElement | null },
  popRef: { current: HTMLElement | null },
  options: { matchAnchor?: boolean; align?: "left" | "right" } = {}
) {
  const { matchAnchor = true, align = "left" } = options;
  const [style, setStyle] = useState<CSSProperties>({ position: "fixed", top: 0, left: 0 });

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const pop = popRef.current;
    const popW = matchAnchor ? r.width : pop ? pop.offsetWidth : 290;
    const popH = pop ? pop.offsetHeight : 0;
    let left = align === "right" ? r.right - popW : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - popW - 8));
    let top = r.bottom + 8;
    if (popH && top + popH > window.innerHeight - 8 && r.top - popH - 8 > 8) {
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
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (anchorRef.current?.contains(target) || popRef.current?.contains(target)) return;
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

/* =====================================================
   TYPES
   ===================================================== */
type Num = number | "";
type Point = { x: number; y: number };
type Json = Record<string, unknown>;
type Slot = { uid: string; key: string; label: string; start: string; end: string; raw?: Json };
type SlotField = "key" | "label" | "start" | "end";

type Table = {
  raw?: Json; // object from the API, so unknown fields are not lost
  id: string;
  label: string;
  code: string;
  availability: string;
  onlineSoldOut: boolean;
  offlineSoldOut: boolean;
  price: number | string;
  priceType: string;
  currency: string;
  priceLabel: string;
  slots: Num;
  minGuests: Num;
  maxGuests: Num;
  genderCategory: string;
  description: string;
  mealSummary: string;
  x?: number;
  y?: number;
};

type Area = {
  raw?: Json;
  id: string;
  label: string;
  code: string;
  availability: string;
  onlineSoldOut: boolean;
  offlineSoldOut: boolean;
  price: number | string;
  priceType: string;
  currency: string;
  priceLabel: string;
  poolSlots: Num;
  minGuests: Num;
  maxGuests: Num;
  genderCategory: string;
  panoramaUrl: string;
  description: string;
  mealSummary: string;
  x?: number;
  y?: number;
  points?: Point[];
  tables?: Table[];
};

type FormState = {
  viewKey: string;
  title: string;
  timezone: string;
  sort: number | string;
  imageUrl?: string;
  slots: Slot[];
  areas: Area[];
};

type Layout = FormState & { id: string };
type Draft = FormState & { id: string; savedAt: number };
type Club = { id: string; name: string; slug: string; ini: string };
type Option = { v: string; l: string };
type DropdownOption = { v: string; d: string; ini: string; label?: string };
type DateRange = { from: string; to: string };
type View = "clubs" | "layouts" | "form";
type Tab = "layouts" | "drafts" | "bookings";
type Mode = "select" | "pin" | "table" | "outline";
type Camera = { zoom: number; fx: number; fy: number; px: number | null; py: number | null };
type MapApi = { toggleFull: () => void; focusArea: () => void; focusTable: (t: Table) => void; showArea: (a: Area) => void };

type Booking = {
  id: string;
  ref: string;
  status: string;
  date: string;
  slot: string;
  zone: string;
  party: number;
  amount: string;
  category: string;
  guest: { name: string; phone: string; email: string };
  created: string;
  paid: string;
  due: string;
};

// CSS variables (--c, --d ...) are not part of CSSProperties, so cast them
const css = (style: Record<string, string | number | undefined>) => style as CSSProperties;

/* =====================================================
   API
   ===================================================== */
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/* CHECK: use the same place where your login page saves the token */
const getToken = () => localStorage.getItem("accessToken") || "";

async function api(path: string, method = "GET", body?: Json | FormData): Promise<unknown> {
  const isFile = body instanceof FormData;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      ...(body && !isFile ? { "Content-Type": "application/json" } : {}),
    },
    body: isFile ? body : body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) throw new Error("Session expired. Please log in again.");
    throw new Error(json?.message || `Request failed (${res.status})`);
  }
  return json;
}

const manager = (clubId: string) => `/club/table-booking/manager/club/${encodeURIComponent(clubId)}`;

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const LIST_KEYS = ["data", "result", "items", "rows", "clubs", "layouts", "bookings", "docs"];

function findList(body: unknown, depth = 0): Json[] | null {
  if (Array.isArray(body)) return body.filter(isObject);
  if (!isObject(body) || depth > 2) return null;
  for (const key of LIST_KEYS) {
    const list = findList(body[key], depth + 1);
    if (list) return list;
  }
  return null;
}

const requireList = (body: unknown) => {
  const list = findList(body);
  if (!list) throw new Error("Unexpected API response. Check it in the Network tab.");
  return list;
};

/* first non-empty text from paths like "data.url" */
function pick(item: unknown, ...paths: string[]): string {
  for (const path of paths) {
    const value = path.split(".").reduce<unknown>((v, k) => (isObject(v) ? v[k] : undefined), item);
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

/* ---------- layout field names ----------
   CHECK: the Postman file does not show what is inside "areas" and
   "slots". The first name is the one sent to the API; the others are
   also accepted while reading. Fix them after you see a real layout.
------------------------------------------ */
const FIELDS: Record<string, string[]> = {
  label: ["label", "name", "title"],
  code: ["code"],
  availability: ["availability", "status"],
  onlineSoldOut: ["onlineSoldOut", "onlinesoldout"],
  offlineSoldOut: ["offlineSoldOut", "offlinesoldout"],
  price: ["price", "priceFromPerPerson"],
  priceType: ["priceType", "pricetype"],
  currency: ["currency"],
  priceLabel: ["priceLabel", "pricelabel"],
  poolSlots: ["poolSlots", "slots"],
  slots: ["slots"],
  minGuests: ["minGuests", "minPartySize", "minpartysize"],
  maxGuests: ["maxGuests", "maxPartySize", "maxpartysize"],
  genderCategory: ["genderCategory", "gendercategory"],
  panoramaUrl: ["panoramaUrl", "panoramaurl"],
  description: ["description"],
  mealSummary: ["mealSummary", "mealsummary"],
  x: ["x"],
  y: ["y"],
  points: ["points", "polygon", "outline"],
  key: ["key", "slotKey"],
  start: ["start", "startTime"],
  end: ["end", "endTime"],
};

const NUMBER_FIELDS = ["price", "poolSlots", "slots", "minGuests", "maxGuests"];
const AREA_KEYS = [
  "label", "code", "availability", "onlineSoldOut", "offlineSoldOut", "price", "priceType", "currency",
  "priceLabel", "poolSlots", "minGuests", "maxGuests", "genderCategory", "panoramaUrl", "description",
  "mealSummary", "x", "y", "points",
];
const TABLE_KEYS = [
  "label", "code", "availability", "onlineSoldOut", "offlineSoldOut", "price", "priceType", "currency",
  "priceLabel", "slots", "minGuests", "maxGuests", "genderCategory", "description", "mealSummary", "x", "y",
];
const SLOT_KEYS = ["key", "label", "start", "end"];

function readFields(raw: Json, keys: string[]): Json {
  const result: Json = {};
  keys.forEach((k) => {
    const name = FIELDS[k].find((n) => raw[n] !== undefined && raw[n] !== null);
    if (name) result[k] = raw[name];
  });
  return result;
}

function writeFields(item: object & { raw?: Json }, keys: string[]): Json {
  const source = item as unknown as Json;
  const result: Json = { ...(item.raw || {}) };
  delete result.createdAt;
  delete result.updatedAt;
  delete result.__v;

  keys.forEach((k) => {
    /* keep the name the API already used for this field */
    const name = FIELDS[k].find((n) => item.raw && n in item.raw) || FIELDS[k][0];
    const value = source[k];
    if (value === "" || value === undefined) delete result[name];
    else result[name] = NUMBER_FIELDS.includes(k) ? Number(value) : value;
  });
  return result;
}

const isDbId = (id: string) => /^[a-f\d]{24}$/i.test(id);
const idOf = (raw: Json, fallback: string) => pick(raw, "_id", "id") || fallback;
const objects = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);

function toLayout(raw: Json): Layout {
  const image = pick(raw, "sceneimageurl", "sceneImageUrl", "imageUrl");
  return {
    id: idOf(raw, ""),
    viewKey: pick(raw, "viewkey", "viewKey"),
    title: pick(raw, "title"),
    timezone: pick(raw, "timezone") || TIMEZONE,
    sort: Number(pick(raw, "sortorder", "sortOrder")) || 0,
    imageUrl: image || undefined,
    slots: objects(raw.slots).map((s, i) => {
      const slot = { ...newSlot(`slot_${i}`), ...readFields(s, SLOT_KEYS), raw: s } as Slot;
      return { ...slot, uid: `${slot.key}_${i}` };
    }),
    areas: objects(raw.areas).map((a, i) => ({
      ...baseArea(idOf(a, `area_${i}`), ""),
      ...readFields(a, AREA_KEYS),
      raw: a,
      tables: objects(a.tables).map((t, j) => ({
        ...newTable(idOf(t, `table_${i}_${j}`), ""),
        ...readFields(t, TABLE_KEYS),
        raw: t,
      })),
    })) as Area[],
  };
}

/* body for POST and PUT */
function toPayload(form: FormState, isNew: boolean): Json {
  const withId = (data: Json, id: string) => {
    if (isNew) {
      delete data._id;
      delete data.id;
    } else if (isDbId(id)) data._id = id;
    return data;
  };

  return {
    viewkey: form.viewKey.trim(),
    title: form.title.trim(),
    sceneimageurl: form.imageUrl ?? MAP_URL,
    sortorder: Number(form.sort) || 0,
    timezone: form.timezone,
    slots: form.slots.map((slot) => withId(writeFields(slot, SLOT_KEYS), pick(slot.raw, "_id"))),
    areas: form.areas.map((area) => ({
      ...withId(writeFields(area, AREA_KEYS), area.id),
      tables: (area.tables || []).map((t) => withId(writeFields(t, TABLE_KEYS), t.id)),
    })),
  };
}

const formatDateTime = (value: string) => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleString(getLocale(), { dateStyle: "medium", timeStyle: "short" })
    : value;
};

/* CHECK: booking field names are guesses too */
function toBooking(raw: Json, index: number): Booking {
  const amount = pick(raw, "totalAmount", "totalamount", "amount");
  const paid = pick(raw, "paidAmount", "paidamount");
  const due = pick(raw, "balanceDue", "balanceAmount", "dueAmount");

  return {
    id: idOf(raw, String(index)),
    ref: pick(raw, "bookingRef", "bookingref", "booking_ref", "_id"),
    status: pick(raw, "status", "bookingStatus") || "—",
    date: pick(raw, "serviceDate", "servicedate", "service_date").slice(0, 10),
    slot: pick(raw, "slotKey", "slot_key") || "—",
    zone: [
      pick(raw, "areaLabel", "area.label", "areaid.label"),
      pick(raw, "tableLabel", "table.label", "tableid.label"),
    ].filter(Boolean).join(" · "),
    party: Number(pick(raw, "partySize", "party_size")) || 0,
    amount: amount ? `${amount} ${pick(raw, "currency") || "INR"}` : "—",
    category: pick(raw, "categoryLabel", "category", "areaLabel", "area.label") || "—",
    guest: {
      name: pick(raw, "buyername", "buyerName", "buyer.name", "user.name", "userid.name") || "—",
      phone: pick(raw, "buyerphone", "buyerPhone", "buyer.phone", "userid.phone"),
      email: pick(raw, "buyeremail", "buyerEmail", "buyer.email", "userid.email"),
    },
    created: formatDateTime(pick(raw, "createdAt")),
    paid: paid ? `Paid ₹${paid}` : "",
    due: due ? `Still Due At Venue ₹${due}` : "",
  };
}

/* drafts have no API, so they stay in this browser */
const draftKey = (clubId: string) => `vt-drafts-${clubId}`;

const readDrafts = (clubId: string): Draft[] => {
  try {
    const list = JSON.parse(localStorage.getItem(draftKey(clubId)) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/* =====================================================
   ICONS
   ===================================================== */
const P = {
  store: (
    <>
      <path d="M4 9l1.2-4.5h13.6L20 9" />
      <path d="M5 9v11h14V9" />
      <path d="M9.5 20v-5h5v5" />
      <path d="M4 9a2.67 2.67 0 005.33 0 2.67 2.67 0 005.34 0A2.67 2.67 0 0020 9" />
    </>
  ),
  chev: <path d="M6 9l6 6 6-6" />,
  check: <path d="M5 12l5 5L20 7" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  left: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 10-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </>
  ),
  share: (
    <>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="M8.2 10.9l7.6-4.3M8.2 13.1l7.6 4.3" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6L6 18" />,
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="16" rx="3" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  file: (
    <>
      <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
      <path d="M14 3v5h5" />
    </>
  ),
  right: <path d="M9 5l7 7-7 7" />,
};

type IconName = keyof typeof P;

function Icon({ name, size = 18, sw = 1.8 }: { name: IconName; size?: number; sw?: number }) {
  return (
    <svg className="vt-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

const TOOL_ICONS = {
  select: "M5 3l14 8-6 2-3 6z",
  pin: "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 7v6M9 10h6",
  table: "M4 8h16M6 8l-1 11M18 8l1 11M12 8v11",
  outline: "M5 7l9-3 5 9-6 7-8-4z",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
};

const ToolIcon = ({ name }: { name: keyof typeof TOOL_ICONS }) => (
  <svg className="vt-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={TOOL_ICONS[name]} />
  </svg>
);

/* =====================================================
   CONSTANTS + HELPERS
   ===================================================== */
const TIMEZONE = "Asia/Kolkata";

// MAP IMAGE: change this link to change the default map
const MAP_URL =
  "https://res.cloudinary.com/dpki3q2cc/image/upload/v1794935452/ms2ejlwkb2lftmctssiw.jpg";

const VIP_STATUS: Option = { v: "vip", l: "VIP" };
const VIP_COLOR = "#a855f7";

const AVAILABILITY: Option[] = [
  { v: "available", l: "Available" },
  { v: "sold", l: "Sold Out" },
  { v: "unavailable", l: "Unavailable" },
  VIP_STATUS,
];

const statusColor = (s: string) =>
  s === VIP_STATUS.v ? VIP_COLOR
    : s === "sold" ? "var(--vt-neg)"
    : s === "unavailable" ? "var(--vt-h3)"
    : "var(--vt-pos)";

// Change the values here if your backend expects different ones.
const GENDER_OPTIONS: [string, string][] = [
  ["", "Any"],
  ["male", "Male Only"],
  ["female", "Female Only"],
  ["couple", "Couples Only"],
  ["mixed", "Mixed"],
];

const SOLD_OUT_TOGGLES: ["onlineSoldOut" | "offlineSoldOut", string, string][] = [
  ["onlineSoldOut", "Online Sold Out", "Guests cannot book this table online. Staff POS can still sell it."],
  ["offlineSoldOut", "Offline Sold Out", "Staff POS cannot sell this table. Guests can still book it online."],
];

const HINTS: Record<string, string> = {
  select: "Click a pin or an area card. Ctrl + scroll to zoom.",
  place: "Click on the map to place the pin for the selected area.",
  pin: "Click on the map where the new area should go. A box opens to set its name and price.",
  table: "Click on the map to add a table. It inherits the price of the area unless you set its own.",
  outline: "Click to add corners. Drag a corner to move it, double-click to remove it.",
  placeTable: "Click on the map to place the selected table.",
};

const TOOLS: [Mode, string][] = [
  ["select", "Select"],
  ["pin", "Pin area"],
  ["table", "Add table"],
  ["outline", "Draw outline"],
];

// Date.now() / Math.random() must not run while Next.js prerenders the page,
// so anything created during the first render gets a fixed id instead.
const randomSlotId = () => `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

// uid never changes (used by React); key is editable by the user
const newSlot = (uid: string = randomSlotId()): Slot => ({
  uid, key: uid, label: "", start: "20:00", end: "23:00",
});

// Empty price / currency / party size / gender on a table = inherit from the area
const newTable = (id: string, label: string, extra: Partial<Table> = {}): Table => ({
  id, label, code: "", availability: "available", onlineSoldOut: false, offlineSoldOut: false,
  price: "", priceType: "", currency: "", priceLabel: "", slots: 1, minGuests: "", maxGuests: "",
  genderCategory: "", description: "", mealSummary: "", ...extra,
});

const AREA_DEFAULTS = {
  priceType: "person",
  currency: "INR",
  priceLabel: "",
  poolSlots: 1 as Num,
  genderCategory: "",
  panoramaUrl: "",
  description: "",
  mealSummary: "",
};

const baseArea = (id: string, label: string): Area => ({
  ...AREA_DEFAULTS,
  id,
  label,
  code: "",
  availability: "available",
  onlineSoldOut: false,
  offlineSoldOut: false,
  price: "",
  minGuests: 1,
  maxGuests: 10,
});

const newArea = (n: number, id: string = `area_${Date.now()}_${n}`): Area => ({
  ...baseArea(id, `Area ${n}`),
  tables: [],
});

// Copy an area for the form so editing never touches the saved layout
const cloneArea = (a: Area): Area => ({
  ...AREA_DEFAULTS,
  ...a,
  tables: (a.tables || []).map((t) => ({ ...t })),
  ...(a.points ? { points: a.points.map((p) => ({ ...p })) } : {}),
});

const countTables = (layout: FormState) =>
  layout.areas.reduce((n, a) => n + (a.tables ? a.tables.length : 0), 0);

// pass fixed ids for the first render, omit them when called from a click
const emptyForm = (slotId?: string, areaId?: string): FormState => ({
  viewKey: "",
  title: "",
  timezone: TIMEZONE,
  sort: 0,
  slots: [newSlot(slotId)],
  areas: [newArea(1, areaId)],
});

const toForm = (layout: FormState): FormState => ({
  viewKey: layout.viewKey,
  title: layout.title,
  timezone: layout.timezone,
  sort: layout.sort,
  imageUrl: layout.imageUrl,
  slots: layout.slots.map((s) => ({ ...s, uid: s.uid || s.key })),
  areas: layout.areas.map(cloneArea),
});

const statusTone = (s: string) => {
  const v = String(s || "").toUpperCase();
  if (v === "CONFIRMED") return "ok";
  if (v.includes("EXPIRED") || v.includes("CANCEL") || v.includes("FAIL")) return "bad";
  return "warn";
};

const fmtTime = (ts: number) =>
  new Date(ts).toLocaleString(getLocale(), { dateStyle: "medium", timeStyle: "short" });

/* ---------- map placement: pin + outline + tables belong to one map ---------- */
const hasPlacement = (a: Area) => a.x !== undefined || !!a.points?.length || !!a.tables?.length;

const clearPlacement = (area: Area): Area => {
  const copy = { ...area };
  delete copy.x;
  delete copy.y;
  delete copy.points;
  delete copy.tables;
  return copy;
};

const pickPlacement = ({ x, y, points, tables }: Area) => ({ x, y, points, tables });

const isPlaced = (t: Table): t is Table & Point => typeof t.x === "number" && typeof t.y === "number";

/* ---------- preset areas (from the old React code) ----------
   Positions were measured on the DEFAULT map (465 x 330 px).
------------------------------------------------------------- */
const pts = (text: string): Point[] =>
  text.split(" ").map((pair) => {
    const [x, y] = pair.split(",").map(Number);
    return { x: (x / 465) * 100, y: (y / 330) * 100 };
  });

const preset = (
  id: string, label: string, price: number, minGuests: number, maxGuests: number,
  pin: string, outline: string, tables: string
): Area => ({
  ...baseArea(id, label),
  price,
  minGuests,
  maxGuests,
  ...pts(pin)[0],
  points: pts(outline),
  tables: pts(tables).map((p, i) => newTable(`${id}_t${i + 1}`, "", p)),
});

const PRESET_AREAS: Area[] = [
  preset("dance", "DANCE FLOOR AREA", 20000, 10, 10, "274,139",
    "129,106 194,104 195,146 224,145 295,146 292,105 345,104 353,214 298,214 300,261 224,261 130,259 127,165",
    "172,130 171,151 170,167 139,172 139,186 139,202 139,220 139,234 169,248 171,203 214,166 214,184 215,204 215,236 305,157 307,178 308,198 340,169 341,187 343,206"),
  preset("cubana", "CUBANA SECTION", 10000, 1, 10, "397,149",
    "359,38 361,23 385,26 416,26 431,44 457,214 446,226 419,226 412,239 445,241 448,262 310,264 309,217 353,210 366,221 338,42",
    "353,53 368,50 387,43 406,56 356,67 371,69 356,80 408,89 356,93 375,111 396,112 425,120 360,121 375,125 398,126 361,137 375,141 362,154 376,159 430,161 364,172 378,174 403,174 365,188 379,190 405,190 364,204 381,206 406,207 433,204 368,221 382,222 410,222 375,242 377,255 319,263 331,264 343,264 356,265 370,265"),
  preset("family", "FAMILY SECTION", 5000, 10, 10, "238,57",
    "94,20 168,19 168,8 223,8 222,16 305,18 305,10 358,8 358,37 338,40 339,58 345,94 314,94 282,95 94,92",
    "149,39 149,53 149,66 149,80 149,94 176,53 176,66 176,80 176,94 196,37 219,53 219,69 219,83 237,33 237,77 237,90 257,38 257,53 257,68 257,85 276,39 276,54 276,68 276,85 294,39 294,54 294,69 294,86 314,54 314,69 314,82 314,94 332,36"),
  preset("sunset", "SUNSET SECTION", 12000, 5, 5, "43,55",
    "8,20 91,20 91,92 1,92",
    "18,37 33,36 48,36 63,37 78,37 18,52 64,51 78,53 82,67 83,81"),
];

/* Saved areas with a preset name but no outline get the preset outline and table positions */
const withPresetPlacement = (form: FormState): FormState => {
  if ((form.imageUrl ?? MAP_URL) !== MAP_URL) return form;

  return {
    ...form,
    areas: form.areas.map((area) => {
      const match = PRESET_AREAS.find((p) => p.label === area.label.trim().toUpperCase());
      if (!match || area.points?.length) return area;

      const saved = area.tables || [];
      const spots = match.tables || [];
      const tables = saved.length
        ? saved.map((t, i) => (isPlaced(t) || !spots[i] ? t : { ...t, x: spots[i].x, y: spots[i].y }))
        : cloneArea(match).tables;

      return { ...area, x: area.x ?? match.x, y: area.y ?? match.y, points: cloneArea(match).points, tables };
    }),
  };
};

const tablePrice = (t: Table, a: Area) => (t.price !== undefined && t.price !== "" ? t.price : a.price ?? "");

// "1" -> 1, 2, 3   "A1" -> A1, A2   "A" -> A, B, C   "VIP" -> VIP1, VIP2
const makeLabels = (start: string, count: number) => {
  const text = (start || "").trim() || "1";
  const num = text.match(/^(.*?)(\d+)$/);
  if (num) {
    const [, prefix, digits] = num;
    const first = Number(digits);
    return Array.from({ length: count }, (_, i) => `${prefix}${String(first + i).padStart(digits.length, "0")}`);
  }
  if (/^[A-Za-z]$/.test(text)) {
    const base = text.charCodeAt(0);
    const upper = text === text.toUpperCase();
    return Array.from({ length: count }, (_, i) => {
      const code = base + i;
      return String.fromCharCode(upper ? ((code - 65) % 26) + 65 : ((code - 97) % 26) + 97);
    });
  }
  return Array.from({ length: count }, (_, i) => `${text}${i + 1}`);
};

/* ---------- camera (zoom + pan) ---------- */
const MAX_ZOOM = 6;
const FULL_VIEW: Camera = { zoom: 1, fx: 0.5, fy: 0.5, px: null, py: null };
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(1, z));
const clampPct = (n: number) => Math.min(100, Math.max(0, n));

const areaBounds = (area?: Area | null) => {
  if (!area) return null;
  const all: Point[] = [...(area.points || []), ...(area.tables || []).filter(isPlaced)];
  if (!all.length && area.x !== undefined && area.y !== undefined) all.push({ x: area.x, y: area.y });
  if (!all.length) return null;
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const l = Math.min(...xs);
  const r = Math.max(...xs);
  const t = Math.min(...ys);
  const b = Math.max(...ys);
  return { w: r - l, h: b - t, fx: (l + r) / 200, fy: (t + b) / 200 };
};

// camera that zooms to an area (full map if nothing of it is placed yet)
const areaCamera = (area?: Area | null): Camera => {
  const box = areaBounds(area);
  if (!box) return { ...FULL_VIEW };

  const size = Math.max(box.w, box.h);
  const zoom = size < 2 ? 2.5 : Math.min(4, Math.max(1, 90 / size));
  return { zoom, fx: box.fx, fy: box.fy, px: null, py: null };
};

/* =====================================================
   THEME  (follows the app's mode button, never writes it)
   ===================================================== */
const detectDark = () => {
  const attr =
    document.documentElement.getAttribute("data-theme") ||
    document.querySelector("[data-theme]")?.getAttribute("data-theme");

  if (attr === "dark") return true;
  if (attr === "light") return false;

  try {
    const t = localStorage.getItem("theme");
    if (t === "dark") return true;
    if (t === "light") return false;
  } catch {
    /* storage unavailable */
  }

  return !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
};

function useAppTheme() {
  // starts light on server and client, so hydration matches
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const update = () => setDark(detectDark());
    update();

    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"], subtree: true });

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", update);
    window.addEventListener("storage", update);

    return () => {
      mo.disconnect();
      mq.removeEventListener("change", update);
      window.removeEventListener("storage", update);
    };
  }, []);

  return dark;
}

const ThemeCtx = createContext(false);

/* =====================================================
   ANIMATED DROPDOWN
   ===================================================== */
type DropdownProps = {
  label?: string;
  icon: IconName;
  value: string;
  options: DropdownOption[];
  onChange: (v: string) => void;
  placeholder?: string;
};

const emptySubscribe = () => () => {};

function Dropdown({ label, icon, value, options, onChange, placeholder = "Select..." }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false); // document.body does not exist on the server
  const ref = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const popoverStyle = useAnchoredPopover(open, close, ref, popRef);
  const current = options.find((o) => o.v === value);
  const dark = useContext(ThemeCtx);

  return (
    <div className={`vt-dd${open ? " open" : ""}`} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      {label && <span className="vt-dd-label">{label}</span>}

      <button ref={ref} type="button" className="vt-dd-btn" aria-haspopup="listbox" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>
        <span className="vt-dd-ico"><Icon name={icon} size={16} /></span>
        <span className={`vt-dd-val${current ? "" : " ph"}`}>
          {current ? current.label || current.v : placeholder}
        </span>
        <span className="vt-dd-chev"><Icon name="chev" size={16} sw={2.2} /></span>
      </button>

      {mounted &&
        createPortal(
          <div className={`vt-portal${dark ? " vt-dark" : ""}`}>
            <div className={`vt-dd-panel${open ? " is-open" : ""}`} ref={popRef} role="listbox"
              style={popoverStyle as CSSProperties}>
              {options.length === 0 && <div className="vt-dd-none">No results</div>}
              {options.map((o, i) => {
                const sel = o.v === value;
                return (
                  <div key={o.v} className={`vt-dd-opt${sel ? " sel" : ""}`} role="option" aria-selected={sel}
                    style={css({ "--i": i })}
                    onClick={() => {
                      onChange(o.v);
                      setOpen(false);
                    }}>
                    <span className="vt-dd-av">{o.ini}</span>
                    <span className="vt-dd-txt">
                      <b>{o.label || o.v}</b>
                      <span>{o.d}</span>
                    </span>
                    <span className="vt-dd-tick"><Icon name="check" size={15} sw={2.6} /></span>
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/* =====================================================
   DATE RANGE PICKER
   ===================================================== */
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const pad2 = (n: number) => String(n).padStart(2, "0");
const toISO = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmtDMY = (s: string) => (s ? s.split("-").reverse().join("-") : "");
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

type DateRangePickerProps = {
  label?: string;
  value: DateRange;
  onChange: (v: DateRange) => void;
  placeholder?: string;
};

function DateRangePicker({ label, value, onChange, placeholder = "Any date" }: DateRangePickerProps) {
  const dark = useContext(ThemeCtx);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => monthStart(new Date()));
  const [draft, setDraft] = useState<DateRange>({ from: "", to: "" });
  const [picking, setPicking] = useState(false);
  const [hover, setHover] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const todayISO = toISO(new Date());

  const toggle = () => {
    if (open) return setOpen(false);
    setView(monthStart(value.from ? fromISO(value.from) : new Date()));
    setDraft(value);
    setPicking(false);
    setHover("");
    setPos(null);
    setOpen(true);
  };

  /* place the popup under the field */
  useLayoutEffect(() => {
    if (!open) return undefined;

    const place = () => {
      const btn = btnRef.current;
      const panel = panelRef.current;
      if (!btn || !panel) return;
      const r = btn.getBoundingClientRect();
      const w = Math.min(300, window.innerWidth - 16);
      const h = panel.offsetHeight;
      const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
      let top = r.bottom + 8;
      if (top + h > window.innerHeight - 8 && r.top - h - 8 >= 8) top = r.top - h - 8;
      setPos({ top, left, width: w });
    };

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  /* close on outside click / Escape */
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  /* 6 weeks, Monday first */
  const cells = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(view.getFullYear(), view.getMonth(), 1 - offset + i);
      return { d, iso: toISO(d), inMonth: d.getMonth() === view.getMonth() };
    });
  }, [view]);

  let lo = draft.from;
  let hi = draft.to;
  if (picking) {
    const h = hover || draft.from;
    lo = h < draft.from ? h : draft.from;
    hi = h < draft.from ? draft.from : h;
  }

  const pick = (iso: string) => {
    if (!picking) {
      setDraft({ from: iso, to: "" });
      setPicking(true);
      setHover("");
      return;
    }
    const from = iso < draft.from ? iso : draft.from;
    const to = iso < draft.from ? draft.from : iso;
    setDraft({ from, to });
    setPicking(false);
    onChange({ from, to });
    setOpen(false);
    btnRef.current?.focus();
  };

  const clear = () => {
    setDraft({ from: "", to: "" });
    setPicking(false);
    onChange({ from: "", to: "" });
    setOpen(false);
  };

  const shift = (n: number) => setView((v) => new Date(v.getFullYear(), v.getMonth() + n, 1));

  const text = value.from
    ? value.to && value.to !== value.from
      ? `${fmtDMY(value.from)} → ${fmtDMY(value.to)}`
      : fmtDMY(value.from)
    : placeholder;

  return (
    <div ref={wrapRef} className={`vt-dd${open ? " open" : ""}`}>
      {label && <span className="vt-dd-label">{label}</span>}

      <button ref={btnRef} type="button" className="vt-dd-btn" aria-haspopup="dialog" aria-expanded={open}
        onClick={toggle}>
        <span className="vt-dd-ico"><Icon name="calendar" size={16} /></span>
        <span className={`vt-dd-val${value.from ? "" : " ph"}`}>{text}</span>
        <span className="vt-dd-chev"><Icon name="chev" size={16} sw={2.2} /></span>
      </button>

      {open &&
        createPortal(
          <div className={`vt-portal${dark ? " vt-dark" : ""}`}>
            <div ref={panelRef} className="vt-cal" role="dialog" aria-label="Choose dates"
              style={pos || { top: 0, left: 0, visibility: "hidden" }}>
              <div className="vt-cal-head">
                <button type="button" className="vt-cal-nav" aria-label="Previous month" onClick={() => shift(-1)}>
                  <Icon name="left" size={14} sw={2.2} />
                </button>
                <span className="vt-cal-title" aria-live="polite">
                  {MONTHS[view.getMonth()]} {view.getFullYear()}
                </span>
                <button type="button" className="vt-cal-nav" aria-label="Next month" onClick={() => shift(1)}>
                  <Icon name="right" size={14} sw={2.2} />
                </button>
              </div>

              <div className="vt-cal-week" aria-hidden="true">
                {WEEKDAYS.map((w, i) => <span key={i}>{w}</span>)}
              </div>

              <div className="vt-cal-grid" onMouseLeave={() => setHover("")}>
                {cells.map(({ d, iso, inMonth }) => {
                  const isStart = iso === lo;
                  const isEnd = iso === hi;
                  const inRange = !!lo && !!hi && iso > lo && iso < hi;
                  const cls = [
                    "vt-cal-day",
                    inMonth ? "" : "out",
                    iso === todayISO ? "today" : "",
                    inRange ? "in" : "",
                    isStart ? "start" : "",
                    isEnd ? "end" : "",
                  ].filter(Boolean).join(" ");
                  return (
                    <button key={iso} type="button" className={cls} aria-pressed={isStart || isEnd}
                      aria-label={d.toDateString()} onClick={() => pick(iso)}
                      onMouseEnter={() => picking && setHover(iso)}>
                      <span className="n">{d.getDate()}</span>
                    </button>
                  );
                })}
              </div>

              <div className="vt-cal-foot">
                <span>{picking ? "Pick an end date" : "Pick a start date"}</span>
                {(value.from || picking) && (
                  <button type="button" className="vt-link" onClick={clear}>Clear</button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/* =====================================================
   ADD PARTY AREA POPUP
   ===================================================== */
type NewAreaValues = { label: string; code: string; price: string; priceType: string };

type AddAreaModalProps = {
  defaultLabel: string;
  hasPin: boolean;
  themeClass: string;
  onClose: () => void;
  onSubmit: (v: NewAreaValues) => void;
};

function AddAreaModal({ defaultLabel, hasPin, themeClass, onClose, onSubmit }: AddAreaModalProps) {
  const [f, setF] = useState<NewAreaValues>({ label: defaultLabel, code: "", price: "", priceType: "person" });
  const [err, setErr] = useState("");
  const firstRef = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<NewAreaValues>) => {
    setErr("");
    setF((v) => ({ ...v, ...patch }));
  };

  useEffect(() => {
    firstRef.current?.focus();
    firstRef.current?.select();

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.label.trim()) return setErr("Label is required.");
    if (f.price === "" || Number.isNaN(Number(f.price)) || Number(f.price) < 0) {
      return setErr("Enter a valid price (0 or more).");
    }
    onSubmit({ ...f, label: f.label.trim(), code: f.code.trim(), price: String(f.price) });
  };

  return createPortal(
    <div className={`${themeClass} vt-modal-root`}>
      <div className="vt-modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <form className="vt-area-modal" role="dialog" aria-modal="true" aria-labelledby="vt-modal-title" onSubmit={submit}>
          <header className="vt-modal-head">
            <div>
              <h3 id="vt-modal-title">Add Party Area</h3>
              <p>Name the area and set the price. Its tables inherit this price unless you set their own.</p>
            </div>
            <button type="button" className="vt-modal-x" aria-label="Close" onClick={onClose}>
              <Icon name="x" size={16} sw={2.4} />
            </button>
          </header>

          <div className="vt-modal-body">
            <div className="vt-mnote">
              {hasPin
                ? "Pin placed on the map. You can drag it afterwards."
                : "No pin yet. After adding, click the map to place it."}
            </div>

            <label className="vt-mf">
              <span>Label <b>*</b></span>
              <input ref={firstRef} className="vt-mi" value={f.label}
                onChange={(e) => set({ label: e.target.value })} placeholder="e.g. VIP Deck" />
            </label>

            <label className="vt-mf">
              <span>Code <em>(optional)</em></span>
              <input className="vt-mi" value={f.code}
                onChange={(e) => set({ code: e.target.value })} placeholder="e.g. VIP-1" />
            </label>

            <div className="vt-mf">
              <span>Price <b>*</b> <em>(tables inherit it)</em></span>
              <div className="vt-price">
                <input className="vt-mi" type="number" min="0" inputMode="decimal" aria-label="Price"
                  value={f.price} onChange={(e) => set({ price: e.target.value })}
                  placeholder={f.priceType === "person" ? "Price per person" : "Fixed price"} />
                <div className="vt-mseg" role="radiogroup" aria-label="Price type">
                  {[["person", "Per Person"], ["fixed", "Fixed Price"]].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={f.priceType === v}
                      className={f.priceType === v ? "on" : ""} onClick={() => set({ priceType: v })}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <small>
                {f.priceType === "person"
                  ? "The amount is multiplied by the number of guests."
                  : "One flat price for the whole booking, whatever the guest count."}
              </small>
            </div>

            {err && <div className="vt-merr" role="alert">{err}</div>}
          </div>

          <footer className="vt-modal-foot">
            <button type="button" className="vt-mbtn ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="vt-mbtn solid">Add Area</button>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* =====================================================
   MAP PANEL
   ===================================================== */
type MapPanelProps = {
  url: string;
  onChange: (next: string) => void;
  hasSaved: (url: string) => boolean;
  form: FormState;
  updateArea: (id: string, patch: Partial<Area>) => void;
  onPinRequest: (p: Point) => void;
  selectedAreaId: string | null;
  setSelectedAreaId: (id: string | null) => void;
  mode: Mode;
  setMode: Dispatch<SetStateAction<Mode>>;
  tableId: string | null;
  setTableId: Dispatch<SetStateAction<string | null>>;
  placeId: string | null;
  setPlaceId: Dispatch<SetStateAction<string | null>>;
  apiRef: MutableRefObject<Partial<MapApi>>;
};

function MapPanel({
  url, onChange, hasSaved, form, updateArea, onPinRequest, selectedAreaId, setSelectedAreaId,
  mode, setMode, tableId, setTableId, placeId, setPlaceId, apiRef,
}: MapPanelProps) {
  const [show, setShow] = useState({ Labels: true, Prices: true, Availability: true, Radius: true, "Areas First": true });
  const [cam, setCam] = useState<Camera>(() => areaCamera(form.areas.find((a) => a.id === selectedAreaId)));
  const [ratio, setRatio] = useState(465 / 330);
  const [failed, setFailed] = useState(false);
  const [settings, setSettings] = useState(false);
  const [full, setFull] = useState(false);
  const [draft, setDraft] = useState(url);
  const [notice, setNotice] = useState("");

  const panelRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const zoomRef = useRef(1);
  const panRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const draggedRef = useRef(false);
  const lastAreaRef = useRef(selectedAreaId);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [popId, setPopId] = useState<string | null>(null);
  const [popPos, setPopPos] = useState<CSSProperties | null>(null);

  const zoom = cam.zoom;
  const selected = form.areas.find((a) => a.id === selectedAreaId);
  const tables = selected?.tables || [];
  const popTable = tables.find((t) => t.id === popId && isPlaced(t));
  const popIndex = popTable ? tables.indexOf(popTable) : -1;

  useEffect(() => setDraft(url), [url]);

  /* ---------- change the map ---------- */
  const change = (next: string) => {
    if (!next || next === url) return;
    const hadPlacement = form.areas.some(hasPlacement);
    setFailed(false);
    setMode("select");
    setTableId(null);
    setPlaceId(null);
    setCam({ ...FULL_VIEW });
    setNotice(
      hadPlacement && !hasSaved(next) && next !== MAP_URL
        ? "New map. Pins, outlines and tables are saved per map, so place them on this one. Your other map keeps its own."
        : ""
    );
    onChange(next);
  };

  const applyUrl = () => change(draft.trim());

  const chooseFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setNotice("Uploading image...");

    const data = new FormData();
    data.append("image", file);
    api("/event/uploadImage", "POST", data)
      .then((body) => {
        const link = pick(body, "data.url", "data.imageUrl", "data.image", "data.location", "url", "imageUrl", "image", "data");
        if (!link) throw new Error("Upload worked but no image link was returned.");
        setNotice("");
        change(link);
      })
      .catch((e) => setNotice(errorText(e)));
  };

  /* ---------- clicks on the map ---------- */
  const point = (e: { clientX: number; clientY: number }): Point => {
    const r = stageRef.current!.getBoundingClientRect();
    return {
      x: clampPct(((e.clientX - r.left) / r.width) * 100),
      y: clampPct(((e.clientY - r.top) / r.height) * 100),
    };
  };

  const setTable = (areaId: string, list: Table[], id: string, patch: Partial<Table>) =>
    updateArea(areaId, { tables: list.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  const onMapClick = (e: ReactMouseEvent) => {
    if (draggedRef.current) return; // drag to pan, not a click
    const p = point(e);
    setNotice("");
    setPopId(null);

    if (mode === "pin") {
      onPinRequest(p);
      setMode("select");
      return;
    }
    if (!selected) return;

    if (placeId) {
      setTable(selected.id, tables, placeId, p);
      setTableId(placeId);
      setPlaceId(null);
      return;
    }

    if (mode === "table") {
      const t = newTable(`table_${Date.now()}`, `T${tables.length + 1}`, p);
      updateArea(selected.id, { tables: [...tables, t] });
      setTableId(t.id);
    } else if (mode === "outline") {
      updateArea(selected.id, { points: [...(selected.points || []), p] });
    } else if (selected.x === undefined) {
      updateArea(selected.id, p);
    }
  };

  // drag to move, click to select
  const handlers = (move: (p: Point) => void, select?: () => void) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => e.currentTarget.setPointerCapture(e.pointerId),
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(point(e));
    },
    onClick: (e: ReactMouseEvent<HTMLElement>) => {
      e.stopPropagation();
      select?.();
    },
  });

  /* ---------- zoom ---------- */
  const zoomBy = (factor: number) => {
    const v = viewRef.current;
    if (!v) return;
    const box = areaBounds(selected);
    const fx = box ? box.fx : (v.scrollLeft + v.clientWidth / 2) / v.scrollWidth;
    const fy = box ? box.fy : (v.scrollTop + v.clientHeight / 2) / v.scrollHeight;
    setCam((c) => ({ zoom: clampZoom(c.zoom * factor), fx, fy, px: null, py: null }));
  };
  const showAll = () => setCam({ ...FULL_VIEW });

  const focusArea = (area: Area | undefined = selected) => setCam(areaCamera(area));

  const focusTable = (t: Table) => {
    if (!isPlaced(t)) return;
    setCam((c) => ({ zoom: Math.max(c.zoom, 3), fx: t.x / 100, fy: t.y / 100, px: null, py: null }));
  };

  // another area chosen: zoom in so its tables can be checked
  useEffect(() => {
    const previous = lastAreaRef.current;
    if (previous === selectedAreaId) return;
    lastAreaRef.current = selectedAreaId;
    setPopId(null);
    setTableId(null);
    setPlaceId(null);
    // areas were just filled with the presets: keep the full map
    if (previous && selectedAreaId && !form.areas.some((area) => area.id === previous)) return;
    focusArea(selected);
  }, [selectedAreaId]); // eslint-disable-line react-hooks/exhaustive-deps

  // apply the camera to the scroll position
  useLayoutEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    zoomRef.current = cam.zoom;
    v.scrollLeft = cam.fx * v.scrollWidth - (cam.px ?? v.clientWidth / 2);
    v.scrollTop = cam.fy * v.scrollHeight - (cam.py ?? v.clientHeight / 2);
  }, [cam, ratio]);

  /* ---------- small edit box next to the clicked table ---------- */
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!popTable || !view) return undefined;

    const place = () => {
      const wrap = wrapRef.current;
      const box = popRef.current;
      const dot = stageRef.current?.querySelector(`[data-dot="${popTable.id}"]`);
      if (!wrap || !box || !dot) return;
      const w = wrap.getBoundingClientRect();
      const v = view.getBoundingClientRect();
      const d = dot.getBoundingClientRect();
      const cx = d.left + d.width / 2;
      const cy = d.top + d.height / 2;
      const hidden = cx < v.left || cx > v.right || cy < v.top || cy > v.bottom;

      let left = d.right - w.left + 12;
      if (left + box.offsetWidth > w.width - 8) left = d.left - w.left - box.offsetWidth - 12;
      left = Math.max(8, Math.min(left, w.width - box.offsetWidth - 8));
      const top = Math.max(8, Math.min(cy - w.top - box.offsetHeight / 2, w.height - box.offsetHeight - 8));
      setPopPos({ left, top, visibility: hidden ? "hidden" : "visible" });
    };

    place();
    const resize = new ResizeObserver(place);
    resize.observe(view);
    view.addEventListener("scroll", place);
    return () => {
      resize.disconnect();
      view.removeEventListener("scroll", place);
    };
  }, [popId, popTable?.x, popTable?.y, cam, ratio, full]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!popId) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPopId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popId]);

  const editPop = (patch: Partial<Table>) => {
    if (selected && popTable) setTable(selected.id, tables, popTable.id, patch);
  };
  const count = (v: string): Num => (v === "" ? "" : Math.max(0, Number(v)));

  /* ---------- full screen ---------- */
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else panelRef.current?.requestFullscreen?.();
  };

  const showArea = (area: Area) => {
    setPopId(null);
    focusArea(area);
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    apiRef.current = { toggleFull, focusArea: () => focusArea(), focusTable, showArea };
  });

  useEffect(() => {
    const onFs = () => {
      setFull(document.fullscreenElement === panelRef.current);
      requestAnimationFrame(() => setCam((c) => ({ ...c, px: null, py: null })));
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  /* ---------- mouse wheel zooms toward the cursor ---------- */
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      const stage = stageRef.current;
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      if (!stage || !delta) return;
      const fullScreen = document.fullscreenElement === panelRef.current;
      if (!e.ctrlKey && !e.metaKey && !fullScreen) return;
      const current = zoomRef.current;
      const atLimit = delta > 0 ? current <= 1 : current >= MAX_ZOOM;
      if (atLimit && fullScreen && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const s = stage.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const next = clampZoom(current * Math.exp(-delta * 0.0015));
      zoomRef.current = next;
      setCam({
        zoom: next,
        fx: (e.clientX - s.left) / s.width,
        fy: (e.clientY - s.top) / s.height,
        px: e.clientX - r.left,
        py: e.clientY - r.top,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  /* ---------- drag the map with the mouse to pan ---------- */
  const startPan = (e: ReactPointerEvent) => {
    draggedRef.current = false;
    const v = viewRef.current;
    if (!v || e.pointerType !== "mouse" || e.button !== 0) return;
    if ((e.target as Element).closest(".vt-mark, .vt-vertex")) return;
    panRef.current = { x: e.clientX, y: e.clientY, left: v.scrollLeft, top: v.scrollTop };
  };
  const movePan = (e: ReactPointerEvent) => {
    const start = panRef.current;
    const v = viewRef.current;
    if (!start || !v) return;
    if (!(e.buttons & 1)) {
      panRef.current = null;
      return;
    }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!draggedRef.current && Math.hypot(dx, dy) < 5) return;
    draggedRef.current = true;
    v.setPointerCapture(e.pointerId);
    v.scrollLeft = start.left - dx;
    v.scrollTop = start.top - dy;
  };
  const endPan = () => {
    panRef.current = null;
  };

  /* ---------- render ---------- */
  const button = (text: ReactNode, label: string, onClick: () => void) => (
    <button className="vt-pill sm ol" type="button" aria-label={label} onClick={onClick}>{text}</button>
  );

  const hint = placeId
    ? HINTS.placeTable
    : mode === "select" && selected && selected.x === undefined
      ? HINTS.place
      : HINTS[mode];

  return (
    <section ref={panelRef} className="vt-glass vt-pad vt-flat vt-map-panel" style={css({ "--ratio": ratio })}>
      <div className="vt-map-head">
        <div className="vt-toolbar">
          {TOOLS.map(([k, l]) => (
            <button key={k} type="button" className={`vt-pill sm ${mode === k && !placeId ? "on" : "ol"}`}
              aria-pressed={mode === k && !placeId}
              disabled={(k === "table" || k === "outline") && !selected}
              onClick={() => {
                setPlaceId(null);
                setMode(k);
              }}>
              <ToolIcon name={k} /> {l}
            </button>
          ))}
        </div>
        <p className="vt-hint">{notice || hint}</p>
      </div>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={chooseFile} />
      {settings && (
        <div className="vt-settings">
          <div className="vt-map-row">
            {(Object.keys(show) as (keyof typeof show)[]).map((k) => (
              <label key={k} className="vt-check">
                <input type="checkbox" checked={show[k]} onChange={() => setShow((v) => ({ ...v, [k]: !v[k] }))} /> {k}
              </label>
            ))}
          </div>
          <span className="vt-dd-label">Floor layout image</span>
          <div className="vt-map-row">
            {button("Choose Layout Image", "Choose layout image", () => fileRef.current?.click())}
            <input className="vt-input" style={{ flex: 1, minWidth: 160, width: "auto" }}
              aria-label="Layout image URL" placeholder="Paste the map image URL, then press Enter"
              value={draft.startsWith("data:") ? "Uploaded image" : draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={applyUrl}
              onKeyDown={(e) => e.key === "Enter" && applyUrl()} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {url && <img src={url} alt="" width="44" height="44" style={{ objectFit: "cover", borderRadius: 8 }} />}
          </div>
        </div>
      )}

      <div ref={wrapRef} className="vt-view-wrap">
        <div ref={viewRef} className="vt-view" style={{ aspectRatio: ratio, overflow: zoom > 1 ? "auto" : "hidden" }}
          onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan}>
          {url && !failed ? (
            <div ref={stageRef} className="vt-stage" onClick={onMapClick}
              style={{
                width: `${zoom * 100}%`,
                cursor: mode !== "select" || placeId ? "crosshair" : zoom > 1 ? "grab" : "default",
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={url} src={url} alt="Venue floor plan" draggable={false}
                ref={(img) => {
                  // a cached image can finish loading before React attaches onLoad
                  if (img?.complete && img.naturalWidth) setRatio(img.naturalWidth / img.naturalHeight);
                }}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  setRatio(img.naturalWidth / img.naturalHeight);
                  setCam((c) => ({ ...c }));
                }}
                onError={() => setFailed(true)} />
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                {(selected?.points?.length ?? 0) > 1 && (
                  <polygon points={selected!.points!.map((p) => `${p.x},${p.y}`).join(" ")} vectorEffect="non-scaling-stroke"
                    style={{ fill: "rgba(37, 99, 235, 0.15)", stroke: "#2563eb", strokeWidth: 2.5 }} />
                )}
              </svg>

              {form.areas.map((a) => {
                const color = show.Availability ? statusColor(a.availability) : "#fff";
                const price = show.Prices && a.price ? ` · ₹${a.price}` : "";
                const on = a.id === selectedAreaId;
                return (
                  <Fragment key={a.id}>
                    {on && (a.tables || []).map((t, i) => {
                      if (!isPlaced(t)) return null;
                      const isPicked = t.id === tableId || t.id === placeId;
                      const tp = tablePrice(t, a);
                      const name = t.label || `Table ${i + 1}`;
                      return (
                        <button key={t.id} type="button"
                          className={`vt-mark dot${isPicked ? " sel" : ""}${(t.availability || a.availability) === VIP_STATUS.v ? " vip" : ""}`}
                          style={css({
                            left: `${t.x}%`,
                            top: `${t.y}%`,
                            "--c": show.Availability ? statusColor(t.availability || a.availability) : "#fff",
                          })}
                          data-dot={t.id}
                          data-tip={`${name} · ${a.label}${show.Prices && tp ? ` · ₹${tp}` : ""}`}
                          aria-label={name}
                          {...handlers((p) => setTable(a.id, a.tables || [], t.id, p), () => {
                            setSelectedAreaId(a.id);
                            setTableId(t.id);
                            setPopId(t.id);
                            setPopPos(null);
                          })}>
                          {isPicked && show.Labels && t.label && <span className="vt-pin-name">{t.label}</span>}
                        </button>
                      );
                    })}
                    {a.x !== undefined && (
                      <button type="button"
                        className={`vt-mark area${show["Areas First"] ? " top" : ""}${on ? " sel" : ""}${on && show.Radius ? " ring" : ""}`}
                        style={css({ left: `${a.x}%`, top: `${a.y}%`, "--c": color })}
                        data-tip={`${a.label}${price}`} aria-label={a.label}
                        {...handlers((p) => updateArea(a.id, p), () => {
                          setSelectedAreaId(a.id);
                          setTableId(null);
                        })}>
                        {on && show.Labels && <span className="vt-pin-name">{a.label}</span>}
                      </button>
                    )}
                  </Fragment>
                );
              })}

              {mode === "outline" && selected?.points?.map((p, i) => (
                <i key={i} className="vt-vertex" title="Drag to move, double-click to remove"
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  onDoubleClick={() => updateArea(selected.id, { points: selected.points!.filter((_, j) => j !== i) })}
                  {...handlers((next) =>
                    updateArea(selected.id, { points: selected.points!.map((old, j) => (j === i ? next : old)) })
                  )} />
              ))}
            </div>
          ) : (
            <p className="vt-none">{failed ? "Image could not be loaded. Check the URL in Map Settings." : "Add a map image in Map Settings."}</p>
          )}
        </div>

        {selected && popTable && (
          <div ref={popRef} className="vt-tpop" role="dialog" aria-label="Edit table"
            style={popPos || { left: 0, top: 0, visibility: "hidden" }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && setPopId(null)}>
            <div className="vt-tpop-head">
              <b>{popTable.label || `Table ${popIndex + 1}`}</b>
              <button type="button" className="vt-x" aria-label="Close" onClick={() => setPopId(null)}>✕</button>
            </div>

            <label>
              <span>Table name</span>
              <input className="vt-input" value={popTable.label} placeholder={`Table ${popIndex + 1}`}
                onChange={(e) => editPop({ label: e.target.value })} />
            </label>
            <div>
              <span className="vt-tpop-lbl">Status</span>
              <div className="vt-tpop-status" role="radiogroup" aria-label="Table status">
                {AVAILABILITY.map((o) => {
                  const current = popTable.availability || selected.availability || "available";
                  return (
                    <button key={o.v} type="button" role="radio" aria-checked={current === o.v}
                      className={`vt-tpop-st${current === o.v ? " on" : ""}`}
                      style={css({ "--c": statusColor(o.v) })}
                      onClick={() => editPop({ availability: o.v })}>
                      <i />{o.l}
                    </button>
                  );
                })}
              </div>
            </div>
            <label>
              <span>Table price ({popTable.currency || selected.currency || "INR"}, {(popTable.priceType || selected.priceType) === "fixed" ? "fixed" : "per person"})</span>
              <input className="vt-input" type="number" min="0" value={popTable.price ?? ""}
                placeholder={`${selected.price ?? ""} (from area)`}
                onChange={(e) => editPop({ price: e.target.value })} />
            </label>
            <div className="vt-row2">
              <label>
                <span>Min pax</span>
                <input className="vt-input" type="number" min="0" value={popTable.minGuests ?? ""}
                  placeholder={String(selected.minGuests ?? "")} onChange={(e) => editPop({ minGuests: count(e.target.value) })} />
              </label>
              <label>
                <span>Max pax</span>
                <input className="vt-input" type="number" min="0" value={popTable.maxGuests ?? ""}
                  placeholder={String(selected.maxGuests ?? "")} onChange={(e) => editPop({ maxGuests: count(e.target.value) })} />
              </label>
            </div>
            {Number(popTable.minGuests || selected.minGuests) > Number(popTable.maxGuests || selected.maxGuests) && (
              <small className="vt-tpop-err" role="alert">Min pax is more than max pax.</small>
            )}

            <div className="vt-tpop-foot">
              <button type="button" className="vt-pill sm ol vt-danger-pill"
                onClick={() => {
                  updateArea(selected.id, { tables: tables.filter((t) => t.id !== popTable.id) });
                  setTableId(null);
                  setPopId(null);
                }}>
                Delete
              </button>
              <button type="button" className="vt-pill sm on" onClick={() => setPopId(null)}>Done</button>
            </div>
          </div>
        )}
      </div>

      <div className="vt-map-foot">
        <div className="vt-legend">
          {AVAILABILITY.map((a) => (
            <span key={a.v}><i style={css({ "--c": statusColor(a.v) })} /> {a.l}</span>
          ))}
        </div>
        <div className="vt-zoom">
          {button("−", "Zoom out", () => zoomBy(1 / 1.25))}
          <span>{Math.round(zoom * 100)}%</span>
          {button("+", "Zoom in", () => zoomBy(1.25))}
          {button("Zoom to area", "Zoom to selected area", () => focusArea())}
          {button("Full map", "Show full map", showAll)}
          {button(<><ToolIcon name="settings" /> Settings</>, "Map settings", () => setSettings((v) => !v))}
          {button(<><ToolIcon name="full" /> {full ? "Exit" : "Full screen"}</>, "Toggle full screen", toggleFull)}
        </div>
      </div>
    </section>
  );
}

/* =====================================================
   LAYOUT EDITOR  (was AddLayout.jsx)
   ===================================================== */
type AddLayoutProps = {
  addSlot: () => void;
  deleteSlot: (uid: string) => void;
  error: string;
  form: FormState;
  isEditing: boolean;
  removeArea: (id: string) => void;
  saveDraft: () => void;
  saveLayout: () => void;
  selectedArea: Area | null;
  selectedAreaId: string | null;
  setField: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  setSelectedAreaId: (id: string | null) => void;
  setView: (v: View) => void;
  updateArea: (id: string, patch: Partial<Area>) => void;
  updateSlot: (uid: string, field: SlotField, value: string) => void;
};

function AddLayout({
  addSlot, deleteSlot, error, form, isEditing, removeArea, saveDraft, saveLayout,
  selectedArea, selectedAreaId, setField, setSelectedAreaId, setView, updateArea, updateSlot,
}: AddLayoutProps) {
  const mapUrl = form.imageUrl ?? MAP_URL;

  const editorRef = useRef<HTMLDivElement>(null);
  const mapApiRef = useRef<Partial<MapApi>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [pending, setPending] = useState<Point | null>(null);
  const [themeClass, setThemeClass] = useState("vt-page");

  const [mode, setMode] = useState<Mode>("select");
  const [tableId, setTableId] = useState<string | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);

  const [genderOpen, setGenderOpen] = useState(false);
  const [posOpen, setPosOpen] = useState(false);
  const [page, setPage] = useState<"map" | "setup">("map");
  const [detailTab, setDetailTab] = useState<"general" | "tables" | "more">("general");
  const detailsRef = useRef<HTMLDivElement>(null);
  const [thisOnlyOpen, setThisOnlyOpen] = useState(false);
  const [startLabel, setStartLabel] = useState("");
  const [tableCount, setTableCount] = useState("1");

  // every map remembers its own pins, outlines and tables (not sent to the backend)
  const placementsRef = useRef<Record<string, Record<string, Partial<Area>>>>({});

  useEffect(() => {
    if (form.timezone !== TIMEZONE) setField("timezone", TIMEZONE);
  }, [form.timezone, setField]);

  const hasSaved = (url: string) => !!placementsRef.current[url];

  const changeMap = (next: string) => {
    if (!next || next === mapUrl) return;

    placementsRef.current[mapUrl] = Object.fromEntries(
      form.areas.filter(hasPlacement).map((a) => [a.id, pickPlacement(a)])
    );

    setField("imageUrl", next);

    const saved = placementsRef.current[next];
    if (saved) {
      setField("areas", form.areas.map((a) => {
        const base = clearPlacement(a);
        return saved[a.id] ? { ...base, ...saved[a.id] } : base;
      }));
      return;
    }

    setField("areas", form.areas.map(clearPlacement));
  };

  /* ---------- Add Party Area popup ---------- */
  const openAdd = (pos?: Point) => {
    setThemeClass(editorRef.current?.closest(".vt-page")?.className || "vt-page");
    setPending(pos ?? null);
    setAddOpen(true);
  };

  const closeAdd = useCallback(() => {
    setAddOpen(false);
    setPending(null);
  }, []);

  const createArea = (values: NewAreaValues) => {
    const area: Area = { ...baseArea(`area_${Date.now()}`, values.label), ...values, ...(pending || {}) };
    setField("areas", [...form.areas, area]);
    setSelectedAreaId(area.id);
    closeAdd();
  };

  /* ---------- Area Details ---------- */
  const input = (
    label: string,
    value: string | number | undefined,
    onChange: (v: string) => void,
    props?: InputHTMLAttributes<HTMLInputElement>
  ) => (
    <div>
      <span className="vt-dd-label">{label}</span>
      <input className="vt-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  );

  const textarea = (
    label: string,
    value: string | undefined,
    onChange: (v: string) => void,
    props?: TextareaHTMLAttributes<HTMLTextAreaElement>
  ) => (
    <div>
      <span className="vt-dd-label">{label}</span>
      <textarea className="vt-input vt-textarea" rows={3} value={value ?? ""}
        onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  );

  const patch = (p: Partial<Area>) => {
    if (selectedArea) updateArea(selectedArea.id, p);
  };

  const guests = (key: "minGuests" | "maxGuests") => (v: string) =>
    patch({ [key]: v === "" ? "" : Math.max(0, Number(v)) });

  const areaTables = selectedArea?.tables || [];

  const addTables = () => {
    const count = Math.min(200, Math.max(1, Math.floor(Number(tableCount) || 1)));
    const stamp = Date.now();
    const made = makeLabels(startLabel, count).map((label, i) => newTable(`table_${stamp}_${i}`, label));
    patch({ tables: [...areaTables, ...made] });
    setStartLabel("");
    setTableCount("1");
  };

  const editTable = (id: string, p: Partial<Table>) =>
    patch({ tables: areaTables.map((t) => (t.id === id ? { ...t, ...p } : t)) });

  const outlineCount = selectedArea?.points?.length || 0;

  const setPosition = (axis: "x" | "y", v: string) => {
    if (!selectedArea || v === "" || Number.isNaN(Number(v))) return;
    const n = clampPct(Number(v));
    patch({
      x: axis === "x" ? n : selectedArea.x ?? 50,
      y: axis === "y" ? n : selectedArea.y ?? 50,
    });
  };

  useEffect(() => {
    if (tableId) setDetailTab("tables");
  }, [tableId]);

  useEffect(() => {
    if (detailsRef.current) detailsRef.current.scrollTop = 0;
  }, [detailTab, selectedAreaId, tableId]);

  // show the screen that holds the field with the problem
  useEffect(() => {
    if (!error) return;
    if (/title|view key/i.test(error)) setPage("setup");
    else {
      setPage("map");
      setDetailTab("general");
    }
  }, [error]);

  const run = (save: () => void) => () => {
    if (!form.title.trim() || !form.viewKey.trim()) setPage("setup");
    save();
  };

  const removeTable = (id: string) => {
    if (tableId === id) setTableId(null);
    if (placeId === id) setPlaceId(null);
    patch({ tables: areaTables.filter((t) => t.id !== id) });
  };

  const toggleTable = (t: Table) => {
    setPlaceId(null);
    if (tableId === t.id) {
      setTableId(null);
      mapApiRef.current.focusArea?.();
      return;
    }
    setTableId(t.id);
    mapApiRef.current.focusTable?.(t);
  };

  const soldOut = (
    item: { onlineSoldOut: boolean; offlineSoldOut: boolean },
    change: (p: Partial<Table>) => void
  ) => (
    <div className="vt-row2">
      {SOLD_OUT_TOGGLES.map(([key, title, help]) => (
        <button key={key} type="button" title={help} aria-pressed={!!item[key]}
          className={`vt-sold${item[key] ? " on" : ""}`}
          onClick={() => change({ [key]: !item[key] })}>
          {title}: {item[key] ? "On" : "Off"}
        </button>
      ))}
    </div>
  );

  const tableForm = (t: Table, a: Area) => {
    const upd = (p: Partial<Table>) => editTable(t.id, p);
    const placing = placeId === t.id;
    const type = t.priceType || a.priceType || "person";
    const num = (key: "slots" | "minGuests" | "maxGuests") => (v: string) =>
      upd({ [key]: v === "" ? "" : Math.max(0, Number(v)) });

    return (
      <div className="vt-trow-body">
        <div className="vt-wrap">
          <button type="button" className={`vt-pill sm ${placing ? "on" : "ol"}`}
            onClick={() => {
              setMode("select");
              setPlaceId(placing ? null : t.id);
            }}>
            {placing ? "Click The Map…" : "Place / Edit Pin On Map"}
          </button>
          <button type="button" className="vt-pill sm ol vt-danger-pill" onClick={() => removeTable(t.id)}>
            Remove
          </button>
        </div>

        <div className="vt-row2">
          {input("Table Label", t.label, (v) => upd({ label: v }))}
          {input("Code (Optional)", t.code, (v) => upd({ code: v }))}
        </div>

        <div>
          <span className="vt-dd-label">Availability</span>
          <div className="vt-segment vt-avail">
            {AVAILABILITY.map((o) => (
              <button key={o.v} type="button" style={css({ "--c": statusColor(o.v) })}
                className={`vt-pill sm${(t.availability || "available") === o.v ? " on" : " ol"}`}
                onClick={() => upd({ availability: o.v })}>
                <i />{o.l}
              </button>
            ))}
          </div>
        </div>

        {soldOut(t, upd)}

        <div>
          {input("Table Price (Optional, Inherit)", t.price, (v) => upd({ price: v }),
            { type: "number", min: 0, placeholder: String(a.price ?? "") })}
          <div className="vt-segment vt-seg2">
            {[["person", "Per Person"], ["fixed", "Fixed Price"]].map(([v, l]) => (
              <button key={v} type="button" className={`vt-pill sm${type === v ? " on" : " ol"}`}
                onClick={() => upd({ priceType: v })}>
                {l}
              </button>
            ))}
          </div>
          <small className="vt-help">
            {type === "person"
              ? "The amount is multiplied by the number of guests."
              : "The amount is the table total for every guest count between min and max."}
          </small>
        </div>

        <div className="vt-short">
          {input("Currency (Optional, Inherit)", t.currency, (v) => upd({ currency: v.toUpperCase() }),
            { maxLength: 4, placeholder: a.currency || "INR" })}
        </div>

        {input("Price Display Label (Optional, Inherit)", t.priceLabel, (v) => upd({ priceLabel: v }),
          { placeholder: a.priceLabel || "" })}

        <div className="vt-row3">
          {input("Slots (Table)", t.slots ?? 1, num("slots"), { type: "number", min: 0 })}
          {input("Min Party Size (Optional, Inherit)", t.minGuests, num("minGuests"),
            { type: "number", min: 0, placeholder: String(a.minGuests ?? "") })}
          {input("Max Party Size (Optional, Inherit)", t.maxGuests, num("maxGuests"),
            { type: "number", min: 0, placeholder: String(a.maxGuests ?? "") })}
        </div>

        <div className="vt-box vt-collapse">
          <button type="button" className="vt-collapse-head" aria-expanded={thisOnlyOpen}
            onClick={() => setThisOnlyOpen((v) => !v)}>
            <svg className={`vt-chev${thisOnlyOpen ? " open" : ""}`} width="12" height="12" viewBox="0 0 24 24"
              fill="currentColor" aria-hidden="true"><path d="M8 5l10 7-10 7z" /></svg>
            <b>This Table Only</b>
            <em>Optional</em>
          </button>
          {thisOnlyOpen && (
            <div className="vt-collapse-body">
              <span className="vt-dd-label">Gender category for this table</span>
              <div className="vt-wrap">
                {GENDER_OPTIONS.map(([v, l]) => (
                  <button key={v || "same"} type="button"
                    className={`vt-pill sm${(t.genderCategory || "") === v ? " on" : " ol"}`}
                    onClick={() => upd({ genderCategory: v })}>
                    {v === "" ? "Same As Area" : l}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {textarea("Description", t.description, (v) => upd({ description: v }))}
        {textarea("Meal Summary", t.mealSummary, (v) => upd({ mealSummary: v }))}
      </div>
    );
  };

  const firstSlot = form.slots[0];
  const summary = [
    form.viewKey || "no view key",
    TIMEZONE,
    firstSlot && `${firstSlot.start}–${firstSlot.end}${form.slots.length > 1 ? ` +${form.slots.length - 1}` : ""}`,
  ].filter(Boolean).join(" · ");

  const picked = areaTables.find((t) => t.id === tableId);
  const tableName = (t: Table) => t.label || `Table ${areaTables.indexOf(t) + 1}`;
  const priceType = selectedArea?.priceType || "person";

  return (
    <div className="vt-editor" ref={editorRef}
      onWheel={(e) => {
        const el = e.target as HTMLInputElement;
        if (el.type === "number") el.blur();
      }}>
      <header className="vt-ehead">
        <button className="vt-pill ol" type="button" onClick={() => setView("layouts")}>
          <Icon name="left" size={14} sw={2} /> Back to layouts
        </button>
        <div className="vt-etitle">
          <h2>{form.title || (isEditing ? "Edit layout" : "New layout")}</h2>
          <p>{summary}</p>
        </div>
        <div className="vt-eactions">
          {([["map", "Map & areas"], ["setup", "Layout & time slots"]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={page === k}
              className={`vt-pill vt-tab${page === k ? " active" : ""}`} onClick={() => setPage(k)}>
              {l}
            </button>
          ))}
          <button className="vt-pill ol" type="button" onClick={run(saveDraft)}>Save draft</button>
          <button className="vt-cta" type="button" onClick={run(saveLayout)}>
            {isEditing ? "Update" : "Save"}
          </button>
        </div>
      </header>
      {error && <div className="vt-error" role="alert">{error}</div>}

      {page === "setup" && (
        <>
          <section className="vt-glass vt-pad vt-flat">
            <div className="vt-g-title"><h3>Layout &amp; Schedule</h3></div>
            <div className="vt-grid4">
              {input("View key (slug, unique per club)", form.viewKey, (v) => setField("viewKey", v), { placeholder: "e.g. main-floor" })}
              {input("Title", form.title, (v) => setField("title", v), { placeholder: "e.g. Main Floor" })}
              {input("Timezone (IANA)", TIMEZONE, () => {}, { readOnly: true })}
              {input("Sort order", form.sort, (v) => setField("sort", v), { type: "number" })}
            </div>
          </section>

          <section className="vt-glass vt-pad vt-flat">
            <div className="vt-g-title">
              <h3>Time Slots</h3>
              <button className="vt-pill sm ol" type="button" onClick={addSlot}>
                <Icon name="plus" size={14} sw={2.2} /> Add Slot
              </button>
            </div>
            <div className="vt-tbl">
              <table className="vt-slot-table">
                <thead>
                  <tr><th>Key</th><th>Label</th><th>Start (HH:mm)</th><th>End (HH:mm)</th><th /></tr>
                </thead>
                <tbody>
                  {form.slots.map((slot) => (
                    <tr key={slot.uid}>
                      {(["key", "label", "start", "end"] as const).map((field) => (
                        <td key={field}>
                          <input className="vt-input sm" aria-label={field} value={slot[field]}
                            onChange={(e) => updateSlot(slot.uid, field, e.target.value)} />
                        </td>
                      ))}
                      <td>
                        <button className="vt-btn-o danger" type="button" onClick={() => deleteSlot(slot.uid)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                  {form.slots.length === 0 && (
                    <tr><td colSpan={5} className="vt-none">No slots yet. Click Add Slot.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* kept mounted (only hidden) so zoom and tool choice survive a tab switch */}
      <div className="vt-board" hidden={page !== "map"}>
        <div className="vt-board-main">
          <MapPanel url={mapUrl} onChange={changeMap} hasSaved={hasSaved} form={form} updateArea={updateArea}
            onPinRequest={openAdd} selectedAreaId={selectedAreaId} setSelectedAreaId={setSelectedAreaId}
            mode={mode} setMode={setMode} tableId={tableId} setTableId={setTableId}
            placeId={placeId} setPlaceId={setPlaceId} apiRef={mapApiRef} />

          <section className="vt-glass vt-pad vt-flat">
            <div className="vt-g-title">
              <h3>Areas ({form.areas.length})</h3>
              <button className="vt-cta sm" type="button" onClick={() => openAdd()}>
                <Icon name="plus" size={15} sw={2.2} /> Add party area
              </button>
            </div>
            <div className="vt-areas">
              {form.areas.map((area) => (
                <div key={area.id} role="button" tabIndex={0} aria-pressed={area.id === selectedAreaId}
                  className={`vt-area${area.id === selectedAreaId ? " on" : ""}`}
                  onClick={() => {
                    setSelectedAreaId(area.id);
                    mapApiRef.current.showArea?.(area);
                  }}
                  onKeyDown={(e) => e.target === e.currentTarget && e.key === "Enter" && setSelectedAreaId(area.id)}>
                  <div className="vt-area-txt">
                    <b>{area.label || "Untitled"}</b>
                    <small>
                      {area.currency || "INR"} {area.price}{area.priceType === "fixed" ? " fixed" : ""} · {area.minGuests}-{area.maxGuests} guests
                    </small>
                    {area.availability !== "available" && (
                      <small style={{ color: statusColor(area.availability) }}>
                        {AVAILABILITY.find((o) => o.v === area.availability)?.l}
                      </small>
                    )}
                  </div>
                  <button className="vt-x" type="button" aria-label={`Remove ${area.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeArea(area.id);
                    }}>
                    <Icon name="x" size={14} sw={2.2} />
                  </button>
                </div>
              ))}
              {form.areas.length === 0 && <p className="vt-none">No areas yet.</p>}
            </div>
          </section>
        </div>

        <aside className="vt-glass vt-flat vt-panel">
          <div className="vt-panel-head">
            <h3>Area details</h3>
            {selectedArea && (
              <div className="vt-dtabs">
                {([["general", "General"], ["tables", `Tables (${areaTables.length})`], ["more", "Outline & more"]] as const).map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={detailTab === k}
                    className={detailTab === k ? "on" : ""} onClick={() => setDetailTab(k)}>
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="vt-panel-body" ref={detailsRef}>
            {!selectedArea && <p className="vt-none">Select an area to edit its details.</p>}

            {selectedArea && detailTab === "general" && (
              <div className="vt-details">
                <div className="vt-row-wide">
                  {input("Label *", selectedArea.label, (v) => patch({ label: v }))}
                  {input("Code (optional)", selectedArea.code, (v) => patch({ code: v }))}
                </div>

                <div>
                  <span className="vt-dd-label">Manual availability</span>
                  <div className="vt-segment vt-avail">
                    {AVAILABILITY.map((a) => (
                      <button key={a.v} type="button" style={css({ "--c": statusColor(a.v) })}
                        className={`vt-pill sm${selectedArea.availability === a.v ? " on" : " ol"}`}
                        onClick={() => patch({ availability: a.v })}>
                        <i />{a.l}
                      </button>
                    ))}
                  </div>
                </div>

                {soldOut(selectedArea, patch as (p: Partial<Table>) => void)}

                <div className="vt-row-wide">
                  {input(`${priceType === "person" ? "Price per person" : "Table price"} *`, selectedArea.price,
                    (v) => patch({ price: v }), { type: "number", min: 0 })}
                  {input("Currency", selectedArea.currency ?? "INR", (v) => patch({ currency: v.toUpperCase() }), { maxLength: 4 })}
                </div>

                <div>
                  <div className="vt-segment vt-seg2">
                    {[["person", "Per Person"], ["fixed", "Fixed Price"]].map(([v, l]) => (
                      <button key={v} type="button" className={`vt-pill sm${priceType === v ? " on" : " ol"}`}
                        onClick={() => patch({ priceType: v })}>
                        {l}
                      </button>
                    ))}
                  </div>
                  <small className="vt-help">
                    {priceType === "person"
                      ? "The amount is multiplied by the number of guests."
                      : "The amount is the table total for every guest count between min and max."}
                  </small>
                </div>

                {input("Price display label (optional)", selectedArea.priceLabel, (v) => patch({ priceLabel: v }),
                  { placeholder: "e.g. Per couple, Min spend" })}

                <div className="vt-row3">
                  {input("Table slots", selectedArea.poolSlots ?? 1,
                    (v) => patch({ poolSlots: v === "" ? "" : Math.max(0, Number(v)) }), { type: "number", min: 0 })}
                  {input("Min party", selectedArea.minGuests ?? 1, guests("minGuests"), { type: "number", min: 0 })}
                  {input("Max party", selectedArea.maxGuests ?? 10, guests("maxGuests"), { type: "number", min: 0 })}
                </div>
              </div>
            )}

            {selectedArea && detailTab === "tables" && (
              picked ? (
                <div className="vt-details">
                  <div className="vt-box-head">
                    <button type="button" className="vt-pill sm ol" onClick={() => toggleTable(picked)}>
                      <Icon name="left" size={13} sw={2} /> All tables
                    </button>
                    <b>{tableName(picked)}</b>
                  </div>
                  {tableForm(picked, selectedArea)}
                </div>
              ) : (
                <div className="vt-details">
                  <div className="vt-addtables">
                    <div>
                      <span className="vt-dd-label">Starting label</span>
                      <input className="vt-input sm" value={startLabel} placeholder="1 or A1"
                        onChange={(e) => setStartLabel(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addTables()} />
                    </div>
                    <div>
                      <span className="vt-dd-label">Count</span>
                      <input className="vt-input sm" type="number" min="1" max="200" value={tableCount}
                        onChange={(e) => setTableCount(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addTables()} />
                    </div>
                    <button type="button" className="vt-cta sm" onClick={addTables}>Add tables</button>
                  </div>

                  <button type="button" className={`vt-pill sm ${mode === "table" ? "on" : "ol"}`}
                    onClick={() => { setPlaceId(null); setMode(mode === "table" ? "select" : "table"); }}>
                    {mode === "table" ? "Done adding" : "+ Add table by clicking the map"}
                  </button>

                  <p className="vt-note">
                    {areaTables.length
                      ? `${areaTables.length} table${areaTables.length === 1 ? "" : "s"} · ${areaTables.filter(isPlaced).length} on the map. Click one to edit it. Dashed = no pin yet.`
                      : "No tables yet."}
                  </p>

                  <div className="vt-chips">
                    {areaTables.map((t) => (
                      <button key={t.id} type="button" title={tableName(t)}
                        className={`vt-chip${isPlaced(t) ? "" : " nopin"}`}
                        style={css({ "--c": statusColor(t.availability || selectedArea.availability) })}
                        onClick={() => toggleTable(t)}>
                        <i />{tableName(t).replace(/^Table /, "#")}
                      </button>
                    ))}
                  </div>

                  <div className="vt-box vt-collapse">
                    <button type="button" className="vt-collapse-head" aria-expanded={genderOpen}
                      onClick={() => setGenderOpen((v) => !v)}>
                      <svg className={`vt-chev${genderOpen ? " open" : ""}`} width="12" height="12" viewBox="0 0 24 24"
                        fill="currentColor" aria-hidden="true"><path d="M8 5l10 7-10 7z" /></svg>
                      <b>Gender category for all tables</b>
                      <em>Optional</em>
                    </button>
                    {genderOpen && (
                      <div className="vt-collapse-body">
                        <div className="vt-wrap">
                          {GENDER_OPTIONS.map(([v, l]) => (
                            <button key={v || "any"} type="button"
                              className={`vt-pill sm${(selectedArea.genderCategory || "") === v ? " on" : " ol"}`}
                              onClick={() => patch({ genderCategory: v })}>
                              {l}
                            </button>
                          ))}
                        </div>
                        <small className="vt-help">Applies to every table in this section.</small>
                      </div>
                    )}
                  </div>

                  <div className="vt-info">
                    Guest checkout: if this zone has nested tables, pass the table document _id as areaId. If
                    the zone has no tables, pass the zone document _id.
                  </div>
                </div>
              )
            )}

            {selectedArea && detailTab === "more" && (
              <div className="vt-details">
                <div className="vt-box">
                  <b className="vt-box-title">Area Outline On Map</b>
                  <p className="vt-box-text">
                    Click directly on the layout image to place corner points around the zone (balcony,
                    lounge, etc.). Drag any point to adjust. Guests see this shape when they pick the area.
                  </p>
                  <div className={`vt-ol-badge${outlineCount ? " pts" : ""}`}>
                    {outlineCount ? `${outlineCount} Points` : "No Outline Yet — Click Draw On Map, Then Click The Map"}
                  </div>
                  <div className="vt-wrap">
                    <button type="button" className={`vt-pill sm ${mode === "outline" && !placeId ? "on" : "ol"}`}
                      onClick={() => { setPlaceId(null); setMode(mode === "outline" ? "select" : "outline"); }}>
                      {mode === "outline" ? "Done Drawing" : "Draw On Map"}
                    </button>
                    <button type="button" className="vt-pill sm ol" onClick={() => mapApiRef.current.toggleFull?.()}>
                      Expand Map
                    </button>
                    <button type="button" className="vt-pill sm ol vt-danger-pill" disabled={!outlineCount}
                      onClick={() => patch({ points: [] })}>
                      Clear Shape
                    </button>
                  </div>
                </div>

                <div>
                  <button type="button" className="vt-link" aria-expanded={posOpen} onClick={() => setPosOpen((v) => !v)}>
                    {posOpen ? "Hide Position Numbers (advanced)" : "Show Position Numbers (advanced)"}
                  </button>
                  {posOpen && (
                    <div className="vt-row2 vt-posbox">
                      {input("Pin X (%)", selectedArea.x !== undefined ? Number(selectedArea.x).toFixed(1) : "",
                        (v) => setPosition("x", v), { type: "number", min: 0, max: 100, step: 0.1, placeholder: "Not placed" })}
                      {input("Pin Y (%)", selectedArea.y !== undefined ? Number(selectedArea.y).toFixed(1) : "",
                        (v) => setPosition("y", v), { type: "number", min: 0, max: 100, step: 0.1, placeholder: "Not placed" })}
                    </div>
                  )}
                </div>

                {input("Panorama URL (optional)", selectedArea.panoramaUrl, (v) => patch({ panoramaUrl: v }),
                  { placeholder: "https://…" })}
                {textarea("Description", selectedArea.description, (v) => patch({ description: v }))}
                {textarea("Meal Summary", selectedArea.mealSummary, (v) => patch({ mealSummary: v }))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {addOpen && (
        <AddAreaModal defaultLabel={`Area ${form.areas.length + 1}`} hasPin={!!pending} themeClass={themeClass}
          onClose={closeAdd} onSubmit={createArea} />
      )}
    </div>
  );
}

/* =====================================================
   CLUB ACCESS (from the logged-in user)
   - club user with 1 club   : no selection page, opens that club
   - club user with 2+ clubs : selection page with only their clubs
   - other users             : selection page with all clubs
   This only controls the screen. The API must check it too.
   ===================================================== */
function useClubAccess() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [all, setAll] = useState<Club[] | null>(null);
  const [clubError, setClubError] = useState("");
  const loggedIn = Boolean(user);

  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;

    api("/club/list")
      .then((body) => {
        const list = requireList(body).map((c) => {
          const name = pick(c, "name");
          return {
            id: idOf(c, ""),
            name,
            slug: pick(c, "slug"),
            ini: name.slice(0, 2).toUpperCase(),
          };
        });
        if (!cancelled) setAll(list.filter((c) => c.id && c.name));
      })
      .catch((e) => {
        if (cancelled) return;
        setClubError(errorText(e));
        setAll([]);
      });

    return () => {
      cancelled = true;
    };
  }, [loggedIn]);

  const names: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
  const clubs = (all || []).filter((c) => !restricted || names.some((n) => clubsMatch(n, c.name)));

  return {
    ready: loggedIn && all !== null,
    clubs,
    clubError,
    onlyClub: restricted && clubs.length === 1 ? clubs[0] : null,
    sidebarClub: selectedClub ? clubs.find((c) => clubsMatch(c.name, selectedClub)) : undefined,
  };
}

/* =====================================================
   PAGE
   ===================================================== */
export default function VenueTableBookingPage() {
  useLocaleChange();
  const dark = useAppTheme();
  const rootRef = useRef<HTMLDivElement>(null);

  /* ---------- card hover spotlight ---------- */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let raf = 0;

    const onMove = (e: PointerEvent) => {
      const card = (e.target as Element).closest?.<HTMLElement>(".vt-glass");
      if (!card || !root.contains(card) || card.closest(".vt-editor")) return;
      const { clientX, clientY } = e;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${clientX - rect.left}px`);
        card.style.setProperty("--my", `${clientY - rect.top}px`);
      });
    };

    root.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("pointermove", onMove);
    };
  }, []);

  /* ---------- page state ---------- */
  const { ready, clubs, clubError, onlyClub, sidebarClub } = useClubAccess();
  const [pickedView, setView] = useState<View>("clubs");
  const [tab, setTab] = useState<Tab>("layouts");
  const [search, setSearch] = useState("");
  const [pickedId, setClubId] = useState("");
  const [pickedClub, setClub] = useState<Club | null>(null);

  // one club: it is used directly. Otherwise the club must be one of the user's
  const club = onlyClub || clubs.find((c) => c.id === pickedClub?.id) || null;
  const view: View =
    pickedView === "clubs" && onlyClub ? "layouts" : club ? pickedView : "clubs";
  // the club picked in the sidebar is preselected in the dropdown
  const clubId = pickedId || sidebarClub?.id || "";
  const [layouts, setLayouts] = useState<Layout[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);

  const [form, setForm] = useState<FormState>(() => emptyForm("slot_initial", "area_initial"));
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const isEditing = editingId !== null;

  /* ---------- bookings state ---------- */
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [dateRange, setDateRange] = useState<DateRange>({ from: "", to: "" });
  const [range, setRange] = useState<DateRange>({ from: "", to: "" });
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [openBooking, setOpenBooking] = useState<Booking | null>(null);

  /* ---------- loading and messages ---------- */
  const [loadingLayouts, setLoadingLayouts] = useState(false);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [listError, setListError] = useState("");
  const [notice, setNotice] = useState("");
  const [layoutReload, setLayoutReload] = useState(0);
  const [bookingReload, setBookingReload] = useState(0);
  const savingRef = useRef(false);
  const activeClubId = club?.id || "";

  /* new club: clear the old club's data */
  useEffect(() => {
    setLayouts([]);
    setBookings([]);
    setOpenBooking(null);
    setListError("");
    setNotice("");
    setDrafts(activeClubId ? readDrafts(activeClubId) : []);
  }, [activeClubId]);

  /* layouts of the club */
  useEffect(() => {
    if (!activeClubId) return;
    let cancelled = false;
    setLoadingLayouts(true);
    setListError("");

    api(`${manager(activeClubId)}/layouts`)
      .then((body) => {
        const list = requireList(body).map(toLayout);
        if (!cancelled) setLayouts(list.sort((a, b) => Number(a.sort) - Number(b.sort)));
      })
      .catch((e) => !cancelled && setListError(errorText(e)))
      .finally(() => !cancelled && setLoadingLayouts(false));

    return () => {
      cancelled = true;
    };
  }, [activeClubId, layoutReload]);

  /* bookings, loaded when the tab is open */
  useEffect(() => {
    if (!activeClubId || tab !== "bookings") return;
    let cancelled = false;
    setLoadingBookings(true);
    setListError("");

    const query = new URLSearchParams();
    if (range.from) query.set("from", range.from);
    if (range.to) query.set("to", range.to);

    api(`${manager(activeClubId)}/bookings?${query}`)
      .then((body) => {
        const list = requireList(body).map(toBooking);
        if (!cancelled) setBookings(list);
      })
      .catch((e) => {
        if (cancelled) return;
        setBookings([]);
        setListError(errorText(e));
      })
      .finally(() => !cancelled && setLoadingBookings(false));

    return () => {
      cancelled = true;
    };
  }, [activeClubId, tab, range, bookingReload]);

  useEffect(() => {
    if (!openBooking) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenBooking(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openBooking]);

  const visibleBookings = useMemo(() => {
    const s = statusFilter.trim().toLowerCase();
    const d = dateFilter.trim().toLowerCase();
    return bookings.filter(
      (b) =>
        (!range.from || !b.date || b.date >= range.from) &&
        (!range.to || !b.date || b.date <= range.to) &&
        (!s || b.status.toLowerCase().includes(s)) &&
        (!d || b.date.toLowerCase().includes(d))
    );
  }, [bookings, range, statusFilter, dateFilter]);

  const loadBookings = () => {
    setRange(dateRange);
    setBookingReload((n) => n + 1);
  };

  const shareSheet = async () => {
    if (!activeClubId) return;
    setNotice("");
    setListError("");

    try {
      const body = await api(`${manager(activeClubId)}/table-sheet/share-link`);
      const link = pick(body, "data.url", "data.link", "data.shareLink", "url", "link", "shareLink", "data");
      if (!link) throw new Error("No share link was returned.");

      try {
        await navigator.clipboard.writeText(link);
        setNotice("Table sheet link copied.");
      } catch {
        window.prompt("Copy the table sheet link", link);
      }
    } catch (e) {
      setListError(errorText(e));
    }
  };

  /* ---------- club search ---------- */
  const query = search.trim().toLowerCase();
  const clubOptions: DropdownOption[] = clubs
    .filter((c) => !query || [c.name, c.slug, c.id].some((x) => x.toLowerCase().includes(query)))
    .map((c) => ({ v: c.id, label: c.name, d: c.slug, ini: c.ini }));

  const selectedArea = form.areas.find((a) => a.id === selectedAreaId) || null;

  /* ---------- form helpers ---------- */
  const setField = useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value })),
    []
  );

  const updateSlot = (uid: string, field: SlotField, value: string) =>
    setForm((f) => ({ ...f, slots: f.slots.map((s) => (s.uid === uid ? { ...s, [field]: value } : s)) }));

  const addSlot = () => setForm((f) => ({ ...f, slots: [...f.slots, newSlot()] }));
  const deleteSlot = (uid: string) => setForm((f) => ({ ...f, slots: f.slots.filter((s) => s.uid !== uid) }));

  const updateArea = (id: string, patch: Partial<Area>) =>
    setForm((f) => ({ ...f, areas: f.areas.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));

  const removeArea = (id: string) => {
    setForm((f) => ({ ...f, areas: f.areas.filter((a) => a.id !== id) }));
    if (selectedAreaId === id) setSelectedAreaId(null);
  };

  const showForm = (f: FormState, id: string | null, fromDraftId: string | null = null) => {
    setForm(f);
    setEditingId(id);
    setDraftId(fromDraftId);
    setSelectedAreaId(f.areas[0]?.id ?? null);
    setError("");
    setView("form");
  };

  // open the editor scrolled to the top
  useEffect(() => {
    if (view === "form" && rootRef.current) rootRef.current.scrollTop = 0;
  }, [view]);

  const openForm = () => showForm({ ...emptyForm(), areas: PRESET_AREAS.map(cloneArea) }, null);
  const openDraft = (draft: Draft) => showForm(withPresetPlacement(toForm(draft)), null, draft.id);

  /* load the full layout before editing it */
  const openEdit = async (layout: Layout) => {
    setListError("");
    try {
      const body = await api(`${manager(activeClubId)}/layouts/${encodeURIComponent(layout.id)}`);
      const data = isObject(body) && isObject(body.data) ? body.data : body;
      const raw = isObject(data) && isObject(data.layout) ? data.layout : data;

      /* never open a half-read layout: saving it would wipe the areas */
      if (!isObject(raw) || !Array.isArray(raw.areas)) {
        throw new Error("Could not read this layout from the API response.");
      }
      showForm(withPresetPlacement(toForm(toLayout(raw))), layout.id);
    } catch (e) {
      setListError(errorText(e));
    }
  };

  const storeDrafts = (list: Draft[]) => {
    setDrafts(list);
    try {
      localStorage.setItem(draftKey(activeClubId), JSON.stringify(list));
    } catch {
      setListError("The draft could not be kept in this browser.");
    }
  };

  const saveLayout = async () => {
    if (savingRef.current) return;
    if (!form.title.trim()) return setError("Title is required.");
    if (!form.viewKey.trim()) return setError("View key is required.");
    if (form.areas.some((a) => !a.label.trim())) return setError("Every area needs a label.");

    const noPrice = form.areas.find(
      (a) => a.price === "" || a.price == null || Number.isNaN(Number(a.price)) || Number(a.price) < 0
    );
    if (noPrice) return setError(`Set a valid table price for "${noPrice.label}".`);

    const badParty = form.areas.find((a) => Number(a.minGuests) > Number(a.maxGuests));
    if (badParty) return setError(`Min party size is more than max party size in "${badParty.label}".`);

    const viewKey = form.viewKey.trim();
    if (layouts.some((l) => l.id !== editingId && l.viewKey === viewKey)) {
      return setError("View key is already used by another layout.");
    }

    savingRef.current = true;
    setError("");

    try {
      const path = `${manager(activeClubId)}/layouts`;
      if (editingId) {
        await api(`${path}/${encodeURIComponent(editingId)}`, "PUT", toPayload(form, false));
      } else {
        await api(path, "POST", toPayload(form, true));
      }

      if (draftId) storeDrafts(drafts.filter((d) => d.id !== draftId));
      setLayoutReload((n) => n + 1);
      setNotice("Layout saved.");
      setTab("layouts");
      setView("layouts");
    } catch (e) {
      setError(errorText(e));
    } finally {
      savingRef.current = false;
    }
  };

  const saveDraft = () => {
    if (!form.title.trim() && !form.viewKey.trim()) {
      return setError("Add a title or a view key to save a draft.");
    }

    const draft: Draft = {
      ...form,
      id: draftId || `draft_${Date.now()}`,
      title: form.title.trim(),
      viewKey: form.viewKey.trim(),
      sort: Number(form.sort) || 0,
      savedAt: Date.now(),
    };

    storeDrafts(draftId ? drafts.map((d) => (d.id === draftId ? draft : d)) : [...drafts, draft]);
    setError("");
    setTab("drafts");
    setView("layouts");
  };

  const deleteLayout = async (id: string) => {
    if (!window.confirm("Delete this layout?")) return;
    setListError("");
    setNotice("");

    try {
      await api(`${manager(activeClubId)}/layouts/${encodeURIComponent(id)}`, "DELETE");
      setNotice("Layout deleted.");
      setLayoutReload((n) => n + 1);
    } catch (e) {
      setListError(errorText(e));
    }
  };

  const deleteDraft = (id: string) => {
    if (window.confirm("Delete this draft?")) storeDrafts(drafts.filter((x) => x.id !== id));
  };

  const continueToClub = () => {
    const c = clubs.find((x) => x.id === clubId);
    if (!c) return;
    setClub(c);
    setTab("layouts");
    setView("layouts");
  };

  const goTab = (k: Tab) => {
    setTab(k);
    setView("layouts");
  };

  // one-club users have no club selection page, so go to the previous page
  const goBack = () => {
    if (onlyClub) window.history.back();
    else setView("clubs");
  };

  const subtitle =
    view === "clubs"
      ? "Choose a club to get started"
      : tab === "drafts"
      ? `${club?.name} · ${drafts.length} ${drafts.length === 1 ? "draft" : "drafts"}`
      : tab === "bookings"
      ? `${club?.name} · Bookings`
      : `${club?.name} · ${layouts.length} layouts`;

  /* ---------- render helpers ---------- */
  const renderClubs = () => (
    <section className="vt-glass vt-pad vt-raise vt-narrow" style={css({ "--d": ".08s" })}>
      <div className="vt-g-title">
        <h3>Choose A Club</h3>
        <span className="vt-muted vt-sm">Step 1 of 2</span>
      </div>
      <p className="vt-lead">Pick a club to manage its layouts, time slots and table bookings.</p>

      <span className="vt-dd-label">Search clubs</span>
      {/* <label className="vt-search">
        <Icon name="search" size={17} sw={1.9} />
        <input type="text" placeholder="Filter clubs by name, slug or id" aria-label="Search clubs"
          value={search} onChange={(e) => setSearch(e.target.value)} />
      </label> */}

      <div className="vt-gap" />

      <Dropdown label="Clubs" icon="store" value={clubId} options={clubOptions}
        placeholder="Select a club..." onChange={setClubId} />

      <div className="vt-f-foot vt-end">
        <button className="vt-cta" type="button" disabled={!clubId} onClick={continueToClub}>
          Continue <Icon name="arrow" size={16} sw={2} />
        </button>
      </div>
    </section>
  );

  const renderClubHeader = () => (
    <section className="vt-glass vt-pad" style={css({ "--d": ".06s" })}>
      <div className="vt-g-title vt-nomb">
        <div className="vt-pills" style={{ alignItems: "center" }}>
          <button className="vt-pill sm ol" type="button" onClick={goBack}>
            <Icon name="left" size={14} sw={2} /> Back
          </button>
          <div>
            <h3>Venue &amp; Table Booking</h3>
            <div className="vt-meta">
              Club: <b>{club?.name}</b>
              <span className="vt-tag">{club?.slug}</span>
            </div>
          </div>
        </div>
        <div className="vt-pills">
          <button className="vt-pill sm ol" type="button" onClick={shareSheet}>
            <Icon name="share" size={14} /> Share Table Sheet
          </button>
        </div>
      </div>
    </section>
  );

  const renderTabs = () => (
    <div className="vt-bar">
      <div className="vt-pills" role="tablist" aria-label="Venue view">
        {([["layouts", "Layouts"], ["drafts", "Draft"], ["bookings", "Bookings"]] as const).map(([k, l]) => (
          <button key={k} className={`vt-pill${tab === k ? " on" : ""}`} role="tab" aria-selected={tab === k}
            type="button" onClick={() => goTab(k)}>
            {l}
            {k === "drafts" && <span className="vt-badge">{drafts.length}</span>}
          </button>
        ))}
      </div>
    </div>
  );

  const renderLayoutsTab = () => (
    <section className="vt-glass vt-pad" style={css({ "--d": ".12s" })}>
      <div className="vt-g-title">
        <h3>Layouts</h3>
        <div className="vt-pills">
          <button className="vt-pill sm ol" type="button" disabled={loadingLayouts}
            onClick={() => setLayoutReload((n) => n + 1)}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
          <button className="vt-cta sm" type="button" onClick={openForm}>
            <Icon name="plus" size={15} sw={2.2} /> Add Layout
          </button>
        </div>
      </div>

      <div className="vt-tbl">
        <table>
          <thead>
            <tr>
              <th>Title</th><th>View key</th><th>Sort</th><th>Areas</th>
              <th>Tables</th><th>Slots</th><th>Timezone</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {layouts.map((l) => (
              <tr key={l.id}>
                <td>{l.title}</td>
                <td><span className="vt-code">{l.viewKey}</span></td>
                <td>{l.sort}</td>
                <td>{l.areas.length}</td>
                <td>{countTables(l)}</td>
                <td>{l.slots.length}</td>
                <td>{l.timezone}</td>
                <td>
                  <div className="vt-actions">
                    <button className="vt-btn-o" type="button" onClick={() => openEdit(l)}>Edit</button>
                    <button className="vt-btn-o danger" type="button" onClick={() => deleteLayout(l.id)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {layouts.length === 0 && (
              <tr><td colSpan={8} className="vt-none">
                {loadingLayouts ? "Loading..." : listError ? "Could not load layouts." : "No layouts yet. Click Add Layout to create one."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  const renderDraftsTab = () => {
    if (drafts.length === 0) {
      return (
        <section className="vt-glass vt-pad vt-empty" style={css({ "--d": ".12s" })}>
          <span className="vt-empty-ico"><Icon name="file" size={22} sw={1.9} /></span>
          <h3>No drafts yet</h3>
          <p>Use Save draft while adding a layout to keep your work and finish it later.</p>
          <button className="vt-cta sm" type="button" onClick={openForm}>
            <Icon name="plus" size={15} sw={2.2} /> Add Layout
          </button>
        </section>
      );
    }

    return (
      <section className="vt-glass vt-pad" style={css({ "--d": ".12s" })}>
        <div className="vt-g-title">
          <h3>Drafts</h3>
          <button className="vt-cta sm" type="button" onClick={openForm}>
            <Icon name="plus" size={15} sw={2.2} /> Add Layout
          </button>
        </div>

        <div className="vt-tbl">
          <table>
            <thead>
              <tr>
                <th>Title</th><th>View key</th><th>Areas</th><th>Slots</th><th>Last saved</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((d) => (
                <tr key={d.id}>
                  <td>{d.title || <span className="vt-muted">Untitled</span>}</td>
                  <td>{d.viewKey ? <span className="vt-code">{d.viewKey}</span> : "—"}</td>
                  <td>{d.areas.length}</td>
                  <td>{d.slots.length}</td>
                  <td>{fmtTime(d.savedAt)}</td>
                  <td>
                    <div className="vt-actions">
                      <button className="vt-btn-o" type="button" onClick={() => openDraft(d)}>Continue</button>
                      <button className="vt-btn-o danger" type="button" onClick={() => deleteDraft(d.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  const renderBookingsTab = () => (
    <>
      <section className="vt-glass vt-pad" style={css({ "--d": ".1s" })}>
        <div className="vt-filters">
          <div className="vt-frow">
            <div className="vt-field dr">
              <DateRangePicker label="Date range" value={dateRange} onChange={setDateRange} />
            </div>
            <button className="vt-cta" type="button" disabled={loadingBookings} onClick={loadBookings}>
              {loadingBookings ? "Loading..." : "Load Bookings"}
            </button>
          </div>

          <div className="vt-frow">
            <label className="vt-field grow">
              <span className="vt-dd-label">Filter status</span>
              <input className="vt-input" type="text" placeholder="Type a status, for example CONFIRMED"
                value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} />
            </label>
            <label className="vt-field grow">
              <span className="vt-dd-label">Filter date text</span>
              <input className="vt-input" type="text" placeholder="Substring match on date, for example 2026-12-05"
                value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
            </label>
          </div>
        </div>
      </section>

      <section className="vt-glass vt-pad" style={css({ "--d": ".14s" })}>
        <div className="vt-g-title">
          <h3>Bookings</h3>
          <span className="vt-muted vt-sm">
            Showing {formatNumber(visibleBookings.length)} of {formatNumber(bookings.length)}
          </span>
        </div>

        <div className="vt-tbl wide">
          <table>
            <thead>
              <tr>
                <th>Reference</th><th>Status</th><th>Date</th><th>Slot</th><th>Party size</th>
                <th>Amount</th><th>Category</th><th>Guest</th><th>Created</th>
              </tr>
            </thead>
            <tbody>
              {visibleBookings.map((b) => (
                <tr key={b.id}>
                  <td><span className="vt-code">{b.ref}</span></td>
                  <td><span className={`vt-st ${statusTone(b.status)}`}>{b.status}</span></td>
                  <td className="vt-nowrap">{b.date}</td>
                  <td>
                    <span className="vt-cell-main">{b.slot}</span>
                    <span className="vt-sub">{b.zone}</span>
                  </td>
                  <td>{b.party}</td>
                  <td className="vt-nowrap">{b.amount}</td>
                  <td>
                    <span className="vt-cell-main">{b.category}</span>
                    <button className="vt-link" type="button" onClick={() => setOpenBooking(b)}>View</button>
                  </td>
                  <td>
                    <span className="vt-cell-main">{b.guest.name}</span>
                    <span className="vt-sub">{b.guest.phone}</span>
                    <span className="vt-sub">{b.guest.email}</span>
                  </td>
                  <td>
                    <span className="vt-cell-main vt-nowrap">{b.created}</span>
                    <span className="vt-sub">{b.paid}</span>
                    <span className="vt-sub">{b.due}</span>
                  </td>
                </tr>
              ))}
              {visibleBookings.length === 0 && (
                <tr><td colSpan={9} className="vt-none">
                  {loadingBookings ? "Loading..." : "No bookings match these filters."}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );

  return (
    <ThemeCtx.Provider value={dark}>
      <div ref={rootRef} className={`vt-page${dark ? " vt-dark" : ""}`}>
        <div className="vt-app">
          <main className="vt-main">
            {ready && view !== "form" && (
              <header className="vt-top">
                <div>
                  <h1>Venue &amp; Table <em>Booking</em></h1>
                  <p>{subtitle}</p>
                </div>
              </header>
            )}

            {clubError && <div className="vt-error" role="alert">{clubError}</div>}
            {ready && view === "clubs" && renderClubs()}
            {ready && view === "layouts" && (
              <>
                {renderClubHeader()}
                {renderTabs()}
                {listError && <div className="vt-error" role="alert">{listError}</div>}
                {notice && <p className="vt-muted vt-sm" role="status">{notice}</p>}
                {tab === "layouts" && renderLayoutsTab()}
                {tab === "drafts" && renderDraftsTab()}
                {tab === "bookings" && renderBookingsTab()}
              </>
            )}
            {ready && view === "form" && (
              <AddLayout addSlot={addSlot} deleteSlot={deleteSlot} error={error} form={form} isEditing={isEditing}
                removeArea={removeArea} saveDraft={saveDraft} saveLayout={saveLayout} selectedArea={selectedArea}
                selectedAreaId={selectedAreaId} setField={setField} setSelectedAreaId={setSelectedAreaId}
                setView={setView} updateArea={updateArea} updateSlot={updateSlot} />
            )}
          </main>
        </div>

        {openBooking && (
          <div className="vt-modal" role="dialog" aria-modal="true" aria-label="Booking details"
            onClick={() => setOpenBooking(null)}>
            <div className="vt-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="vt-g-title">
                <h3>Booking {openBooking.ref}</h3>
                <button className="vt-pill sm ol" type="button" onClick={() => setOpenBooking(null)}>
                  <Icon name="x" size={14} /> Close
                </button>
              </div>
              <dl className="vt-dl">
                <dt>Status</dt>
                <dd><span className={`vt-st ${statusTone(openBooking.status)}`}>{openBooking.status}</span></dd>
                <dt>Date</dt><dd>{openBooking.date}</dd>
                <dt>Table</dt><dd>{openBooking.zone}</dd>
                <dt>Party size</dt><dd>{openBooking.party}</dd>
                <dt>Category</dt><dd>{openBooking.category}</dd>
                <dt>Amount</dt><dd>{openBooking.amount}</dd>
                <dt>Payment</dt>
                <dd>
                  {openBooking.paid}
                  <span className="vt-sub">{openBooking.due}</span>
                </dd>
                <dt>Guest</dt>
                <dd>
                  {openBooking.guest.name}
                  <span className="vt-sub">{openBooking.guest.phone}</span>
                  <span className="vt-sub">{openBooking.guest.email}</span>
                </dd>
                <dt>Created</dt><dd>{openBooking.created}</dd>
              </dl>
            </div>
          </div>
        )}
      </div>
    </ThemeCtx.Provider>
  );
}
