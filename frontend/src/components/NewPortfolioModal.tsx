"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { api, type Portfolio } from "@/lib/api";

interface Row {
  ticker: string;
  quantity: string;
  avg_buy_price: string;
  sector: string;
}

const DEFAULT_ROWS: Row[] = [
  { ticker: "RELIANCE.NS", quantity: "25", avg_buy_price: "1250", sector: "Energy" },
  { ticker: "TCS.NS", quantity: "10", avg_buy_price: "3900", sector: "IT" },
  { ticker: "HDFCBANK.NS", quantity: "30", avg_buy_price: "1650", sector: "Banking" },
];

export function NewPortfolioModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (p: Portfolio) => void;
}) {
  const [name, setName] = useState("My Custom Equity Desk");
  const [benchmark, setBenchmark] = useState("^NSEI");
  const [currency, setCurrency] = useState("INR");
  const [rows, setRows] = useState<Row[]>(DEFAULT_ROWS);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const updateRow = (idx: number, field: keyof Row, value: string) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = rows
      .map((r) => ({
        ticker: r.ticker.trim().toUpperCase(),
        quantity: Number(r.quantity),
        avg_buy_price: Number(r.avg_buy_price),
        sector: r.sector.trim() || "General",
      }))
      .filter((r) => r.ticker && r.quantity > 0 && r.avg_buy_price > 0);

    if (!parsed.length) {
      setErr("Add at least one valid ticker with positive quantity and price.");
      return;
    }

    setBusy(true);
    setErr(null);
    try {
      const created = await api.createPortfolio({
        name: name.trim() || "Custom Portfolio",
        benchmark_ticker: benchmark.trim() || "^NSEI",
        currency,
        holdings: parsed,
      });
      onCreated(created);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create portfolio.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#171614]/55 flex items-center justify-center p-4">
      <div className="paper-card w-full max-w-2xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6">
        <div className="flex items-center justify-between border-b-2 border-[#171614] pb-3 mb-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#544e46] font-semibold">
              Portfolio Builder
            </p>
            <h2 className="font-editorial text-xl font-bold">Create Custom Portfolio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 border border-[#171614] hover:bg-[#ece4d6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block text-xs">
              <span className="font-semibold uppercase tracking-wider text-[10px] text-[#544e46]">
                Portfolio Name
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2.5 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold uppercase tracking-wider text-[10px] text-[#544e46]">
                Benchmark
              </span>
              <select
                value={benchmark}
                onChange={(e) => setBenchmark(e.target.value)}
                className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2.5 py-2 text-xs font-num"
              >
                <option value="^NSEI">^NSEI (NIFTY 50)</option>
                <option value="^BSESN">^BSESN (SENSEX)</option>
                <option value="^GSPC">^GSPC (S&amp;P 500)</option>
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-semibold uppercase tracking-wider text-[10px] text-[#544e46]">
                Currency
              </span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2.5 py-2 text-xs font-num"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#544e46]">
                Holdings (use .NS suffix for NSE tickers)
              </span>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [...prev, { ticker: "", quantity: "10", avg_buy_price: "500", sector: "General" }])
                }
                className="paper-btn-outline px-2.5 py-1 text-[11px] font-num inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Row
              </button>
            </div>

            {rows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  value={row.ticker}
                  onChange={(e) => updateRow(idx, "ticker", e.target.value)}
                  placeholder="TCS.NS"
                  className="col-span-4 border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs font-num"
                />
                <input
                  type="number"
                  step="any"
                  value={row.quantity}
                  onChange={(e) => updateRow(idx, "quantity", e.target.value)}
                  placeholder="Qty"
                  className="col-span-2 border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs font-num"
                />
                <input
                  type="number"
                  step="any"
                  value={row.avg_buy_price}
                  onChange={(e) => updateRow(idx, "avg_buy_price", e.target.value)}
                  placeholder="Avg Price"
                  className="col-span-3 border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs font-num"
                />
                <input
                  value={row.sector}
                  onChange={(e) => updateRow(idx, "sector", e.target.value)}
                  placeholder="Sector"
                  className="col-span-2 border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={rows.length <= 1}
                  onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1.5 text-[#b53724] hover:bg-[#fbece9] disabled:opacity-30 cursor-pointer flex justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {err && <p className="text-xs text-[#b53724] font-semibold">{err}</p>}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#d5cab8]">
            <button
              type="button"
              onClick={onClose}
              className="paper-btn-outline px-4 py-2 text-xs font-num font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="paper-btn px-4 py-2 text-xs font-num font-semibold cursor-pointer"
            >
              {busy ? "Creating..." : "Create & Analyze"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
