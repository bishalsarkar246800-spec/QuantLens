export interface Holding {
  id: string;
  ticker: string;
  quantity: number;
  avg_buy_price: number;
  sector: string;
}

export interface Portfolio {
  id: string;
  name: string;
  benchmark_ticker: string;
  currency: string;
  created_at: string;
  holdings: Holding[];
}

export interface EnrichedHolding {
  ticker: string;
  sector: string;
  quantity: number;
  avg_buy_price: number;
  current_price: number;
  market_value: number;
  pnl: number;
  pnl_pct: number;
  weight_pct: number;
}

export interface RiskSummary {
  data_source: string;
  total_value: number;
  holdings: EnrichedHolding[];
  sector_allocation: Record<string, number>;
  metrics: {
    annualized_return_pct: number;
    annualized_volatility_pct: number;
    sharpe_ratio: number;
    sortino_ratio: number;
    beta: number;
    max_drawdown_pct: number;
    calmar_ratio: number;
    var_95_daily_pct: number;
    var_95_daily_amount: number;
    var_99_daily_pct: number;
    cvar_95_daily_pct: number;
    cvar_95_daily_amount: number;
  };
  correlation: {
    tickers: string[];
    matrix: number[][];
  };
  equity_curve: Array<{
    date: string;
    portfolio: number;
    benchmark: number;
  }>;
  disclaimer: string;
}

export interface MonteCarloResult {
  initial_value: number;
  horizon_days: number;
  num_paths: number;
  terminal_p5: number;
  terminal_p50: number;
  terminal_p95: number;
  prob_loss_pct: number;
  prob_gain_20_pct: number;
  fan_chart: Array<{
    day: number;
    p5: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
  }>;
}

export interface FrontierBucket {
  label: string;
  return_pct: number;
  volatility_pct: number;
  sharpe: number;
  weights: Record<string, number>;
}

export interface RebalanceTrade {
  ticker: string;
  sector: string;
  current_weight_pct: number;
  target_weight_pct: number;
  action: "BUY" | "SELL" | "HOLD";
  delta_amount: number;
  delta_shares: number;
}

export interface EfficientFrontierResult {
  total_value: number;
  current: FrontierBucket;
  min_volatility: FrontierBucket;
  max_sharpe: FrontierBucket;
  rebalance_trades: RebalanceTrade[];
  cloud: Array<{
    return_pct: number;
    volatility_pct: number;
    sharpe: number;
  }>;
}

export interface StressPreset {
  name: string;
  description: string;
  shocks: Record<string, number>;
}

export interface StressTestResult {
  scenario_name: string;
  initial_value: number;
  projected_value: number;
  total_impact_amount: number;
  total_impact_pct: number;
  holding_impacts: Array<{
    ticker: string;
    sector: string;
    current_value: number;
    shock_pct: number;
    impact_amount: number;
    projected_value: number;
  }>;
}

export interface RiskFlag {
  flag: string;
  severity: "High" | "Medium" | "Low";
  section: string;
  excerpt: string;
}

export interface FilingItem {
  id: string;
  ticker: string;
  quarter: string;
  title: string;
  sentiment_score: number;
  tone_label: string;
  risk_flags: RiskFlag[];
  chunk_count: number;
  created_at?: string;
}

export interface FilingQAResult {
  question: string;
  answer: string;
  citations: Array<{
    section: string;
    match_score: number;
    excerpt: string;
  }>;
}

export interface RiskDecompositionResult {
  total_value: number;
  portfolio_volatility_pct: number;
  risk_parity_volatility_pct: number;
  volatility_reduction_pct: number;
  risk_hogs: string[];
  assets: Array<{
    ticker: string;
    sector: string;
    capital_weight_pct: number;
    risk_weight_pct: number;
    mctr_pct: number;
    risk_to_capital_ratio: number;
    risk_parity_weight_pct: number;
    is_risk_hog: boolean;
  }>;
}

export interface DrawdownForensicsResult {
  max_drawdown_pct: number;
  current_drawdown_pct: number;
  ulcer_index: number;
  pain_index_pct: number;
  longest_underwater_days: number;
  episodes: Array<{
    peak_date: string;
    trough_date: string;
    recovery_date: string;
    depth_pct: number;
    duration_days: number;
    recovered: boolean;
  }>;
  series: Array<{
    date: string;
    portfolio_dd_pct: number;
    benchmark_dd_pct: number;
  }>;
}

export interface WhatIfResult {
  trade: {
    ticker: string;
    action: string;
    spot_price: number;
    quantity: number;
    trade_value: number;
    sector: string;
  };
  verdict: string;
  verdict_tone: "good" | "bad" | "neutral";
  before: {
    total_value: number;
    sharpe_ratio: number;
    volatility_pct: number;
    return_pct: number;
    beta: number;
    var_95_amount: number;
    max_sector_pct: number;
  };
  after: {
    total_value: number;
    sharpe_ratio: number;
    volatility_pct: number;
    return_pct: number;
    beta: number;
    var_95_amount: number;
    max_sector_pct: number;
  };
  deltas: {
    sharpe_delta: number;
    volatility_delta_pct: number;
    var_95_delta_amount: number;
    beta_delta: number;
    max_sector_delta_pct: number;
  };
  candidate_correlations: Array<{ ticker: string; correlation: number }>;
}

export interface TaxHarvestResult {
  regime: string;
  total_value: number;
  harvestable_loss_total: number;
  harvestable_stcl: number;
  harvestable_ltcl: number;
  ltcg_exemption_limit: number;
  ltcg_exemption_used: number;
  ltcg_exemption_remaining: number;
  estimated_tax_before_harvest: number;
  estimated_tax_after_harvest: number;
  potential_tax_savings: number;
  near_ltcg_alerts: Array<{
    ticker: string;
    days_remaining: number;
    unrealized_gain: number;
    tax_saved_by_waiting: number;
  }>;
  positions: Array<{
    ticker: string;
    sector: string;
    market_value: number;
    unrealized_pnl: number;
    days_held: number;
    tax_bucket: string;
    days_to_ltcg: number;
    estimated_exit_tax: number;
    recommendation: string;
  }>;
}

export interface SipGoalResult {
  initial_value: number;
  monthly_sip: number;
  years: number;
  target_corpus: number;
  total_invested: number;
  assumed_annual_return_pct: number;
  portfolio_volatility_pct: number;
  success_probability_pct: number;
  terminal_p10: number;
  terminal_p50: number;
  terminal_p90: number;
  recommended_sip_for_85pct: number;
  trajectory: Array<{
    month: number;
    year: number;
    invested: number;
    p10: number;
    p50: number;
    p90: number;
  }>;
}

export interface FilingCompareResult {
  older: { id: string; ticker: string; quarter: string; title: string; sentiment_score: number; tone_label: string };
  newer: { id: string; ticker: string; quarter: string; title: string; sentiment_score: number; tone_label: string };
  sentiment_delta: number;
  drift_label: string;
  new_red_flags: RiskFlag[];
  resolved_red_flags: RiskFlag[];
  persistent_red_flags: RiskFlag[];
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail ?? detail;
    } catch {
      // keep fallback detail
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  listPortfolios: () => req<Portfolio[]>("/api/v1/portfolios"),
  seedDemo: () => req<Portfolio>("/api/v1/portfolios/seed-demo", { method: "POST" }),
  createPortfolio: (payload: {
    name: string;
    benchmark_ticker: string;
    currency: string;
    holdings: Array<{ ticker: string; quantity: number; avg_buy_price: number; sector: string }>;
  }) =>
    req<Portfolio>("/api/v1/portfolios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  importCsv: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req<Portfolio>("/api/v1/portfolios/import-csv", { method: "POST", body: fd });
  },
  importJsonArchive: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req<Portfolio>("/api/v1/portfolios/import-json", { method: "POST", body: fd });
  },
  addHolding: (
    portfolioId: string,
    payload: { ticker: string; quantity: number; avg_buy_price: number; sector: string },
  ) =>
    req<Portfolio>(`/api/v1/portfolios/${portfolioId}/holdings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  removeHolding: (portfolioId: string, holdingId: string) =>
    req<Portfolio>(`/api/v1/portfolios/${portfolioId}/holdings/${holdingId}`, {
      method: "DELETE",
    }),
  exportArchive: (id: string) => req<Record<string, unknown>>(`/api/v1/portfolios/${id}/export`),
  deletePortfolio: (id: string) => req<void>(`/api/v1/portfolios/${id}`, { method: "DELETE" }),
  getRiskSummary: (id: string) => req<RiskSummary>(`/api/v1/portfolios/${id}/risk-summary`),
  runMonteCarlo: (id: string, horizon_days: number, num_paths: number) =>
    req<MonteCarloResult>(`/api/v1/portfolios/${id}/monte-carlo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ horizon_days, num_paths }),
    }),
  getOptimize: (id: string) => req<EfficientFrontierResult>(`/api/v1/portfolios/${id}/optimize`),
  getStressPresets: () => req<Record<string, StressPreset>>("/api/v1/stress-presets"),
  runStressTest: (
    id: string,
    payload: { preset?: string | null; sector_shocks?: Record<string, number> },
  ) =>
    req<StressTestResult>(`/api/v1/portfolios/${id}/stress-test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  listFilings: () => req<FilingItem[]>("/api/v1/filings"),
  analyzeFiling: (payload: { ticker: string; quarter: string; title: string; content: string }) =>
    req<FilingItem>("/api/v1/filings/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  uploadFilingPdf: async (file: File, ticker: string, quarter: string) => {
    const fd = new FormData();
    fd.append("file", file);
    const qs = new URLSearchParams({ ticker, quarter }).toString();
    return req<FilingItem>(`/api/v1/filings/upload-pdf?${qs}`, { method: "POST", body: fd });
  },
  askFiling: (id: string, question: string) =>
    req<FilingQAResult>(`/api/v1/filings/${id}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }),
  deleteFiling: (id: string) => req<void>(`/api/v1/filings/${id}`, { method: "DELETE" }),
  compareFilings: (older_filing_id: string, newer_filing_id: string) =>
    req<FilingCompareResult>("/api/v1/filings/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ older_filing_id, newer_filing_id }),
    }),
  getRiskDecomposition: (id: string) =>
    req<RiskDecompositionResult>(`/api/v1/portfolios/${id}/risk-decomposition`),
  getDrawdowns: (id: string) =>
    req<DrawdownForensicsResult>(`/api/v1/portfolios/${id}/drawdowns`),
  simulateWhatIf: (
    id: string,
    payload: { ticker: string; action: "BUY" | "SELL"; amount?: number; quantity?: number; sector?: string },
  ) =>
    req<WhatIfResult>(`/api/v1/portfolios/${id}/what-if`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  runTaxHarvest: (
    id: string,
    payload: { holding_days_map?: Record<string, number>; realized_stcg?: number; realized_ltcg?: number },
  ) =>
    req<TaxHarvestResult>(`/api/v1/portfolios/${id}/tax-harvest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  runSipPlanner: (
    id: string,
    payload: { monthly_sip: number; years: number; target_corpus: number; num_paths?: number },
  ) =>
    req<SipGoalResult>(`/api/v1/portfolios/${id}/sip-planner`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
