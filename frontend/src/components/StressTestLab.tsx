"use client";

import { useState } from "react";
import type { StressPreset, StressTestResult } from "@/lib/api";
import { cleanTicker, formatCurrency, formatSignedPct } from "@/lib/format";

interface Props {
  presets: Record<string, StressPreset>;
  sectors: string[];
  result: StressTestResult | null;
  currency: string;
  loading: boolean;
  onRunPreset: (presetKey: string) => void;
  onRunCustom: (shocks: Record<string, number>) => void;
}

export function StressTestLab({
  presets,
  sectors,
  result,
  currency,
  loading,
  onRunPreset,
  onRunCustom,
}: Props) {
  const [activePreset, setActivePreset] = useState<string>("covid_2020");
  const [customShocks, setCustomShocks] = useState<Record<string, number>>(() =>
    Object.fromEntries(sectors.map((s) => [s, -0.15])),
  );

  const uniqueSectors = sectors.length ? sectors : ["IT", "Banking", "Energy", "Pharma"];

  const handlePresetClick = (key: string) => {
    setActivePreset(key);
    onRunPreset(key);
  };

  const handleSliderChange = (sector: string, pct: number) => {
    setActivePreset("custom");
    const next = { ...customShocks, [sector]: pct / 100 };
    setCustomShocks(next);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Historical Crisis Presets */}
        <div className="paper-card p-4 sm:p-5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Historical Crisis Replay
          </p>
          <h2 className="font-editorial text-xl font-bold text-[#171614] mb-3">
            1-Click Crash Scenarios
          </h2>

          <div className="space-y-2.5">
            {Object.entries(presets).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                disabled={loading}
                onClick={() => handlePresetClick(key)}
                className={`w-full text-left p-3.5 border-[1.5px] transition-colors cursor-pointer ${
                  activePreset === key
                    ? "border-[#b53724] bg-[#ece4d6]"
                    : "border-[#d5cab8] bg-[#fbf8f2] hover:bg-[#f2ebde]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-editorial font-bold text-sm text-[#171614]">
                    {preset.name}
                  </span>
                  <span className="font-num text-[10px] uppercase tracking-wider px-2 py-0.5 border border-[#171614]">
                    Replay
                  </span>
                </div>
                <p className="text-xs text-[#544e46] mt-1">{preset.description}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Sector Shocks */}
        <div className="paper-card p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                What-If Macroeconomic Shock
              </p>
              <h2 className="font-editorial text-xl font-bold text-[#171614]">
                Custom Sector Stress Sliders
              </h2>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => onRunCustom(customShocks)}
              className="paper-btn px-3.5 py-1.5 text-xs font-num font-semibold cursor-pointer"
            >
              Simulate Shock
            </button>
          </div>

          <div className="space-y-3">
            {uniqueSectors.map((sector) => {
              const valPct = Math.round((customShocks[sector] ?? -0.15) * 100);
              return (
                <div key={sector} className="space-y-1">
                  <div className="flex justify-between text-xs font-num">
                    <span className="font-semibold text-[#171614]">{sector}</span>
                    <span className={valPct < 0 ? "text-[#b53724] font-bold" : "text-[#1b5e3a] font-bold"}>
                      {formatSignedPct(valPct, 0)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={25}
                    step={1}
                    value={valPct}
                    onChange={(e) => handleSliderChange(sector, Number(e.target.value))}
                    className="w-full paper-slider"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Impact Ledger */}
      {result && (
        <div className="paper-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#b53724] font-semibold">
                Stress Impact Report
              </p>
              <h3 className="font-editorial text-lg font-bold text-[#171614]">
                {result.scenario_name}
              </h3>
            </div>
            <div className="flex flex-wrap gap-4 font-num text-xs">
              <div>
                <span className="text-[#544e46]">Projected Value: </span>
                <strong className="text-sm">{formatCurrency(result.projected_value, currency)}</strong>
              </div>
              <div className="px-2.5 py-1 bg-[#fbece9] border border-[#b53724] text-[#b53724] font-bold">
                {formatCurrency(result.total_impact_amount, currency)} (
                {formatSignedPct(result.total_impact_pct, 2)})
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-num">
              <thead>
                <tr className="border-b-2 border-[#171614] text-[10px] uppercase tracking-wider text-[#544e46]">
                  <th className="py-2 pr-3">Ticker</th>
                  <th className="py-2 pr-3">Sector</th>
                  <th className="py-2 pr-3 text-right">Current Value</th>
                  <th className="py-2 pr-3 text-right">Shock</th>
                  <th className="py-2 pr-3 text-right">P&L Hit</th>
                  <th className="py-2 text-right">Post-Crash Value</th>
                </tr>
              </thead>
              <tbody>
                {result.holding_impacts.map((h) => (
                  <tr key={h.ticker} className="border-b border-[#e2d9c9] last:border-b-0">
                    <td className="py-2.5 pr-3 font-bold text-[#171614]">{cleanTicker(h.ticker)}</td>
                    <td className="py-2.5 pr-3 text-[#544e46]">{h.sector}</td>
                    <td className="py-2.5 pr-3 text-right">{formatCurrency(h.current_value, currency)}</td>
                    <td
                      className={`py-2.5 pr-3 text-right font-bold ${
                        h.shock_pct < 0 ? "text-[#b53724]" : "text-[#1b5e3a]"
                      }`}
                    >
                      {formatSignedPct(h.shock_pct, 1)}
                    </td>
                    <td
                      className={`py-2.5 pr-3 text-right font-bold ${
                        h.impact_amount < 0 ? "text-[#b53724]" : "text-[#1b5e3a]"
                      }`}
                    >
                      {formatCurrency(h.impact_amount, currency)}
                    </td>
                    <td className="py-2.5 text-right">{formatCurrency(h.projected_value, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
