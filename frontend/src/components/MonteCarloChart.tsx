"use client";

import { useState } from "react";
import type { MonteCarloResult } from "@/lib/api";
import { formatCurrency, formatSignedPct } from "@/lib/format";

interface Props {
  result: MonteCarloResult | null;
  currency: string;
  loading: boolean;
  horizonDays: number;
  numPaths: number;
  onRun: (horizonDays: number, numPaths: number) => void;
}

export function MonteCarloChart({
  result,
  currency,
  loading,
  horizonDays,
  numPaths,
  onRun,
}: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 880;
  const height = 340;
  const pad = { top: 24, right: 86, bottom: 36, left: 74 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const fan = result?.fan_chart ?? [];
  const allVals = fan.flatMap((d) => [d.p5, d.p95]);
  const minV = allVals.length ? Math.min(...allVals, result?.initial_value ?? 0) * 0.96 : 0;
  const maxV = allVals.length ? Math.max(...allVals, result?.initial_value ?? 1) * 1.04 : 1;
  const span = maxV - minV || 1;

  const xOf = (i: number) => pad.left + (i / Math.max(1, fan.length - 1)) * plotW;
  const yOf = (v: number) => pad.top + plotH - ((v - minV) / span) * plotH;

  const areaPath = (upperKey: "p95" | "p75", lowerKey: "p5" | "p25") => {
    if (!fan.length) return "";
    const top = fan.map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d[upperKey]).toFixed(1)}`).join(" ");
    const bot = [...fan]
      .reverse()
      .map((d, idx) => {
        const i = fan.length - 1 - idx;
        return `L${xOf(i).toFixed(1)},${yOf(d[lowerKey]).toFixed(1)}`;
      })
      .join(" ");
    return `${top} ${bot} Z`;
  };

  const linePath = (key: "p5" | "p25" | "p50" | "p75" | "p95") =>
    fan.map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d[key]).toFixed(1)}`).join(" ");

  const active = hoverIdx !== null && fan[hoverIdx] ? fan[hoverIdx] : fan[fan.length - 1];
  const last = fan[fan.length - 1];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minV + t * span);
  const xTickIndices = fan.length
    ? [0, Math.floor((fan.length - 1) * 0.25), Math.floor((fan.length - 1) * 0.5), Math.floor((fan.length - 1) * 0.75), fan.length - 1]
    : [];

  const pctDelta = (val: number) =>
    result && result.initial_value > 0 ? ((val - result.initial_value) / result.initial_value) * 100 : 0;

  const modGainPct = result
    ? Math.max(0, 100 - result.prob_loss_pct - result.prob_gain_20_pct)
    : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
      {/* Left: Fan Chart Canvas */}
      <div className="paper-card p-4 sm:p-5 xl:col-span-8 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
              Geometric Brownian Motion · Vectorized NumPy Engine
            </p>
            <h2 className="font-editorial text-xl font-bold text-[#171614]">
              Monte Carlo Wealth Cone ({numPaths.toLocaleString()} Paths)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex border-[1.5px] border-[#171614] bg-[#f5efe4]">
              {[
                { label: "6M", days: 126 },
                { label: "1Y", days: 252 },
                { label: "2Y", days: 504 },
                { label: "3Y", days: 756 },
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => onRun(opt.days, numPaths)}
                  disabled={loading}
                  className={`px-3 py-1.5 font-num font-semibold cursor-pointer transition-colors ${
                    horizonDays === opt.days
                      ? "bg-[#171614] text-[#fbf8f2]"
                      : "text-[#171614] hover:bg-[#e7decb]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Simulation paths"
              value={numPaths}
              onChange={(e) => onRun(horizonDays, Number(e.target.value))}
              disabled={loading}
              className="border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2.5 py-1.5 font-num text-xs font-semibold"
            >
              <option value={2000}>2,000 paths</option>
              <option value={5000}>5,000 paths</option>
              <option value={10000}>10,000 paths</option>
            </select>
          </div>
        </div>

        {loading || !result ? (
          <div className="h-[340px] flex items-center justify-center text-sm text-[#544e46] font-num">
            Simulating {numPaths.toLocaleString()} stochastic return trajectories...
          </div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto max-h-[380px] select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="mcOuterBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1b5e3a" stopOpacity="0.16" />
                  <stop offset="50%" stopColor="#26486b" stopOpacity="0.10" />
                  <stop offset="100%" stopColor="#b53724" stopOpacity="0.18" />
                </linearGradient>
                <linearGradient id="mcInnerBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1b5e3a" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#26486b" stopOpacity="0.20" />
                </linearGradient>
              </defs>

              {/* Plot area frame */}
              <rect
                x={pad.left}
                y={pad.top}
                width={plotW}
                height={plotH}
                fill="none"
                stroke="#d5cab8"
                strokeWidth="1"
              />

              {/* Horizontal gridlines & ticks */}
              {yTicks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={yOf(tick)}
                    y2={yOf(tick)}
                    stroke="#e1d8c8"
                    strokeWidth="1"
                    strokeDasharray={i === 0 || i === yTicks.length - 1 ? undefined : "3 3"}
                  />
                  <text
                    x={pad.left - 10}
                    y={yOf(tick) + 4}
                    textAnchor="end"
                    className="fill-[#544e46] text-[11px] font-num"
                  >
                    {formatCurrency(tick, currency)}
                  </text>
                </g>
              ))}

              {/* Vertical gridlines */}
              {xTickIndices.slice(1, -1).map((idx) => (
                <line
                  key={idx}
                  x1={xOf(idx)}
                  x2={xOf(idx)}
                  y1={pad.top}
                  y2={height - pad.bottom}
                  stroke="#e7dfd0"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              ))}

              {/* Initial Capital baseline */}
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={yOf(result.initial_value)}
                y2={yOf(result.initial_value)}
                stroke="#171614"
                strokeDasharray="5 4"
                strokeWidth="1.2"
                opacity="0.55"
              />

              {/* Percentile Bands */}
              <path d={areaPath("p95", "p5")} fill="url(#mcOuterBand)" />
              <path d={areaPath("p75", "p25")} fill="url(#mcInnerBand)" />

              {/* Curves */}
              <path d={linePath("p95")} fill="none" stroke="#1b5e3a" strokeWidth="1.8" strokeDasharray="4 3" />
              <path d={linePath("p75")} fill="none" stroke="#1b5e3a" strokeWidth="1" opacity="0.55" />
              <path d={linePath("p50")} fill="none" stroke="#171614" strokeWidth="2.8" />
              <path d={linePath("p25")} fill="none" stroke="#b53724" strokeWidth="1" opacity="0.55" />
              <path d={linePath("p5")} fill="none" stroke="#b53724" strokeWidth="1.8" strokeDasharray="4 3" />

              {/* Right-side direct curve annotations */}
              {last && (
                <g className="font-num text-[10px] font-bold">
                  <text x={width - pad.right + 8} y={yOf(last.p95) + 4} className="fill-[#1b5e3a]">
                    P95 {formatCurrency(last.p95, currency)}
                  </text>
                  <text x={width - pad.right + 8} y={yOf(last.p50) + 4} className="fill-[#171614]">
                    P50 {formatCurrency(last.p50, currency)}
                  </text>
                  <text x={width - pad.right + 8} y={yOf(last.p5) + 4} className="fill-[#b53724]">
                    P5 {formatCurrency(last.p5, currency)}
                  </text>
                </g>
              )}

              {/* Hover Crosshair */}
              {hoverIdx !== null && active && (
                <g>
                  <line
                    x1={xOf(hoverIdx)}
                    x2={xOf(hoverIdx)}
                    y1={pad.top}
                    y2={height - pad.bottom}
                    stroke="#171614"
                    strokeWidth="1.2"
                  />
                  <circle cx={xOf(hoverIdx)} cy={yOf(active.p95)} r="4.2" fill="#1b5e3a" stroke="#fbf8f2" strokeWidth="1.5" />
                  <circle cx={xOf(hoverIdx)} cy={yOf(active.p50)} r="5" fill="#171614" stroke="#fbf8f2" strokeWidth="1.5" />
                  <circle cx={xOf(hoverIdx)} cy={yOf(active.p5)} r="4.2" fill="#b53724" stroke="#fbf8f2" strokeWidth="1.5" />
                </g>
              )}

              {/* X Axis Labels */}
              {xTickIndices.map((idx, pos) => (
                <text
                  key={idx}
                  x={xOf(idx)}
                  y={height - 12}
                  textAnchor={pos === 0 ? "start" : pos === xTickIndices.length - 1 ? "end" : "middle"}
                  className="fill-[#544e46] text-[11px] font-num"
                >
                  Day {fan[idx].day}
                </text>
              ))}

              {/* Hover hit zones */}
              {fan.map((_, i) => (
                <rect
                  key={i}
                  x={xOf(i) - plotW / fan.length / 2}
                  y={pad.top}
                  width={plotW / fan.length}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              ))}
            </svg>

            {/* Footer Readout Bar */}
            {active && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#d5cab8] pt-3 text-xs font-num">
                <div className="flex items-center gap-3 text-[#544e46]">
                  <span>
                    Inspecting: <strong className="text-[#171614]">Day {active.day}</strong> / {result.horizon_days}
                  </span>
                  <span className="hidden sm:inline text-[11px]">· Inner band = 25th–75th · Outer = 5th–95th</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  <span className="px-2 py-0.5 border border-[#b53724]/50 text-[#b53724]">
                    P5: <strong>{formatCurrency(active.p5, currency)}</strong>
                  </span>
                  <span className="px-2 py-0.5 border border-[#171614]/50 text-[#171614]">
                    P50: <strong>{formatCurrency(active.p50, currency)}</strong>
                  </span>
                  <span className="px-2 py-0.5 border border-[#1b5e3a]/50 text-[#1b5e3a]">
                    P95: <strong>{formatCurrency(active.p95, currency)}</strong>
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Right: Terminal Outcome Telemetry Rail */}
      <div className="xl:col-span-4 flex flex-col gap-3">
        {result && (
          <>
            {/* Outcome Probability Stacked Bar */}
            <div className="paper-card p-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                Terminal Probability Distribution
              </p>
              <h3 className="font-editorial text-lg font-bold text-[#171614] mt-0.5">
                {horizonDays}-Day Outcome Odds
              </h3>

              <div className="mt-3 w-full h-4 flex border border-[#171614] overflow-hidden">
                <div
                  style={{ width: `${result.prob_loss_pct}%` }}
                  className="bg-[#b53724] h-full"
                  title={`Net Loss: ${result.prob_loss_pct.toFixed(1)}%`}
                />
                <div
                  style={{ width: `${modGainPct}%` }}
                  className="bg-[#a6631b] h-full"
                  title={`0% to +20%: ${modGainPct.toFixed(1)}%`}
                />
                <div
                  style={{ width: `${result.prob_gain_20_pct}%` }}
                  className="bg-[#1b5e3a] h-full"
                  title={`+20% Gain: ${result.prob_gain_20_pct.toFixed(1)}%`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 mt-3 text-[11px] font-num">
                <div>
                  <span className="inline-block w-2 h-2 bg-[#b53724] mr-1" />
                  <span className="text-[#544e46]">Loss</span>
                  <div className="font-bold text-[#b53724] text-sm">{result.prob_loss_pct.toFixed(1)}%</div>
                </div>
                <div>
                  <span className="inline-block w-2 h-2 bg-[#a6631b] mr-1" />
                  <span className="text-[#544e46]">0–20%</span>
                  <div className="font-bold text-[#171614] text-sm">{modGainPct.toFixed(1)}%</div>
                </div>
                <div>
                  <span className="inline-block w-2 h-2 bg-[#1b5e3a] mr-1" />
                  <span className="text-[#544e46]">&ge; +20%</span>
                  <div className="font-bold text-[#1b5e3a] text-sm">{result.prob_gain_20_pct.toFixed(1)}%</div>
                </div>
              </div>
            </div>

            {/* Scenario Cards */}
            <div className="paper-card p-4 flex-1 flex flex-col justify-between gap-2.5">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#544e46] font-semibold border-b border-[#d5cab8] pb-2">
                Terminal Wealth Scenarios (Start: {formatCurrency(result.initial_value, currency)})
              </p>

              {[
                {
                  label: "95th Percentile · Bull Case",
                  val: result.terminal_p95,
                  color: "text-[#1b5e3a]",
                  border: "border-[#1b5e3a]",
                },
                {
                  label: "50th Percentile · Median Path",
                  val: result.terminal_p50,
                  color: "text-[#171614]",
                  border: "border-[#171614]",
                },
                {
                  label: "5th Percentile · Bear Tail",
                  val: result.terminal_p5,
                  color: "text-[#b53724]",
                  border: "border-[#b53724]",
                },
              ].map((sc) => (
                <div
                  key={sc.label}
                  className={`p-3 bg-[#f5efe4] border ${sc.border} flex items-center justify-between gap-2`}
                >
                  <div>
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[#544e46]">
                      {sc.label}
                    </div>
                    <div className={`font-num text-lg font-bold mt-0.5 ${sc.color}`}>
                      {formatCurrency(sc.val, currency)}
                    </div>
                  </div>
                  <span className={`font-num text-xs font-bold px-2 py-0.5 border ${sc.border} ${sc.color}`}>
                    {formatSignedPct(pctDelta(sc.val), 1)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
