"use client";

import { useMemo, useState } from "react";
import { cleanTicker } from "@/lib/format";

interface PairInfo {
  i: number;
  j: number;
  a: string;
  b: string;
  corr: number;
}

function interpretCorrelation(val: number): {
  label: string;
  detail: string;
  tone: "good" | "neutral" | "warn" | "bad";
} {
  if (val >= 0.7) {
    return {
      label: "High Overlap Risk",
      detail: "Move tightly together during market drawdowns — limited shock absorption.",
      tone: "bad",
    };
  }
  if (val >= 0.45) {
    return {
      label: "Moderate Co-Movement",
      detail: "Shared macro sensitivity with partial diversification benefit.",
      tone: "warn",
    };
  }
  if (val >= 0.15) {
    return {
      label: "Low Correlation",
      detail: "Healthy independence across daily return regimes.",
      tone: "neutral",
    };
  }
  return {
    label: "Strong Diversifier",
    detail: "Near-uncorrelated behavior — actively dampens portfolio variance.",
    tone: "good",
  };
}

function edgeColor(val: number): string {
  if (val >= 0.7) return "#b53724";
  if (val >= 0.45) return "#a6631b";
  if (val >= 0.2) return "#8d8272";
  return "#1b5e3a";
}

export function CorrelationHeatmap({
  tickers,
  matrix,
}: {
  tickers: string[];
  matrix: number[][];
}) {
  const [hoveredCell, setHoveredCell] = useState<{ i: number; j: number } | null>(null);
  const [focusedNode, setFocusedNode] = useState<number | null>(null);
  const [lowerTriangleOnly, setLowerTriangleOnly] = useState(false);

  const stats = useMemo(() => {
    const pairs: PairInfo[] = [];
    for (let i = 0; i < tickers.length; i++) {
      for (let j = i + 1; j < tickers.length; j++) {
        const corr = matrix[i]?.[j] ?? 0;
        pairs.push({ i, j, a: cleanTicker(tickers[i]), b: cleanTicker(tickers[j]), corr });
      }
    }
    const sortedAsc = [...pairs].sort((x, y) => x.corr - y.corr);
    const sortedDesc = [...pairs].sort((x, y) => y.corr - x.corr);
    const avgCorr = pairs.length ? pairs.reduce((s, p) => s + p.corr, 0) / pairs.length : 0;
    const divScore = Math.max(0, Math.min(100, Math.round((1 - Math.max(0, avgCorr)) * 100)));
    const highPairs = pairs.filter((p) => p.corr >= 0.7);
    return {
      pairs,
      bestHedge: sortedAsc[0] ?? null,
      highestOverlap: sortedDesc[0] ?? null,
      avgCorr,
      divScore,
      highPairs,
    };
  }, [tickers, matrix]);

  // Circular layout for SVG Correlation Network Graph
  const svgSize = 420;
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const radius = 142;

  const nodes = useMemo(() => {
    const n = Math.max(1, tickers.length);
    return tickers.map((t, idx) => {
      const angle = -Math.PI / 2 + (idx / n) * Math.PI * 2;
      return {
        idx,
        label: cleanTicker(t),
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
        labelX: cx + (radius + 36) * Math.cos(angle),
        labelY: cy + (radius + 30) * Math.sin(angle),
      };
    });
  }, [tickers]);

  const activePair = useMemo(() => {
    if (hoveredCell && hoveredCell.i !== hoveredCell.j) {
      const val = matrix[hoveredCell.i]?.[hoveredCell.j] ?? 0;
      return {
        i: hoveredCell.i,
        j: hoveredCell.j,
        a: cleanTicker(tickers[hoveredCell.i]),
        b: cleanTicker(tickers[hoveredCell.j]),
        corr: val,
      };
    }
    return stats.highestOverlap;
  }, [hoveredCell, matrix, tickers, stats.highestOverlap]);

  const activeMeta = activePair ? interpretCorrelation(activePair.corr) : null;

  const isEdgeHighlighted = (i: number, j: number) => {
    if (hoveredCell && hoveredCell.i !== hoveredCell.j) {
      return (
        (hoveredCell.i === i && hoveredCell.j === j) ||
        (hoveredCell.i === j && hoveredCell.j === i)
      );
    }
    if (focusedNode !== null) {
      return i === focusedNode || j === focusedNode;
    }
    return true;
  };

  const tileColor = (val: number, isDiag: boolean) => {
    if (isDiag) return { bg: "#171614", fg: "#fbf8f2", ring: "#171614" };
    if (val >= 0.7) return { bg: "#df9f90", fg: "#541208", ring: "#b53724" };
    if (val >= 0.45) return { bg: "#edd0af", fg: "#5c3308", ring: "#a6631b" };
    if (val >= 0.22) return { bg: "#f4ece0", fg: "#171614", ring: "#c8bca6" };
    return { bg: "#c8e3d4", fg: "#0e3b23", ring: "#1b5e3a" };
  };

  return (
    <div className="paper-card p-4 sm:p-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Diversification Radar · Synchronized Network Graph &amp; Co-Movement Matrix
          </p>
          <h3 className="font-editorial text-xl font-bold text-[#171614]">
            Asset Correlation Graph &amp; Matrix
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-num">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#c8bca6] bg-[#f5efe4]">
            <span className="text-[#0e3b23] font-bold">0.0</span>
            <span className="w-3.5 h-2.5 inline-block bg-[#c8e3d4] border border-[#171614]/20" />
            <span className="w-3.5 h-2.5 inline-block bg-[#f4ece0] border border-[#171614]/20" />
            <span className="w-3.5 h-2.5 inline-block bg-[#edd0af] border border-[#171614]/20" />
            <span className="w-3.5 h-2.5 inline-block bg-[#df9f90] border border-[#171614]/20" />
            <span className="text-[#541208] font-bold">1.0</span>
          </div>

          {focusedNode !== null && (
            <button
              type="button"
              onClick={() => setFocusedNode(null)}
              className="paper-btn-outline px-2.5 py-1 text-[11px] font-num font-semibold cursor-pointer"
            >
              Clear Focus ({cleanTicker(tickers[focusedNode])})
            </button>
          )}

          <button
            type="button"
            onClick={() => setLowerTriangleOnly((v) => !v)}
            className="paper-btn-outline px-2.5 py-1 text-[11px] font-num font-semibold cursor-pointer"
          >
            {lowerTriangleOnly ? "Full Matrix" : "Lower Triangle"}
          </button>
        </div>
      </div>

      {/* Synchronized Split: Left Network Constellation + Right Bubble Matrix & Telemetry */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* LEFT: Interactive Correlation Constellation Graph */}
        <div className="xl:col-span-5 paper-card-soft p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] font-num uppercase tracking-wider text-[#544e46] mb-1">
            <span>Co-Movement Constellation</span>
            <span>Click node or hover link</span>
          </div>

          <svg
            viewBox={`0 0 ${svgSize} ${svgSize}`}
            className="w-full h-auto max-h-[370px] mx-auto select-none"
            onMouseLeave={() => setHoveredCell(null)}
          >
            {/* Outer subtle orbital ring */}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="#d5cab8"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <circle
              cx={cx}
              cy={cy}
              r={radius * 0.45}
              fill="none"
              stroke="#e5dccb"
              strokeWidth="1"
            />

            {/* Curved Correlation Edges */}
            {stats.pairs.map((p) => {
              const n1 = nodes[p.i];
              const n2 = nodes[p.j];
              if (!n1 || !n2) return null;

              const active = isEdgeHighlighted(p.i, p.j);
              const isExact =
                hoveredCell !== null &&
                ((hoveredCell.i === p.i && hoveredCell.j === p.j) ||
                  (hoveredCell.i === p.j && hoveredCell.j === p.i));

              // Pull quadratic Bezier control point softly toward center
              const ctrlX = (n1.x + n2.x) * 0.38 + cx * 0.24;
              const ctrlY = (n1.y + n2.y) * 0.38 + cy * 0.24;
              const midX = 0.25 * n1.x + 0.5 * ctrlX + 0.25 * n2.x;
              const midY = 0.25 * n1.y + 0.5 * ctrlY + 0.25 * n2.y;

              const stroke = edgeColor(p.corr);
              const baseWidth = p.corr >= 0.7 ? 4.2 : p.corr >= 0.45 ? 2.6 : 1.5;
              const opacity = isExact ? 1 : active ? (p.corr >= 0.45 ? 0.88 : 0.45) : 0.12;

              return (
                <g
                  key={`${p.i}-${p.j}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredCell({ i: p.i, j: p.j })}
                >
                  {/* Invisible wider hit curve */}
                  <path
                    d={`M ${n1.x.toFixed(1)} ${n1.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${n2.x.toFixed(1)} ${n2.y.toFixed(1)}`}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="12"
                  />
                  {/* Visible weighted arc */}
                  <path
                    d={`M ${n1.x.toFixed(1)} ${n1.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${n2.x.toFixed(1)} ${n2.y.toFixed(1)}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isExact ? baseWidth + 1.5 : baseWidth}
                    strokeDasharray={p.corr < 0.2 ? "4 3" : undefined}
                    strokeLinecap="round"
                    opacity={opacity}
                  />
                  {/* Show pill badge on high-correlation edges or exact hover */}
                  {(isExact || (p.corr >= 0.5 && active)) && (
                    <g>
                      <rect
                        x={midX - 18}
                        y={midY - 9}
                        width="36"
                        height="18"
                        rx="3"
                        fill="#fbf8f2"
                        stroke={stroke}
                        strokeWidth="1.2"
                      />
                      <text
                        x={midX}
                        y={midY + 3.5}
                        textAnchor="middle"
                        fill={stroke}
                        className="font-num text-[10px] font-bold"
                      >
                        {p.corr.toFixed(2)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Center Diversification Badge */}
            <g>
              <circle cx={cx} cy={cy} r="32" fill="#fbf8f2" stroke="#171614" strokeWidth="1.5" />
              <text x={cx} y={cy - 4} textAnchor="middle" className="fill-[#171614] font-num text-[15px] font-bold">
                {stats.divScore}
              </text>
              <text x={cx} y={cy + 10} textAnchor="middle" className="fill-[#544e46] font-num text-[8px] uppercase tracking-wider">
                DIV INDEX
              </text>
            </g>

            {/* Stock Nodes */}
            {nodes.map((node) => {
              const isSelected = focusedNode === node.idx;
              const isHoverEnd =
                hoveredCell !== null && (hoveredCell.i === node.idx || hoveredCell.j === node.idx);
              const active = isSelected || isHoverEnd;
              return (
                <g
                  key={node.label}
                  className="cursor-pointer"
                  onClick={() => setFocusedNode((prev) => (prev === node.idx ? null : node.idx))}
                  onMouseEnter={() => setHoveredCell({ i: node.idx, j: node.idx })}
                >
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={active ? 14 : 11}
                    fill={active ? "#171614" : "#fbf8f2"}
                    stroke="#171614"
                    strokeWidth={active ? 2.5 : 1.8}
                  />
                  <text
                    x={node.x}
                    y={node.y + 3.5}
                    textAnchor="middle"
                    className={`font-num text-[9px] font-bold ${
                      active ? "fill-[#fbf8f2]" : "fill-[#171614]"
                    }`}
                  >
                    {node.label.slice(0, 3)}
                  </text>
                  <text
                    x={node.labelX}
                    y={node.labelY + 3}
                    textAnchor="middle"
                    className={`font-num text-[10px] font-bold ${
                      active ? "fill-[#b53724]" : "fill-[#171614]"
                    }`}
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="flex flex-wrap justify-between gap-2 text-[10px] font-num text-[#544e46] border-t border-[#d5cab8] pt-2.5">
            <span>Solid Terracotta = Overlap (&ge;0.70)</span>
            <span>Dashed Green = Diversifier (&lt;0.20)</span>
          </div>
        </div>

        {/* RIGHT: Bubble-Tile Matrix + Live Diagnostic Strip */}
        <div className="xl:col-span-7 flex flex-col justify-between gap-4">
          <div className="overflow-x-auto">
            <table
              className="w-full border-separate border-spacing-1.5 text-xs font-num"
              onMouseLeave={() => setHoveredCell(null)}
            >
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-[10px] uppercase tracking-wider text-[#544e46]">
                    Asset
                  </th>
                  {tickers.map((t, j) => {
                    const colActive = hoveredCell?.j === j || focusedNode === j;
                    return (
                      <th
                        key={t}
                        className={`p-1.5 text-center text-[10px] uppercase tracking-wider font-bold transition-colors ${
                          colActive ? "bg-[#171614] text-[#fbf8f2]" : "text-[#171614]"
                        }`}
                      >
                        {cleanTicker(t)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {tickers.map((rowTicker, i) => {
                  const rowActive = hoveredCell?.i === i || focusedNode === i;
                  return (
                    <tr key={rowTicker}>
                      <td
                        className={`p-1.5 font-bold whitespace-nowrap transition-colors ${
                          rowActive ? "bg-[#171614] text-[#fbf8f2]" : "text-[#171614]"
                        }`}
                      >
                        {cleanTicker(rowTicker)}
                      </td>
                      {tickers.map((colTicker, j) => {
                        if (lowerTriangleOnly && j > i) {
                          return (
                            <td
                              key={colTicker}
                              className="p-2 text-center border border-dashed border-[#e1d8c8] text-[#b4a997]"
                            >
                              ·
                            </td>
                          );
                        }

                        const val = matrix[i]?.[j] ?? 0;
                        const isDiag = i === j;
                        const isExact =
                          hoveredCell !== null &&
                          ((hoveredCell.i === i && hoveredCell.j === j) ||
                            (hoveredCell.i === j && hoveredCell.j === i));
                        const isCrosshair =
                          (hoveredCell !== null && (hoveredCell.i === i || hoveredCell.j === j)) ||
                          (focusedNode !== null && (focusedNode === i || focusedNode === j));
                        const isDimmed = (hoveredCell !== null || focusedNode !== null) && !isCrosshair;
                        const colors = tileColor(val, isDiag);
                        const barPct = Math.min(100, Math.max(8, Math.round(Math.abs(val) * 100)));

                        return (
                          <td
                            key={colTicker}
                            style={{
                              backgroundColor: colors.bg,
                              color: colors.fg,
                              opacity: isDimmed ? 0.42 : 1,
                              borderColor: isExact ? "#171614" : colors.ring,
                            }}
                            onMouseEnter={() => setHoveredCell({ i, j })}
                            onClick={() => {
                              if (isDiag) {
                                setFocusedNode((prev) => (prev === i ? null : i));
                              }
                            }}
                            className={`p-2 text-center border transition-all cursor-crosshair select-none ${
                              isExact ? "border-2 scale-[1.04] font-bold shadow-sm" : "font-semibold"
                            }`}
                          >
                            <div className="leading-none">{val.toFixed(2)}</div>
                            {!isDiag && (
                              <div className="mt-1.5 w-full h-1 bg-[#171614]/15 overflow-hidden">
                                <div className="h-full bg-current opacity-65" style={{ width: `${barPct}%` }} />
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Synchronized Bottom Telemetry Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {activePair && activeMeta && (
              <div className="paper-card-soft p-3.5 border-[1.5px] border-[#171614] md:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-widest font-semibold text-[#544e46]">
                    {hoveredCell && hoveredCell.i !== hoveredCell.j ? "Inspecting Pair" : "Highest Risk Pair"}
                  </span>
                  <span
                    className={`font-num text-xs font-bold px-2 py-0.5 border ${
                      activeMeta.tone === "bad"
                        ? "border-[#b53724] text-[#b53724] bg-[#fbece9]"
                        : activeMeta.tone === "good"
                          ? "border-[#1b5e3a] text-[#1b5e3a] bg-[#eaf4ee]"
                          : "border-[#c8bca6] text-[#171614] bg-[#f5efe4]"
                    }`}
                  >
                    ρ = {activePair.corr.toFixed(2)} · {activeMeta.label}
                  </span>
                </div>
                <div className="font-editorial font-bold text-base text-[#171614] mt-1">
                  {activePair.a} × {activePair.b}
                </div>
                <p className="text-[11px] text-[#544e46] mt-0.5 leading-relaxed">{activeMeta.detail}</p>
              </div>
            )}

            <div className="paper-card-soft p-3.5 font-num flex flex-col justify-between gap-2">
              {stats.bestHedge && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#1b5e3a] font-bold">Best Hedge</span>
                  <span className="font-bold text-[#171614]">
                    {stats.bestHedge.a}/{stats.bestHedge.b}{" "}
                    <strong className="text-[#1b5e3a]">({stats.bestHedge.corr.toFixed(2)})</strong>
                  </span>
                </div>
              )}
              {stats.highestOverlap && (
                <div className="flex items-center justify-between text-xs border-t border-[#e1d8c8] pt-2">
                  <span className="text-[#b53724] font-bold">Tightest</span>
                  <span className="font-bold text-[#171614]">
                    {stats.highestOverlap.a}/{stats.highestOverlap.b}{" "}
                    <strong className="text-[#b53724]">({stats.highestOverlap.corr.toFixed(2)})</strong>
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[11px] border-t border-[#e1d8c8] pt-2 text-[#544e46]">
                <span>Mean Pair ρ</span>
                <strong className="text-[#171614]">{stats.avgCorr.toFixed(2)}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Alert Ribbon */}
      {stats.highPairs.length > 0 ? (
        <div className="mt-4 p-3 bg-[#fbece9] border-[1.5px] border-[#b53724] text-xs text-[#68190d]">
          <strong>Concentration Alert:</strong> High co-movement detected in{" "}
          {stats.highPairs.map((p) => `${p.a}–${p.b} (${p.corr.toFixed(2)})`).join(", ")}. Consider
          decorrelated sectors or defensive hedges.
        </div>
      ) : (
        <div className="mt-4 p-3 bg-[#eaf4ee] border-[1.5px] border-[#1b5e3a] text-xs text-[#114027]">
          <strong>Healthy Diversification:</strong> No pairwise return correlations exceed 0.70 across your current holdings.
        </div>
      )}
    </div>
  );
}
