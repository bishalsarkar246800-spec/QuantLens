"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Compass,
  Download,
  FileSearch,
  Flame,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  api,
  type DrawdownForensicsResult,
  type EfficientFrontierResult,
  type FilingItem,
  type MonteCarloResult,
  type Portfolio,
  type RiskDecompositionResult,
  type RiskSummary,
  type StressPreset,
  type StressTestResult,
} from "@/lib/api";
import {
  cleanTicker,
  formatCurrency,
  formatExactCurrency,
  formatSignedPct,
  gradeSharpe,
} from "@/lib/format";
import { APP_VERSION, checkForUpdates, type UpdateStatus } from "@/lib/updater";
import { CorrelationHeatmap } from "@/components/CorrelationHeatmap";
import { EarningsCopilot } from "@/components/EarningsCopilot";
import { EfficientFrontierChart } from "@/components/EfficientFrontierChart";
import { EquityCurveChart } from "@/components/EquityCurveChart";
import { MonteCarloChart } from "@/components/MonteCarloChart";
import { NewPortfolioModal } from "@/components/NewPortfolioModal";
import { RiskDecompositionPanel } from "@/components/RiskDecompositionPanel";
import { SipGoalPlanner } from "@/components/SipGoalPlanner";
import { StressTestLab } from "@/components/StressTestLab";
import { TaxHarvestLab } from "@/components/TaxHarvestLab";
import { UnderwaterDrawdownChart } from "@/components/UnderwaterDrawdownChart";
import { WhatIfTradeLab } from "@/components/WhatIfTradeLab";

type DeskTab = "risk" | "whatif" | "montecarlo" | "frontier" | "stress" | "earnings";

export default function QuantLensPage() {
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [tab, setTab] = useState<DeskTab>("risk");

  const [risk, setRisk] = useState<RiskSummary | null>(null);
  const [riskDecomp, setRiskDecomp] = useState<RiskDecompositionResult | null>(null);
  const [drawdowns, setDrawdowns] = useState<DrawdownForensicsResult | null>(null);
  const [mc, setMc] = useState<MonteCarloResult | null>(null);
  const [mcHorizon, setMcHorizon] = useState<number>(252);
  const [mcPaths, setMcPaths] = useState<number>(10000);
  const [frontier, setFrontier] = useState<EfficientFrontierResult | null>(null);
  const [presets, setPresets] = useState<Record<string, StressPreset>>({});
  const [stress, setStress] = useState<StressTestResult | null>(null);
  const [filings, setFilings] = useState<FilingItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [mcLoading, setMcLoading] = useState(false);
  const [stressLoading, setStressLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showAddHolding, setShowAddHolding] = useState(false);
  const [newTicker, setNewTicker] = useState("");
  const [newQty, setNewQty] = useState("10");
  const [newAvgPx, setNewAvgPx] = useState("1000");
  const [newSector, setNewSector] = useState("IT");
  const [updateInfo, setUpdateInfo] = useState<UpdateStatus | null>(null);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const activePortfolio = portfolios.find((p) => p.id === activeId) ?? null;
  const currency = activePortfolio?.currency ?? "INR";

  const loadPortfolioAnalytics = useCallback(async (pid: string, horizon: number, paths: number) => {
    setLoading(true);
    setError(null);
    try {
      const [r, rd, dd, m, opt, st] = await Promise.all([
        api.getRiskSummary(pid),
        api.getRiskDecomposition(pid),
        api.getDrawdowns(pid),
        api.runMonteCarlo(pid, horizon, paths),
        api.getOptimize(pid),
        api.runStressTest(pid, { preset: "covid_2020" }),
      ]);
      setRisk(r);
      setRiskDecomp(rd);
      setDrawdowns(dd);
      setMc(m);
      setFrontier(opt);
      setStress(st);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load quantitative analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pList, presetMap, fList] = await Promise.all([
        api.listPortfolios(),
        api.getStressPresets(),
        api.listFilings(),
      ]);
      setPortfolios(pList);
      setPresets(presetMap);
      setFilings(fList);

      if (pList.length > 0) {
        const firstId = pList[0].id;
        setActiveId(firstId);
        await loadPortfolioAnalytics(firstId, 252, 10000);
      } else {
        setLoading(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to reach QuantLens API on port 8002.");
      setLoading(false);
    }
  }, [loadPortfolioAnalytics]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleSelectPortfolio = (id: string) => {
    setActiveId(id);
    void loadPortfolioAnalytics(id, mcHorizon, mcPaths);
  };

  const handleSeedDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      const created = await api.seedDemo();
      const [pList, fList] = await Promise.all([api.listPortfolios(), api.listFilings()]);
      setPortfolios(pList);
      setFilings(fList);
      setActiveId(created.id);
      await loadPortfolioAnalytics(created.id, mcHorizon, mcPaths);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to seed NSE demo portfolio.");
      setLoading(false);
    }
  };

  const handleImportCsv = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const created = await api.importCsv(file);
      const pList = await api.listPortfolios();
      setPortfolios(pList);
      setActiveId(created.id);
      await loadPortfolioAnalytics(created.id, mcHorizon, mcPaths);
    } catch (e) {
      setError(e instanceof Error ? e.message : "CSV import failed.");
      setLoading(false);
    }
  };

  const handleImportArchive = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const restored = await api.importJsonArchive(file);
      const pList = await api.listPortfolios();
      setPortfolios(pList);
      setActiveId(restored.id);
      await loadPortfolioAnalytics(restored.id, mcHorizon, mcPaths);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Archive restore failed.");
      setLoading(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample =
      "ticker,quantity,avg_buy_price,sector\nRELIANCE.NS,20,1240,Energy\nTCS.NS,10,3880,IT\nHDFCBANK.NS,35,1630,Banking\nSUNPHARMA.NS,15,1610,Pharma\n";
    const blob = new Blob([sample], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quantlens-sample-zerodha.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddHoldingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePortfolio || !newTicker.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const updated = await api.addHolding(activePortfolio.id, {
        ticker: newTicker.trim().toUpperCase(),
        quantity: Number(newQty),
        avg_buy_price: Number(newAvgPx),
        sector: newSector.trim() || "General",
      });
      setPortfolios((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNewTicker("");
      setShowAddHolding(false);
      await loadPortfolioAnalytics(updated.id, mcHorizon, mcPaths);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add stock.");
      setLoading(false);
    }
  };

  const handleRemoveHolding = async (ticker: string) => {
    if (!activePortfolio) return;
    const match = activePortfolio.holdings.find((h) => h.ticker === ticker);
    if (!match) return;
    setLoading(true);
    setError(null);
    try {
      const updated = await api.removeHolding(activePortfolio.id, match.id);
      setPortfolios((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      await loadPortfolioAnalytics(updated.id, mcHorizon, mcPaths);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove holding.");
      setLoading(false);
    }
  };

  const handleDeletePortfolio = async () => {
    if (!activePortfolio) return;
    setLoading(true);
    try {
      await api.deletePortfolio(activePortfolio.id);
      const next = portfolios.filter((p) => p.id !== activePortfolio.id);
      setPortfolios(next);
      if (next.length > 0) {
        setActiveId(next[0].id);
        await loadPortfolioAnalytics(next[0].id, mcHorizon, mcPaths);
      } else {
        setActiveId("");
        setRisk(null);
        setMc(null);
        setFrontier(null);
        setStress(null);
        setLoading(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed.");
      setLoading(false);
    }
  };

  const handleRunMonteCarlo = async (horizon: number, paths: number) => {
    if (!activeId) return;
    setMcHorizon(horizon);
    setMcPaths(paths);
    setMcLoading(true);
    try {
      const res = await api.runMonteCarlo(activeId, horizon, paths);
      setMc(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Monte Carlo run failed.");
    } finally {
      setMcLoading(false);
    }
  };

  const handleRunPresetStress = async (presetKey: string) => {
    if (!activeId) return;
    setStressLoading(true);
    try {
      const res = await api.runStressTest(activeId, { preset: presetKey });
      setStress(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Stress test failed.");
    } finally {
      setStressLoading(false);
    }
  };

  const handleRunCustomStress = async (shocks: Record<string, number>) => {
    if (!activeId) return;
    setStressLoading(true);
    try {
      const res = await api.runStressTest(activeId, { preset: null, sector_shocks: shocks });
      setStress(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Custom stress test failed.");
    } finally {
      setStressLoading(false);
    }
  };

  const handleExportDossier = async () => {
    if (!activePortfolio || !risk) return;
    const archive = await api.exportArchive(activePortfolio.id);
    const payload = {
      ...archive,
      exported_at: new Date().toISOString(),
      app: `QuantLens v${APP_VERSION}`,
      risk_summary: risk,
      monte_carlo: mc,
      efficient_frontier: frontier,
      stress_test: stress,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePortfolio.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.quantlens.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCheckUpdate = async () => {
    try {
      const status = await checkForUpdates();
      setUpdateInfo(status);
    } catch {
      setUpdateInfo({
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        hasUpdate: false,
        releaseUrl: "https://github.com/bishalsarkar246800-spec/QuantLens/releases",
        releaseNotes: "Offline — unable to reach GitHub right now.",
      });
    }
  };

  const totalCost = risk ? risk.holdings.reduce((s, h) => s + h.avg_buy_price * h.quantity, 0) : 0;
  const totalPnl = risk ? risk.total_value - totalCost : 0;
  const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;
  const sharpeGrade = risk ? gradeSharpe(risk.metrics.sharpe_ratio) : null;

  const tabs: Array<{ id: DeskTab; label: string; icon: React.ReactNode }> = [
    { id: "risk", label: "Risk Desk", icon: <Activity className="w-3.5 h-3.5" /> },
    { id: "whatif", label: "What-If & Tax", icon: <Scale className="w-3.5 h-3.5" /> },
    { id: "montecarlo", label: "Monte Carlo & SIP", icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: "frontier", label: "Optimizer", icon: <Compass className="w-3.5 h-3.5" /> },
    { id: "stress", label: "Stress Lab", icon: <Flame className="w-3.5 h-3.5" /> },
    { id: "earnings", label: "Earnings Co-Pilot", icon: <FileSearch className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Paper Broadsheet Masthead */}
      <header className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-3">
        {/* Structured Editorial Utility Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2 px-3 mb-3 border border-[#c8bca6] bg-[#ece4d6]/70 text-[10px] uppercase tracking-[0.16em] font-num">
          <div className="flex flex-wrap items-center gap-2.5 text-[#171614]">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <span className="w-2 h-2 rounded-full bg-[#1b5e3a] inline-block" />
              QUANTLENS DESK
            </span>
            <span className="text-[#9f9484]">|</span>
            <span className="text-[#544e46]">VOL. 1 · LOCAL-FIRST ANALYTICS</span>
            <span className="hidden md:inline text-[#9f9484]">|</span>
            <span className="hidden md:inline text-[#544e46]">NSE · GLOBAL EQUITIES</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {risk && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-[#1b5e3a] bg-[#eaf4ee] text-[#1b5e3a] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1b5e3a] inline-block" />
                {risk.data_source === "live_yfinance" ? "LIVE MARKET FEED" : "CALIBRATED OFFLINE MODEL"}
              </span>
            )}
            <span className="px-2 py-0.5 border border-[#c8bca6] bg-[#fbf8f2] text-[#171614] font-bold">
              v{APP_VERSION}
            </span>
            <button
              type="button"
              onClick={() => void handleCheckUpdate()}
              className="px-2.5 py-0.5 border border-[#171614] bg-[#fbf8f2] hover:bg-[#171614] hover:text-[#fbf8f2] text-[#171614] font-bold transition-colors cursor-pointer"
            >
              Check Updates
            </button>
          </div>
        </div>

        <div className="broadsheet-rule mb-3.5" />

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-3">
          <div className="flex items-center gap-3.5">
            <img
              src="/icon.svg"
              alt="QuantLens"
              className="w-11 h-11 shrink-0 border border-[#171614] bg-[#fbf8f2] p-0.5"
            />
            <div>
              <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[#171614] leading-none">
                QuantLens
              </h1>
              <p className="text-xs sm:text-sm text-[#544e46] mt-1">
                Institutional Portfolio Risk, 10,000-Path Monte Carlo, Markowitz Rebalancing &amp; Earnings Red-Flag Intelligence
              </p>
            </div>
          </div>

          {/* Portfolio Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {portfolios.length > 0 && (
              <select
                aria-label="Active Portfolio"
                value={activeId}
                onChange={(e) => handleSelectPortfolio(e.target.value)}
                className="border-2 border-[#171614] bg-[#fbf8f2] px-3 py-1.5 text-xs font-num font-bold max-w-[220px]"
              >
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.holdings.length})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="paper-btn-outline px-2.5 py-1.5 text-xs font-num font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="paper-btn-outline px-2.5 py-1.5 text-xs font-num font-semibold inline-flex items-center gap-1 cursor-pointer"
              title="Import Zerodha/Groww CSV"
            >
              <Upload className="w-3.5 h-3.5" /> CSV
            </button>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportCsv(f);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="paper-btn-outline px-2.5 py-1.5 text-xs font-num font-semibold inline-flex items-center gap-1 cursor-pointer"
              title="Restore .quantlens.json Archive"
            >
              Restore
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportArchive(f);
                e.target.value = "";
              }}
            />

            {risk && (
              <button
                type="button"
                onClick={() => void handleExportDossier()}
                className="paper-btn-outline px-2.5 py-1.5 text-xs font-num font-semibold inline-flex items-center gap-1 cursor-pointer"
                title="Export Portable .quantlens.json Dossier"
              >
                <Download className="w-3.5 h-3.5" /> Backup
              </button>
            )}

            {activePortfolio && (
              <button
                type="button"
                onClick={() => void handleDeletePortfolio()}
                className="paper-btn-outline px-2 py-1.5 text-xs text-[#b53724] hover:bg-[#fbece9] cursor-pointer"
                title="Delete active portfolio"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-[#171614]" />

        {updateInfo && (
          <div className="mt-3 p-3 bg-[#fbf3e4] border border-[#a6631b] text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              {updateInfo.hasUpdate ? (
                <>
                  <strong>Update Available:</strong> v{updateInfo.latestVersion} (current v{updateInfo.currentVersion})
                </>
              ) : (
                <>
                  <strong>Up to date:</strong> Running QuantLens v{updateInfo.currentVersion}
                </>
              )}
            </span>
            <div className="flex items-center gap-3 font-num">
              {updateInfo.hasUpdate && (
                <a
                  href={updateInfo.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-bold text-[#171614]"
                >
                  Open GitHub Release →
                </a>
              )}
              <button
                type="button"
                onClick={() => setUpdateInfo(null)}
                className="text-[#544e46] hover:text-[#171614] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 p-3 bg-[#fbece9] border border-[#b53724] text-xs text-[#68190d] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => void bootstrap()}
              className="underline font-num cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pb-10 flex-1">
        {!loading && portfolios.length === 0 ? (
          <div className="paper-card p-6 sm:p-10 mt-4 max-w-3xl mx-auto text-center">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#544e46] font-num font-semibold">
              Empty Portfolio Ledger
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold mt-2 text-[#171614]">
              Institutional Risk Analytics, Built for Retail Investors
            </h2>
            <p className="text-sm text-[#544e46] mt-2.5 max-w-xl mx-auto leading-relaxed">
              Broker apps show daily green/red P&amp;L — not your <strong>95% Value-at-Risk</strong>,{" "}
              <strong>Sharpe ratio</strong>, <strong>10,000-path Monte Carlo downside</strong>, or{" "}
              <strong>Markowitz rebalance trades</strong>. Start in one click:
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleSeedDemo()}
                className="paper-btn px-5 py-2.5 text-xs font-num font-bold cursor-pointer"
              >
                Load NSE Core Compounders Demo (6 Bluechips)
              </button>
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="paper-btn-outline px-4 py-2.5 text-xs font-num font-semibold cursor-pointer"
              >
                Import Zerodha / Groww CSV
              </button>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="paper-btn-outline px-4 py-2.5 text-xs font-num font-semibold cursor-pointer"
              >
                Build Custom Portfolio
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Editorial Desk Navigation */}
            <nav className="flex flex-wrap items-center justify-between gap-2 my-3 pb-2 border-b border-[#d5cab8]">
              <div className="flex flex-wrap gap-1.5">
                {tabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-3 py-2 text-xs font-num font-semibold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                      tab === item.id
                        ? "bg-[#171614] text-[#fbf8f2] border-[#171614]"
                        : "bg-[#fbf8f2] text-[#171614] border-[#c8bca6] hover:bg-[#ece4d6]"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>

              {activePortfolio && (
                <button
                  type="button"
                  onClick={() => void loadPortfolioAnalytics(activePortfolio.id, mcHorizon, mcPaths)}
                  disabled={loading}
                  className="text-xs font-num text-[#544e46] hover:text-[#171614] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh Desk
                </button>
              )}
            </nav>

            {loading && !risk ? (
              <div className="paper-card p-10 text-center font-num text-sm text-[#544e46]">
                Computing covariance matrix, 10,000 Monte Carlo trajectories, and SLSQP frontier...
              </div>
            ) : (
              <>
                {/* TAB 1: RISK DESK */}
                {tab === "risk" && risk && activePortfolio && (
                  <div className="space-y-4">
                    {/* Executive Plain-English Risk Audit Verdict */}
                    {(() => {
                      const topSector = Object.entries(risk.sector_allocation).sort((a, b) => b[1] - a[1])[0];
                      const concentrated = (topSector?.[1] ?? 0) >= 35;
                      return (
                        <div className="paper-card-soft px-4 py-3 border-[1.5px] border-[#171614] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span>
                            <strong className="uppercase tracking-wider font-num text-[10px] mr-2">
                              Desk Audit:
                            </strong>
                            Spread across <strong>{Object.keys(risk.sector_allocation).length} sectors</strong> (largest:{" "}
                            <strong>
                              {topSector?.[0]} {topSector?.[1].toFixed(1)}%
                            </strong>
                            {concentrated ? " — concentration watch" : ""}). Expected worst-5% day averages{" "}
                            <strong className="text-[#b53724]">
                              -{formatCurrency(risk.metrics.cvar_95_daily_amount, currency)}
                            </strong>
                            .
                          </span>
                          <button
                            type="button"
                            onClick={handleDownloadSampleCsv}
                            className="font-num text-[11px] underline text-[#544e46] hover:text-[#171614] cursor-pointer"
                          >
                            Sample CSV Template
                          </button>
                        </div>
                      );
                    })()}

                    {/* Headline KPI Strip */}
                    <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                      <div className="paper-card p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#544e46] font-semibold">
                          Market Value
                        </p>
                        <p className="font-num text-lg font-bold mt-1 text-[#171614]">
                          {formatCurrency(risk.total_value, currency)}
                        </p>
                        <p
                          className={`font-num text-[11px] font-semibold mt-0.5 ${
                            totalPnl >= 0 ? "text-[#1b5e3a]" : "text-[#b53724]"
                          }`}
                        >
                          {formatSignedPct(totalPnlPct)} ({formatCurrency(totalPnl, currency)})
                        </p>
                      </div>

                      <div className="paper-card p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#544e46] font-semibold">
                          Sharpe / Sortino
                        </p>
                        <p className="font-num text-lg font-bold mt-1 text-[#171614]">
                          {risk.metrics.sharpe_ratio.toFixed(2)}{" "}
                          <span className="text-xs text-[#544e46] font-normal">
                            / {risk.metrics.sortino_ratio.toFixed(2)}
                          </span>
                        </p>
                        {sharpeGrade && (
                          <p
                            className={`font-num text-[11px] font-semibold mt-0.5 ${
                              sharpeGrade.tone === "good"
                                ? "text-[#1b5e3a]"
                                : sharpeGrade.tone === "warn"
                                  ? "text-[#a6631b]"
                                  : "text-[#b53724]"
                            }`}
                          >
                            {sharpeGrade.label}
                          </p>
                        )}
                      </div>

                      <div className="paper-card p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#544e46] font-semibold">
                          Ann. Return / Vol
                        </p>
                        <p className="font-num text-lg font-bold mt-1 text-[#1b5e3a]">
                          {formatSignedPct(risk.metrics.annualized_return_pct, 1)}
                        </p>
                        <p className="font-num text-[11px] text-[#544e46] mt-0.5">
                          Vol {risk.metrics.annualized_volatility_pct.toFixed(1)}% · β{" "}
                          {risk.metrics.beta.toFixed(2)}
                        </p>
                      </div>

                      <div className="paper-card p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#b53724] font-semibold">
                          1-Day 95% VaR
                        </p>
                        <p className="font-num text-lg font-bold mt-1 text-[#b53724]">
                          -{risk.metrics.var_95_daily_pct.toFixed(2)}%
                        </p>
                        <p className="font-num text-[11px] text-[#544e46] mt-0.5">
                          ~{formatCurrency(risk.metrics.var_95_daily_amount, currency)} / day
                        </p>
                      </div>

                      <div className="paper-card p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#b53724] font-semibold">
                          95% CVaR (Tail)
                        </p>
                        <p className="font-num text-lg font-bold mt-1 text-[#b53724]">
                          -{risk.metrics.cvar_95_daily_pct.toFixed(2)}%
                        </p>
                        <p className="font-num text-[11px] text-[#544e46] mt-0.5">
                          ~{formatCurrency(risk.metrics.cvar_95_daily_amount, currency)} tail avg
                        </p>
                      </div>

                      <div className="paper-card p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#544e46] font-semibold">
                          Max Drawdown
                        </p>
                        <p className="font-num text-lg font-bold mt-1 text-[#b53724]">
                          {risk.metrics.max_drawdown_pct.toFixed(1)}%
                        </p>
                        <p className="font-num text-[11px] text-[#544e46] mt-0.5">
                          Calmar {risk.metrics.calmar_ratio.toFixed(2)}
                        </p>
                      </div>
                    </section>

                    {/* Equity Curve + Sector Allocation */}
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-8">
                        <EquityCurveChart
                          data={risk.equity_curve}
                          benchmarkLabel={activePortfolio.benchmark_ticker}
                        />
                      </div>

                      <div className="paper-card p-4 sm:p-5 lg:col-span-4 flex flex-col justify-between">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                            Exposure Breakdown
                          </p>
                          <h3 className="font-editorial text-lg font-bold text-[#171614] border-b border-[#d5cab8] pb-3 mb-3">
                            Sector Concentration
                          </h3>
                          <div className="space-y-3">
                            {Object.entries(risk.sector_allocation)
                              .sort((a, b) => b[1] - a[1])
                              .map(([sector, pct]) => (
                                <div key={sector}>
                                  <div className="flex justify-between text-xs font-num mb-1">
                                    <span className="font-semibold text-[#171614]">{sector}</span>
                                    <span className="font-bold">{pct.toFixed(1)}%</span>
                                  </div>
                                  <div className="w-full h-2 bg-[#ece4d6] border border-[#171614]/30">
                                    <div
                                      className={`h-full ${pct >= 35 ? "bg-[#b53724]" : "bg-[#171614]"}`}
                                      style={{ width: `${Math.min(100, pct)}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>

                        <p className="text-[11px] text-[#544e46] mt-4 pt-3 border-t border-[#d5cab8] leading-relaxed">
                          Any single sector exceeding <strong>35%</strong> weight is highlighted in terracotta as a concentration risk.
                        </p>
                      </div>
                    </section>

                    {/* Underwater Drawdown Forensics */}
                    <UnderwaterDrawdownChart
                      data={drawdowns}
                      benchmarkLabel={activePortfolio.benchmark_ticker}
                    />

                    {/* Euler Risk Decomposition (Hidden Risk Hogs + Risk Parity) */}
                    <RiskDecompositionPanel data={riskDecomp} />

                    {/* Holdings Ledger */}
                    <section className="paper-card p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d5cab8] pb-3 mb-3">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                            Mark-to-Market Positions
                          </p>
                          <h3 className="font-editorial text-lg font-bold text-[#171614]">
                            Portfolio Holdings Ledger
                          </h3>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-num text-[#544e46]">
                            {risk.holdings.length} Holdings · {activePortfolio.benchmark_ticker}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAddHolding((v) => !v)}
                            className="paper-btn-outline px-2.5 py-1 text-xs font-num font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Stock
                          </button>
                        </div>
                      </div>

                      {showAddHolding && (
                        <form
                          onSubmit={handleAddHoldingSubmit}
                          className="mb-4 p-3 bg-[#f5efe4] border border-[#171614] grid grid-cols-2 sm:grid-cols-5 gap-2 items-end"
                        >
                          <label className="text-[10px] font-num uppercase">
                            Ticker
                            <input
                              value={newTicker}
                              onChange={(e) => setNewTicker(e.target.value)}
                              placeholder="ITC.NS"
                              required
                              className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs"
                            />
                          </label>
                          <label className="text-[10px] font-num uppercase">
                            Quantity
                            <input
                              type="number"
                              step="any"
                              value={newQty}
                              onChange={(e) => setNewQty(e.target.value)}
                              required
                              className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs"
                            />
                          </label>
                          <label className="text-[10px] font-num uppercase">
                            Avg Buy Price
                            <input
                              type="number"
                              step="any"
                              value={newAvgPx}
                              onChange={(e) => setNewAvgPx(e.target.value)}
                              required
                              className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs"
                            />
                          </label>
                          <label className="text-[10px] font-num uppercase">
                            Sector
                            <input
                              value={newSector}
                              onChange={(e) => setNewSector(e.target.value)}
                              placeholder="FMCG"
                              className="mt-1 w-full border border-[#171614] bg-[#fbf8f2] px-2 py-1.5 text-xs"
                            />
                          </label>
                          <button
                            type="submit"
                            className="paper-btn py-1.5 px-3 text-xs font-num font-bold cursor-pointer col-span-2 sm:col-span-1"
                          >
                            Add / Merge
                          </button>
                        </form>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-num">
                          <thead>
                            <tr className="border-b-2 border-[#171614] text-[10px] uppercase tracking-wider text-[#544e46]">
                              <th className="py-2 pr-3">Ticker</th>
                              <th className="py-2 pr-3">Sector</th>
                              <th className="py-2 pr-3 text-right">Qty</th>
                              <th className="py-2 pr-3 text-right">Avg Cost</th>
                              <th className="py-2 pr-3 text-right">Spot Price</th>
                              <th className="py-2 pr-3 text-right">Value</th>
                              <th className="py-2 pr-3 text-right">Weight</th>
                              <th className="py-2 pr-2 text-right">Unrealized P&amp;L</th>
                              <th className="py-2 text-right"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {risk.holdings.map((h) => (
                              <tr
                                key={h.ticker}
                                className="border-b border-[#e2d9c9] last:border-b-0 hover:bg-[#f2ebde]/70 transition-colors"
                              >
                                <td className="py-3 pr-3 font-bold text-[#171614]">
                                  {cleanTicker(h.ticker)}
                                </td>
                                <td className="py-3 pr-3">
                                  <span className="inline-block px-2 py-0.5 text-[10px] border border-[#c8bca6] bg-[#f5efe4] text-[#544e46]">
                                    {h.sector}
                                  </span>
                                </td>
                                <td className="py-3 pr-3 text-right">{h.quantity}</td>
                                <td className="py-3 pr-3 text-right">
                                  {formatExactCurrency(h.avg_buy_price, currency)}
                                </td>
                                <td className="py-3 pr-3 text-right font-semibold">
                                  {formatExactCurrency(h.current_price, currency)}
                                </td>
                                <td className="py-3 pr-3 text-right font-bold">
                                  {formatCurrency(h.market_value, currency)}
                                </td>
                                <td className="py-3 pr-3 text-right">
                                  <div className="inline-flex items-center justify-end gap-2 min-w-[92px]">
                                    <div className="w-12 h-1.5 bg-[#ece4d6] border border-[#171614]/20 overflow-hidden">
                                      <div
                                        className="h-full bg-[#171614]"
                                        style={{ width: `${Math.min(100, h.weight_pct * 2.5)}%` }}
                                      />
                                    </div>
                                    <span>{h.weight_pct.toFixed(1)}%</span>
                                  </div>
                                </td>
                                <td
                                  className={`py-3 pr-2 text-right font-bold ${
                                    h.pnl >= 0 ? "text-[#1b5e3a]" : "text-[#b53724]"
                                  }`}
                                >
                                  {formatSignedPct(h.pnl_pct, 1)} ({formatCurrency(h.pnl, currency)})
                                </td>
                                <td className="py-3 text-right">
                                  {risk.holdings.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => void handleRemoveHolding(h.ticker)}
                                      title={`Remove ${h.ticker}`}
                                      className="p-1 text-[#b53724] hover:bg-[#fbece9] cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    {/* Correlation Matrix */}
                    <CorrelationHeatmap
                      tickers={risk.correlation.tickers}
                      matrix={risk.correlation.matrix}
                    />
                  </div>
                )}

                {/* TAB 2: PRE-TRADE WHAT-IF & INDIAN TAX HARVESTING */}
                {tab === "whatif" && activePortfolio && (
                  <div className="space-y-4">
                    <WhatIfTradeLab
                      portfolio={activePortfolio}
                      onTradeCommitted={() => {
                        void api.listPortfolios().then((pList) => {
                          setPortfolios(pList);
                          void loadPortfolioAnalytics(activePortfolio.id, mcHorizon, mcPaths);
                        });
                      }}
                    />
                    <TaxHarvestLab portfolioId={activePortfolio.id} currency={currency} />
                  </div>
                )}

                {/* TAB 3: MONTE CARLO & STOCHASTIC SIP GOAL PLANNER */}
                {tab === "montecarlo" && activePortfolio && (
                  <div className="space-y-4">
                    <MonteCarloChart
                      result={mc}
                      currency={currency}
                      loading={mcLoading}
                      horizonDays={mcHorizon}
                      numPaths={mcPaths}
                      onRun={(h, p) => void handleRunMonteCarlo(h, p)}
                    />
                    <SipGoalPlanner portfolioId={activePortfolio.id} currency={currency} />
                  </div>
                )}

                {/* TAB 3: EFFICIENT FRONTIER */}
                {tab === "frontier" && (
                  <EfficientFrontierChart data={frontier} currency={currency} />
                )}

                {/* TAB 4: STRESS TEST LAB */}
                {tab === "stress" && (
                  <StressTestLab
                    presets={presets}
                    sectors={Object.keys(risk?.sector_allocation ?? {})}
                    result={stress}
                    currency={currency}
                    loading={stressLoading}
                    onRunPreset={(k) => void handleRunPresetStress(k)}
                    onRunCustom={(s) => void handleRunCustomStress(s)}
                  />
                )}

                {/* TAB 5: EARNINGS CO-PILOT */}
                {tab === "earnings" && (
                  <EarningsCopilot
                    filings={filings}
                    onFilingAdded={(item) => setFilings((prev) => [item, ...prev])}
                    onFilingDeleted={(id) => setFilings((prev) => prev.filter((f) => f.id !== id))}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>

      {/* Broadsheet Colophon & Educational Disclaimer */}
      <footer className="border-t-2 border-[#171614] bg-[#ece4d6] py-3 px-4 sm:px-6 lg:px-8 text-center text-[11px] text-[#544e46]">
        <div className="w-full max-w-[1680px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-1.5">
          <span className="font-editorial font-bold text-[#171614]">
            QuantLens v{APP_VERSION} · Local-First Quantitative Portfolio Risk Desk
          </span>
          <span>
            Educational quantitative analytics only — not SEBI-registered investment advice. Verify all trades independently.
          </span>
        </div>
      </footer>

      {showNewModal && (
        <NewPortfolioModal
          onClose={() => setShowNewModal(false)}
          onCreated={(created) => {
            setShowNewModal(false);
            setPortfolios((prev) => [created, ...prev]);
            setActiveId(created.id);
            void loadPortfolioAnalytics(created.id, mcHorizon, mcPaths);
          }}
        />
      )}
    </div>
  );
}
