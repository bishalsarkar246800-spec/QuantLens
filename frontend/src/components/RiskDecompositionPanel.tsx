"use client";

import type { RiskDecompositionResult } from "@/lib/api";
import { cleanTicker } from "@/lib/format";

export function RiskDecompositionPanel({ data }: { data: RiskDecompositionResult | null }) {
  if (!data) {
    return (
      <div className="paper-card p-6 text-sm text-[#544e46] font-num">
        Computing Euler Marginal Risk Contributions...
      </div>
    );
  }

  const maxBar = Math.max(
    35,
    ...data.assets.flatMap((a) => [a.capital_weight_pct, a.risk_weight_pct]),
  );

  return (
    <div className="paper-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Euler Risk Decomposition (MCTR) · Hidden Risk Hog Detector
          </p>
          <h3 className="font-editorial text-xl font-bold text-[#171614]">
            Capital Weight vs Actual Risk Contribution
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-num">
          <span className="px-2.5 py-1 border border-[#171614]/40 bg-[#f5efe4]">
            Current Vol: <strong>{data.portfolio_volatility_pct.toFixed(1)}%</strong>
          </span>
          <span className="px-2.5 py-1 border border-[#1b5e3a] bg-[#eaf4ee] text-[#1b5e3a]">
            Risk-Parity Vol: <strong>{data.risk_parity_volatility_pct.toFixed(1)}%</strong>
            {data.volatility_reduction_pct > 0.05 && (
              <span className="ml-1">(-{data.volatility_reduction_pct.toFixed(1)}%)</span>
            )}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Visual Dual Comparison Bars */}
        <div className="xl:col-span-7 space-y-3.5">
          <div className="flex items-center gap-4 text-[11px] font-num text-[#544e46]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 bg-[#26486b] inline-block" /> Capital Weight %
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 bg-[#b53724] inline-block" /> Actual Risk Share % (Sums to 100%)
            </span>
          </div>

          {data.assets.map((a) => (
            <div key={a.ticker} className="p-3 bg-[#f5efe4] border border-[#d5cab8]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-num mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#171614]">{cleanTicker(a.ticker)}</span>
                  <span className="px-1.5 py-0.5 text-[10px] border border-[#c8bca6] bg-[#fbf8f2] text-[#544e46]">
                    {a.sector}
                  </span>
                  {a.is_risk_hog && (
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-[#b53724] text-[#fbf8f2]">
                      RISK HOG ({a.risk_to_capital_ratio.toFixed(2)}×)
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#544e46]">
                  Cap <strong className="text-[#26486b]">{a.capital_weight_pct.toFixed(1)}%</strong> → Risk{" "}
                  <strong className={a.risk_weight_pct > a.capital_weight_pct * 1.15 ? "text-[#b53724]" : "text-[#171614]"}>
                    {a.risk_weight_pct.toFixed(1)}%
                  </strong>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="w-full h-2 bg-[#e8dfd0] overflow-hidden">
                  <div
                    className="h-full bg-[#26486b]"
                    style={{ width: `${Math.min(100, (a.capital_weight_pct / maxBar) * 100)}%` }}
                  />
                </div>
                <div className="w-full h-2 bg-[#e8dfd0] overflow-hidden">
                  <div
                    className={`h-full ${a.is_risk_hog ? "bg-[#b53724]" : "bg-[#171614]"}`}
                    style={{ width: `${Math.min(100, (a.risk_weight_pct / maxBar) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Right: Risk-Parity Target Table */}
        <div className="xl:col-span-5 flex flex-col justify-between gap-3">
          <div className="paper-card-soft p-4 flex-1">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
              Equal-Risk Allocation Blueprint
            </p>
            <h4 className="font-editorial text-base font-bold text-[#171614] border-b border-[#d5cab8] pb-2 mb-3">
              Risk-Parity Target Weights
            </h4>

            <table className="w-full text-left text-xs font-num">
              <thead>
                <tr className="border-b border-[#171614] text-[10px] uppercase text-[#544e46]">
                  <th className="py-1.5 pr-2">Ticker</th>
                  <th className="py-1.5 pr-2 text-right">MCTR</th>
                  <th className="py-1.5 pr-2 text-right">Risk/Cap</th>
                  <th className="py-1.5 text-right">Risk-Parity Wt</th>
                </tr>
              </thead>
              <tbody>
                {data.assets.map((a) => (
                  <tr key={a.ticker} className="border-b border-[#e2d9c9] last:border-b-0">
                    <td className="py-2 pr-2 font-bold text-[#171614]">{cleanTicker(a.ticker)}</td>
                    <td className="py-2 pr-2 text-right text-[#544e46]">{a.mctr_pct.toFixed(1)}%</td>
                    <td
                      className={`py-2 pr-2 text-right font-semibold ${
                        a.risk_to_capital_ratio >= 1.25
                          ? "text-[#b53724]"
                          : a.risk_to_capital_ratio <= 0.85
                            ? "text-[#1b5e3a]"
                            : "text-[#171614]"
                      }`}
                    >
                      {a.risk_to_capital_ratio.toFixed(2)}×
                    </td>
                    <td className="py-2 text-right font-bold text-[#1b5e3a]">
                      {a.risk_parity_weight_pct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            className={`p-3 border-[1.5px] text-xs ${
              data.risk_hogs.length > 0
                ? "bg-[#fbece9] border-[#b53724] text-[#68190d]"
                : "bg-[#eaf4ee] border-[#1b5e3a] text-[#114027]"
            }`}
          >
            {data.risk_hogs.length > 0 ? (
              <>
                <strong>Hidden Risk Hog Alert:</strong>{" "}
                {data.risk_hogs.map(cleanTicker).join(", ")} contribute disproportionately more volatility than their rupee weight. Shifting toward Risk-Parity weights cuts volatility by{" "}
                <strong>{Math.max(0, data.volatility_reduction_pct).toFixed(1)}%</strong>.
              </>
            ) : (
              <>
                <strong>Balanced Risk Budget:</strong> No single stock dominates portfolio volatility by more than 1.25× its capital weight.
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
