"use client";

import { useMemo, useState } from "react";
import type { EfficientFrontierResult, FrontierBucket } from "@/lib/api";
import { cleanTicker, formatCurrency } from "@/lib/format";

type StrategyKey = "current" | "min_volatility" | "max_sharpe";

export function EfficientFrontierChart({
  data,
  currency,
}: {
  data: EfficientFrontierResult | null;
  currency: string;
}) {
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyKey>("max_sharpe");
  const [hoveredPt, setHoveredPt] = useState<{ label: string; return_pct: number; volatility_pct: number; sharpe: number } | null>(null);

  const frontierCurve = useMemo(() => {
    if (!data) return [];
    const pts = [
      ...data.cloud,
      {
        return_pct: data.min_volatility.return_pct,
        volatility_pct: data.min_volatility.volatility_pct,
        sharpe: data.min_volatility.sharpe,
      },
      {
        return_pct: data.max_sharpe.return_pct,
        volatility_pct: data.max_sharpe.volatility_pct,
        sharpe: data.max_sharpe.sharpe,
      },
    ].sort((a, b) => a.volatility_pct - b.volatility_pct);

    // Upper Pareto frontier envelope (non-dominated portfolios)
    const hull: typeof pts = [];
    let bestRet = -Infinity;
    for (const p of pts) {
      if (p.return_pct > bestRet) {
        hull.push(p);
        bestRet = p.return_pct;
      }
    }
    return hull;
  }, [data]);

  if (!data) {
    return (
      <div className="paper-card p-6 text-sm text-[#544e46] font-num">
        Computing Markowitz SLSQP Efficient Frontier...
      </div>
    );
  }

  const width = 760;
  const height = 360;
  const pad = { top: 24, right: 32, bottom: 44, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const keyPoints = [data.current, data.min_volatility, data.max_sharpe];
  const allVols = [...data.cloud.map((c) => c.volatility_pct), ...keyPoints.map((k) => k.volatility_pct)];
  const allRets = [...data.cloud.map((c) => c.return_pct), ...keyPoints.map((k) => k.return_pct)];

  const minX = Math.max(0, Math.min(...allVols) - 1.4);
  const maxX = Math.max(...allVols) + 1.6;
  const minY = Math.min(...allRets) - 2.5;
  const maxY = Math.max(...allRets) + 3.0;

  const xOf = (v: number) => pad.left + ((v - minX) / (maxX - minX || 1)) * plotW;
  const yOf = (r: number) => pad.top + plotH - ((r - minY) / (maxY - minY || 1)) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * (maxY - minY));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * (maxX - minX));

  const frontierPath = frontierCurve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${xOf(pt.volatility_pct).toFixed(1)},${yOf(pt.return_pct).toFixed(1)}`)
    .join(" ");

  const strategies: Array<{ key: StrategyKey; bucket: FrontierBucket; color: string; border: string; tag: string }> = [
    { key: "current", bucket: data.current, color: "text-[#b53724]", border: "border-[#b53724]", tag: "Current" },
    { key: "min_volatility", bucket: data.min_volatility, color: "text-[#26486b]", border: "border-[#26486b]", tag: "Min Vol" },
    { key: "max_sharpe", bucket: data.max_sharpe, color: "text-[#1b5e3a]", border: "border-[#1b5e3a]", tag: "Max Sharpe" },
  ];

  const activeBucket = data[selectedStrategy];
  const inspected = hoveredPt ?? {
    label: activeBucket.label,
    return_pct: activeBucket.return_pct,
    volatility_pct: activeBucket.volatility_pct,
    sharpe: activeBucket.sharpe,
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left: Interactive Frontier Scatter */}
        <div className="paper-card p-4 sm:p-5 xl:col-span-7 flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#d5cab8] pb-3 mb-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                Modern Portfolio Theory · SciPy SLSQP Solver (Long-Only)
              </p>
              <h2 className="font-editorial text-xl font-bold text-[#171614]">
                Markowitz Efficient Frontier
              </h2>
            </div>
            <div className="font-num text-[11px] px-2.5 py-1 border border-[#171614]/40 bg-[#f5efe4]">
              <strong>{inspected.label}:</strong> Ret {inspected.return_pct.toFixed(1)}% · Vol{" "}
              {inspected.volatility_pct.toFixed(1)}% · SR {inspected.sharpe.toFixed(2)}
            </div>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-[380px] select-none"
            onMouseLeave={() => setHoveredPt(null)}
          >
            {/* Plot border */}
            <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="none" stroke="#d5cab8" strokeWidth="1" />

            {/* Horizontal grid */}
            {yTicks.map((yVal, i) => (
              <g key={i}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={yOf(yVal)}
                  y2={yOf(yVal)}
                  stroke="#e1d8c8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text x={pad.left - 10} y={yOf(yVal) + 4} textAnchor="end" className="fill-[#544e46] text-[11px] font-num">
                  {yVal.toFixed(1)}%
                </text>
              </g>
            ))}

            {/* Vertical grid */}
            {xTicks.map((xVal, i) => (
              <g key={i}>
                <line
                  x1={xOf(xVal)}
                  x2={xOf(xVal)}
                  y1={pad.top}
                  y2={height - pad.bottom}
                  stroke="#e7dfd0"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text x={xOf(xVal)} y={height - 20} textAnchor="middle" className="fill-[#544e46] text-[11px] font-num">
                  {xVal.toFixed(1)}%
                </text>
              </g>
            ))}

            {/* Zero return line */}
            {0 > minY && 0 < maxY && (
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={yOf(0)}
                y2={yOf(0)}
                stroke="#171614"
                strokeWidth="1"
                strokeDasharray="5 4"
                opacity="0.45"
              />
            )}

            <text x={width / 2} y={height - 4} textAnchor="middle" className="fill-[#544e46] text-[10px] uppercase tracking-widest font-num">
              Annualized Volatility (Risk) →
            </text>

            {/* Pareto Efficient Frontier Envelope */}
            {frontierPath && (
              <path
                d={frontierPath}
                fill="none"
                stroke="#1b5e3a"
                strokeWidth="2.2"
                strokeDasharray="6 4"
                opacity="0.8"
              />
            )}

            {/* Simulated Cloud */}
            {data.cloud.map((pt, idx) => (
              <circle
                key={idx}
                cx={xOf(pt.volatility_pct)}
                cy={yOf(pt.return_pct)}
                r="3.8"
                fill={pt.sharpe >= data.current.sharpe ? "#26486b" : "#9c9180"}
                opacity="0.48"
                className="cursor-pointer hover:opacity-100"
                onMouseEnter={() =>
                  setHoveredPt({
                    label: `Sim #${idx + 1}`,
                    return_pct: pt.return_pct,
                    volatility_pct: pt.volatility_pct,
                    sharpe: pt.sharpe,
                  })
                }
              />
            ))}

            {/* Current Portfolio Marker */}
            <g
              className="cursor-pointer"
              onMouseEnter={() =>
                setHoveredPt({
                  label: "Current Portfolio",
                  return_pct: data.current.return_pct,
                  volatility_pct: data.current.volatility_pct,
                  sharpe: data.current.sharpe,
                })
              }
              onClick={() => setSelectedStrategy("current")}
            >
              <circle
                cx={xOf(data.current.volatility_pct)}
                cy={yOf(data.current.return_pct)}
                r="8"
                fill="#b53724"
                stroke="#fbf8f2"
                strokeWidth="2"
              />
              <text
                x={xOf(data.current.volatility_pct) + 12}
                y={yOf(data.current.return_pct) + 4}
                className="fill-[#b53724] text-[11px] font-num font-bold"
              >
                Current
              </text>
            </g>

            {/* Min Volatility Marker */}
            <g
              className="cursor-pointer"
              onMouseEnter={() =>
                setHoveredPt({
                  label: "Min Volatility",
                  return_pct: data.min_volatility.return_pct,
                  volatility_pct: data.min_volatility.volatility_pct,
                  sharpe: data.min_volatility.sharpe,
                })
              }
              onClick={() => setSelectedStrategy("min_volatility")}
            >
              <rect
                x={xOf(data.min_volatility.volatility_pct) - 7}
                y={yOf(data.min_volatility.return_pct) - 7}
                width="14"
                height="14"
                fill="#26486b"
                stroke="#fbf8f2"
                strokeWidth="2"
              />
              <text
                x={xOf(data.min_volatility.volatility_pct) + 12}
                y={yOf(data.min_volatility.return_pct) - 6}
                className="fill-[#26486b] text-[11px] font-num font-bold"
              >
                Min Vol
              </text>
            </g>

            {/* Max Sharpe Marker */}
            <g
              className="cursor-pointer"
              onMouseEnter={() =>
                setHoveredPt({
                  label: "Max Sharpe Optimal",
                  return_pct: data.max_sharpe.return_pct,
                  volatility_pct: data.max_sharpe.volatility_pct,
                  sharpe: data.max_sharpe.sharpe,
                })
              }
              onClick={() => setSelectedStrategy("max_sharpe")}
            >
              <polygon
                points={`${xOf(data.max_sharpe.volatility_pct)},${yOf(data.max_sharpe.return_pct) - 9} ${xOf(data.max_sharpe.volatility_pct) + 9},${yOf(data.max_sharpe.return_pct) + 7} ${xOf(data.max_sharpe.volatility_pct) - 9},${yOf(data.max_sharpe.return_pct) + 7}`}
                fill="#1b5e3a"
                stroke="#fbf8f2"
                strokeWidth="1.8"
              />
              <text
                x={xOf(data.max_sharpe.volatility_pct) + 12}
                y={yOf(data.max_sharpe.return_pct) + 4}
                className="fill-[#1b5e3a] text-[11px] font-num font-bold"
              >
                Max Sharpe
              </text>
            </g>
          </svg>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-num border-t border-[#d5cab8] pt-3">
            <div className="flex flex-wrap gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#b53724] inline-block" />
                Current ({data.current.sharpe.toFixed(2)} SR)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 bg-[#26486b] inline-block" />
                Min Vol ({data.min_volatility.volatility_pct.toFixed(1)}% vol)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[11px] border-b-[#1b5e3a] inline-block" />
                Max Sharpe ({data.max_sharpe.sharpe.toFixed(2)} SR)
              </span>
            </div>
            <span className="text-[11px] text-[#544e46]">Click markers or cards to inspect weights</span>
          </div>
        </div>

        {/* Right: Strategy Comparison + Live Target Weight Breakdown */}
        <div className="paper-card p-4 sm:p-5 xl:col-span-5 flex flex-col justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
              Strategy Comparison
            </p>
            <h3 className="font-editorial text-lg font-bold text-[#171614] border-b border-[#d5cab8] pb-2.5 mb-3">
              Select Target Allocation Profile
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {strategies.map(({ key, bucket, color, border, tag }) => {
                const isSelected = selectedStrategy === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedStrategy(key)}
                    className={`text-left p-3 border-[1.5px] transition-colors cursor-pointer ${
                      isSelected
                        ? `${border} bg-[#ece4d6]`
                        : "border-[#d5cab8] bg-[#fbf8f2] hover:bg-[#f2ebde]"
                    }`}
                  >
                    <div className={`text-[10px] uppercase font-num font-bold ${color}`}>{tag}</div>
                    <div className="font-num text-base font-bold text-[#171614] mt-1">
                      SR {bucket.sharpe.toFixed(2)}
                    </div>
                    <div className="font-num text-[11px] text-[#544e46] mt-1">
                      Ret <strong className={bucket.return_pct >= 0 ? "text-[#1b5e3a]" : "text-[#b53724]"}>{bucket.return_pct.toFixed(1)}%</strong>
                    </div>
                    <div className="font-num text-[11px] text-[#544e46]">
                      Vol <strong>{bucket.volatility_pct.toFixed(1)}%</strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Weight Bars for Selected Strategy */}
          <div className="flex-1 flex flex-col justify-between border-t border-[#d5cab8] pt-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-2.5">
                <span className="font-editorial font-bold text-sm text-[#171614]">
                  {activeBucket.label} Weights
                </span>
                <span className="font-num text-[11px] text-[#544e46]">Sum = 100.0% (Long-Only)</span>
              </div>

              <div className="space-y-2.5">
                {Object.entries(activeBucket.weights)
                  .sort((a, b) => b[1] - a[1])
                  .map(([ticker, wt]) => (
                    <div key={ticker}>
                      <div className="flex justify-between text-xs font-num mb-1">
                        <span className="font-bold text-[#171614]">{cleanTicker(ticker)}</span>
                        <span className="font-semibold">{wt.toFixed(1)}%</span>
                      </div>
                      <div className="w-full h-2 bg-[#ece4d6] border border-[#171614]/25 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            selectedStrategy === "max_sharpe"
                              ? "bg-[#1b5e3a]"
                              : selectedStrategy === "min_volatility"
                                ? "bg-[#26486b]"
                                : "bg-[#b53724]"
                          }`}
                          style={{ width: `${Math.min(100, wt)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Actionable Rebalance Trade Ticket */}
      <div className="paper-card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#d5cab8] pb-3 mb-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
              Self-Financing Rebalance Ticket · Current → Max Sharpe Optimal
            </p>
            <h3 className="font-editorial text-lg font-bold text-[#171614]">
              Exact Allocation Shift &amp; Share Order Blotter
            </h3>
          </div>
          <span className="font-num text-xs text-[#544e46]">
            Portfolio Capital: <strong className="text-[#171614]">{formatCurrency(data.total_value, currency)}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-num">
            <thead>
              <tr className="border-b-2 border-[#171614] text-[10px] uppercase tracking-wider text-[#544e46]">
                <th className="py-2 pr-3">Ticker</th>
                <th className="py-2 pr-3">Sector</th>
                <th className="py-2 pr-3 text-right">Current Wt</th>
                <th className="py-2 pr-3 text-right">Optimal Wt</th>
                <th className="py-2 pr-3 text-center">Action</th>
                <th className="py-2 pr-3 text-right">Est. Shares</th>
                <th className="py-2 text-right">Capital Shift</th>
              </tr>
            </thead>
            <tbody>
              {data.rebalance_trades.map((t) => (
                <tr key={t.ticker} className="border-b border-[#e2d9c9] last:border-b-0 hover:bg-[#f2ebde]/65 transition-colors">
                  <td className="py-2.5 pr-3 font-bold text-[#171614]">{cleanTicker(t.ticker)}</td>
                  <td className="py-2.5 pr-3">
                    <span className="inline-block px-2 py-0.5 text-[10px] border border-[#c8bca6] bg-[#f5efe4] text-[#544e46]">
                      {t.sector}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-right">{t.current_weight_pct.toFixed(1)}%</td>
                  <td className="py-2.5 pr-3 text-right font-bold">{t.target_weight_pct.toFixed(1)}%</td>
                  <td className="py-2.5 pr-3 text-center">
                    <span
                      className={`inline-block min-w-[54px] px-2 py-0.5 text-[10px] font-bold border ${
                        t.action === "BUY"
                          ? "border-[#1b5e3a] text-[#1b5e3a] bg-[#eaf4ee]"
                          : t.action === "SELL"
                            ? "border-[#b53724] text-[#b53724] bg-[#fbece9]"
                            : "border-[#9f9484] text-[#544e46] bg-[#ece4d6]"
                      }`}
                    >
                      {t.action}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    {t.delta_shares > 0 ? `+${t.delta_shares.toFixed(1)}` : t.delta_shares.toFixed(1)}
                  </td>
                  <td
                    className={`py-2.5 text-right font-semibold ${
                      t.delta_amount > 0 ? "text-[#1b5e3a]" : t.delta_amount < 0 ? "text-[#b53724]" : "text-[#544e46]"
                    }`}
                  >
                    {t.delta_amount > 0 ? "+" : ""}
                    {formatCurrency(t.delta_amount, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
