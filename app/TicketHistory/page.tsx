"use client";

import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import "./TicketHistory.css";

/* ---------- types ---------- */
type Tab = "all" | "bookings" | "tables" | "recovery";
type Screen = Tab | "reserve" | "new";

type Ticket = { ref: string; guest: string; type: string; amount: number; status: "Paid" | "Checked in" };
type TableBooking = {
  ref: string; guest: string; table: string; party: number; arrival: string; status: "Reserved" | "Occupied";
};
type Hold = { ref: string; event: string; table: string; amount: number; gateway: string };
type Action = { label: string; run: () => void };
type Column<T> = { head: string; cell: (row: T) => ReactNode };

/* ---------- sample data (replace with your API) ---------- */
const CLUB = "Thalaasa / Goa";

const TICKETS: Ticket[] = [
  { ref: "RT-2094", guest: "Ira D.", type: "VIP", amount: 1499, status: "Checked in" },
  { ref: "RT-2093", guest: "Kabir S.", type: "General", amount: 699, status: "Paid" },
  { ref: "RT-2092", guest: "Diya R.", type: "Couple", amount: 999, status: "Paid" },
  { ref: "RT-2091", guest: "Veer M.", type: "General", amount: 699, status: "Checked in" },
  { ref: "RT-2090", guest: "Nia A.", type: "VIP", amount: 1499, status: "Checked in" },
];

const TABLE_BOOKINGS: TableBooking[] = [
  { ref: "TB-418", guest: "Riya K.", table: "D2", party: 6, arrival: "9:30 PM", status: "Occupied" },
  { ref: "TB-417", guest: "Dev M.", table: "L3", party: 4, arrival: "10:00 PM", status: "Reserved" },
  { ref: "TB-416", guest: "Sam A.", table: "V1", party: 8, arrival: "10:30 PM", status: "Reserved" },
  { ref: "TB-415", guest: "Tara R.", table: "L1", party: 4, arrival: "8:00 PM", status: "Occupied" },
];

const HOLDS: Hold[] = [
  { ref: "TB-414", event: "Goa Sunsplash", table: "D1", amount: 9500, gateway: "Cashfree" },
  { ref: "TB-408", event: "Goa Sunsplash", table: "L6", amount: 6000, gateway: "Cashfree" },
];

const TICKET_PRICES: Record<string, number> = { General: 699, Couple: 999, VIP: 1499 };
const TABLES: Record<string, { area: string; capacity: number; minSpend: number }> = {
  L4: { area: "Lounge", capacity: 4, minSpend: 6000 },
  L5: { area: "Lounge", capacity: 6, minSpend: 8000 },
  V2: { area: "VIP", capacity: 8, minSpend: 15000 },
};
const EVENTS = ["Goa Sunsplash"];
const ARRIVALS = ["8:00 PM", "9:00 PM", "9:30 PM", "10:00 PM", "10:30 PM"];
const PAYMENTS = ["At venue", "Online"];
const GATEWAYS = ["Cashfree", "Razorpay"];

/* ---------- API: connect your payment check here ---------- */
async function apiVerifyPayment(ref: string, gateway: string): Promise<boolean | null> {
  void ref;
  void gateway;
  return null; // null = not connected yet, true = paid, false = not paid
}

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const nextRef = (prefix: string, refs: string[]) =>
  `${prefix}-${Math.max(0, ...refs.map((r) => Number(r.split("-")[1]))) + 1}`;

/* ---------- icons ---------- */
const ICONS = {
  ticket: "M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM9 12h.01M15 12h.01",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  wallet: "M4 6h13v3M4 6v13h16V9H4zM16 14h.01",
  layers: "M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
  filter: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  plus: "M12 5v14M5 12h14",
  check: "M5 12l5 5L20 7",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4",
  info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7h.01",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  back: "M15 5l-7 7 7 7",
};

const Icon = ({ name, size = 16 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

/* ---------- small parts ---------- */
function Stats({ items }: { items: [string, number, keyof typeof ICONS][] }) {
  return (
    <div className="th-stats">
      {items.map(([label, value, icon]) => (
        <div className="th-card th-stat" key={label}>
          <span>{label}</span>
          <i><Icon name={icon} /></i>
          <b>{value.toLocaleString("en-IN")}</b>
        </div>
      ))}
    </div>
  );
}

const Badge = ({ text }: { text: string }) => <span className="th-badge">{text}</span>;

type DataTableProps<T extends { ref: string }> = {
  title: string;
  rows: T[];
  columns: Column<T>[];
  actions: (row: T) => Action[];
  filterLabel: string;
  filterOptions: string[];
  filterValue: (row: T) => string;
};

function DataTable<T extends { ref: string }>({
  title, rows, columns, actions, filterLabel, filterOptions, filterValue,
}: DataTableProps<T>) {
  const [searching, setSearching] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [menu, setMenu] = useState<{ ref: string; top: number; left: number } | null>(null);

  // close the row menu on outside click, scroll, resize or Escape
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const q = query.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      (!filter || filterValue(row) === filter) &&
      (!q || Object.values(row).join(" ").toLowerCase().includes(q))
  );

  return (
    <section className="th-card">
      <div className="th-card-head">
        <h2>{title}</h2>
        <div className="th-tools">
          {searching && (
            <input className="th-input th-search" autoFocus placeholder="Search..." aria-label={`Search ${title}`}
              value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
          <button type="button" className="th-icon-btn" aria-label="Search"
            onClick={() => {
              setSearching((v) => !v);
              setQuery("");
            }}>
            <Icon name="search" />
          </button>
          <button type="button" className="th-btn ghost" aria-expanded={filtering}
            onClick={() => setFiltering((v) => !v)}>
            <Icon name="filter" /> Filters
          </button>
        </div>
      </div>

      {filtering && (
        <div className="th-filters">
          <span>{filterLabel}</span>
          {["", ...filterOptions].map((o) => (
            <button type="button" key={o || "all"} className={`th-chip${filter === o ? " on" : ""}`}
              onClick={() => setFilter(o)}>
              {o || "All"}
            </button>
          ))}
        </div>
      )}

      <div className="th-scroll">
        <table className="th-table">
          <thead>
            <tr>
              {columns.map((c) => <th key={c.head}>{c.head}</th>)}
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.ref}>
                {columns.map((c) => <td key={c.head}>{c.cell(row)}</td>)}
                <td className="th-end">
                  <button type="button" className="th-icon-btn" aria-label={`Actions for ${row.ref}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      setMenu(menu?.ref === row.ref ? null : { ref: row.ref, top: r.bottom + 4, left: r.right - 180 });
                    }}>
                    <Icon name="dots" />
                  </button>
                  {menu?.ref === row.ref && (
                    <div className="th-menu" role="menu" style={{ top: menu.top, left: menu.left }}>
                      {actions(row).map((a) => (
                        <button type="button" role="menuitem" key={a.label} onClick={a.run}>{a.label}</button>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr><td colSpan={columns.length + 1} className="th-none">Nothing found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type SelectProps = { label: string; value: string; onChange: (v: string) => void; options: [string, string][] };

const Select = ({ label, value, onChange, options }: SelectProps) => (
  <label className="th-field">
    <span>{label}</span>
    <select className="th-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  </label>
);

const same = (list: string[]): [string, string][] => list.map((v) => [v, v]);

const Summary = ({ title, rows, children }: { title: string; rows: [string, string][]; children?: ReactNode }) => (
  <aside className="th-card th-summary">
    <h2>{title}</h2>
    <dl>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
    {children}
  </aside>
);

/* ---------- page ---------- */
const TABS: [Tab, string][] = [
  ["all", "All tickets"],
  ["bookings", "Bookings"],
  ["tables", "Table bookings"],
  ["recovery", "Payment recovery"],
];

const TITLES: Record<Screen, string> = {
  all: "All tickets",
  bookings: "Bookings",
  tables: "Table bookings",
  recovery: "Payment recovery",
  reserve: "Reserve table",
  new: "New booking",
};

const EMPTY_RESERVATION = {
  guest: "", party: "4", event: EVENTS[0], table: "L4", arrival: "10:00 PM", payment: PAYMENTS[0],
};

export default function TicketHistoryPage() {
  const [screen, setScreen] = useState<Screen>("bookings");
  const [tickets, setTickets] = useState(TICKETS);
  const [bookings, setBookings] = useState(TABLE_BOOKINGS);
  const [holds, setHolds] = useState(HOLDS);
  const [ticketStats, setTicketStats] = useState({ total: 900, checkedIn: 684 });
  const [tableStats, setTableStats] = useState({ total: 12, reserved: 5, occupied: 3 });
  const [message, setMessage] = useState("");
  const [details, setDetails] = useState<{ title: string; rows: [string, string][] } | null>(null);

  const [form, setForm] = useState(EMPTY_RESERVATION);
  const [reviewing, setReviewing] = useState(false);
  const [ticketForm, setTicketForm] = useState({ guest: "", type: "General" });

  const [reference, setReference] = useState(HOLDS[0].ref);
  const [gateway, setGateway] = useState(HOLDS[0].gateway);
  const [payment, setPayment] = useState<Record<string, "Verified" | "Not paid">>({});
  const [checking, setChecking] = useState(false);

  const go = (next: Screen) => {
    setScreen(next);
    setMessage("");
    setDetails(null);
    setReviewing(false);
  };

  const update = (key: keyof typeof EMPTY_RESERVATION) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setReviewing(false);
    setMessage("");
  };

  /* ---------- actions ---------- */
  const checkIn = (ref: string) => {
    setTickets((list) => list.map((t) => (t.ref === ref ? { ...t, status: "Checked in" } : t)));
    setTicketStats((s) => ({ ...s, checkedIn: s.checkedIn + 1 }));
  };

  const seat = (ref: string) => {
    setBookings((list) => list.map((b) => (b.ref === ref ? { ...b, status: "Occupied" } : b)));
    setTableStats((s) => ({ ...s, reserved: s.reserved - 1, occupied: s.occupied + 1 }));
  };

  const table = TABLES[form.table];
  const taken = bookings.some((b) => b.table === form.table);

  const reserve = (e: FormEvent) => {
    e.preventDefault();
    if (!form.guest.trim()) return setMessage("Enter the guest name.");
    if (Number(form.party) > table.capacity) return setMessage(`${form.table} seats only ${table.capacity} guests.`);
    if (taken) return setMessage(`${form.table} is already booked. Choose another table.`);
    if (!reviewing) {
      setMessage("");
      return setReviewing(true);
    }
    const ref = nextRef("TB", [...bookings, ...holds].map((b) => b.ref));
    setBookings((list) => [
      { ref, guest: form.guest.trim(), table: form.table, party: Number(form.party), arrival: form.arrival, status: "Reserved" },
      ...list,
    ]);
    setTableStats((s) => ({ ...s, reserved: s.reserved + 1 }));
    setForm(EMPTY_RESERVATION);
    go("tables");
    setMessage(`${ref} reserved.`);
  };

  const addTicket = (e: FormEvent) => {
    e.preventDefault();
    if (!ticketForm.guest.trim()) return setMessage("Enter the guest name.");
    const ref = nextRef("RT", tickets.map((t) => t.ref));
    setTickets((list) => [
      { ref, guest: ticketForm.guest.trim(), type: ticketForm.type, amount: TICKET_PRICES[ticketForm.type], status: "Paid" },
      ...list,
    ]);
    setTicketStats((s) => ({ ...s, total: s.total + 1 }));
    setTicketForm({ guest: "", type: "General" });
    go("bookings");
    setMessage(`${ref} created.`);
  };

  const hold = holds.find((h) => h.ref.toLowerCase() === reference.trim().toLowerCase());

  const verify = async () => {
    if (!hold) return setMessage("No expired booking has that reference.");
    setChecking(true);
    setMessage("");
    try {
      const paid = await apiVerifyPayment(hold.ref, gateway);
      if (paid === null) setMessage("Payment check is not connected yet. Add your API call in apiVerifyPayment.");
      else setPayment((p) => ({ ...p, [hold.ref]: paid ? "Verified" : "Not paid" }));
    } catch {
      setMessage("Could not check the payment. Try again.");
    } finally {
      setChecking(false);
    }
  };

  const restore = (h: Hold) => {
    if (bookings.some((b) => b.table === h.table)) return setMessage(`${h.table} is no longer available.`);
    setBookings((list) => [
      { ref: h.ref, guest: "—", table: h.table, party: 0, arrival: "—", status: "Reserved" },
      ...list,
    ]);
    setHolds((list) => list.filter((x) => x.ref !== h.ref));
    setTableStats((s) => ({ ...s, reserved: s.reserved + 1 }));
    setReference("");
    setMessage(`${h.ref} restored.`);
  };

  /* ---------- header button ---------- */
  const headerButton: Partial<Record<Screen, ReactNode>> = {
    bookings: (
      <button type="button" className="th-btn" onClick={() => go("new")}><Icon name="plus" /> New booking</button>
    ),
    tables: (
      <button type="button" className="th-btn" onClick={() => go("reserve")}><Icon name="plus" /> Reserve table</button>
    ),
    reserve: (
      <button type="submit" form="th-reserve" className="th-btn">
        <Icon name="check" /> {reviewing ? "Confirm reservation" : "Review booking"}
      </button>
    ),
    new: (
      <button type="submit" form="th-new" className="th-btn"><Icon name="check" /> Create booking</button>
    ),
    recovery: (
      <button type="button" className="th-btn" disabled={checking} onClick={verify}>
        <Icon name="shield" /> {checking ? "Checking..." : "Verify payment"}
      </button>
    ),
  };

  const ticketColumns: Column<Ticket>[] = [
    { head: "Reference", cell: (t) => <b>{t.ref}</b> },
    { head: "Guest", cell: (t) => t.guest },
    { head: "Type", cell: (t) => t.type },
    { head: "Amount", cell: (t) => money(t.amount) },
    { head: "Status", cell: (t) => <Badge text={t.status} /> },
  ];

  const isForm = screen === "reserve" || screen === "new";

  return (
    <main className="th-page">
      <header className="th-head">
        <div>
          {isForm && (
            <button type="button" className="th-back" onClick={() => go(screen === "new" ? "bookings" : "tables")}>
              <Icon name="back" size={14} /> Back
            </button>
          )}
          <h1>{TITLES[screen]}</h1>
          <p>{CLUB}</p>
        </div>
        {headerButton[screen]}
      </header>

      {!isForm && (
        <nav className="th-tabs" aria-label="Ticket history">
          {TABS.map(([key, label]) => (
            <button type="button" key={key} className={screen === key ? "on" : ""}
              aria-current={screen === key ? "page" : undefined} onClick={() => go(key)}>
              {label}
            </button>
          ))}
        </nav>
      )}

      {message && <div className="th-message" role="status">{message}</div>}

      {(screen === "all" || screen === "bookings") && (
        <>
          <Stats items={[
            ["Tickets", ticketStats.total, "ticket"],
            ["Checked in", ticketStats.checkedIn, "pulse"],
            ["Awaiting entry", ticketStats.total - ticketStats.checkedIn, "wallet"],
          ]} />
          <DataTable key="tickets" title="Tickets" rows={tickets} columns={ticketColumns}
            filterLabel="Status" filterOptions={["Paid", "Checked in"]} filterValue={(t) => t.status}
            actions={(t) => [
              {
                label: "View details",
                run: () => setDetails({
                  title: `Ticket ${t.ref}`,
                  rows: [["Guest", t.guest], ["Type", t.type], ["Amount", money(t.amount)], ["Status", t.status]],
                }),
              },
              ...(t.status === "Paid" ? [{ label: "Check in", run: () => checkIn(t.ref) }] : []),
            ]} />
        </>
      )}

      {screen === "tables" && (
        <>
          <Stats items={[
            ["Tables", tableStats.total, "ticket"],
            ["Reserved", tableStats.reserved, "pulse"],
            ["Occupied", tableStats.occupied, "wallet"],
            ["Available", Math.max(0, tableStats.total - tableStats.reserved - tableStats.occupied), "layers"],
          ]} />
          <DataTable<TableBooking> key="tables" title="Tables" rows={bookings}
            columns={[
              { head: "Reference", cell: (b) => <b>{b.ref}</b> },
              { head: "Guest", cell: (b) => b.guest },
              { head: "Table", cell: (b) => b.table },
              { head: "Party size", cell: (b) => b.party || "—" },
              { head: "Arrival", cell: (b) => b.arrival },
              { head: "Status", cell: (b) => <Badge text={b.status} /> },
            ]}
            filterLabel="Status" filterOptions={["Reserved", "Occupied"]} filterValue={(b) => b.status}
            actions={(b) => [
              {
                label: "View details",
                run: () => setDetails({
                  title: `Booking ${b.ref}`,
                  rows: [["Guest", b.guest], ["Table", b.table], ["Arrival", b.arrival], ["Status", b.status]],
                }),
              },
              ...(b.status === "Reserved" ? [{ label: "Mark occupied", run: () => seat(b.ref) }] : []),
            ]} />
        </>
      )}

      {screen === "reserve" && (
        <div className="th-split">
          <form id="th-reserve" className="th-card" onSubmit={reserve}>
            <h2>Guest &amp; reservation</h2>
            <div className="th-grid">
              <label className="th-field">
                <span>Guest name</span>
                <input className="th-input" value={form.guest} onChange={(e) => update("guest")(e.target.value)}
                  placeholder="e.g. Rhea S." />
              </label>
              <Select label="Party size" value={form.party} onChange={update("party")}
                options={same(["1", "2", "3", "4", "5", "6", "7", "8"])} />
              <Select label="Event" value={form.event} onChange={update("event")} options={same(EVENTS)} />
              <Select label="Table" value={form.table} onChange={update("table")}
                options={Object.entries(TABLES).map(([id, t]) => [id, `${id} · ${t.area}`])} />
              <Select label="Arrival" value={form.arrival} onChange={update("arrival")} options={same(ARRIVALS)} />
              <Select label="Payment" value={form.payment} onChange={update("payment")} options={same(PAYMENTS)} />
            </div>
            <p className="th-note">
              <Icon name="info" /> A table is held only after you confirm the reservation.
            </p>
          </form>
          <Summary title="Booking summary" rows={[
            ["Table", form.table],
            ["Capacity", String(table.capacity)],
            ["Minimum spend", money(table.minSpend)],
            ["Deposit", money(0)],
            ["Due at venue", money(table.minSpend)],
          ]} />
        </div>
      )}

      {screen === "new" && (
        <div className="th-split">
          <form id="th-new" className="th-card" onSubmit={addTicket}>
            <h2>Guest &amp; ticket</h2>
            <div className="th-grid">
              <label className="th-field">
                <span>Guest name</span>
                <input className="th-input" value={ticketForm.guest}
                  onChange={(e) => setTicketForm((f) => ({ ...f, guest: e.target.value }))} />
              </label>
              <Select label="Ticket type" value={ticketForm.type}
                onChange={(type) => setTicketForm((f) => ({ ...f, type }))}
                options={same(Object.keys(TICKET_PRICES))} />
            </div>
          </form>
          <Summary title="Booking summary" rows={[
            ["Type", ticketForm.type],
            ["Amount", money(TICKET_PRICES[ticketForm.type])],
          ]} />
        </div>
      )}

      {screen === "recovery" && (
        <>
          <div className="th-split">
            <section className="th-card">
              <h2>Find expired booking</h2>
              <div className="th-grid">
                <label className="th-field">
                  <span>Reference</span>
                  <input className="th-input" value={reference}
                    onChange={(e) => {
                      setReference(e.target.value);
                      setMessage("");
                    }} />
                </label>
                <Select label="Gateway" value={gateway} onChange={setGateway} options={same(GATEWAYS)} />
              </div>
              <p className="th-note">
                <Icon name="info" /> Verify the payment and check availability before restoring a booking.
              </p>
            </section>

            {hold ? (
              <Summary title={`Booking ${hold.ref}`} rows={[
                ["Hold", "Expired"],
                ["Table", hold.table],
                ["Amount", money(hold.amount)],
                ["Payment", payment[hold.ref] ?? "Unverified"],
              ]}>
                {payment[hold.ref] === "Verified" && (
                  <button type="button" className="th-btn" onClick={() => restore(hold)}>Restore booking</button>
                )}
              </Summary>
            ) : (
              <aside className="th-card th-none">No expired booking selected.</aside>
            )}
          </div>

          <DataTable<Hold> key="holds" title="Expired holds" rows={holds}
            columns={[
              { head: "Reference", cell: (h) => <b>{h.ref}</b> },
              { head: "Event", cell: (h) => h.event },
              { head: "Table", cell: (h) => h.table },
              { head: "Amount", cell: (h) => money(h.amount) },
              {
                head: "Action",
                cell: (h) => (
                  <button type="button" className="th-link" onClick={() => setReference(h.ref)}>Review</button>
                ),
              },
            ]}
            filterLabel="Event" filterOptions={EVENTS} filterValue={(h) => h.event}
            actions={(h) => [{ label: "Review booking", run: () => setReference(h.ref) }]} />
        </>
      )}

      {details && (
        <div className="th-overlay" onClick={() => setDetails(null)}>
          <div role="dialog" aria-modal="true" aria-label={details.title} onClick={(e) => e.stopPropagation()}>
            <Summary title={details.title} rows={details.rows}>
              <button type="button" className="th-btn" onClick={() => setDetails(null)}>Close</button>
            </Summary>
          </div>
        </div>
      )}
    </main>
  );
}
