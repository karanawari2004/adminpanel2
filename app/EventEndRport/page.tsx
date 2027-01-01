"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode, RefObject, SVGProps } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./EventEndReport.css";

/* =====================================================
   LOCAL HELPERS (locale + popover position)
===================================================== */
const getLocale = () => "en-IN";
const formatNumber = (n: number, options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(getLocale(), options).format(n);
const formatCurrency = (n: number, options?: Intl.NumberFormatOptions) =>
  formatNumber(n, { style: "currency", currency: "INR", ...options });

function useAnchoredPopover(
  open: boolean,
  close: () => void,
  anchorRef: RefObject<HTMLElement | null>,
  popRef: RefObject<HTMLElement | null>,
  { matchAnchor = true, minWidth = 0 }: { matchAnchor?: boolean; minWidth?: number } = {}
) {
  const [style, setStyle] = useState<CSSProperties>({ position: "fixed", top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const width = matchAnchor ? Math.max(r.width, minWidth) : popRef.current?.offsetWidth || 300;
      const height = popRef.current?.offsetHeight || 0;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      let top = r.bottom + 8;
      if (height && top + height > window.innerHeight - 8 && r.top - height - 8 > 8) top = r.top - height - 8;
      setStyle({ position: "fixed", top, left, width: matchAnchor ? width : undefined, zIndex: 1000 });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchorRef, popRef, matchAnchor, minWidth]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popRef.current?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, anchorRef, popRef]);

  return style;
}

/* =====================================================
   TYPES
===================================================== */
type Scanner = { name: string; scans: number; synced: boolean; closed: boolean };
type EventData = {
  id: string; number: string; clubId: string; club: string; name: string;
  date: string; time: string;
};
type Section = { title: string; rows: string[][]; isList: boolean };
type Part = { text: string; x: number };
type PdfFile = { blob: Blob; url: string; lines: Part[][] };
type ClubRow = { id: string; name: string };
type Format = "xlsx" | "csv";
type Cell = string | number;
type Option = { value: string; label: string; initials?: string; description?: string };
type Logo = { data: string; width: number; height: number };
type Slip = Record<
  | "onlineTicket" | "onlineTable" | "groundTicket" | "groundTable" | "manpower" | "mdr"
  | "ticketFee" | "tableFee" | "gross" | "net" | "subTotal" | "gst" | "charges" | "payable",
  number
>;
type ScanResult = { ok: boolean; message: string; scanners: Scanner[] };
type ToastData = { ok: boolean; message: string };
type Json = Record<string, unknown>;

// logo for the payslip PDF, for example "/logo.png" from the public folder
const LOGO_SRC = "";

/* =====================================================
   API
===================================================== */
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

// CHANGE THIS if your login page saves the token under another key or place
const getToken = () =>
  localStorage.getItem("accessToken") || localStorage.getItem("token") || "";

async function apiFetch(path: string) {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is missing. Add it to .env and restart the dev server.");
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (res.ok) return res;
  if (res.status === 401) throw new Error("Your session has expired. Please log in again.");
  const text = await res.text();
  let message = "";
  try {
    message = JSON.parse(text).message;
  } catch {
    // the error was not JSON
  }
  throw new Error(message || `Request failed (${res.status})`);
}

const isObject = (v: unknown): v is Json => Boolean(v) && typeof v === "object" && !Array.isArray(v);

async function apiGet(path: string): Promise<unknown> {
  const text = await (await apiFetch(path)).text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`The server did not send data for ${path}`);
  }
  // see the real response shape in the browser console while developing
  if (process.env.NODE_ENV !== "production") console.log("[event-report]", path, body);
  return isObject(body) && body.data !== undefined ? body.data : body;
}

// the invoice comes as a PDF file
async function apiPdf(path: string): Promise<Blob> {
  const blob = await (await apiFetch(path)).blob();
  if ((await blob.slice(0, 5).text()) !== "%PDF-") throw new Error("The server did not send a PDF file.");
  return new Blob([blob], { type: "application/pdf" });
}

/* ---------- Event Summary: read from the CSV the server creates ---------- */
const parseCsv = (text: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
};

// blank lines in the CSV separate the sections
const toSections = (rows: string[][]): Section[] => {
  const blocks: string[][][] = [[]];
  rows.forEach((row) => {
    if (row.every((c) => !c.trim())) blocks.push([]);
    else blocks[blocks.length - 1].push(row);
  });

  return blocks.filter((b) => b.length).map((block) => {
    const titled = block[0].filter(Boolean).length === 1;
    const body = titled ? block.slice(1) : block;
    const isList = !titled && body.every((r) => r.length === 2);
    return {
      title: titled ? block[0][0] : isList ? "" : "Table Bookings",
      rows: isList ? body.filter((r) => r[0] !== "Metric") : body,
      isList,
    };
  });
};

const metric = (sections: Section[], label: string) => {
  const row = sections.filter((s) => s.isList).flatMap((s) => s.rows).find((r) => r[0] === label);
  return row?.[1];
};

// amounts used to pre-fill the payslip
const payslipDefaults = (sections: Section[]) => {
  const onGround = sections
    .find((s) => s.title === "On Ground Tickets")
    ?.rows.find((r) => r[0] === "Total Revenue");
  const value = (v?: string) => String(toNumber(v ?? 0));

  return {
    onlineTicket: value(metric(sections, "Total Amount From Online Ticket Sales")),
    onlineTable: value(metric(sections, "Total Amount From Online Table Sales")),
    groundTicket: value(onGround?.[onGround.length - 1]),
    groundTable: value(metric(sections, "Total Amount Collected From Tables At The Gate")),
    paymentLinks: toNumber(metric(sections, "Total Amount Collected Via Payment Links") ?? 0),
  };
};

/* ---------- Invoice: read the text inside the PDF (no extra package) ----------
   Works with the simple text PDFs the backend makes (PDFKit, built-in fonts).
--------------------------------------------------------------------------- */
const inflate = async (bytes: Uint8Array<ArrayBuffer>) => {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new TextDecoder("latin1").decode(await new Response(stream).arrayBuffer());
};

// one PDF string: <48656c6c6f> or (Hello)
const pdfString = (token: string) =>
  token.startsWith("<")
    ? (token.slice(1, -1).match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join("")
    : token.slice(1, -1).replace(/\\(.)/g, "$1");

async function readPdfLines(blob: Blob): Promise<Part[][]> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // one character per byte, so positions in the text match positions in the file
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));

  const words: (Part & { y: number; page: number })[] = [];
  let page = 0;

  for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const start = (match.index ?? 0) + match[0].indexOf("\n") + 1;
    const body = await inflate(bytes.slice(start, start + match[1].length)).catch(() => match[1]);
    const blocks = body.match(/\bBT\b[\s\S]*?\bET\b/g);
    if (!blocks) continue; // a picture or a font, not page text
    page++;

    blocks.forEach((block) => {
      const at = block.match(/(-?[\d.]+)\s+(-?[\d.]+)\s+T[md]\b/);
      const text = (block.match(/<[0-9a-fA-F]*>|\((?:\\.|[^\\)])*\)/g) ?? []).map(pdfString).join("").trim();
      if (at && text) words.push({ text, x: Number(at[1]), y: Number(at[2]), page });
    });
  }

  // top to bottom, and words at the same height form one line
  words.sort((a, b) => a.page - b.page || b.y - a.y);
  const rows: (typeof words)[] = [];
  words.forEach((word) => {
    const row = rows[rows.length - 1];
    if (row && row[0].page === word.page && Math.abs(row[0].y - word.y) < 3) row.push(word);
    else rows.push([word]);
  });

  return rows.map((row) => row.sort((a, b) => a.x - b.x).map(({ text, x }) => ({ text, x })));
}

/* ---------- read values whatever the response nesting is ----------
   The Postman collection has no sample responses, so each field is
   looked up by a few likely names. Once you see the real responses
   in the console, keep only the correct name.
------------------------------------------------------------------- */
const pick = (source: unknown, ...paths: string[]): unknown => {
  for (const path of paths) {
    const value = path.split(".").reduce<unknown>((o, k) => (isObject(o) ? o[k] : undefined), source);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
};

const str = (source: unknown, ...paths: string[]) => String(pick(source, ...paths) ?? "");

const num = (source: unknown, ...paths: string[]): number | undefined => {
  const value = pick(source, ...paths);
  const n = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

const list = (source: unknown, ...paths: string[]): Json[] => {
  const value = Array.isArray(source) ? source : pick(source, ...paths);
  return Array.isArray(value) ? value.filter(isObject) : [];
};

const reportPath = (id: string) => `/club/reports/event-summary/${encodeURIComponent(id)}`;

const toClub = (c: Json): ClubRow => ({ id: str(c, "_id", "id"), name: str(c, "name") });

const toEvent = (e: Json, clubs: ClubRow[]): EventData => {
  const clubValue = pick(e, "clubid", "clubId", "club");
  const clubId = isObject(clubValue) ? str(clubValue, "_id", "id") : String(clubValue ?? "");
  const club = str(clubValue, "name") || clubs.find((c) => c.id === clubId)?.name || "";

  const start = new Date(str(e, "startdatetime", "startDateTime"));
  const end = new Date(str(e, "enddatetime", "endDateTime"));
  const valid = !Number.isNaN(start.getTime());
  const label = (d: Date) =>
    Number.isNaN(d.getTime()) ? "-" : d.toLocaleString("en-IN", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
    });

  return {
    id: str(e, "_id", "id"),
    number: str(e, "eventNumber", "eventnumber", "number"),
    clubId, club,
    name: str(e, "title", "name"),
    date: valid ? formatISO(start) : "",
    time: `${label(start)} – ${label(end)}`,
  };
};

/* ---------- Scanner status (GET .../readiness) ---------- */
const toScanResult = (data: unknown): ScanResult => {
  const rows = list(data, "devices", "scanners", "logins", "operators");
  const scanners = rows.map((d): Scanner => ({
    name: str(d, "deviceName", "name", "email", "loginId") || "Device",
    scans: num(d, "scans", "scanCount", "totalScans") ?? 0,
    synced: pick(d, "synced", "isSynced") === true || num(d, "pendingScans", "pendingSync") === 0,
    closed: pick(d, "closed", "isClosed", "loggedOut") === true || str(d, "status").toUpperCase() === "CLOSED",
  }));

  const flag = pick(data, "ready", "isReady", "canClose");
  const pending = scanners.filter((d) => !d.synced || !d.closed);
  // if the response cannot be read, stay "not ready"
  const ok = typeof flag === "boolean" ? flag : scanners.length > 0 && pending.length === 0;

  const message = ok
    ? "All scanner devices are ready. You can download the report."
    : pending.length
      ? `Scanner devices not ready: ${pending.map((d) => d.name).join(", ")}. Sync and close them before downloading the report.`
      : str(data, "message") || "Could not confirm that the scanner devices are ready.";

  return { ok, message, scanners };
};

/* ---------- loading hooks ---------- */
function useEventList() {
  const [state, setState] = useState<{ loading: boolean; error: string; events: EventData[]; clubs: ClubRow[] }>(
    { loading: true, error: "", events: [], clubs: [] }
  );

  useEffect(() => {
    let active = true;
    Promise.all([apiGet("/club/list"), apiGet("/event/pastEvents")])
      .then(([clubData, eventData]) => {
        const clubs = list(clubData, "clubs", "list", "items").map(toClub);
        const events = list(eventData, "events", "pastEvents", "list", "items").map((e) => toEvent(e, clubs));
        if (active) setState({ loading: false, error: "", events, clubs });
      })
      .catch((error: Error) => {
        if (active) setState({ loading: false, error: error.message, events: [], clubs: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  return state;
}

type Loaded<T> = { key: string; data: T | null; error: string };

// loads one thing for one event: data = null and error = "" means still loading
function useLoad<T>(key: string, load: () => Promise<T>) {
  const [result, setResult] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    if (!key) return;
    let active = true;
    load()
      .then((data) => active && setResult({ key, data, error: "" }))
      .catch((e: Error) => active && setResult({ key, data: null, error: e.message }));
    return () => {
      active = false;
      setResult(null); // never reuse the old event's result
    };
    // "key" says which event to load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return result && result.key === key ? result : { key, data: null, error: "" };
}

const loadSummary = async (eventId: string) => {
  const res = await apiFetch(`${reportPath(eventId)}/download?format=csv`);
  return toSections(parseCsv(await res.text()));
};

const loadInvoice = async (eventId: string): Promise<PdfFile> => {
  const blob = await apiPdf(`${reportPath(eventId)}/invoice`);
  const lines = await readPdfLines(blob).catch((error) => {
    console.warn("[event-report] could not read the invoice text", error);
    return [];
  });
  return { blob, url: URL.createObjectURL(blob), lines };
};

/* ---------- club from the sidebar and login ----------
   - club user with 1 club   : that club opens directly, field is locked
   - club user with 2+ clubs : only those clubs
   - other users             : all clubs
   The sidebar club is applied here. This only controls the screen,
   the API must check it too.
------------------------------------------------------ */

const NO_CLUB = "All Partners"; // no club chosen yet

const clubOption = (name: string, events: EventData[]): Option => {
  const count = events.filter((e) => clubsMatch(e.club, name)).length;
  return {
    value: name,
    label: name,
    description: `${count} event${count === 1 ? "" : "s"}`,
    initials: name.trim().slice(0, 2).toUpperCase(),
  };
};

function useClubAccess(apiClubs: ClubRow[], events: EventData[]) {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [picked, setPicked] = useState<string | null>(null); // chosen on this page

  const restricted = Boolean(isClubRestricted);
  const names: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (restricted && !names.length && user?.club) names.push(user.club);
  if (!restricted && !names.length) names.push(...apiClubs.map((c) => c.name));

  const locked = restricted && names.length === 1;
  const sideClub = names.find((n) => Boolean(selectedClub) && clubsMatch(n, selectedClub)) || NO_CLUB;

  // a new sidebar club replaces whatever was chosen on this page
  const [seen, setSeen] = useState(sideClub);
  if (seen !== sideClub) {
    setSeen(sideClub);
    setPicked(null);
  }

  const allOption: Option = restricted
    ? { value: NO_CLUB, label: "Select club", description: "Your clubs", initials: "MY" }
    : { value: NO_CLUB, label: NO_CLUB, description: "Every club", initials: "AP" };

  return {
    ready: Boolean(user),
    club: locked ? names[0] : picked ?? sideClub,
    locked,
    options: locked
      ? [clubOption(names[0], events)]
      : [allOption, ...names.map((n) => clubOption(n, events))],
    pickClub: setPicked,
  };
}

const FORMATS: Option[] = [
  { value: "xlsx", label: "XLSX", initials: "XL" },
  { value: "csv", label: "CSV", initials: "CS" },
];

/* =====================================================
   MONEY + CALCULATION HELPERS
===================================================== */

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const toNumber = (v: Cell) => Number(String(v).replace(/,/g, "")) || 0;

const money = (n: number) =>
  formatNumber(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const rupees = (n: number) => formatCurrency(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Reads "5 * 1000" or "2000*20%" safely (no eval). Returns null if incomplete.
const calculate = (text: string): number | null => {
  const tokens: string[] = String(text).replace(/[,\s]/g, "").match(/\d+\.?\d*|\.\d+|./g) ?? [];
  if (!tokens.length) return null;
  let i = 0;

  const factor = (): number => {
    const t = tokens[i++];
    if (t === "-") return -factor();
    let value;
    if (t === "(") {
      value = sum();
      if (tokens[i++] !== ")") return NaN;
    } else {
      value = Number(t);
    }
    while (tokens[i] === "%") {
      value /= 100;
      i++;
    }
    return value;
  };

  const product = () => {
    let value = factor();
    while (["*", "x", "X", "/"].includes(tokens[i])) {
      const op = tokens[i++];
      const next = factor();
      value = op === "/" ? value / next : value * next;
    }
    return value;
  };

  function sum(): number {
    let value = product();
    while (tokens[i] === "+" || tokens[i] === "-") {
      const op = tokens[i++];
      const next = product();
      value = op === "+" ? value + next : value - next;
    }
    return value;
  }

  const result = sum();
  return i === tokens.length && Number.isFinite(result) ? round2(result) : null;
};

/* =====================================================
   DOWNLOADS: API files and PDF (no extra packages)
===================================================== */

const save = (data: BlobPart | BlobPart[], name: string, type: string) => {
  const url = URL.createObjectURL(new Blob(Array.isArray(data) ? data : [data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const fileName = (text: string) =>
  String(text).trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();

/* ---------- file sent by the backend ---------- */
async function downloadFromApi(path: string, name: string) {
  const res = await apiFetch(path);
  if ((res.headers.get("content-type") || "").includes("application/json")) {
    throw new Error("The server returned data, not a file. Check the format value this API accepts.");
  }
  save(await res.blob(), name, res.headers.get("content-type") || "application/octet-stream");
}

/* ---------- small PDF writer (A4, y is measured from the top) ---------- */

// Converts your logo file to a JPEG that can be placed in the PDF
const loadLogo = (src: string) =>
  new Promise<Logo | null>((resolve) => {
    if (!src) return resolve(null);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || 300;
        canvas.height = img.naturalHeight || 130;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({
          data: atob(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.src = src;
  });

type TextStyle = { size?: number; bold?: boolean; color?: string; align?: "left" | "right" | "center" };

function createPdf() {
  const ops: string[] = [];
  const measure = document.createElement("canvas").getContext("2d")!;
  let image: Logo | null = null;

  const rgb = (hex: string) =>
    [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");

  const clean = (t: Cell) => String(t).replace(/[–—]/g, "-").replace(/[^\x20-\x7e]/g, "?");

  const widthOf = (t: Cell, size: number, bold?: boolean) => {
    measure.font = `${bold ? "bold " : ""}${size * 10}px Helvetica, Arial, sans-serif`;
    return measure.measureText(clean(t)).width / 10;
  };

  const text = (
    value: Cell, x: number, y: number,
    { size = 8, bold = false, color = "#111111", align = "left" }: TextStyle = {}
  ) => {
    const w = widthOf(value, size, bold);
    const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    const safe = clean(value).replace(/([\\()])/g, "\\$1");
    ops.push(
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg ${left.toFixed(2)} ${842 - y} Td (${safe}) Tj ET`
    );
  };

  const rect = (x: number, y: number, w: number, h: number, fill: string | null, stroke = "#bdbdbd") => {
    if (fill) ops.push(`${rgb(fill)} rg ${x} ${842 - y - h} ${w} ${h} re f`);
    if (stroke) ops.push(`${rgb(stroke)} RG 0.7 w ${x} ${842 - y - h} ${w} ${h} re S`);
  };

  // breaks long text into lines that fit the given width
  const wrap = (value: string, max: number, size: number, bold?: boolean) => {
    const lines = [""];
    String(value).split(" ").forEach((word) => {
      const last = lines[lines.length - 1];
      const next = last ? `${last} ${word}` : word;
      if (last && widthOf(next, size, bold) > max) lines.push(word);
      else lines[lines.length - 1] = next;
    });
    return lines;
  };

  const addImage = (img: Logo, x: number, y: number, w: number, h: number) => {
    image = img;
    ops.push(`q ${w} 0 0 ${h} ${x} ${842 - y - h} cm /Im1 Do Q`);
  };

  const download = (name: string) => {
    const body = ops.join("\n");
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${
        image ? " /XObject << /Im1 7 0 R >>" : ""
      } >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
      `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    ];

    if (image) {
      objects.push(
        `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.data.length} >>\nstream\n${image.data}\nendstream`
      );
    }

    let pdf = "%PDF-1.4\n";
    const offsets = objects.map((obj, i) => {
      const at = pdf.length;
      pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
      return at;
    });

    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

    save(Uint8Array.from(pdf, (c) => c.charCodeAt(0) & 255), name, "application/pdf");
  };

  return { text, rect, wrap, addImage, download };
}

/* ---------- shared PDF text helpers ---------- */

// The built-in PDF font cannot draw Hindi, Japanese etc., so PDFs always use English formats
const PDF_LOCALE = "en-IN";
const pdfMoney = (n: number) =>
  Number(n).toLocaleString(PDF_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const pad = (n: number) => String(n).padStart(2, "0");

const stamp = (d: Date, seconds?: boolean) => {
  const day = d.toLocaleDateString(PDF_LOCALE, { weekday: "short" });
  const date = d.toLocaleDateString(PDF_LOCALE, { day: "2-digit", month: "short", year: "numeric" });
  const time = seconds
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    : d.toLocaleTimeString(PDF_LOCALE, { hour: "2-digit", minute: "2-digit" });
  return `${day}, ${date}, ${time}`;
};

const randomHex = (length: number) =>
  Array.from({ length }, () => Math.floor(Math.random() * 16).toString(16)).join("");

/* ---------- PAYSLIP ---------- */

async function payslipPdf(ev: EventData, slip: Slip, logoSrc: string) {
  const pdf = createPdf();
  const logo = await loadLogo(logoSrc);
  const center = { align: "center" as const };

  if (logo) {
    const scale = Math.min(120 / logo.width, 48 / logo.height);
    const w = logo.width * scale;
    const h = logo.height * scale;
    pdf.addImage(logo, 297.5 - w / 2, 34 + (48 - h) / 2, w, h);
  } else {
    pdf.text("RIZZTIX", 297.5, 66, { ...center, size: 22, bold: true, color: "#f0562f" });
  }

  pdf.text("PAYSLIP", 297.5, 100, { ...center, size: 13, bold: true });
  pdf.text(`${ev.name} (${ev.number})`, 297.5, 116, { ...center, size: 9.5, bold: true });
  pdf.text(ev.time.replace("–", "to"), 297.5, 129, { ...center, size: 8 });
  pdf.text(`Downloaded: ${stamp(new Date())}`, 297.5, 142, { ...center, size: 7, color: "#666666" });

  let y = 153;

  const header = (label: string, value = "") => {
    pdf.rect(63, y, 473, 22, "#5c5c5c", "#5c5c5c");
    pdf.text(label, 71, y + 13, { size: 8, bold: true, color: "#ffffff" });
    pdf.text(value, 528, y + 13, { size: 8, bold: true, color: "#ffffff", align: "right" });
    y += 22;
  };

  // level: 0 = normal, 1 = light total, 2 = dark total
  const row = (label: string, amount: number, note?: string, level = 0) => {
    const h = note ? 32 : level === 2 ? 24 : 22;
    const fill = [null, "#e6e6e6", "#d4d4d4"][level];
    pdf.rect(63, y, 342, h, fill, "#9e9e9e");
    pdf.rect(405, y, 131, h, fill, "#9e9e9e");
    pdf.text(label, 71, y + (note ? 13 : h / 2 + 3), { size: 8, bold: level > 0 });
    if (note) pdf.text(`(${note})`, 71, y + 24, { size: 6.5, color: "#555555" });
    pdf.text(pdfMoney(amount), 528, y + h / 2 + 3, { size: 8, bold: level > 0, align: "right" });
    y += h;
  };

  // lines with a zero amount are left out, like the original payslip
  const optional = (list: [string, keyof Slip, string?][]) =>
    list.forEach(([label, key, note]) => slip[key] !== 0 && row(label, slip[key], note));

  header("Particulars", "Amount");
  optional([
    ["Online ticket sales (ticket price only)", "onlineTicket", "Platform + On-ground link through"],
    ["Online table booking (table price only)", "onlineTable", "Platform + On-ground link through"],
    ["On-ground ticket sales (club collected)", "groundTicket", "Cash, UPI, Card"],
    ["On-ground table booking (club collected)", "groundTable", "Cash, UPI, Card"],
  ]);
  row("Gross Collection", slip.gross, undefined, 1);
  row("Net collection on behalf of client", slip.net, "Gross Collection minus on-ground collection", 2);

  y += 10;
  header("Rizztix Charges");
  optional([
    ["Manpower cost", "manpower"],
    ["MDR charges", "mdr"],
    ["Online ticket sales (booking fee)", "ticketFee", "Online portal + Link through"],
    ["Online table sales (booking fee)", "tableFee", "Online portal + Link through"],
  ]);
  row("SUB TOTAL", slip.subTotal, undefined, 1);
  row("GST (18%)", slip.gst);
  row("Rizztix charges (C)", slip.charges, undefined, 2);

  y += 10;
  row("Total Net Collection", slip.net, "Gross Collection minus on-ground collection", 1);
  row("Final Net Amount with Rizztix (B-C)", slip.payable);
  row("Amount Payable to Client", slip.payable, undefined, 2);

  pdf.text(
    "SYSTEM-GENERATED: CONFIDENTIAL. FOR INTENDED RECIPIENT ONLY. DO NOT SHARE WITHOUT WRITTEN CONSENT",
    297.5, y + 28, { ...center, size: 6.5 }
  );
  pdf.text(`Ref : ${randomHex(24)}`, 297.5, y + 47, { ...center, size: 6.5 });
  pdf.text("1/1", 548, 817, { size: 6.5, color: "#666666", align: "right" });

  pdf.download(`payslip_${fileName(ev.name)}.pdf`);
}

/* keeps the page colours for anything rendered in <body> */
function Portal({ children }: { children: ReactNode }) {
  return createPortal(<div className="er-portal">{children}</div>, document.body);
}

/* =====================================================
   DATE HELPERS
===================================================== */

const fmtDate = (d: string) => {
  if (!d) return "";
  const [year, month, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat(getLocale(), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
};

const parseDate = (value?: string) => {
  if (!value) return new Date();
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const formatISO = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const sameDate = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const quickRanges: { key: string; label: string; get: () => [Date, Date] }[] = [
  {
    key: "today",
    label: "Today",
    get: () => {
      const t = new Date();
      return [t, t];
    },
  },
  {
    key: "7d",
    label: "Last 7 days",
    get: () => {
      const t = new Date();
      return [new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6), t];
    },
  },
  {
    key: "month",
    label: "This month",
    get: () => {
      const t = new Date();
      return [
        new Date(t.getFullYear(), t.getMonth(), 1),
        new Date(t.getFullYear(), t.getMonth() + 1, 0),
      ];
    },
  },
  {
    key: "last",
    label: "Last month",
    get: () => {
      const t = new Date();
      return [
        new Date(t.getFullYear(), t.getMonth() - 1, 1),
        new Date(t.getFullYear(), t.getMonth(), 0),
      ];
    },
  },
];

/* =====================================================
   ICONS
===================================================== */

const Svg = ({ children, className = "", ...rest }: SVGProps<SVGSVGElement>) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    {children}
  </svg>
);

const IconClub = () => (
  <Svg>
    <rect x="4" y="3" width="16" height="18" rx="3" />
    <path d="M9 8h6M9 12h6M10 21v-4h4v4" />
  </Svg>
);

const IconCalendar = () => (
  <Svg>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </Svg>
);

const IconTicket = () => (
  <Svg>
    <path d="M4 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v1.5A1.5 1.5 0 0 0 5.5 19h13a1.5 1.5 0 0 0 1.5-1.5V16a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V6.5A1.5 1.5 0 0 0 18.5 5h-13A1.5 1.5 0 0 0 4 6.5Z" />
    <path d="M14 5v14" strokeDasharray="2 2.4" />
  </Svg>
);

const IconDownload = () => (
  <Svg>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </Svg>
);

const IconChevron = ({ open }: { open: boolean }) => (
  <Svg className={`er-chevron${open ? " is-open" : ""}`}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);

const IconCheck = () => (
  <Svg className="er-check">
    <path d="m5 12.5 4.2 4.2L19 7" />
  </Svg>
);

const IconClose = () => (
  <Svg>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

/* =====================================================
   THEMED SELECT
===================================================== */

function Select({
  label,
  value,
  options,
  onChange,
  placeholder = "Select",
  disabled = false,
  icon,
  onClear,
  hideLabel = false,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  icon?: ReactNode;
  onClear?: () => void;
  hideLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const popoverStyle = useAnchoredPopover(open, close, ref, popRef, {
    minWidth: 200,
  });

  const current = options.find((o) => o.value === value);

  return (
    <div className="er-field">
      {!hideLabel && <span className="er-label">{label}</span>}

      <div className="er-control-wrap">
        <button
          ref={ref}
          type="button"
          className={`er-control${open ? " is-open" : ""}`}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`${label}: ${current ? current.label : placeholder}`}
        >
          <span className="er-icon-badge">
            {current?.initials ? <b>{current.initials}</b> : icon}
          </span>
          <span className={`er-control-text${current ? "" : " is-placeholder"}`}>
            {current ? current.label : placeholder}
          </span>
          <span className="er-control-end">
            <IconChevron open={open} />
          </span>
        </button>

        {onClear && (
          <button
            type="button"
            className="er-clear"
            onClick={onClear}
            aria-label={`Clear ${label}`}
          >
            <IconClose />
          </button>
        )}

        {open && (
        <Portal>
          <div className="er-menu" ref={popRef} style={popoverStyle} role="listbox" aria-label={label}>
            {options.map((o) => {
              const selected = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`er-option${selected ? " is-selected" : ""}`}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  <span className="er-icon-badge er-icon-badge--sm">
                    {o.initials ? <b>{o.initials}</b> : icon}
                  </span>
                  <span className="er-option-copy">
                    <span className="er-option-title">{o.label}</span>
                    {o.description && (
                      <span className="er-option-desc">{o.description}</span>
                    )}
                  </span>
                  {selected && <IconCheck />}
                </button>
              );
            })}
          </div>
        </Portal>
        )}
      </div>
    </div>
  );
}

/* =====================================================
   DATE PICKER
===================================================== */

function DatePicker({ label, value, onChange, rangeStart, rangeEnd }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rangeStart: string;
  rangeEnd: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => parseDate(value));
  const ref = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setIsOpen(false), []);

  const popoverStyle = useAnchoredPopover(isOpen, close, ref, popRef, {
    matchAnchor: false,
  });

  const selectedDate = parseDate(value);
  const today = new Date();

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startOffset = (firstDay.getDay() + 6) % 7; /* Monday first */
  const totalCells = Math.ceil((startOffset + lastDay.getDate()) / 7) * 7;

  const calendarDays = Array.from(
    { length: totalCells },
    (_, i) => new Date(year, month, i - startOffset + 1)
  );

  const weekdays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

  const start = rangeStart ? parseDate(rangeStart) : null;
  const end = rangeEnd ? parseDate(rangeEnd) : null;
  const rangeIsValid = start && end && start <= end;

  const monthTitle = currentMonth.toLocaleDateString(getLocale(), {
    month: "long",
    year: "numeric",
  });

  const shiftMonth = (delta: number) =>
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));

  const pick = (date: Date) => {
    onChange(formatISO(date));
    setIsOpen(false);
  };

  return (
    <div className="er-field">
      <span className="er-label">{label}</span>

      <div className="er-control-wrap">
        <button
          ref={ref}
          type="button"
          className={`er-control${isOpen ? " is-open" : ""}`}
          onClick={() => {
            if (!isOpen) setCurrentMonth(parseDate(value)); // open on the chosen month
            setIsOpen((o) => !o);
          }}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label={`${label} date: ${fmtDate(value)}`}
        >
          <span className="er-icon-badge">
            <IconCalendar />
          </span>
          <span className={`er-control-text${value ? "" : " is-placeholder"}`}>
            {value ? fmtDate(value) : "DD-MM-YYYY"}
          </span>
          <span className="er-control-end">
            <IconChevron open={isOpen} />
          </span>
        </button>

        {isOpen && (
        <Portal>
          <div className="dp" ref={popRef} style={popoverStyle} role="dialog" aria-label={`${label} date picker`}>
            <p className="dp-eyebrow">Select date</p>

            <div className="dp-header">
              <button
                type="button"
                className="dp-nav"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <Svg>
                  <path d="m15 6-6 6 6 6" />
                </Svg>
              </button>

              <h3 className="dp-title">{monthTitle}</h3>

              <button
                type="button"
                className="dp-nav"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <Svg>
                  <path d="m9 6 6 6-6 6" />
                </Svg>
              </button>
            </div>

            <div className="dp-weekdays">
              {weekdays.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div className="dp-grid">
              {calendarDays.map((date, index) => {
                const iso = formatISO(date);
                const isOutside = date.getMonth() !== month;
                const isSelected = sameDate(date, selectedDate);
                const isToday = sameDate(date, today);
                const isRangeStart = rangeIsValid && sameDate(date, start!);
                const isRangeEnd = rangeIsValid && sameDate(date, end!);
                const isInRange = rangeIsValid && date > start! && date < end!;

                const classes = [
                  "dp-day",
                  isOutside && "is-outside",
                  isToday && "is-today",
                  isSelected && "is-selected",
                  isInRange && "in-range",
                  isRangeStart && "range-start",
                  isRangeEnd && "range-end",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <button
                    key={`${iso}-${index}`}
                    type="button"
                    className={classes}
                    onClick={() => pick(date)}
                    aria-label={date.toLocaleDateString(getLocale(), { dateStyle: "full" })}
                    aria-pressed={isSelected}
                  >
                    <span className="dp-day-num">{date.getDate()}</span>
                  </button>
                );
              })}
            </div>

            <p className="dp-footer">
              {value ? `Selected: ${fmtDate(value)}` : "Choose a date"}
            </p>
          </div>
        </Portal>
        )}
      </div>
    </div>
  );
}

/* =====================================================
   PAYSLIP
===================================================== */

function MoneyInput({ label, value, onChange, onDone }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onDone?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="er-money">
      <span>₹</span>
      <input
        inputMode="decimal"
        aria-label={label}
        value={editing ? value : money(toNumber(value))}
        onFocus={(e) => {
          setEditing(true);
          const el = e.target;
          requestAnimationFrame(() => el.select());
        }}
        onBlur={() => {
          setEditing(false);
          onDone?.();
        }}
        onChange={(e) => {
          const [whole, ...rest] = e.target.value.replace(/[^\d.]/g, "").split(".");
          onChange(rest.length ? `${whole}.${rest.join("")}` : whole);
        }}
      />
    </div>
  );
}

function Row({ title, note, total, children, highlight }: {
  title: string;
  note: string;
  total?: number;
  children?: ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className={`er-row${highlight ? " is-highlight" : ""}`}>
      <div>
        <b>{title}</b>
        <small>{note}</small>
      </div>
      <div className="er-row-value">
        {total !== undefined ? <output>{rupees(total)}</output> : children}
      </div>
    </div>
  );
}

function PayslipPanel({ event, sections, onDownload }: {
  event: EventData;
  sections: Section[];
  onDownload: (event: EventData, slip: Slip) => Promise<void>;
}) {
  const [defaults] = useState(() => payslipDefaults(sections));
  const [values, setValues] = useState(() => ({
    onlineTicket: defaults.onlineTicket,
    onlineTable: defaults.onlineTable,
    groundTicket: defaults.groundTicket,
    groundTable: defaults.groundTable,
    manpower: "0",
    mdr: "0",
    ticketFee: "0",
    tableFee: "0",
  }));
  const [formula, setFormula] = useState({ manpower: "", mdr: "" });
  type ValueKey = keyof typeof values;
  type FormulaKey = keyof typeof formula;
  const [gstTyped, setGstTyped] = useState<string | null>(null); // null = automatic 18%
  const [busy, setBusy] = useState(false);

  const set = (key: ValueKey) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  const applyFormula = (key: FormulaKey, text: string) => {
    setFormula((f) => ({ ...f, [key]: text }));
    if (!text.trim()) return set(key)("0");
    const result = calculate(text);
    if (result !== null && result >= 0) set(key)(String(result));
  };

  const n = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, toNumber(v)])) as Record<ValueKey, number>;
  const gross = round2(n.onlineTicket + n.onlineTable + n.groundTicket + n.groundTable);
  const net = round2(gross - n.groundTicket - n.groundTable);
  const subTotal = round2(n.manpower + n.mdr + n.ticketFee + n.tableFee);
  const gst = gstTyped === null ? round2(subTotal * 0.18) : toNumber(gstTyped);
  const charges = round2(subTotal + gst);
  const payable = round2(net - charges);

  const collection: [ValueKey, string, string][] = [
    ["onlineTicket", "Online Ticket Sales (Ticket Price Only)", "Platform + On-ground link through"],
    ["onlineTable", "Online Table Booking (Table Price Only)", "Platform + On-ground link through"],
    ["groundTicket", "On-ground Ticket Sales (Club Collected)", "Cash, UPI, Card"],
    ["groundTable", "On-ground Table Booking (Club Collected)", "Cash, UPI, Card"],
  ];

  const formulas: [FormulaKey, string, string, string][] = [
    ["manpower", "Manpower Cost", "Filled from the calculation below. You can still type an amount.", "5 * 1000"],
    ["mdr", "MDR Charges", "Entered by admin. Filled from the calculation below.", "2000*20%"],
  ];

  const bookingFees: [ValueKey, string, string][] = [
    ["ticketFee", "Online Ticket Sales (Booking Fee)", "Online portal + link through. Booking fee on online ticket sales and ticket payment links, excluding GST."],
    ["tableFee", "Online Table Sales (Booking Fee)", "Online portal + link through. Booking fee on online table sales and table payment links, excluding GST."],
  ];

  const download = async () => {
    setBusy(true);
    try {
      await onDownload(event, { ...n, gross, net, subTotal, gst, charges, payable });
    } finally {
      setBusy(false);
    }
  };

  const downloadButton = (
    <button type="button" className="er-download-button" onClick={download} disabled={busy}>
      {busy ? <i className="er-spinner" /> : <IconDownload />}
      {busy ? "Downloading..." : "Download Payslip"}
    </button>
  );

  return (
    <div className="er-view">
      <div className="er-view-head">
        <h3>Payslip</h3>
        {downloadButton}
      </div>

      <p className="er-scan">
        Sales amounts are filled from the event summary. Enter manpower, MDR and booking fees before you download.
        {defaults.paymentLinks > 0 && ` Payment links (${rupees(defaults.paymentLinks)}) are not added to the sales lines.`}
      </p>

      <div className="er-panel er-event-info">
        <b>{event.name}</b>
        <small>Event Number: {event.number}</small>
        <small>{event.time}</small>
      </div>

      <section className="er-panel">
        <h4>Collection</h4>
        {collection.map(([key, title, note]) => (
          <Row key={key} title={title} note={note}>
            <MoneyInput label={title} value={values[key]} onChange={set(key)} />
          </Row>
        ))}
        <Row title="Gross Collection" note="Sum of the four sales lines" total={gross} />
        <Row
          title="Net Collection On Behalf Of Client"
          note="Gross collection minus on-ground ticket and on-ground table"
          total={net}
        />
      </section>

      <section className="er-panel">
        <h4>Charges</h4>
        {formulas.map(([key, title, note, example]) => (
          <Row key={key} title={title} note={note}>
            <MoneyInput
              label={title}
              value={values[key]}
              onChange={(v) => {
                set(key)(v);
                setFormula((f) => ({ ...f, [key]: "" }));
              }}
            />
            <input
              className={`er-formula${
                formula[key] && calculate(formula[key]) === null ? " has-error" : ""
              }`}
              aria-label={`${title} calculation`}
              placeholder={example}
              value={formula[key]}
              onChange={(e) => applyFormula(key, e.target.value)}
            />
          </Row>
        ))}
        {bookingFees.map(([key, title, note]) => (
          <Row key={key} title={title} note={note}>
            <MoneyInput label={title} value={values[key]} onChange={set(key)} />
          </Row>
        ))}
        <Row title="Sub Total" note="Manpower + MDR + both booking fees" total={subTotal} />
        <Row title="GST (18%)" note="18% of sub total until a GST amount is typed">
          <MoneyInput
            label="GST"
            value={gstTyped === null ? String(gst) : gstTyped}
            onChange={setGstTyped}
            onDone={() => setGstTyped((v) => (v === "" ? null : v))}
          />
        </Row>
        <Row title="Rizztix Charges (C)" note="Sub total + GST" total={charges} />
      </section>

      <section className="er-panel">
        <h4>Payable</h4>
        <Row title="Total Net Collection" note="Gross collection minus on-ground collection" total={net} />
        <Row
          title="Amount Payable To Client"
          note="Total net collection minus Rizztix charges"
          total={payable}
          highlight
        />
      </section>

      <div className="er-paybar">
        <div>
          <span>Amount Payable To Client</span>
          <strong>{rupees(payable)}</strong>
        </div>
        {downloadButton}
      </div>
    </div>
  );
}

/* =====================================================
   EVENT SUMMARY + INVOICE VIEWS
===================================================== */

const Lines = ({ rows }: { rows: string[][] }) =>
  rows.map(([label, value], i) => (
    <div className="er-line" key={`${label}-${i}`}>
      <span>{label}</span>
      <b>{value || "-"}</b>
    </div>
  ));

// inline styles only, so EventEndReport.css stays as it is
const cellStyle: CSSProperties = {
  padding: "8px 10px", textAlign: "left", whiteSpace: "nowrap", borderBottom: "1px solid rgba(128,128,128,.25)",
};

function DataTable({ rows }: { rows: string[][] }) {
  const [head = [], ...body] = rows;
  return (
    <div style={{ overflowX: "auto", maxWidth: "100%" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>{head.map((h, i) => <th key={i} style={cellStyle}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>{head.map((_, j) => <td key={j} style={cellStyle}>{r[j] ?? ""}</td>)}</tr>
          ))}
          {body.length === 0 && (
            <tr><td style={cellStyle} colSpan={head.length}>No records</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function SummaryView({ sections, format, onFormat, scan, checking, onCheck, onDownload, busy }: {
  sections: Section[];
  format: Format;
  onFormat: (v: Format) => void;
  scan?: ScanResult;
  checking: boolean;
  onCheck: () => void;
  onDownload: () => void;
  busy: boolean;
}) {
  return (
    <div className="er-view" style={{ minWidth: 0 }}>
      <div className="er-view-head">
        <h3>Summary Of Event</h3>
        <div className="er-view-actions">
          <div className="er-format">
            <Select label="File format" hideLabel value={format} options={FORMATS} onChange={(v) => onFormat(v as Format)} />
          </div>
          <button type="button" className="er-action" onClick={onCheck} disabled={checking}>
            {checking && <i className="er-spinner" />}
            {checking ? "Checking..." : "Check Scanner Status"}
          </button>
          <button type="button" className="er-download-button" onClick={onDownload} disabled={!scan?.ok || busy}>
            <IconDownload />
            Download Event Summary
          </button>
        </div>
      </div>

      <p className={`er-scan${scan ? (scan.ok ? " is-ok" : " is-bad") : ""}`} role="status">
        {scan
          ? scan.message
          : 'Press "Check Scanner Status" first. Download opens when all scanner devices are ready.'}
      </p>

      {sections.map((s, i) => (
        <div className="er-panel" key={i} style={{ minWidth: 0 }}>
          {s.title && <h4>{s.title}</h4>}
          {s.isList ? <Lines rows={s.rows} /> : <DataTable rows={s.rows} />}
        </div>
      ))}
    </div>
  );
}

/* splits the invoice lines into panels, the same way the PDF is laid out */
function InvoiceContent({ lines }: { lines: Part[][] }) {
  const blocks: { type: "lines" | "party"; lines: Part[][] }[] = [{ type: "lines", lines: [] }];

  // the panel already has its own "Tax Invoice" heading
  lines.filter((l) => !(l.length === 1 && /^(tax invoice|rizztix)$/i.test(l[0].text))).forEach((line) => {
    const first = line[0]?.text ?? "";
    if (/^invoice issued by/i.test(first)) blocks.push({ type: "party", lines: [] });
    else if (/^(description|taxable amount)/i.test(first)) {
      const last = blocks[blocks.length - 1];
      // the "Taxable amount" heading and its table stay together
      if (!(last.lines.length === 1 && /^taxable/i.test(last.lines[0][0].text))) {
        blocks.push({ type: "lines", lines: [] });
      }
    }
    blocks[blocks.length - 1].lines.push(line);
  });

  return blocks.filter((b) => b.lines.length).map((block, i) => {
    if (block.type === "party") {
      const split = (block.lines[0][1]?.x ?? 300) - 5;
      return (
        <div className="er-parties" key={i}>
          {[false, true].map((right) => (
            <div className="er-panel er-party" key={String(right)}>
              {block.lines.flatMap((l) => l.filter((p) => (p.x >= split) === right)).map((p, j) =>
                j === 0 ? <small key={j}>{p.text}</small>
                  : j === 1 ? <b key={j}>{p.text}</b>
                  : <span key={j}>{p.text}</span>
              )}
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="er-panel" key={i}>
        {block.lines.map((line, j) => {
          // "Label: value" is shown like the other rows
          const single = line.length === 1 ? line[0].text.match(/^([^:]+):\s+(.+)$/) : null;
          const cells = single ? [single[1], single[2]] : line.map((p) => p.text);
          const total = /^(total|net payable)/i.test(cells[0]);

          return cells.length === 1 ? (
            <h4 key={j}>{cells[0]}</h4>
          ) : (
            <div className={`er-line${total ? " is-total" : ""}`} key={j}>
              <span>{cells[0]}</span>
              <b>{cells.slice(1).join(" ")}</b>
            </div>
          );
        })}
      </div>
    );
  });
}

function InvoiceView({ invoice, onDownload }: { invoice: PdfFile; onDownload: () => void }) {
  return (
    <div className="er-view" style={{ minWidth: 0 }}>
      <div className="er-view-head">
        <h3>Tax Invoice</h3>
        <div className="er-view-actions">
          <a className="er-action" href={invoice.url} target="_blank" rel="noreferrer">
            Open PDF
          </a>
          <button type="button" className="er-download-button" onClick={onDownload}>
            <IconDownload />
            Download Invoice
          </button>
        </div>
      </div>

      {invoice.lines.length ? (
        <InvoiceContent lines={invoice.lines} />
      ) : (
        <p className="er-scan is-bad">
          The invoice details could not be read from this PDF. Use Open PDF or Download Invoice.
        </p>
      )}
    </div>
  );
}

const TABS = [
  ["summary", "Event Summary"],
  ["invoice", "Invoice"],
  ["payslip", "Payslip"],
];

/* =====================================================
   TOAST (top centre)
===================================================== */

function Toast({ toast, onClose }: { toast: ToastData; onClose: () => void }) {
  return (
    <Portal>
      <div className={`er-toast${toast.ok ? " is-ok" : ""}`} role={toast.ok ? "status" : "alert"}>
        <i aria-hidden="true">{toast.ok ? <IconCheck /> : "!"}</i>
        <span>{toast.message}</span>
        <button type="button" onClick={onClose} aria-label="Close message">
          <IconClose />
        </button>
      </div>
    </Portal>
  );
}

/* =====================================================
   PAGE
   The report uses today's date, so it is drawn in the
   browser only. This keeps the Next.js build from failing.
===================================================== */
const subscribe = () => () => {};

export default function EventEndReportPage() {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  return inBrowser ? <EventEndReport /> : <div className="event-end-page" />;
}

function EventEndReport() {
  const { loading, error: listError, events, clubs: apiClubs } = useEventList();
  const { ready, club, locked, options: clubs, pickClub: setClub } = useClubAccess(apiClubs, events);
  const [fromDate, setFromDate] = useState(() => formatISO(quickRanges[2].get()[0]));
  const [toDate, setToDate] = useState(() => formatISO(quickRanges[2].get()[1]));
  const [selectedEvent, setSelectedEvent] = useState("");
  const [tab, setTab] = useState("summary");
  const [format, setFormat] = useState<Format>("csv");
  const [busy, setBusy] = useState(false);
  const [checkingId, setCheckingId] = useState("");
  const [scans, setScans] = useState<Record<string, ScanResult>>({}); // scanner result by event id
  const [toast, setToast] = useState<ToastData | null>(null);

  const clubSelected = club !== NO_CLUB;

  const available = events
    .filter((e) => clubsMatch(e.club, club) && e.date >= fromDate && e.date <= toDate)
    .sort((a, b) => b.date.localeCompare(a.date));

  // the newest event opens automatically
  const current = available.find((e) => e.id === selectedEvent) || available[0];
  const eventId = current?.id ?? "";
  const summary = useLoad(eventId, () => loadSummary(eventId));
  const [invoiceTry, setInvoiceTry] = useState(0); // "Try again" reloads the invoice
  const invoice = useLoad(eventId && `${eventId}:${invoiceTry}`, () => loadInvoice(eventId));

  // free the old PDF when another one is loaded
  const invoiceUrl = invoice.data?.url;
  useEffect(() => {
    if (!invoiceUrl) return;
    return () => URL.revokeObjectURL(invoiceUrl);
  }, [invoiceUrl]);

  const changeFrom = (date: string) => {
    setFromDate(date);
    if (date > toDate) setToDate(date);
  };

  const changeTo = (date: string) => {
    setToDate(date);
    if (date < fromDate) setFromDate(date);
  };

  const applyQuickRange = (range: (typeof quickRanges)[number]) => {
    const [s, e] = range.get();
    setFromDate(formatISO(s));
    setToDate(formatISO(e));
  };

  const resetFilters = () => {
    setClub(null); // back to the sidebar club
    setSelectedEvent("");
    applyQuickRange(quickRanges[2]);
  };

  // hide the message after a few seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // one place for loading state and error messages
  const runAction = async (task: () => unknown) => {
    setBusy(true);
    setToast(null);
    try {
      await task();
    } catch (error) {
      setToast({ ok: false, message: error instanceof Error ? error.message : "Download failed. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const checkScanners = async () => {
    const ev = current;
    setCheckingId(ev.id);
    try {
      const result = toScanResult(await apiGet(`${reportPath(ev.id)}/readiness`));
      setScans((all) => ({ ...all, [ev.id]: result }));
    } catch (error) {
      setToast({ ok: false, message: error instanceof Error ? error.message : "Could not check the scanners." });
    } finally {
      setCheckingId("");
    }
  };

  const handleDownload = () =>
    runAction(() =>
      downloadFromApi(
        `${reportPath(current.id)}/download?format=${format}`,
        `${fileName(current.name)}-summary.${format}`
      )
    );

  // the same file that is shown on screen, so the invoice number stays the same
  const handleInvoice = () => {
    if (invoice.data) save(invoice.data.blob, `tax_invoice_${fileName(current.name)}.pdf`, "application/pdf");
  };

  const handlePayslip = (ev: EventData, slip: Slip) => runAction(() => payslipPdf(ev, slip, LOGO_SRC));

  const activeRangeKey = quickRanges.find((r) => {
    const [s, e] = r.get();
    return formatISO(s) === fromDate && formatISO(e) === toDate;
  })?.key;

  if (!ready) return <div className="event-end-page" />;

  return (
    <div className="event-end-page">
      {/* HEADER */}
      <header className="er-header">
        <h2>
          Event End <span>Report</span>
        </h2>
        <p className="er-subtitle">
          {clubSelected
            ? `${club} · ${fmtDate(fromDate)} to ${fmtDate(toDate)}`
            : "Choose a club to begin"}
        </p>
      </header>

      {/* FILTERS */}
      <section className="er-card er-filters" aria-label="Filters">
        <div className="er-club-field">
          <Select
            label="Club (Admin)"
            value={club}
            options={clubs}
            onChange={(value) => {
              setClub(value);
              setSelectedEvent("");
            }}
            icon={<IconClub />}
            disabled={locked}
            onClear={clubSelected && !locked ? () => setClub(NO_CLUB) : undefined}
          />
        </div>

        {clubSelected ? (
          <>
            <div className="er-date-fields">
              <DatePicker label="From" value={fromDate} onChange={changeFrom} rangeStart={fromDate} rangeEnd={toDate} />
              <DatePicker label="To" value={toDate} onChange={changeTo} rangeStart={fromDate} rangeEnd={toDate} />
            </div>

            <div className="er-actions">
              <div className="er-pills">
                {quickRanges.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    className={`er-pill${activeRangeKey === r.key ? " is-active" : ""}`}
                    aria-pressed={activeRangeKey === r.key}
                    onClick={() => applyQuickRange(r)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <button type="button" className="er-reset" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          </>
        ) : (
          <p className="er-hint">
            <i />
            Select a club to load its completed events.
          </p>
        )}
      </section>

      {clubSelected && (
        <div className="er-layout">
          {/* EVENT LIST */}
          <section className="er-card er-list" aria-label="Completed events">
            <h3>Completed Events</h3>

            {available.map((e) => (
              <button
                key={e.id}
                type="button"
                className="er-event"
                aria-pressed={current?.id === e.id}
                onClick={() => setSelectedEvent(e.id)}
              >
                <span className="er-icon-badge">
                  <IconTicket />
                </span>
                <span>
                  <b>{e.name}</b>
                  <small>{fmtDate(e.date)}</small>
                </span>
              </button>
            ))}

            {available.length === 0 && (
              <p className="er-note">
                {loading ? "Loading events..." : listError || "No completed events in this date range."}
              </p>
            )}
          </section>

          {/* REPORT */}
          {current && (
            <section className="er-card er-report" aria-label="Reports" style={{ minWidth: 0 }}>
              <div className="er-tabs" role="group" aria-label="Choose report">
                {TABS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
                    {label}
                  </button>
                ))}
              </div>

              {tab === "summary" && !summary.data && (
                <p className={`er-scan${summary.error ? " is-bad" : ""}`} role="status">
                  {summary.error || "Loading summary..."}
                </p>
              )}

              {tab === "summary" && summary.data && (
                <SummaryView
                  sections={summary.data}
                  format={format}
                  onFormat={setFormat}
                  scan={scans[current.id]}
                  checking={checkingId === current.id}
                  onCheck={checkScanners}
                  onDownload={handleDownload}
                  busy={busy}
                />
              )}

              {tab === "invoice" && !invoice.data && (
                <div className="er-view">
                  <p className={`er-scan${invoice.error ? " is-bad" : ""}`} role="status">
                    {invoice.error ? `Invoice not loaded: ${invoice.error}` : "Loading invoice..."}
                  </p>
                  {invoice.error && (
                    <button type="button" className="er-action" onClick={() => setInvoiceTry((t) => t + 1)}>
                      Try again
                    </button>
                  )}
                </div>
              )}

              {tab === "invoice" && invoice.data && (
                <InvoiceView invoice={invoice.data} onDownload={handleInvoice} />
              )}

              {/* stays mounted, so typed amounts are kept when you switch tabs */}
              {(summary.data || summary.error) && (
                <div hidden={tab !== "payslip"}>
                  <PayslipPanel
                    key={current.id}
                    event={current}
                    sections={summary.data ?? []}
                    onDownload={handlePayslip}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
