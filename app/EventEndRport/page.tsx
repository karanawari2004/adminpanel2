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
type SummaryKey =
  | "onlineTicket" | "onlineTable" | "paymentLinks" | "offlineTicket"
  | "cashOnGround" | "linkOnGround" | "tablesAtGate" | "totalByRizztix";
type EventData = {
  id: string; number: number; club: string; name: string; date: string; time: string; startTime: string;
  location?: string;
  invoiceNumber?: string;
  links?: { amount: number; fee: number };
  sales: { onlineTicket: number; onlineTable: number; groundTicket: number; groundTable: number };
  fees: { ticket: number; table: number };
  summary?: Partial<Record<SummaryKey, number>>;
  scanners: Scanner[];
};
type Format = "xlsx" | "csv";
type Cell = string | number;
type Option = { value: string; label: string; initials?: string; description?: string };
type Billing = { name: string; address: string[]; state: string; gstin: string; pan: string };
type Logo = { data: string; width: number; height: number };
type Slip = Record<
  | "onlineTicket" | "onlineTable" | "groundTicket" | "groundTable" | "manpower" | "mdr"
  | "ticketFee" | "tableFee" | "gross" | "net" | "subTotal" | "gst" | "charges" | "payable",
  number
>;
type InvoiceMeta = { number: string; issued: string };
type ScanResult = { ok: boolean; message: string; scanners: Scanner[] };
type ToastData = { ok: boolean; message: string };

// logo for the payslip PDF, for example "/logo.png" from the public folder
const LOGO_SRC = "";

// replace with your API call
async function apiCheckScanners(event: EventData): Promise<Scanner[]> {
  return event.scanners;
}

/* =====================================================
   DATA
===================================================== */

// DUMMY DATA: replace with your API responses
// "summary" holds the Event Summary amounts. Send them from your backend.
// Optional: "location" and "invoiceNumber".
const completedEvents: EventData[] = [
  {
    id: "ev-255", number: 255, club: "Thalaasa", name: "Goa Sunsplash", date: "2026-12-01",
    time: "01 Dec 2026, 03:05 PM – 01 Dec 2026, 04:41 PM",
    startTime: "15:05:00",
    links: { amount: 23000, fee: 606 }, // part of the online table figures
    sales: { onlineTicket: 0, onlineTable: 57000, groundTicket: 0, groundTable: 33000 },
    fees: { ticket: 0, table: 1608 },
    summary: { onlineTicket: 0, onlineTable: 34000, paymentLinks: 23000, offlineTicket: 0, cashOnGround: 0, linkOnGround: 0, tablesAtGate: 33000, totalByRizztix: 57000 },
    scanners: [
      { name: "Gate 1", scans: 142, synced: true, closed: true },
      { name: "Gate 2", scans: 97, synced: true, closed: true },
    ],
  },
  {
    id: "ev-256", number: 256, club: "Thalaasa", name: "After Dark", date: "2026-12-03",
    time: "03 Dec 2026, 08:00 PM – 04 Dec 2026, 01:00 AM",
    startTime: "20:00:00",
    sales: { onlineTicket: 24500, onlineTable: 18000, groundTicket: 12000, groundTable: 9000 },
    fees: { ticket: 735, table: 540 },
    summary: { onlineTicket: 24500, onlineTable: 18000, paymentLinks: 0, offlineTicket: 0, cashOnGround: 12000, linkOnGround: 0, tablesAtGate: 9000, totalByRizztix: 42500 },
    scanners: [
      { name: "Main Entry", scans: 210, synced: true, closed: true },
      { name: "VIP Entry", scans: 38, synced: false, closed: false },
    ],
  },
  {
    id: "ev-257", number: 257, club: "Goa Club", name: "Sunset Sessions", date: "2026-12-02",
    time: "02 Dec 2026, 05:00 PM – 02 Dec 2026, 11:00 PM",
    startTime: "17:00:00",
    sales: { onlineTicket: 41000, onlineTable: 22000, groundTicket: 15500, groundTable: 0 },
    fees: { ticket: 1230, table: 660 },
    summary: { onlineTicket: 41000, onlineTable: 22000, paymentLinks: 0, offlineTicket: 0, cashOnGround: 15500, linkOnGround: 0, tablesAtGate: 0, totalByRizztix: 63000 },
    scanners: [{ name: "Front Gate", scans: 305, synced: true, closed: true }],
  },
  {
    id: "ev-258", number: 258, club: "Rizztixx", name: "Bass Night", date: "2026-12-03",
    time: "03 Dec 2026, 09:00 PM – 04 Dec 2026, 02:00 AM",
    startTime: "21:00:00",
    sales: { onlineTicket: 32000, onlineTable: 15000, groundTicket: 8000, groundTable: 11000 },
    fees: { ticket: 960, table: 450 },
    summary: { onlineTicket: 32000, onlineTable: 15000, paymentLinks: 0, offlineTicket: 0, cashOnGround: 8000, linkOnGround: 0, tablesAtGate: 11000, totalByRizztix: 47000 },
    scanners: [{ name: "Door A", scans: 188, synced: true, closed: true }],
  },
  {
    id: "ev-259", number: 259, club: "Sunset Lounge", name: "Golden Hour", date: "2026-12-05",
    time: "05 Dec 2026, 05:00 PM – 05 Dec 2026, 10:00 PM",
    startTime: "17:00:00",
    sales: { onlineTicket: 18000, onlineTable: 9000, groundTicket: 6000, groundTable: 4000 },
    fees: { ticket: 540, table: 270 },
    summary: { onlineTicket: 18000, onlineTable: 9000, paymentLinks: 0, offlineTicket: 0, cashOnGround: 6000, linkOnGround: 0, tablesAtGate: 4000, totalByRizztix: 27000 },
    scanners: [{ name: "Deck Gate", scans: 120, synced: true, closed: true }],
  },
];

// PLACEHOLDER billing details: load the real ones from your API
const ISSUER = {
  name: "TIXXRIZZ CORPORATION PRIVATE LIMITED",
  address: ["Registered office address line 1", "Pune - 000000"],
  state: "Maharashtra",
  gstin: "XXXXXXXXXXXXXXX",
  pan: "XXXXXXXXXX",
};

const billing = (name: string, state: string): Billing => ({
  name,
  address: [state],
  state,
  gstin: "XXXXXXXXXXXXXXX",
  pan: "XXXXXXXXXX",
});

const CLUB_BILLING: Record<string, Billing> = {
  Thalaasa: billing("Thalaasa", "Goa"),
  "Goa Club": billing("Goa Club", "Goa"),
  Rizztixx: billing("Rizztixx", "Maharashtra"),
  "Sunset Lounge": billing("Sunset Lounge", "Goa"),
};

/* ---------- club from the sidebar and login ----------
   - club user with 1 club   : that club opens directly, field is locked
   - club user with 2+ clubs : only those clubs
   - other users             : all clubs
   The sidebar club is applied here. This only controls the screen,
   the API must check it too.
------------------------------------------------------ */

const NO_CLUB = "All Partners"; // no club chosen yet

const eventCount = (club: string) => completedEvents.filter((e) => clubsMatch(e.club, club)).length;

const clubOption = (name: string): Option => ({
  value: name,
  label: name,
  description: `${eventCount(name)} event${eventCount(name) === 1 ? "" : "s"}`,
  initials: name.trim().slice(0, 2).toUpperCase(),
});

function useClubAccess() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [picked, setPicked] = useState<string | null>(null); // chosen on this page

  const names: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (isClubRestricted && !names.length && user?.club) names.push(user.club);

  const restricted = Boolean(isClubRestricted);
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
    options: locked ? [clubOption(names[0])] : [allOption, ...names.map(clubOption)],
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

const SALES_FIELDS: [SummaryKey, string][] = [
  ["onlineTicket", "Total Amount From Online Ticket Sales"],
  ["onlineTable", "Total Amount From Online Table Sales"],
  ["paymentLinks", "Total Amount Collected Via Payment Links"],
  ["offlineTicket", "Total Amount From Offline Ticket Sales"],
  ["cashOnGround", "Total Amount From On Ground Sales By Cash"],
  ["linkOnGround", "Total Amount From On Ground Sales By Link"],
  ["tablesAtGate", "Total Amount Collected From Tables At The Gate"],
];

// one source for both the screen and the downloaded file
const summaryData = (ev: EventData) => {
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const dmy = (iso: string) => iso.split("-").reverse().join("-");

  return {
    info: [
      ["Event Name", ev.name],
      ["Club", ev.club],
      ["Location", ev.location || "-"],
      ["Event Start Date", `${dmy(ev.date)}, ${ev.startTime}`],
      ["Report Download Date", `${dmy(formatISO(now))}, ${time}`],
    ] as [string, Cell][],
    devices: [
      ["Total Scanner Devices Added", ev.scanners.length],
      ["Devices Used During Event", ev.scanners.filter((d) => d.scans > 0).length],
    ] as [string, Cell][],
    sales: SALES_FIELDS.map(([key, label]): [string, Cell] => [label, ev.summary?.[key] ?? "-"]),
    total: ["Total Sale Amount Collected By Rizztix", ev.summary?.totalByRizztix ?? "-"] as [string, Cell],
  };
};

const summaryRows = (ev: EventData): Cell[][] => {
  const d = summaryData(ev);
  return [
    ["Summary Of Event"], [],
    ["Metric", "Value"], ...d.info, [],
    ...d.devices, [],
    ...d.sales, d.total,
  ];
};

/* =====================================================
   DOWNLOADS: CSV, XLSX and PDF (no extra packages)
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

/* ---------- CSV ---------- */
function downloadCsv(name: string, rows: Cell[][]) {
  // text starting with = + - @ would run as a formula in Excel ("-" alone is fine)
  const safe = (v: Cell) => (typeof v === "string" && /^[=+\-@]./.test(v) ? `'${v}` : String(v));
  const cell = (v: Cell) => `"${safe(v).replace(/"/g, '""')}"`;
  save("\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), name, "text/csv;charset=utf-8");
}

/* ---------- XLSX (one sheet, zipped without compression) ---------- */
const crc32 = (bytes: Uint8Array) => {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
};

const zip = (files: Record<string, string>) => {
  const enc = new TextEncoder();
  const le = (n: number, size: number) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  Object.entries(files).forEach(([path, text]) => {
    const name = enc.encode(path);
    const data = enc.encode(text);
    const meta = [...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(33, 2), ...le(crc32(data), 4),
      ...le(data.length, 4), ...le(data.length, 4), ...le(name.length, 2), ...le(0, 2)];
    const local = new Uint8Array([...le(0x04034b50, 4), ...le(20, 2), ...meta]);

    parts.push(local, name, data);
    central.push(
      new Uint8Array([...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), ...meta,
        ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(offset, 4)]),
      name
    );
    offset += local.length + name.length + data.length;
  });

  const count = Object.keys(files).length;
  const size = central.reduce((sum, p) => sum + p.length, 0);
  const end = new Uint8Array([...le(0x06054b50, 4), ...le(0, 4), ...le(count, 2), ...le(count, 2),
    ...le(size, 4), ...le(offset, 4), ...le(0, 2)]);

  return [...parts, ...central, end];
};

function downloadXlsx(name: string, rows: Cell[][]) {
  const esc = (v: Cell) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sheet = rows
    .map(
      (r) =>
        `<row>${r
          .map((v) =>
            typeof v === "number"
              ? `<c><v>${v}</v></c>`
              : `<c t="inlineStr"><is><t>${esc(v)}</t></is></c>`
          )
          .join("")}</row>`
    )
    .join("");

  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";

  const parts = zip({
    "[Content_Types].xml": `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/></Types>`,
    "_rels/.rels": `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": `${head}<worksheet xmlns="${main}"><cols><col min="1" max="1" width="50" customWidth="1"/><col min="2" max="2" width="40" customWidth="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`,
  });

  const blob = new Blob(parts);
  save(blob, name, `${type}.sheet`);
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
const pdfDate = (iso: string) =>
  parseDate(iso).toLocaleDateString(PDF_LOCALE, { day: "2-digit", month: "2-digit", year: "numeric" });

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

const inWords = (amount: number) => {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const words = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return `${tens[Math.floor(n / 10)]} ${ones[n % 10]}`.trim();
    const [size, name]: [number, string] =
      n >= 10000000 ? [10000000, "Crore"] : n >= 100000 ? [100000, "Lakh"]
        : n >= 1000 ? [1000, "Thousand"] : [100, "Hundred"];
    return `${words(Math.floor(n / size))} ${name} ${words(n % size)}`.trim();
  };

  const total = Math.round(amount * 100);
  const rupee = Math.floor(total / 100);
  const paisa = total % 100;
  return `${words(rupee) || "Zero"} Rupee(s)${paisa ? ` And ${words(paisa)} Paisa` : ""} Only.`;
};

/* ---------- TAX INVOICE ---------- */

const rs = (n: number) => `Rs.${n.toFixed(2)}`;

const invoiceMeta = (ev: EventData): InvoiceMeta => {
  const now = new Date();
  return {
    number:
      ev.invoiceNumber ||
      `TINV-${randomHex(8).toUpperCase()}-${formatISO(now).replace(/-/g, "")}`,
    issued: stamp(now, true),
  };
};

const invoiceData = (ev: EventData) => {
  const club = CLUB_BILLING[ev.club];
  if (!club) throw new Error(`Billing details are missing for ${ev.club}`);

  const links = ev.links || { amount: 0, fee: 0 };
  const items: [string, number, number][] = [
    ["Online Ticket Booking", ev.sales.onlineTicket, ev.fees.ticket],
    ["Online Table Booking", ev.sales.onlineTable - links.amount, ev.fees.table - links.fee],
    ["Payment Links (Ticket+Table)", links.amount, links.fee],
  ];

  const sales = round2(items.reduce((sum, i) => sum + i[1], 0));
  const fee = round2(items.reduce((sum, i) => sum + i[2], 0));

  const taxes: [string, number][] =
    club.state === ISSUER.state
      ? [["CGST @ 9%", round2(fee * 0.09)], ["SGST @ 9%", round2(fee * 0.09)]]
      : [["IGST @ 18%", round2(fee * 0.18)]];
  const netPayable = round2(taxes.reduce((sum, t) => sum + t[1], sales + fee));

  return {
    club, items, fee, taxes, netPayable,
    eventDate: `${pdfDate(ev.date)}, ${ev.startTime}`,
  };
};

const GST_NOTE =
  "GST applies to the booking fees only. Offline and on-ground cash, UPI, and card collections are not included.";

function invoicePdf(ev: EventData, meta: InvoiceMeta) {
  const pdf = createPdf();
  const { club, items, fee, taxes, netPayable, eventDate } = invoiceData(ev);

  pdf.text("Tax Invoice", 40, 46, { size: 20, bold: true });
  pdf.text("RizzTix", 555, 42, { size: 12, bold: true, color: "#1d5fbf", align: "right" });

  [
    ["Invoice Number:", meta.number],
    ["Date and time of issue:", meta.issued],
    ["Event:", ev.name],
    ["Event date:", eventDate],
  ].forEach(([label, value], i) => {
    const y = 72 + i * 11;
    pdf.text(label, 40, y, { size: 7.5, bold: true });
    pdf.text(value, 135, y, { size: 7.5 });
  });

  const party = (x: number, heading: string, p: Billing) => {
    pdf.text(heading, x, 123, { size: 7.5, bold: true, color: "#666666" });
    pdf.text(p.name, x, 135, { size: 8.5, bold: true });
    let y = 147;
    [
      ...p.address.flatMap((line) => pdf.wrap(line, 240, 7.5)),
      `State: ${p.state}`,
      `GSTIN: ${p.gstin}`,
      `PAN: ${p.pan}`,
    ].forEach((line) => {
      pdf.text(line, x, y, { size: 7.5, color: "#333333" });
      y += 11;
    });
  };

  party(40, "Invoice issued by", ISSUER);
  party(305, "Billed to", club);

  let y = 209;
  const row = (label: string, value: string, { head = false, bold = false } = {}) => {
    const h = head ? 24 : 22;
    pdf.rect(40, y, 515, h, head ? "#f1f2f4" : null);
    const style = { size: 7.5, bold: head || bold };
    pdf.text(label, 45, y + 13, style);
    pdf.text(value, 550, y + 13, { ...style, align: "right" });
    y += h;
  };

  row("Description", "Amount", { head: true });
  items.forEach(([label, amount]) => row(label, rs(amount)));

  y += 18;
  pdf.text("Taxable amount (booking fee only)", 40, y, { size: 8.5, bold: true });
  y += 9;
  row("Description", "Amount", { head: true });
  items.forEach(([label, , bookingFee]) => row(`${label} (Booking fee)`, rs(bookingFee)));
  row("Total", rs(fee), { bold: true });
  taxes.forEach(([label, value]) => row(label, rs(value)));

  y += 10;
  row("", "", { head: true });
  row("Net Payable", rs(netPayable), { bold: true });

  pdf.text(inWords(netPayable), 555, y + 17, { size: 7.5, color: "#333333", align: "right" });
  pdf.text(GST_NOTE, 40, y + 40, { size: 6.5, color: "#777777" });
  pdf.text("SAMPLE - dummy data, not a valid tax invoice", 40, y + 54, { size: 7, bold: true, color: "#c0392b" });

  pdf.download(`tax_invoice_${fileName(ev.name)}.pdf`);
}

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

function PayslipPanel({ event, onDownload }: {
  event: EventData;
  onDownload: (event: EventData, slip: Slip) => Promise<void>;
}) {
  const [values, setValues] = useState(() => ({
    onlineTicket: String(event.sales.onlineTicket),
    onlineTable: String(event.sales.onlineTable),
    groundTicket: String(event.sales.groundTicket),
    groundTable: String(event.sales.groundTable),
    manpower: "0",
    mdr: "0",
    ticketFee: String(event.fees.ticket),
    tableFee: String(event.fees.table),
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

const Lines = ({ rows }: { rows: [string, Cell][] }) =>
  rows.map(([label, value]) => (
    <div className="er-line" key={label}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  ));

function SummaryView({ event, format, onFormat, scan, checking, onCheck, onDownload, busy }: {
  event: EventData;
  format: Format;
  onFormat: (v: Format) => void;
  scan?: ScanResult;
  checking: boolean;
  onCheck: () => void;
  onDownload: () => void;
  busy: boolean;
}) {
  const data = summaryData(event);

  return (
    <div className="er-view">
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

      <div className="er-panel">
        <Lines rows={[...data.info, ...data.devices]} />
      </div>

      <div className="er-panel">
        <Lines rows={data.sales} />
        <div className="er-line is-total">
          <span>{data.total[0]}</span>
          <b>{data.total[1]}</b>
        </div>
      </div>
    </div>
  );
}

function InvoiceView({ event, meta, onDownload, busy }: {
  event: EventData;
  meta: InvoiceMeta;
  onDownload: () => void;
  busy: boolean;
}) {
  if (!CLUB_BILLING[event.club]) {
    return <p className="er-scan is-bad">Billing details are missing for {event.club}.</p>;
  }

  const { club, items, fee, taxes, netPayable, eventDate } = invoiceData(event);

  const party = (heading: string, p: Billing) => (
    <div className="er-panel er-party">
      <small>{heading}</small>
      <b>{p.name}</b>
      {p.address.map((line) => (
        <span key={line}>{line}</span>
      ))}
      <span>State: {p.state}</span>
      <span>GSTIN: {p.gstin}</span>
      <span>PAN: {p.pan}</span>
    </div>
  );

  return (
    <div className="er-view">
      <div className="er-view-head">
        <h3>Tax Invoice</h3>
        <button type="button" className="er-download-button" onClick={onDownload} disabled={busy}>
          <IconDownload />
          Download Invoice
        </button>
      </div>

      <div className="er-parties">
        {party("Invoice issued by", ISSUER)}
        {party("Billed to", club)}
      </div>

      <div className="er-panel">
        <Lines
          rows={[
            ["Invoice Number", meta.number],
            ["Date and time of issue", meta.issued],
            ["Event", event.name],
            ["Event date", eventDate],
          ]}
        />
      </div>

      <div className="er-panel">
        <h4>Description / Amount</h4>
        <Lines rows={items.map(([label, amount]): [string, Cell] => [label, rs(amount)])} />
      </div>

      <div className="er-panel">
        <h4>Taxable amount (booking fee only)</h4>
        <Lines rows={items.map(([label, , f]): [string, Cell] => [`${label} (Booking fee)`, rs(f)])} />
        <div className="er-line is-total">
          <span>Total</span>
          <b>{rs(fee)}</b>
        </div>
        <Lines rows={taxes.map(([label, value]): [string, Cell] => [label, rs(value)])} />
      </div>

      <div className="er-netpay">
        <span>Net Payable</span>
        <b>{rs(netPayable)}</b>
      </div>
      <p className="er-words">{inWords(netPayable)}</p>
      <p className="er-note">{GST_NOTE}</p>
    </div>
  );
}

const TABS = [
  ["summary", "Event Summary"],
  ["invoice", "Invoice"],
  ["payslip", "Payslip"],
];

/* =====================================================
   SCANNER STATUS + ERROR TOAST (top centre)
===================================================== */

const scannerResult = (event: EventData) => {
  const pending = event.scanners.filter((d) => !d.synced || !d.closed);

  return pending.length
    ? {
        ok: false,
        message: `Scanner devices not ready: ${pending
          .map((d) => d.name)
          .join(", ")}. Sync and close them before downloading the report.`,
      }
    : { ok: true, message: "All scanner devices are ready. You can download the report." };
};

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

// one invoice number per event, kept while the page is open
const invoiceMetas = new Map<string, InvoiceMeta>();
const metaFor = (ev: EventData) => {
  let meta = invoiceMetas.get(ev.id);
  if (!meta) invoiceMetas.set(ev.id, (meta = invoiceMeta(ev)));
  return meta;
};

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
  const { ready, club, locked, options: clubs, pickClub: setClub } = useClubAccess();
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

  const available = completedEvents
    .filter((e) => clubsMatch(e.club, club) && e.date >= fromDate && e.date <= toDate)
    .sort((a, b) => b.date.localeCompare(a.date));

  // the newest event opens automatically
  const current = available.find((e) => e.id === selectedEvent) || available[0];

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
      const scanners = await apiCheckScanners(ev);
      setScans((all) => ({ ...all, [ev.id]: { ...scannerResult({ ...ev, scanners }), scanners } }));
    } catch (error) {
      setToast({ ok: false, message: error instanceof Error ? error.message : "Could not check the scanners." });
    } finally {
      setCheckingId("");
    }
  };

  // after a check, the summary uses the latest scanner list
  const shown = current && { ...current, scanners: scans[current.id]?.scanners || current.scanners };

  const handleDownload = () =>
    runAction(() => {
      const write = format === "xlsx" ? downloadXlsx : downloadCsv;
      write(`${fileName(shown.name)}-summary.${format}`, summaryRows(shown));
    });

  const handleInvoice = () =>
    runAction(() => {
      invoicePdf(shown, metaFor(shown));
    });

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
              <p className="er-note">No completed events in this date range.</p>
            )}
          </section>

          {/* REPORT */}
          {current && (
            <section className="er-card er-report" aria-label="Reports">
              <div className="er-tabs" role="group" aria-label="Choose report">
                {TABS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
                    {label}
                  </button>
                ))}
              </div>

              {tab === "summary" && (
                <SummaryView
                  event={shown}
                  format={format}
                  onFormat={setFormat}
                  scan={scans[current.id]}
                  checking={checkingId === current.id}
                  onCheck={checkScanners}
                  onDownload={handleDownload}
                  busy={busy}
                />
              )}

              {tab === "invoice" && (
                <InvoiceView event={shown} meta={metaFor(shown)} onDownload={handleInvoice} busy={busy} />
              )}

              {/* stays mounted, so typed amounts are kept when you switch tabs */}
              <div hidden={tab !== "payslip"}>
                <PayslipPanel key={current.id} event={current} onDownload={handlePayslip} />
              </div>
            </section>
          )}
        </div>
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
