"use client";

import { useCallback, useEffect, useState } from "react";
import { Target } from "lucide-react";
import { api, type SipGoalResult } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

export function SipGoalPlanner({
  portfolioId,
  currency,
}: {
  portfolioId: string;
  currency: string;
}) {
  const [monthlySip, setMonthlySip] = useState("15000");
  const [years, setYears] = useState("5");
  const [targetCorpus, setTargetCorpus] = useState("1800000");
  const [result, setResult] = useState<SipGoalResult | null>(null);
  const [busy, setBusy] = useState(false);

  const runPlanner = useCallback(async () => {
    setBusy(true);
    try {
      const res = await api.runSipPlanner(portfolioId, {
        monthly_sip: Math.max(0, Number(monthlySip) || 0),
        years: Math.max(1, Math.min(30, Number(years) || 5)),
        target_corpus: Math.max(10000, Number(targetCorpus) || 1500000),
        num_paths: 5000,
      });
      setResult(res);
    } finally {
      setBusy(false);
    }
  }, [portfolioId, monthlySip, years, targetCorpus]);

  useEffect(() => {
    void runPlanner();
  }, [portfolioId]); // eslint-disable-line react-hooks/exhaustive-deps

  const width = 840;
  const height = 290;
  const pad = { top: 22, right: 86, bottom: 34, left: 74 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const pts = result?.trajectory ?? [];
  const allVals = pts.flatMap((p) => [p.p10, p.p90, p.invested]);
  const maxV = Math.max(...allVals, result?.target_corpus ?? 1) * 1.06;
  const minV = Math.min(...allVals, result?.initial_value ?? 0) * 0.94;
  const span = maxV - minV || 1;

  const xOf = (i: number) => pad.left + (i / Math.max(1, pts.length - 1)) * plotW;
  const yOf = (v: number) => pad.top + plotH - ((v - minV) / span) * plotH;

  const line = (key: "p10" | "p50" | "p90" | "invested") =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p[key]).toFixed(1)}`).join(" ");

  const area = () => {
    if (!pts.length) return "";
    const top = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.p90).toFixed(1)}`).join(" ");
    const bot = [...pts]
      .reverse()
      .map((p, idx) => `L${xOf(pts.length - 1 - idx).toFixed(1)},${yOf(p.p10).toFixed(1)}`)
      .join(" ");
    return `${top} ${bot} Z`;
  };

  const prob = result?.success_probability_pct ?? 0;

  return (
    <div className="paper-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            5,000-Path Stochastic Cashflow Engine · Real Portfolio Volatility
          </p>
          <h2 className="font-editorial text-xl font-bold text-[#171614]">
            SIP Goal-Probability Planner
          </h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runPlanner();
          }}
          className="flex flex-wrap items-end gap-2 font-num text-xs"
        >
          <label className="text-[10px] uppercase text-[#544e46]">
            Monthly SIP ({currency})
            <input
              type="number"
              min={0}
              step={1000}
              value={monthlySip}
              onChange={(e) => setMonthlySip(e.target.value)}
              className="mt-1 block w-28 border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs font-bold text-[#171614]"
            />
          </label>
          <label className="text-[10px] uppercase text-[#544e46]">
            Years
            <input
              type="number"
              min={1}
              max={25}
              value={years}
              onChange={(e) => setYears(e.target.value)}
              className="mt-1 block w-16 border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs font-bold text-[#171614]"
            />
          </label>
          <label className="text-[10px] uppercase text-[#544e46]">
            Target Goal ({currency})
            <input
              type="number"
              min={50000}
              step={50000}
              value={targetCorpus}
              onChange={(e) => setTargetCorpus(e.target.value)}
              className="mt-1 block w-32 border-[1.5px] border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs font-bold text-[#171614]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="paper-btn px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            {busy ? "Simulating..." : "Run Goal Odds"}
          </button>
        </form>
      </div>

      {result && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* Left: Goal Fan Chart */}
          <div className="xl:col-span-8 flex flex-col justify-between">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-h-[330px] select-none">
              <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="none" stroke="#d5cab8" strokeWidth="1" />

              {[minV, (minV + maxV) / 2, maxV].map((tick, i) => (
                <g key={i}>
                  <line x1={pad.left} x2={width - pad.right} y1={yOf(tick)} y2={yOf(tick)} stroke="#e1d8c8" strokeDasharray="3 3" />
                  <text x={pad.left - 8} y={yOf(tick) + 4} textAnchor="end" className="fill-[#544e46] text-[10px] font-num">
                    {formatCurrency(tick, currency)}
                  </text>
                </g>
              ))}

              {/* Target Corpus Horizontal Goal Line */}
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={yOf(result.target_corpus)}
                y2={yOf(result.target_corpus)}
                stroke="#a6631b"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <text
                x={width - pad.right + 6}
                y={yOf(result.target_corpus) + 4}
                className="fill-[#a6631b] text-[10px] font-num font-bold"
              >
                GOAL {formatCurrency(result.target_corpus, currency)}
              </text>

              <path d={area()} fill="#1b5e3a" opacity="0.16" />
              <path d={line("invested")} fill="none" stroke="#8d8272" strokeWidth="1.5" strokeDasharray="4 4" />
              <path d={line("p90")} fill="none" stroke="#1b5e3a" strokeWidth="1.6" strokeDasharray="3 3" />
              <path d={line("p50")} fill="none" stroke="#171614" strokeWidth="2.6" />
              <path d={line("p10")} fill="none" stroke="#b53724" strokeWidth="1.6" strokeDasharray="3 3" />

              {pts.length > 0 && (
                <g className="font-num text-[10px] font-bold">
                  <text x={width - pad.right + 6} y={yOf(pts[pts.length - 1].p90) + 3} className="fill-[#1b5e3a]">
                    P90 {formatCurrency(pts[pts.length - 1].p90, currency)}
                  </text>
                  <text x={width - pad.right + 6} y={yOf(pts[pts.length - 1].p50) + 3} className="fill-[#171614]">
                    P50 {formatCurrency(pts[pts.length - 1].p50, currency)}
                  </text>
                </g>
              )}

              {[0, Math.floor(pts.length / 2), pts.length - 1].map((idx) => (
                <text
                  key={idx}
                  x={xOf(idx)}
                  y={height - 10}
                  textAnchor={idx === 0 ? "start" : idx === pts.length - 1 ? "end" : "middle"}
                  className="fill-[#544e46] text-[10px] font-num"
                >
                  Yr {pts[idx].year}
                </text>
              ))}
            </svg>

            <div className="flex flex-wrap justify-between gap-2 text-[11px] font-num text-[#544e46] border-t border-[#d5cab8] pt-2.5 mt-2">
              <span>
                Total Capital Contributed: <strong className="text-[#171614]">{formatCurrency(result.total_invested, currency)}</strong>
              </span>
              <span>
                Planning Return {result.assumed_annual_return_pct}% · Real Portfolio Vol {result.portfolio_volatility_pct}%
              </span>
            </div>
          </div>

          {/* Right: Goal Success Gauge & 85% SIP Prescription */}
          <div className="xl:col-span-4 flex flex-col justify-between gap-3 font-num">
            <div className="paper-card-soft p-4 border-[1.5px] border-[#171614]">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#544e46] font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Target className="w-3.5 h-3.5" /> Goal Success Probability
                </span>
                <span>{result.years}Y Horizon</span>
              </div>
              <div
                className={`text-3xl font-bold mt-1.5 ${
                  prob >= 75 ? "text-[#1b5e3a]" : prob >= 50 ? "text-[#a6631b]" : "text-[#b53724]"
                }`}
              >
                {prob.toFixed(1)}%
              </div>
              <div className="mt-2 w-full h-2.5 bg-[#ece4d6] border border-[#171614]/30">
                <div
                  className={`h-full ${prob >= 75 ? "bg-[#1b5e3a]" : prob >= 50 ? "bg-[#a6631b]" : "bg-[#b53724]"}`}
                  style={{ width: `${Math.min(100, prob)}%` }}
                />
              </div>
            </div>

            <div className="paper-card-soft p-4 bg-[#f5efe4]">
              <div className="text-[10px] uppercase tracking-wider text-[#544e46] font-semibold">
                Recommended SIP for 85% Certainty
              </div>
              <div className="text-xl font-bold text-[#171614] mt-1">
                {formatCurrency(result.recommended_sip_for_85pct, currency)} / month
              </div>
              <p className="text-[11px] text-[#544e46] mt-1 font-sans">
                Accounts for real sequence-of-returns crashes — unlike flat 12% SIP calculators.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="paper-card-soft p-2.5">
                <div className="text-[9px] uppercase text-[#b53724] font-bold">P10 Bear</div>
                <div className="text-xs font-bold mt-0.5">{formatCurrency(result.terminal_p10, currency)}</div>
              </div>
              <div className="paper-card-soft p-2.5">
                <div className="text-[9px] uppercase text-[#544e46] font-bold">P50 Med</div>
                <div className="text-xs font-bold mt-0.5">{formatCurrency(result.terminal_p50, currency)}</div>
              </div>
              <div className="paper-card-soft p-2.5">
                <div className="text-[9px] uppercase text-[#1b5e3a] font-bold">P90 Bull</div>
                <div className="text-xs font-bold mt-0.5">{formatCurrency(result.terminal_p90, currency)}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
