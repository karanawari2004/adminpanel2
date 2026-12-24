"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import "./TransactionHistory.css";

/* ---------- types ---------- */
type Tab = "all" | "paid" | "pending" | "refunded";
type TxStatus = "Paid" | "Pending" | "Failed" | "Refunded";

type Transaction = {
  id: string;
  guest: string;
  event: string;
  type: "Ticket" | "Table";
  method: "UPI" | "Card" | "NetBanking" | "Cash";
  amount: number;
  fee: number;
  date: string;
  status: TxStatus;
};

/* ---------- sample data (replace with your API) ---------- */
const INITIAL_TRANSACTIONS: Transaction[] = [
  { id: "TX-9041", guest: "Ira D.", event: "Goa Sunsplash", type: "Ticket", method: "UPI", amount: 1499, fee: 30, date: "2026-12-23", status: "Paid" },
  { id: "TX-9040", guest: "Riya K.", event: "Goa Sunsplash", type: "Table", method: "Card", amount: 12000, fee: 240, date: "2026-12-23", status: "Paid" },
  { id: "TX-9039", guest: "Kabir S.", event: "Neon Night", type: "Ticket", method: "UPI", amount: 699, fee: 14, date: "2026-12-22", status: "Pending" },
  { id: "TX-9038", guest: "Dev M.", event: "Neon Night", type: "Table", method: "NetBanking", amount: 8500, fee: 170, date: "2026-12-22", status: "Failed" },
  { id: "TX-9037", guest: "Diya R.", event: "Beach Beats", type: "Ticket", method: "Card", amount: 999, fee: 20, date: "2026-12-21", status: "Refunded" },
  { id: "TX-9036", guest: "Sam A.", event: "Beach Beats", type: "Table", method: "UPI", amount: 15000, fee: 300, date: "2026-12-21", status: "Paid" },
];

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All Transactions" },
  { key: "paid", label: "Paid" },
  { key: "pending", label: "Pending & Failed" },
  { key: "refunded", label: "Refunded" },
];

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const badgeClass = (status: TxStatus) => {
  if (status === "Pending") return "tx-badge pending";
  if (status === "Failed") return "tx-badge failed";
  if (status === "Refunded") return "tx-badge refunded";
  return "tx-badge";
};

/* ---------- icons ---------- */
const ICONS = {
  wallet: "M4 6h13v3M4 6v13h16V9H4zM16 14h.01",
  check: "M5 12l5 5L20 7",
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  undo: "M3 10h10a5 5 0 010 10H9M3 10l4-4M3 10l4 4",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  download: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2",
  info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7h.01",
};

const Icon = ({ name, size = 16 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ICONS[name]} />
  </svg>
);

function StatCard({ label, value, icon }: { label: string; value: string; icon: keyof typeof ICONS }) {
  return (
    <div className="tx-card tx-stat">
      <span>{label}</span>
      <i><Icon name={icon} /></i>
      <b>{value}</b>
    </div>
  );
}

export default function TransactionHistoryPage() {
  const [rows, setRows] = useState<Transaction[]>(INITIAL_TRANSACTIONS);
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("All");
  const [type, setType] = useState("All");
  const [message, setMessage] = useState("");
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const [selected, setSelected] = useState<Transaction | null>(null);

  useEffect(() => {
    if (!menu && !selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(null);
        setSelected(null);
      }
    };
    const onClose = () => setMenu(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClose);
    };
  }, [menu, selected]);

  const paidTotal = rows.filter((r) => r.status === "Paid").reduce((s, r) => s + r.amount, 0);
  const pendingTotal = rows
    .filter((r) => r.status === "Pending" || r.status === "Failed")
    .reduce((s, r) => s + r.amount, 0);
  const refundedTotal = rows.filter((r) => r.status === "Refunded").reduce((s, r) => s + r.amount, 0);
  const feesTotal = rows.filter((r) => r.status === "Paid").reduce((s, r) => s + r.fee, 0);

  const q = search.trim().toLowerCase();
  const visible = rows.filter((r) => {
    if (tab === "paid" && r.status !== "Paid") return false;
    if (tab === "pending" && r.status !== "Pending" && r.status !== "Failed") return false;
    if (tab === "refunded" && r.status !== "Refunded") return false;
    if (method !== "All" && r.method !== method) return false;
    if (type !== "All" && r.type !== type) return false;
    if (!q) return true;
    return [r.id, r.guest, r.event, r.method, r.status].some((v) => v.toLowerCase().includes(q));
  });

  const updateStatus = (id: string, status: TxStatus) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    setSelected((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
    setMenu(null);
    setMessage(`${id} marked as ${status}.`);
  };

  const exportCsv = () => {
    const header = "ID,Guest,Event,Type,Method,Amount,Fee,Date,Status";
    const lines = visible.map((r) =>
      [r.id, r.guest, r.event, r.type, r.method, r.amount, r.fee, r.date, r.status]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
    setMessage(`Exported ${visible.length} transactions.`);
  };

  const menuRow = menu ? rows.find((r) => r.id === menu.id) ?? null : null;

  const detailRow = (label: string, value: ReactNode) => (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );

  return (
    <main className="tx-page">
      <header className="tx-head">
        <div>
          <h1>Transaction History</h1>
          <p>Review ticket and table payments, fees, and refunds.</p>
        </div>
        <button type="button" className="tx-btn" onClick={exportCsv}>
          <Icon name="download" />
          Export CSV
        </button>
      </header>

      <nav className="tx-tabs" aria-label="Transaction filters">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key ? "on" : undefined}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {message && (
        <div className="tx-message" role="status">
          {message}
        </div>
      )}

      <section className="tx-stats" aria-label="Payment totals">
        <StatCard label="Collected" value={money(paidTotal)} icon="wallet" />
        <StatCard label="Net after fees" value={money(paidTotal - feesTotal)} icon="check" />
        <StatCard label="Pending / Failed" value={money(pendingTotal)} icon="clock" />
        <StatCard label="Refunded" value={money(refundedTotal)} icon="undo" />
      </section>

      <section className="tx-card">
        <div className="tx-card-head">
          <h2>Payments ({visible.length})</h2>
          <div className="tx-tools">
            <input
              type="search"
              className="tx-input tx-search"
              placeholder="Search ID, guest..."
              aria-label="Search transactions"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="tx-filters">
          <label className="tx-field">
            Method
            <select
              className="tx-input"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="All">All methods</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="NetBanking">NetBanking</option>
              <option value="Cash">Cash</option>
            </select>
          </label>

          <label className="tx-field">
            Type
            <select
              className="tx-input"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="All">All types</option>
              <option value="Ticket">Ticket</option>
              <option value="Table">Table</option>
            </select>
          </label>

          {(method !== "All" || type !== "All" || search) && (
            <button
              type="button"
              className="tx-chip"
              onClick={() => {
                setMethod("All");
                setType("All");
                setSearch("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="tx-scroll">
          <table className="tx-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Guest</th>
                <th>Event</th>
                <th>Type</th>
                <th>Method</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Status</th>
                <th className="tx-end" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={9} className="tx-none">
                    No transactions match your filters.
                  </td>
                </tr>
              ) : (
                visible.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        type="button"
                        className="tx-link"
                        onClick={() => setSelected(row)}
                      >
                        {row.id}
                      </button>
                    </td>
                    <td>{row.guest}</td>
                    <td>{row.event}</td>
                    <td>{row.type}</td>
                    <td>{row.method}</td>
                    <td>{row.date}</td>
                    <td><b>{money(row.amount)}</b></td>
                    <td><span className={badgeClass(row.status)}>{row.status}</span></td>
                    <td className="tx-end">
                      <button
                        type="button"
                        className="tx-icon-btn"
                        aria-label={`Actions for ${row.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const r = e.currentTarget.getBoundingClientRect();
                          setMenu({
                            id: row.id,
                            top: Math.min(r.bottom + 6, window.innerHeight - 170),
                            left: Math.max(8, r.right - 190),
                          });
                        }}
                      >
                        <Icon name="dots" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="tx-note">
          <Icon name="info" />
          <span>Sample data shown. Connect your payments API to load live records.</span>
        </div>
      </section>

      {menu && menuRow && (
        <div
          className="tx-menu"
          style={{ top: menu.top, left: menu.left }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={() => { setSelected(menuRow); setMenu(null); }}>
            View details
          </button>
          {menuRow.status !== "Paid" && (
            <button type="button" onClick={() => updateStatus(menuRow.id, "Paid")}>
              Mark as Paid
            </button>
          )}
          {menuRow.status === "Paid" && (
            <button type="button" onClick={() => updateStatus(menuRow.id, "Refunded")}>
              Issue Refund
            </button>
          )}
        </div>
      )}

      {selected && (
        <div className="tx-overlay" onClick={() => setSelected(null)}>
          <div
            className="tx-card tx-summary"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tx-detail-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="tx-detail-title">{selected.id}</h2>
            <dl>
              {detailRow("Guest", selected.guest)}
              {detailRow("Event", selected.event)}
              {detailRow("Type", selected.type)}
              {detailRow("Method", selected.method)}
              {detailRow("Date", selected.date)}
              {detailRow("Amount", money(selected.amount))}
              {detailRow("Gateway fee", money(selected.fee))}
              {detailRow("Net payout", money(selected.amount - selected.fee))}
              {detailRow("Status", <span className={badgeClass(selected.status)}>{selected.status}</span>)}
            </dl>
            <button
              type="button"
              className="tx-btn ghost tx-wide"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
