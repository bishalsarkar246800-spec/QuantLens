"use client";

import { useState } from "react";
import type { DrawdownForensicsResult } from "@/lib/api";

export function UnderwaterDrawdownChart({
  data,
  benchmarkLabel,
}: {
  data: DrawdownForensicsResult | null;
  benchmarkLabel: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.series.length < 2) {
    return (
      <div className="paper-card p-6 text-sm text-[#544e46] font-num">
        Computing underwater drawdown &amp; recovery forensics...
      </div>
    );
  }

  const width = 820;
  const height = 250;
  const pad = { top: 20, right: 24, bottom: 32, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const series = data.series;
  const minVal = Math.min(
    -5,
    ...series.flatMap((d) => [d.portfolio_dd_pct, d.benchmark_dd_pct]),
  ) * 1.1;

  const xOf = (i: number) => pad.left + (i / (series.length - 1)) * plotW;
  const yOf = (v: number) => pad.top + ((0 - v) / (0 - minVal || 1)) * plotH;

  const portLine = series
    .map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d.portfolio_dd_pct).toFixed(1)}`)
    .join(" ");
  const portArea = `${portLine} L${xOf(series.length - 1).toFixed(1)},${yOf(0).toFixed(1)} L${xOf(0).toFixed(1)},${yOf(0).toFixed(1)} Z`;

  const benchLine = series
    .map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d.benchmark_dd_pct).toFixed(1)}`)
    .join(" ");

  const active = hoverIdx !== null ? series[hoverIdx] : series[series.length - 1];
  const yTicks = [0, minVal * 0.33, minVal * 0.66, minVal];

  return (
    <div className="paper-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Underwater Drawdown Forensics · Peak-to-Trough Pain Index
          </p>
          <h3 className="font-editorial text-xl font-bold text-[#171614]">
            Underwater Depth &amp; Recovery Timeline
          </h3>
        </div>

        <div className="flex flex-wrap gap-2.5 text-xs font-num">
          <span className="px-2.5 py-1 border border-[#b53724] bg-[#fbece9] text-[#b53724]">
            Max DD: <strong>{data.max_drawdown_pct.toFixed(1)}%</strong>
          </span>
          <span className="px-2.5 py-1 border border-[#c8bca6] bg-[#f5efe4]">
            Ulcer Index: <strong>{data.ulcer_index.toFixed(2)}</strong>
          </span>
          <span className="px-2.5 py-1 border border-[#c8bca6] bg-[#f5efe4]">
            Pain Avg: <strong>-{data.pain_index_pct.toFixed(1)}%</strong>
          </span>
          <span className="px-2.5 py-1 border border-[#171614] bg-[#fbf8f2]">
            Longest Underwater: <strong>{data.longest_underwater_days}d</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Underwater SVG */}
        <div className="xl:col-span-7 flex flex-col justify-between">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-[290px] select-none"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b53724" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#b53724" stopOpacity="0.34" />
              </linearGradient>
            </defs>

            <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="none" stroke="#d5cab8" strokeWidth="1" />

            {yTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={yOf(tick)}
                  y2={yOf(tick)}
                  stroke={i === 0 ? "#171614" : "#e1d8c8"}
                  strokeWidth={i === 0 ? "1.4" : "1"}
                  strokeDasharray={i === 0 ? undefined : "3 3"}
                />
                <text x={pad.left - 8} y={yOf(tick) + 4} textAnchor="end" className="fill-[#544e46] text-[10px] font-num">
                  {tick.toFixed(0)}%
                </text>
              </g>
            ))}

            <path d={portArea} fill="url(#ddGrad)" />
            <path d={benchLine} fill="none" stroke="#a6631b" strokeWidth="1.6" strokeDasharray="4 4" />
            <path d={portLine} fill="none" stroke="#b53724" strokeWidth="2.2" />

            {hoverIdx !== null && (
              <g>
                <line
                  x1={xOf(hoverIdx)}
                  x2={xOf(hoverIdx)}
                  y1={pad.top}
                  y2={height - pad.bottom}
                  stroke="#171614"
                  strokeWidth="1"
                />
                <circle cx={xOf(hoverIdx)} cy={yOf(active.portfolio_dd_pct)} r="4" fill="#b53724" stroke="#fbf8f2" strokeWidth="1.5" />
                <circle cx={xOf(hoverIdx)} cy={yOf(active.benchmark_dd_pct)} r="3.5" fill="#a6631b" stroke="#fbf8f2" strokeWidth="1.5" />
              </g>
            )}

            {[0, Math.floor(series.length / 2), series.length - 1].map((idx) => (
              <text
                key={idx}
                x={xOf(idx)}
                y={height - 10}
                textAnchor={idx === 0 ? "start" : idx === series.length - 1 ? "end" : "middle"}
                className="fill-[#544e46] text-[10px] font-num"
              >
                {series[idx].date}
              </text>
            ))}

            {series.map((_, i) => (
              <rect
                key={i}
                x={xOf(i) - plotW / series.length / 2}
                y={pad.top}
                width={plotW / series.length}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            ))}
          </svg>

          <div className="flex flex-wrap justify-between gap-2 text-[11px] font-num text-[#544e46] border-t border-[#d5cab8] pt-2.5 mt-2">
            <span>Date: <strong className="text-[#171614]">{active.date}</strong></span>
            <div className="flex gap-4">
              <span className="text-[#b53724]">
                Portfolio DD: <strong>{active.portfolio_dd_pct.toFixed(2)}%</strong>
              </span>
              <span className="text-[#a6631b]">
                {benchmarkLabel} DD: <strong>{active.benchmark_dd_pct.toFixed(2)}%</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Worst Drawdown Episodes Forensic Table */}
        <div className="xl:col-span-5 paper-card-soft p-4 flex flex-col justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
              Historical Stress Episodes
            </p>
            <h4 className="font-editorial text-base font-bold text-[#171614] border-b border-[#d5cab8] pb-2 mb-3">
              Worst Drawdowns &amp; Recovery Time
            </h4>

            {data.episodes.length === 0 ? (
              <p className="text-xs text-[#544e46]">No significant drawdown episodes detected.</p>
            ) : (
              <div className="space-y-2.5">
                {data.episodes.map((ep, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 bg-[#f5efe4] border border-[#d5cab8] flex items-center justify-between gap-2 text-xs font-num"
                  >
                    <div>
                      <div className="font-bold text-[#171614]">
                        #{idx + 1} · Peak {ep.peak_date} → Bottom {ep.trough_date}
                      </div>
                      <div className="text-[11px] text-[#544e46] mt-0.5">
                        Recovery: <strong>{ep.recovery_date}</strong> ({ep.duration_days} trading days)
                      </div>
                    </div>
                    <span className="px-2 py-1 border border-[#b53724] bg-[#fbece9] text-[#b53724] font-bold shrink-0">
                      {ep.depth_pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#544e46] mt-3 pt-2.5 border-t border-[#d5cab8]">
            <strong>Current status:</strong>{" "}
            {data.current_drawdown_pct <= -0.5
              ? `${data.current_drawdown_pct.toFixed(1)}% below peak.`
              : "At or near all-time portfolio high."}
          </p>
        </div>
      </div>
    </div>
  );
}
