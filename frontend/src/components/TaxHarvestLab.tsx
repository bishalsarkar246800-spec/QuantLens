"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Scissors } from "lucide-react";
import { api, type TaxHarvestResult } from "@/lib/api";
import { cleanTicker, formatCurrency } from "@/lib/format";

export function TaxHarvestLab({
  portfolioId,
  currency,
}: {
  portfolioId: string;
  currency: string;
}) {
  const [realizedStcg, setRealizedStcg] = useState("45000");
  const [realizedLtcg, setRealizedLtcg] = useState("150000");
  const [daysMap, setDaysMap] = useState<Record<string, number>>({});
  const [result, setResult] = useState<TaxHarvestResult | null>(null);
  const [busy, setBusy] = useState(false);

  const runCalc = useCallback(
    async (overrideDays?: Record<string, number>) => {
      setBusy(true);
      try {
        const res = await api.runTaxHarvest(portfolioId, {
          holding_days_map: overrideDays ?? daysMap,
          realized_stcg: Math.max(0, Number(realizedStcg) || 0),
          realized_ltcg: Math.max(0, Number(realizedLtcg) || 0),
        });
        setResult(res);
      } finally {
        setBusy(false);
      }
    },
    [portfolioId, daysMap, realizedStcg, realizedLtcg],
  );

  useEffect(() => {
    void runCalc();
  }, [portfolioId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDaysChange = (ticker: string, days: number) => {
    const next = { ...daysMap, [ticker]: days };
    setDaysMap(next);
    void runCalc(next);
  };

  return (
    <div className="paper-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            India Budget FY25–26 Capital Gains Rules · STCG 20% | LTCG 12.5% (&gt; ₹1.25L Exempt)
          </p>
          <h2 className="font-editorial text-xl font-bold text-[#171614]">
            Tax-Loss Harvesting &amp; STCG / LTCG Exit Optimizer
          </h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCalc();
          }}
          className="flex flex-wrap items-end gap-2 font-num text-xs"
        >
          <label className="text-[10px] uppercase text-[#544e46]">
            Booked STCG (₹)
            <input
              type="number"
              min={0}
              step={5000}
              value={realizedStcg}
              onChange={(e) => setRealizedStcg(e.target.value)}
              className="mt-1 block w-28 border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs font-bold text-[#171614]"
            />
          </label>
          <label className="text-[10px] uppercase text-[#544e46]">
            Booked LTCG (₹)
            <input
              type="number"
              min={0}
              step={5000}
              value={realizedLtcg}
              onChange={(e) => setRealizedLtcg(e.target.value)}
              className="mt-1 block w-28 border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs font-bold text-[#171614]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="paper-btn px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            Recalculate
          </button>
        </form>
      </div>

      {result && (
        <>
          {/* Tax Savings KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-num">
            <div className="paper-card-soft p-3.5 border-[1.5px] border-[#1b5e3a]">
              <div className="text-[10px] uppercase text-[#1b5e3a] font-bold inline-flex items-center gap-1">
                <Scissors className="w-3 h-3" /> Potential Tax Saved
              </div>
              <div className="text-xl font-bold text-[#1b5e3a] mt-1">
                {formatCurrency(result.potential_tax_savings, currency)}
              </div>
              <div className="text-[11px] text-[#544e46] mt-0.5">
                {formatCurrency(result.estimated_tax_before_harvest, currency)} →{" "}
                <strong>{formatCurrency(result.estimated_tax_after_harvest, currency)}</strong>
              </div>
            </div>

            <div className="paper-card-soft p-3.5">
              <div className="text-[10px] uppercase text-[#544e46] font-semibold">
                Harvestable Losses
              </div>
              <div className="text-xl font-bold text-[#b53724] mt-1">
                {formatCurrency(result.harvestable_loss_total, currency)}
              </div>
              <div className="text-[11px] text-[#544e46] mt-0.5">
                STCL {formatCurrency(result.harvestable_stcl, currency)} · LTCL{" "}
                {formatCurrency(result.harvestable_ltcl, currency)}
              </div>
            </div>

            <div className="paper-card-soft p-3.5">
              <div className="text-[10px] uppercase text-[#544e46] font-semibold">
                LTCG ₹1.25L Exemption Left
              </div>
              <div className="text-xl font-bold text-[#171614] mt-1">
                {formatCurrency(result.ltcg_exemption_remaining, currency)}
              </div>
              <div className="text-[11px] text-[#544e46] mt-0.5">
                Used {formatCurrency(result.ltcg_exemption_used, currency)} of ₹1.25 L
              </div>
            </div>

            <div className="paper-card-soft p-3.5">
              <div className="text-[10px] uppercase text-[#544e46] font-semibold">
                Near-LTCG Watchlist
              </div>
              <div className="text-xl font-bold text-[#a6631b] mt-1">
                {result.near_ltcg_alerts.length} Stock{result.near_ltcg_alerts.length === 1 ? "" : "s"}
              </div>
              <div className="text-[11px] text-[#544e46] mt-0.5">
                Within 45 days of 12.5% LTCG
              </div>
            </div>
          </div>

          {/* Near-LTCG Countdown Alerts */}
          {result.near_ltcg_alerts.length > 0 && (
            <div className="space-y-2">
              {result.near_ltcg_alerts.map((al) => (
                <div
                  key={al.ticker}
                  className="p-3 bg-[#fbf3e4] border-[1.5px] border-[#a6631b] text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-1.5 text-[#5c3308]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <strong>{cleanTicker(al.ticker)}</strong> is only{" "}
                    <strong>{al.days_remaining} days</strong> away from 12.5% LTCG eligibility!
                  </span>
                  <span className="font-num font-bold text-[#1b5e3a]">
                    Waiting saves {formatCurrency(al.tax_saved_by_waiting, currency)} in tax
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Per-Holding Tax Ledger */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-num">
              <thead>
                <tr className="border-b-2 border-[#171614] text-[10px] uppercase tracking-wider text-[#544e46]">
                  <th className="py-2 pr-3">Ticker</th>
                  <th className="py-2 pr-3 text-right">Unrealized P&amp;L</th>
                  <th className="py-2 pr-3 text-center">Holding Days (Edit)</th>
                  <th className="py-2 pr-3">Tax Bucket</th>
                  <th className="py-2 pr-3 text-right">Est. Exit Tax</th>
                  <th className="py-2 text-right">Tax Strategy</th>
                </tr>
              </thead>
              <tbody>
                {result.positions.map((pos) => (
                  <tr key={pos.ticker} className="border-b border-[#e2d9c9] last:border-b-0 hover:bg-[#f2ebde]/65">
                    <td className="py-2.5 pr-3 font-bold text-[#171614]">{cleanTicker(pos.ticker)}</td>
                    <td
                      className={`py-2.5 pr-3 text-right font-bold ${
                        pos.unrealized_pnl >= 0 ? "text-[#1b5e3a]" : "text-[#b53724]"
                      }`}
                    >
                      {formatCurrency(pos.unrealized_pnl, currency)}
                    </td>
                    <td className="py-2.5 pr-3 text-center">
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        defaultValue={pos.days_held}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (v > 0 && v !== pos.days_held) handleDaysChange(pos.ticker, v);
                        }}
                        className="w-20 text-center border border-[#c8bca6] bg-[#fbf8f2] px-1.5 py-0.5 text-xs font-num"
                      />
                    </td>
                    <td className="py-2.5 pr-3 text-[#544e46]">{pos.tax_bucket}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold">
                      {formatCurrency(pos.estimated_exit_tax, currency)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-bold border ${
                          pos.recommendation === "HARVEST_LOSS"
                            ? "border-[#b53724] bg-[#fbece9] text-[#b53724]"
                            : pos.recommendation === "HOLD_FOR_LTCG"
                              ? "border-[#a6631b] bg-[#fbf3e4] text-[#a6631b]"
                              : "border-[#1b5e3a] bg-[#eaf4ee] text-[#1b5e3a]"
                        }`}
                      >
                        {pos.recommendation.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
