"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Bell, MoreHorizontal, PanelLeft, RefreshCw, Search } from "lucide-react";

import { useAuth } from "@/Components/Auth/AuthProvider";
import { clubsMatch } from "@/lib/clubStore";
import "./TicketHistory.css";

/* =====================================================
   1. SETTINGS
   ===================================================== */
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const PAGE_SIZE = 50;

const ENDPOINTS = {
  tickets: "/club/reports/sales/issued-tickets",
  tables: "/club/reports/table-bookings/lines",
};

type Source = keyof typeof ENDPOINTS;
type Tab = "history" | "tables" | "recovery";
type Column = { key: string; label: string };
type Row = Record<string, string>;
type Json = Record<string, unknown>;
type Club = { id: string; name: string };

const TICKET_COLUMNS: Column[] = [
  { key: "ticket", label: "Ticket" },
  { key: "club", label: "Club" },
  { key: "guest", label: "Guest" },
  { key: "category", label: "Category" },
  { key: "status", label: "Status" },
  { key: "amount", label: "Amount" },
  { key: "event", label: "Event" },
];

const TABLE_COLUMNS: Column[] = [
  { key: "table", label: "Table" },
  { key: "club", label: "Club" },
  { key: "guest", label: "Guest" },
  { key: "seats", label: "Seats" },
  { key: "date", label: "Date" },
  { key: "amount", label: "Amount" },
  { key: "status", label: "Status" },
];

/* "Recovery" uses the ticket list but shows only expired tickets */
const TABS: { key: Tab; label: string; source: Source; columns: Column[] }[] = [
  { key: "history", label: "Ticket History", source: "tickets", columns: TICKET_COLUMNS },
  { key: "tables", label: "Tables", source: "tables", columns: TABLE_COLUMNS },
  { key: "recovery", label: "Recovery", source: "tickets", columns: TICKET_COLUMNS },
];

/* =====================================================
   2. API HELPERS
   ===================================================== */
async function api(path: string, method: "GET" | "POST" = "GET"): Promise<unknown> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      /* CHECK: use the same place where your login page saves the token */
      Authorization: `Bearer ${localStorage.getItem("accessToken") || ""}`,
    },
    body: method === "POST" ? "{}" : undefined,
  });
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) throw new Error("Session expired. Please log in again.");
    throw new Error(body?.message || `Request failed (${res.status})`);
  }
  return body;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/* finds the array inside the response, for example { data: { items: [] } } */
const LIST_KEYS = ["data", "result", "items", "rows", "lines", "bookings", "tickets", "issuedTickets", "orders", "clubs", "docs"];

function findList(body: unknown, depth = 0): Json[] | null {
  if (Array.isArray(body)) return body.filter(isObject);
  if (!isObject(body) || depth > 2) return null;

  for (const key of LIST_KEYS) {
    const list = findList(body[key], depth + 1);
    if (list) return list;
  }
  return null;
}

/* returns the first value found, for paths like "buyer.name" */
function pick(item: Json, ...paths: string[]): string {
  for (const path of paths) {
    const value = path
      .split(".")
      .reduce<unknown>((v, k) => (isObject(v) ? v[k] : undefined), item);

    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

function formatDate(value: string) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : value;
}

/* turns one API item into one table row
   CHECK: field names are guesses until you see a real response */
function toRow(source: Source, item: Json): Row {
  const common = {
    club: pick(item, "clubName", "club.name", "event.clubid.name", "clubid.name"),
    clubId: pick(item, "clubId", "clubid._id", "club._id", "clubid"),
    guest: pick(item, "buyername", "buyerName", "guestName", "buyer.name", "user.fullname", "user.name", "userid.name", "name"),
    status: pick(item, "status", "ticketStatus", "bookingStatus", "paymentStatus"),
    amount: pick(item, "amount", "totalAmount", "paidAmount", "ticketprice"),
  };

  if (source === "tickets") {
    return {
      ...common,
      ticket: pick(item, "ticketNumber", "ticketNo", "ticketId", "orderNumber", "orderId", "_id"),
      category: pick(item, "tickettype", "ticketType", "category", "tickettypeid.name"),
      event: pick(item, "eventName", "eventTitle", "event.title", "eventid.title"),
      orderId: pick(item, "orderId", "order_id", "order._id", "_id"),
    };
  }

  return {
    ...common,
    table: pick(item, "tableLabel", "tableCode", "table.label", "table.code", "label", "bookingRef"),
    seats: pick(item, "partySize", "party_size", "seats", "pax"),
    date: formatDate(pick(item, "serviceDate", "service_date", "date", "createdAt")),
    /* no "_id" fallback: releasing with a wrong id would be risky */
    bookingId: pick(item, "bookingId", "booking_id", "booking._id"),
  };
}

/* =====================================================
   3. WHICH CLUBS TO SHOW
   This only controls the screen. The API must check it too.
   ===================================================== */
function useClubs() {
  const { user, accessibleClubs, isClubRestricted, selectedClub } = useAuth();
  const [allClubs, setAllClubs] = useState<Club[] | null>(null); // null = still loading
  const [clubError, setClubError] = useState("");
  const loggedIn = Boolean(user);

  /* club ids come from the API */
  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;

    api("/club/list")
      .then((body) => {
        const list = findList(body) || [];
        if (!cancelled) {
          setAllClubs(list.map((c) => ({ id: pick(c, "_id", "id"), name: pick(c, "name") })));
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setClubError(errorText(e));
        setAllClubs([]);
      });

    return () => {
      cancelled = true;
    };
  }, [loggedIn]);

  const restricted = Boolean(isClubRestricted);

  /* names of the clubs this user may see */
  const myNames: string[] = (accessibleClubs || []).map((c) => c.name).filter(Boolean);
  if (!myNames.length && user?.club) myNames.push(user.club);

  const allowed = (allClubs || []).filter(
    (c) => !restricted || myNames.some((name) => clubsMatch(name, c.name))
  );

  /* the club picked in the sidebar */
  const picked = selectedClub
    ? allowed.find((c) => clubsMatch(c.name, selectedClub))
    : undefined;

  /* picked club, else own clubs (restricted user), else empty = all clubs */
  const wanted = picked ? [picked] : restricted ? allowed : [];

  return {
    ready: loggedIn && allClubs !== null,
    clubError,
    clubIds: wanted.map((c) => c.id).join(","),
    noClub: restricted && allowed.length === 0,
    nameFilter: !restricted && !picked ? selectedClub || "" : "",
    clubName: (id: string) => allClubs?.find((c) => c.id === id)?.name || "",
  };
}

/* =====================================================
   4. LOAD THE LIST, PAGE BY PAGE
   ===================================================== */
type List = {
  source: Source;
  rows: Row[];
  page: number;
  hasNext: boolean;
  loading: boolean;
  error: string;
};

const emptyList = (source: Source): List => ({
  source, rows: [], page: 0, hasNext: false, loading: true, error: "",
});

function useList(source: Source, clubIds: string, noClub: boolean, ready: boolean) {
  const [list, setList] = useState<List>(() => emptyList(source));
  const [reload, setReload] = useState(0);
  const latest = useRef(0); // used to ignore old responses

  const loadPage = useCallback(
    async (page: number) => {
      const requestNo = page === 1 ? ++latest.current : latest.current;

      setList((old) =>
        page === 1 ? emptyList(source) : { ...old, loading: true, error: "" }
      );

      try {
        if (noClub) throw new Error("No club is linked to your account.");

        /* one request per club; "" means all clubs */
        const results = await Promise.all(
          clubIds.split(",").map(async (clubId) => {
            const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
            if (clubId) query.set("clubId", clubId);

            const items = findList(await api(`${ENDPOINTS[source]}?${query}`));
            if (!items) throw new Error("Unexpected API response. Check it in the Network tab.");

            return {
              full: items.length >= PAGE_SIZE,
              rows: items.map((item) => {
                const row = toRow(source, item);
                row.clubId = row.clubId || clubId;
                return row;
              }),
            };
          })
        );

        if (requestNo !== latest.current) return;

        setList((old) => {
          const before = page === 1 ? [] : old.rows;
          /* skip repeats, so scrolling stops if the API ignores "page" */
          const seen = new Set(before.map((r) => JSON.stringify(r)));
          const fresh = results
            .flatMap((r) => r.rows)
            .filter((r) => !seen.has(JSON.stringify(r)));

          return {
            source,
            page,
            rows: [...before, ...fresh],
            hasNext: fresh.length > 0 && results.some((r) => r.full),
            loading: false,
            error: "",
          };
        });
      } catch (e) {
        if (requestNo !== latest.current) return;
        setList((old) => ({ ...old, source, loading: false, error: errorText(e) }));
      }
    },
    [source, clubIds, noClub]
  );

  /* first page: on open, on source or club change, and on refresh */
  useEffect(() => {
    if (ready) loadPage(1);
  }, [ready, loadPage, reload]);

  /* never show ticket rows in the table tab, or the other way round */
  const current = list.source === source ? list : emptyList(source);

  return {
    ...current,
    loadMore: () => loadPage(current.page + 1),
    refresh: () => setReload((n) => n + 1),
  };
}

/* keeps the column names visible while the rows scroll */
const stickyHead: CSSProperties = { position: "sticky", top: 0, zIndex: 1, background: "#f4f4fa" };

/* =====================================================
   5. PAGE
   ===================================================== */
export default function TicketHistoryPage() {
  const [tab, setTab] = useState<Tab>("history");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const wrapRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const { columns, label, source } = TABS.find((t) => t.key === tab) ?? TABS[0];
  const { ready, clubError, clubIds, noClub, nameFilter, clubName } = useClubs();
  const { rows, page, hasNext, loading, error, loadMore, refresh } =
    useList(source, clubIds, noClub, ready);

  const canLoadMore = hasNext && !loading && !error;
  const waiting = loading || canLoadMore;

  /* load the next page when the user scrolls to the end */
  useEffect(() => {
    if (!canLoadMore || !wrapRef.current || !endRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        loadMore();
      },
      { root: wrapRef.current, rootMargin: "80px" }
    );

    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [canLoadMore, page]); // eslint-disable-line react-hooks/exhaustive-deps

  /* close the row menu on Escape, scroll or resize */
  useEffect(() => {
    if (menu === null) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();

    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  /* rows to show: add club name, then filter by club, tab and search */
  const needle = search.trim().toLowerCase();
  const visible = rows
    .map((row) => ({ ...row, club: row.club || clubName(row.clubId) }) as Row)
    .filter((row) => !nameFilter || !row.club || clubsMatch(row.club, nameFilter))
    .filter((row) => tab !== "recovery" || row.status.toLowerCase() === "expired")
    .filter((row) => columns.some((c) => (row[c.key] || "").toLowerCase().includes(needle)));

  const clearMessages = () => {
    setMenu(null);
    setNotice("");
    setActionError("");
  };

  const changeTab = (next: Tab) => {
    setTab(next);
    setSearch("");
    clearMessages();
  };

  const toggleMenu = (index: number, e: MouseEvent<HTMLButtonElement>) => {
    if (menu === index) {
      setMenu(null);
      return;
    }

    const box = e.currentTarget.getBoundingClientRect();
    const openUp = window.innerHeight - box.bottom < 150;

    setMenuStyle({
      position: "fixed",
      top: openUp ? "auto" : box.bottom + 4,
      bottom: openUp ? window.innerHeight - box.top + 4 : "auto",
      right: document.documentElement.clientWidth - box.right,
      left: "auto",
    });
    setMenu(index);
  };

  /* used by "Resend link" and "Release table" */
  const runAction = async (path: string, doneMessage: string, reloadAfter: boolean) => {
    clearMessages();
    setBusy(true);

    try {
      await api(path, "POST");
      setNotice(doneMessage);
      if (reloadAfter) refresh();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = (row: Row) =>
    runAction(
      `/club/reports/sales/issued-tickets/${encodeURIComponent(row.orderId)}/resend-link`,
      `Ticket link sent for ${row.ticket}.`,
      false
    );

  const release = (row: Row) => {
    setMenu(null);
    if (!window.confirm(`Release table "${row.table}" booked by ${row.guest || "this guest"}?`)) return;

    runAction(
      `/club/table-booking/manager/club/${encodeURIComponent(row.clubId)}/bookings/${encodeURIComponent(row.bookingId)}/release`,
      `Table ${row.table} released.`,
      true
    );
  };

  const canAct = (row: Row) =>
    source === "tickets" ? Boolean(row.orderId) : Boolean(row.bookingId && row.clubId);

  const message = error || actionError || clubError;

  return (
    <div className="th-page">
      {/* top bar */}
      <header className="th-topbar">
        <div className="th-crumbs">
          <button type="button" className="th-plain" aria-label="Toggle sidebar">
            <PanelLeft size={18} />
          </button>
          <span>Dashboard / Ticket History</span>
        </div>

        <label className="th-global-search">
          <Search size={16} />
          <input type="search" placeholder="Search anything" aria-label="Search anything" />
        </label>

        <button type="button" className="th-plain" aria-label="Notifications">
          <Bell size={18} />
        </button>
      </header>

      {/* tabs */}
      <div className="th-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`th-tab${tab === t.key ? " is-active" : ""}`}
            onClick={() => changeTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="th-head">
        <h1>{label}</h1>
        <button
          type="button"
          className="th-btn th-btn-primary"
          disabled={loading}
          onClick={() => {
            clearMessages();
            refresh();
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {message && <p role="alert" style={{ color: "#c62828" }}>{message}</p>}
      {notice && <p role="status" style={{ color: "#2e7d32" }}>{notice}</p>}

      <section className="th-card">
        <div className="th-filters">
          <input
            type="search"
            className="th-input"
            placeholder="Search"
            aria-label="Search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setMenu(null);
            }}
          />
        </div>

        {/* the list scrolls here; more rows load at the bottom */}
        <div
          ref={wrapRef}
          className="th-table-wrap"
          style={{ maxHeight: "calc(100vh - 300px)", minHeight: 260, overflow: "auto" }}
        >
          <table className="th-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} style={stickyHead}>{c.label}</th>
                ))}
                <th aria-label="Actions" style={stickyHead} />
              </tr>
            </thead>

            <tbody>
              {visible.map((row, i) => (
                <tr key={`${source}-${i}`}>
                  {columns.map((c) => (
                    <td key={c.key}>{row[c.key] || "—"}</td>
                  ))}

                  <td className="th-actions">
                    {canAct(row) && (
                      <button
                        type="button"
                        className="th-plain"
                        aria-label={`Actions for ${row[columns[0].key]}`}
                        aria-expanded={menu === i}
                        disabled={busy}
                        onClick={(e) => toggleMenu(i, e)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    )}

                    {menu === i && (
                      <>
                        <div className="th-menu-back" onClick={() => setMenu(null)} />
                        <div className="th-menu" style={menuStyle}>
                          {source === "tickets" ? (
                            <button type="button" onClick={() => resend(row)}>
                              Resend link
                            </button>
                          ) : (
                            <button type="button" className="is-danger" onClick={() => release(row)}>
                              Release table
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}

              {(waiting || visible.length === 0) && (
                <tr>
                  <td className="th-empty" colSpan={columns.length + 1}>
                    {waiting
                      ? rows.length ? "Loading more..." : "Loading..."
                      : error ? "Could not load the list." : "No results found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div ref={endRef} style={{ position: "sticky", left: 0, height: 1 }} />
        </div>
      </section>
    </div>
  );
}
