"use client";

import { useState } from "react";
import { formatSignedPct } from "@/lib/format";

interface Point {
  date: string;
  portfolio: number;
  benchmark: number;
}

export function EquityCurveChart({
  data,
  benchmarkLabel,
}: {
  data: Point[];
  benchmarkLabel: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length < 2) {
    return (
      <div className="paper-card-soft p-6 text-sm text-[#544e46]">
        Insufficient historical observations to draw equity curve.
      </div>
    );
  }

  const width = 640;
  const height = 230;
  const pad = { top: 18, right: 20, bottom: 28, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = data.flatMap((d) => [d.portfolio, d.benchmark]);
  const minV = Math.min(...allVals) * 0.985;
  const maxV = Math.max(...allVals) * 1.015;
  const span = maxV - minV || 1;

  const xOf = (i: number) => pad.left + (i / (data.length - 1)) * plotW;
  const yOf = (v: number) => pad.top + plotH - ((v - minV) / span) * plotH;

  const portPath = data
    .map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d.portfolio).toFixed(1)}`)
    .join(" ");
  const benchPath = data
    .map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(d.benchmark).toFixed(1)}`)
    .join(" ");

  const last = data[data.length - 1];
  const alpha = last.portfolio - last.benchmark;
  const active = hoverIdx !== null ? data[hoverIdx] : last;

  const yTicks = [minV, (minV + maxV) / 2, maxV];

  return (
    <div className="paper-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#d5cab8] pb-3 mb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Indexed Performance · Base = 100
          </p>
          <h3 className="font-editorial text-lg font-bold text-[#171614]">
            Cumulative Wealth vs {benchmarkLabel}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-num">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#1b5e3a] inline-block" />
            Portfolio: <strong>{active.portfolio.toFixed(1)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#544e46]">
            <span className="w-3 h-0.5 bg-[#a6631b] inline-block border-t border-dashed border-[#a6631b]" />
            {benchmarkLabel}: <strong>{active.benchmark.toFixed(1)}</strong>
          </span>
          <span
            className={`px-2 py-0.5 border text-[11px] font-semibold ${
              alpha >= 0
                ? "border-[#1b5e3a] text-[#1b5e3a] bg-[#eaf4ee]"
                : "border-[#b53724] text-[#b53724] bg-[#fbece9]"
            }`}
          >
            Alpha {formatSignedPct(alpha, 1)}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal gridlines */}
        {yTicks.map((tick, i) => (
          <g key={i}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={yOf(tick)}
              y2={yOf(tick)}
              stroke="#e1d8c8"
              strokeWidth="1"
            />
            <text
              x={pad.left - 8}
              y={yOf(tick) + 4}
              textAnchor="end"
              className="fill-[#544e46] text-[10px] font-num"
            >
              {tick.toFixed(0)}
            </text>
          </g>
        ))}

        {/* Base 100 reference */}
        {100 >= minV && 100 <= maxV && (
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={yOf(100)}
            y2={yOf(100)}
            stroke="#9f9484"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {/* Benchmark line */}
        <path
          d={benchPath}
          fill="none"
          stroke="#a6631b"
          strokeWidth="2"
          strokeDasharray="5 4"
        />

        {/* Portfolio line */}
        <path
          d={portPath}
          fill="none"
          stroke="#1b5e3a"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />

        {/* Active hover guide */}
        {hoverIdx !== null && (
          <g>
            <line
              x1={xOf(hoverIdx)}
              x2={xOf(hoverIdx)}
              y1={pad.top}
              y2={height - pad.bottom}
              stroke="#171614"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={xOf(hoverIdx)} cy={yOf(active.portfolio)} r="4" fill="#1b5e3a" stroke="#fbf8f2" strokeWidth="1.5" />
            <circle cx={xOf(hoverIdx)} cy={yOf(active.benchmark)} r="3.5" fill="#a6631b" stroke="#fbf8f2" strokeWidth="1.5" />
          </g>
        )}

        {/* X axis labels */}
        {[0, Math.floor(data.length / 2), data.length - 1].map((idx) => (
          <text
            key={idx}
            x={xOf(idx)}
            y={height - 8}
            textAnchor={idx === 0 ? "start" : idx === data.length - 1 ? "end" : "middle"}
            className="fill-[#544e46] text-[10px] font-num"
          >
            {data[idx].date}
          </text>
        ))}

        {/* Invisible hit targets */}
        {data.map((_, i) => (
          <rect
            key={i}
            x={xOf(i) - plotW / data.length / 2}
            y={pad.top}
            width={plotW / data.length}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      <div className="flex justify-between items-center text-[11px] text-[#544e46] font-num mt-1">
        <span>Inspecting: {active.date}</span>
        <span>Hover chart to inspect exact date spread</span>
      </div>
    </div>
  );
}
