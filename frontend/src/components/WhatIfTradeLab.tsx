"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Play } from "lucide-react";
import { api, type Portfolio, type WhatIfResult } from "@/lib/api";
import { cleanTicker, formatCurrency, formatSignedPct } from "@/lib/format";

const QUICK_IDEAS = [
  { ticker: "ITC.NS", sector: "FMCG", label: "ITC (Defensive FMCG)" },
  { ticker: "TATAMOTORS.NS", sector: "Auto", label: "Tata Motors (High Beta)" },
  { ticker: "SUNPHARMA.NS", sector: "Pharma", label: "Sun Pharma (Hedge)" },
  { ticker: "NVDA", sector: "Global Tech", label: "NVIDIA (US Growth)" },
];

export function WhatIfTradeLab({
  portfolio,
  onTradeCommitted,
}: {
  portfolio: Portfolio;
  onTradeCommitted: () => void;
}) {
  const [action, setAction] = useState<"BUY" | "SELL">("BUY");
  const [ticker, setTicker] = useState("ITC.NS");
  const [amount, setAmount] = useState("50000");
  const [sector, setSector] = useState("FMCG");
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [committedMsg, setCommittedMsg] = useState<string | null>(null);

  const currency = portfolio.currency || "INR";

  const handleSimulate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const numAmt = Number(amount);
    if (!ticker.trim() || !numAmt || numAmt <= 0) {
      setErr("Enter a valid ticker and positive trade amount.");
      return;
    }
    setBusy(true);
    setErr(null);
    setCommittedMsg(null);
    try {
      const res = await api.simulateWhatIf(portfolio.id, {
        ticker: ticker.trim().toUpperCase(),
        action,
        amount: numAmt,
        sector: sector.trim() || "General",
      });
      setResult(res);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Simulation failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCommitTrade = async () => {
    if (!result || result.trade.action !== "BUY") return;
    setCommitting(true);
    setErr(null);
    try {
      await api.addHolding(portfolio.id, {
        ticker: result.trade.ticker,
        quantity: Math.max(1, Math.round(result.trade.quantity)),
        avg_buy_price: result.trade.spot_price,
        sector: result.trade.sector,
      });
      setCommittedMsg(
        `Committed BUY ${Math.max(1, Math.round(result.trade.quantity))} ${cleanTicker(result.trade.ticker)} to portfolio.`,
      );
      onTradeCommitted();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Failed to apply trade.");
    } finally {
      setCommitting(false);
    }
  };

  const rows = result
    ? [
        {
          label: "Portfolio Value",
          before: formatCurrency(result.before.total_value, currency),
          after: formatCurrency(result.after.total_value, currency),
          delta: formatCurrency(result.after.total_value - result.before.total_value, currency),
          good: null as boolean | null,
        },
        {
          label: "Sharpe Ratio",
          before: result.before.sharpe_ratio.toFixed(2),
          after: result.after.sharpe_ratio.toFixed(2),
          delta: `${result.deltas.sharpe_delta >= 0 ? "+" : ""}${result.deltas.sharpe_delta.toFixed(2)}`,
          good: result.deltas.sharpe_delta >= 0,
        },
        {
          label: "Ann. Volatility",
          before: `${result.before.volatility_pct.toFixed(1)}%`,
          after: `${result.after.volatility_pct.toFixed(1)}%`,
          delta: formatSignedPct(result.deltas.volatility_delta_pct, 2),
          good: result.deltas.volatility_delta_pct <= 0,
        },
        {
          label: "1-Day 95% VaR",
          before: formatCurrency(result.before.var_95_amount, currency),
          after: formatCurrency(result.after.var_95_amount, currency),
          delta: `${result.deltas.var_95_delta_amount >= 0 ? "+" : ""}${formatCurrency(result.deltas.var_95_delta_amount, currency)}`,
          good: result.deltas.var_95_delta_amount <= 0,
        },
        {
          label: "Portfolio Beta",
          before: result.before.beta.toFixed(2),
          after: result.after.beta.toFixed(2),
          delta: `${result.deltas.beta_delta >= 0 ? "+" : ""}${result.deltas.beta_delta.toFixed(2)}`,
          good: null as boolean | null,
        },
        {
          label: "Top Sector Weight",
          before: `${result.before.max_sector_pct.toFixed(1)}%`,
          after: `${result.after.max_sector_pct.toFixed(1)}%`,
          delta: formatSignedPct(result.deltas.max_sector_delta_pct, 1),
          good: result.deltas.max_sector_delta_pct <= 0,
        },
      ]
    : [];

  return (
    <div className="paper-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Pre-Trade Sandbox · Test Risk Impact Before Placing Broker Orders
          </p>
          <h2 className="font-editorial text-xl font-bold text-[#171614]">
            What-If Pre-Trade Risk Simulator
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_IDEAS.map((idea) => (
            <button
              key={idea.ticker}
              type="button"
              onClick={() => {
                setAction("BUY");
                setTicker(idea.ticker);
                setSector(idea.sector);
              }}
              className="px-2.5 py-1 text-[11px] font-num border border-[#c8bca6] bg-[#f5efe4] hover:bg-[#ece4d6] cursor-pointer"
            >
              + {idea.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trade Form */}
      <form onSubmit={handleSimulate} className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end mb-4">
        <div className="col-span-2 sm:col-span-2">
          <label className="text-[10px] font-num uppercase font-semibold text-[#544e46]">Side</label>
          <div className="mt-1 grid grid-cols-2 border-[1.5px] border-[#171614]">
            {(["BUY", "SELL"] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setAction(side)}
                className={`py-2 text-xs font-num font-bold cursor-pointer ${
                  action === side
                    ? side === "BUY"
                      ? "bg-[#1b5e3a] text-[#fbf8f2]"
                      : "bg-[#b53724] text-[#fbf8f2]"
                    : "bg-[#fbf8f2] text-[#171614]"
                }`}
              >
                {side}
              </button>
            ))}
          </div>
        </div>

        <label className="col-span-1 sm:col-span-3 text-[10px] font-num uppercase font-semibold text-[#544e46]">
          Ticker Symbol
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            placeholder="ITC.NS"
            className="mt-1 w-full border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2.5 py-2 text-xs font-num font-bold text-[#171614]"
          />
        </label>

        <label className="col-span-1 sm:col-span-3 text-[10px] font-num uppercase font-semibold text-[#544e46]">
          Order Value ({currency})
          <input
            type="number"
            min={1000}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 w-full border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2.5 py-2 text-xs font-num font-bold text-[#171614]"
          />
        </label>

        <label className="col-span-1 sm:col-span-2 text-[10px] font-num uppercase font-semibold text-[#544e46]">
          Sector
          <input
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            placeholder="FMCG"
            className="mt-1 w-full border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2.5 py-2 text-xs text-[#171614]"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="col-span-1 sm:col-span-2 paper-btn py-2 px-3 text-xs font-num font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          {busy ? "Running..." : "Simulate"}
        </button>
      </form>

      {err && (
        <div className="mb-3 p-3 bg-[#fbece9] border-[1.5px] border-[#b53724] text-xs text-[#68190d] font-semibold">
          {err}
        </div>
      )}

      {committedMsg && (
        <div className="mb-3 p-3 bg-[#eaf4ee] border-[1.5px] border-[#1b5e3a] text-xs text-[#114027] font-semibold inline-flex items-center gap-2 w-full">
          <CheckCircle2 className="w-4 h-4" />
          {committedMsg}
        </div>
      )}

      {result ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Before vs After Table */}
          <div className="xl:col-span-8 paper-card-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d5cab8] pb-2.5 mb-3">
              <div className="text-xs font-num">
                <strong>
                  {result.trade.action} ~{result.trade.quantity.toFixed(1)} {cleanTicker(result.trade.ticker)}
                </strong>{" "}
                @ {formatCurrency(result.trade.spot_price, currency)} (
                {formatCurrency(result.trade.trade_value, currency)})
              </div>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-num font-bold border ${
                  result.verdict_tone === "good"
                    ? "border-[#1b5e3a] bg-[#eaf4ee] text-[#1b5e3a]"
                    : result.verdict_tone === "bad"
                      ? "border-[#b53724] bg-[#fbece9] text-[#b53724]"
                      : "border-[#c8bca6] bg-[#f5efe4] text-[#171614]"
                }`}
              >
                {result.verdict}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-num">
              {rows.map((r) => (
                <div key={r.label} className="p-3 bg-[#f5efe4] border border-[#d5cab8]">
                  <div className="text-[10px] uppercase text-[#544e46] font-semibold">{r.label}</div>
                  <div className="flex items-center gap-1.5 mt-1 text-xs">
                    <span className="text-[#544e46]">{r.before}</span>
                    <ArrowRight className="w-3 h-3 text-[#544e46]" />
                    <strong className="text-sm text-[#171614]">{r.after}</strong>
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-1 ${
                      r.good === true
                        ? "text-[#1b5e3a]"
                        : r.good === false
                          ? "text-[#b53724]"
                          : "text-[#544e46]"
                    }`}
                  >
                    Δ {r.delta}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Candidate Correlation & Commit Action */}
          <div className="xl:col-span-4 paper-card-soft p-4 flex flex-col justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                Overlap Check vs Existing Book
              </p>
              <h4 className="font-editorial text-base font-bold text-[#171614] border-b border-[#d5cab8] pb-2 mb-2.5">
                {cleanTicker(result.trade.ticker)} Correlations
              </h4>
              <div className="space-y-1.5 font-num text-xs">
                {result.candidate_correlations.map((c) => (
                  <div key={c.ticker} className="flex items-center justify-between">
                    <span className="text-[#171614] font-semibold">{cleanTicker(c.ticker)}</span>
                    <span
                      className={`font-bold ${
                        c.correlation >= 0.7
                          ? "text-[#b53724]"
                          : c.correlation <= 0.2
                            ? "text-[#1b5e3a]"
                            : "text-[#544e46]"
                      }`}
                    >
                      ρ = {c.correlation.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {result.trade.action === "BUY" && (
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommitTrade()}
                className="paper-btn w-full py-2 text-xs font-num font-bold cursor-pointer"
              >
                {committing ? "Applying Trade..." : `Commit BUY ${cleanTicker(result.trade.ticker)} to Book`}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 bg-[#f5efe4] border border-dashed border-[#c8bca6] text-xs text-[#544e46] font-num">
          Pick a quick idea above or type any NSE/US ticker and click <strong>Simulate</strong> to inspect exact Sharpe, VaR, Volatility, and Correlation impact before buying.
        </div>
      )}
    </div>
  );
}
