"""Institutional Quantitative Risk, Monte Carlo, Efficient Frontier, and Stress-Testing Engine."""

import math

import numpy as np
import pandas as pd
from scipy.optimize import minimize

from app.config import settings

TRADING_DAYS = 252

HISTORICAL_PRESETS: dict[str, dict[str, object]] = {
    "covid_2020": {
        "name": "2020 COVID Market Crash",
        "description": "Broad global equity shock with sharp Banking/Energy drawdown and resilient Pharma/IT.",
        "shocks": {"Banking": -0.34, "Energy": -0.32, "Auto": -0.38, "IT": -0.18, "Pharma": -0.09, "FMCG": -0.14, "General": -0.26},
    },
    "tech_2022": {
        "name": "2022 Global Tech & IT Rate Drawdown",
        "description": "Aggressive Fed/RBI rate hikes compressing IT & high-multiple growth valuations.",
        "shocks": {"IT": -0.28, "Auto": -0.10, "Banking": -0.06, "Energy": -0.04, "Pharma": -0.12, "FMCG": 0.03, "General": -0.14},
    },
    "rate_shock": {
        "name": "RBI +150 bps Hawkish Rate Shock",
        "description": "Sudden yield spike pressuring rate-sensitive Banking, Auto, and leveraged industrials.",
        "shocks": {"Banking": -0.16, "Auto": -0.19, "Energy": -0.08, "IT": -0.11, "Pharma": -0.05, "FMCG": -0.04, "General": -0.12},
    },
}


def compute_portfolio_weights(
    holdings: list[dict],
    latest_prices: dict[str, float],
) -> tuple[list[str], np.ndarray, float, list[dict]]:
    tickers: list[str] = []
    values: list[float] = []
    enriched: list[dict] = []

    for h in holdings:
        t = h["ticker"]
        px = float(latest_prices.get(t, h["avg_buy_price"]))
        val = px * float(h["quantity"])
        cost = float(h["avg_buy_price"]) * float(h["quantity"])
        pnl = val - cost
        pnl_pct = (pnl / cost * 100.0) if cost > 0 else 0.0
        tickers.append(t)
        values.append(val)
        enriched.append(
            {
                "ticker": t,
                "sector": h["sector"],
                "quantity": float(h["quantity"]),
                "avg_buy_price": round(float(h["avg_buy_price"]), 2),
                "current_price": round(px, 2),
                "market_value": round(val, 2),
                "pnl": round(pnl, 2),
                "pnl_pct": round(pnl_pct, 2),
            }
        )

    total_val = float(sum(values)) or 1.0
    weights = np.array([v / total_val for v in values], dtype=float)
    for item, w in zip(enriched, weights):
        item["weight_pct"] = round(float(w) * 100.0, 2)

    return tickers, weights, round(total_val, 2), enriched


def compute_risk_summary(
    price_df: pd.DataFrame,
    holdings: list[dict],
    benchmark: str,
    data_source: str,
) -> dict:
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    tickers, weights, total_value, enriched = compute_portfolio_weights(holdings, latest)

    returns_df = price_df.pct_change().dropna()
    asset_rets = returns_df[tickers].to_numpy(dtype=float)
    bench_rets = returns_df[benchmark].to_numpy(dtype=float) if benchmark in returns_df.columns else asset_rets @ weights
    port_rets = asset_rets @ weights

    ann_return = float(np.mean(port_rets) * TRADING_DAYS)
    ann_vol = float(np.std(port_rets, ddof=1) * math.sqrt(TRADING_DAYS))
    rf = settings.risk_free_rate

    sharpe = (ann_return - rf) / ann_vol if ann_vol > 1e-9 else 0.0
    downside = port_rets[port_rets < 0]
    downside_vol = float(np.std(downside, ddof=1) * math.sqrt(TRADING_DAYS)) if len(downside) > 2 else ann_vol
    sortino = (ann_return - rf) / downside_vol if downside_vol > 1e-9 else 0.0

    # Beta vs Benchmark
    bench_var = float(np.var(bench_rets, ddof=1))
    beta = float(np.cov(port_rets, bench_rets, ddof=1)[0, 1] / bench_var) if bench_var > 1e-12 else 1.0

    # Max Drawdown & Calmar
    cum_wealth = np.cumprod(1.0 + port_rets)
    running_peak = np.maximum.accumulate(cum_wealth)
    drawdowns = (cum_wealth - running_peak) / running_peak
    max_drawdown = float(np.min(drawdowns))
    calmar = ann_return / abs(max_drawdown) if abs(max_drawdown) > 1e-9 else 0.0

    # Historical 1-Day VaR & CVaR (95% & 99%)
    var_95_pct = float(-np.percentile(port_rets, 5))
    var_99_pct = float(-np.percentile(port_rets, 1))
    tail_95 = port_rets[port_rets <= -var_95_pct]
    cvar_95_pct = float(-np.mean(tail_95)) if len(tail_95) > 0 else var_95_pct

    # Sector Allocation
    sector_map: dict[str, float] = {}
    for item in enriched:
        sector_map[item["sector"]] = round(sector_map.get(item["sector"], 0.0) + item["weight_pct"], 2)

    # Correlation Matrix
    corr_df = returns_df[tickers].corr().fillna(0.0)
    corr_matrix = [[round(float(corr_df.iloc[i, j]), 2) for j in range(len(tickers))] for i in range(len(tickers))]

    # Historical cumulative equity curve vs benchmark (normalized to 100)
    bench_cum = np.cumprod(1.0 + bench_rets) * 100.0
    port_cum = cum_wealth * 100.0
    step = max(1, len(port_cum) // 48)
    equity_curve = [
        {
            "date": str(returns_df.index[i].date()),
            "portfolio": round(float(port_cum[i]), 2),
            "benchmark": round(float(bench_cum[i]), 2),
        }
        for i in range(0, len(port_cum), step)
    ]

    return {
        "data_source": data_source,
        "total_value": total_value,
        "holdings": enriched,
        "sector_allocation": sector_map,
        "metrics": {
            "annualized_return_pct": round(ann_return * 100.0, 2),
            "annualized_volatility_pct": round(ann_vol * 100.0, 2),
            "sharpe_ratio": round(sharpe, 2),
            "sortino_ratio": round(sortino, 2),
            "beta": round(beta, 2),
            "max_drawdown_pct": round(max_drawdown * 100.0, 2),
            "calmar_ratio": round(calmar, 2),
            "var_95_daily_pct": round(var_95_pct * 100.0, 2),
            "var_95_daily_amount": round(var_95_pct * total_value, 2),
            "var_99_daily_pct": round(var_99_pct * 100.0, 2),
            "cvar_95_daily_pct": round(cvar_95_pct * 100.0, 2),
            "cvar_95_daily_amount": round(cvar_95_pct * total_value, 2),
        },
        "correlation": {"tickers": tickers, "matrix": corr_matrix},
        "equity_curve": equity_curve,
        "disclaimer": "Educational quantitative analytics only — not SEBI-registered investment advice.",
    }


def run_monte_carlo(
    price_df: pd.DataFrame,
    holdings: list[dict],
    horizon_days: int = 252,
    num_paths: int = 10000,
) -> dict:
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    tickers, weights, total_value, _ = compute_portfolio_weights(holdings, latest)
    returns_df = price_df[tickers].pct_change().dropna()
    port_rets = returns_df.to_numpy(dtype=float) @ weights

    mu_daily = float(np.mean(port_rets))
    sigma_daily = float(np.std(port_rets, ddof=1))

    rng = np.random.default_rng(42)
    drift = mu_daily - 0.5 * sigma_daily**2
    shocks = rng.normal(0.0, 1.0, size=(num_paths, horizon_days))
    log_paths = np.cumsum(drift + sigma_daily * shocks, axis=1)
    wealth_paths = total_value * np.exp(log_paths)

    sample_indices = sorted(set(np.linspace(0, horizon_days - 1, min(30, horizon_days), dtype=int).tolist()))
    fan_chart = [
        {
            "day": int(day + 1),
            "p5": round(float(np.percentile(wealth_paths[:, day], 5)), 2),
            "p25": round(float(np.percentile(wealth_paths[:, day], 25)), 2),
            "p50": round(float(np.percentile(wealth_paths[:, day], 50)), 2),
            "p75": round(float(np.percentile(wealth_paths[:, day], 75)), 2),
            "p95": round(float(np.percentile(wealth_paths[:, day], 95)), 2),
        }
        for day in sample_indices
    ]

    terminal = wealth_paths[:, -1]
    return {
        "initial_value": total_value,
        "horizon_days": horizon_days,
        "num_paths": num_paths,
        "terminal_p5": round(float(np.percentile(terminal, 5)), 2),
        "terminal_p50": round(float(np.percentile(terminal, 50)), 2),
        "terminal_p95": round(float(np.percentile(terminal, 95)), 2),
        "prob_loss_pct": round(float(np.mean(terminal < total_value) * 100.0), 2),
        "prob_gain_20_pct": round(float(np.mean(terminal >= total_value * 1.2) * 100.0), 2),
        "fan_chart": fan_chart,
    }


def compute_efficient_frontier(price_df: pd.DataFrame, holdings: list[dict]) -> dict:
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    tickers, cur_w, total_value, enriched = compute_portfolio_weights(holdings, latest)
    returns_df = price_df[tickers].pct_change().dropna()
    mu = returns_df.mean().to_numpy(dtype=float) * TRADING_DAYS
    cov = returns_df.cov().to_numpy(dtype=float) * TRADING_DAYS
    n = len(tickers)
    rf = settings.risk_free_rate

    def port_stats(w: np.ndarray) -> tuple[float, float, float]:
        ret = float(w @ mu)
        vol = float(math.sqrt(max(1e-12, float(w @ cov @ w))))
        sharpe = (ret - rf) / vol if vol > 1e-9 else 0.0
        return ret, vol, sharpe

    bounds = tuple((0.0, 1.0) for _ in range(n))
    sum_constraint = {"type": "eq", "fun": lambda w: np.sum(w) - 1.0}
    init_w = np.full(n, 1.0 / n)

    # Min Volatility
    min_vol_res = minimize(lambda w: port_stats(w)[1], init_w, method="SLSQP", bounds=bounds, constraints=[sum_constraint])
    min_vol_w = min_vol_res.x if min_vol_res.success else cur_w

    # Max Sharpe
    max_sh_res = minimize(lambda w: -port_stats(w)[2], init_w, method="SLSQP", bounds=bounds, constraints=[sum_constraint])
    max_sh_w = max_sh_res.x if max_sh_res.success else cur_w

    # Random Dirichlet frontier cloud for crisp visualization
    rng = np.random.default_rng(7)
    cloud = []
    for _ in range(120):
        w = rng.dirichlet(np.ones(n))
        r, v, s = port_stats(w)
        cloud.append({"return_pct": round(r * 100, 2), "volatility_pct": round(v * 100, 2), "sharpe": round(s, 2)})

    def pack(label: str, w: np.ndarray) -> dict:
        r, v, s = port_stats(w)
        return {
            "label": label,
            "return_pct": round(r * 100, 2),
            "volatility_pct": round(v * 100, 2),
            "sharpe": round(s, 2),
            "weights": {t: round(float(wt) * 100.0, 2) for t, wt in zip(tickers, w)},
        }

    # Actionable Rebalance Trade Ticket (Current -> Max Sharpe)
    rebalance_trades = []
    for item, target_w in zip(enriched, max_sh_w):
        target_val = total_value * float(target_w)
        delta_val = target_val - item["market_value"]
        px = item["current_price"] or 1.0
        delta_shares = round(delta_val / px, 2)
        action = "BUY" if delta_val > total_value * 0.005 else "SELL" if delta_val < -total_value * 0.005 else "HOLD"
        rebalance_trades.append(
            {
                "ticker": item["ticker"],
                "sector": item["sector"],
                "current_weight_pct": item["weight_pct"],
                "target_weight_pct": round(float(target_w) * 100.0, 2),
                "action": action,
                "delta_amount": round(delta_val, 2),
                "delta_shares": delta_shares,
            }
        )

    return {
        "total_value": total_value,
        "current": pack("Current Portfolio", cur_w),
        "min_volatility": pack("Min Volatility", min_vol_w),
        "max_sharpe": pack("Max Sharpe Optimal", max_sh_w),
        "rebalance_trades": rebalance_trades,
        "cloud": cloud,
    }


def run_stress_test(
    price_df: pd.DataFrame,
    holdings: list[dict],
    preset: str | None = None,
    custom_shocks: dict[str, float] | None = None,
) -> dict:
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    _, _, total_value, enriched = compute_portfolio_weights(holdings, latest)

    if preset and preset in HISTORICAL_PRESETS:
        meta = HISTORICAL_PRESETS[preset]
        shocks = dict(meta["shocks"])  # type: ignore[arg-type]
        scenario_name = str(meta["name"])
    else:
        shocks = dict(custom_shocks or {})
        scenario_name = "Custom Sector Shock"

    impacts = []
    total_delta = 0.0
    for item in enriched:
        sector = item["sector"]
        shock = float(shocks.get(sector, shocks.get("General", 0.0)))
        delta = item["market_value"] * shock
        total_delta += delta
        impacts.append(
            {
                "ticker": item["ticker"],
                "sector": sector,
                "current_value": item["market_value"],
                "shock_pct": round(shock * 100.0, 2),
                "impact_amount": round(delta, 2),
                "projected_value": round(item["market_value"] + delta, 2),
            }
        )

    return {
        "scenario_name": scenario_name,
        "initial_value": total_value,
        "projected_value": round(total_value + total_delta, 2),
        "total_impact_amount": round(total_delta, 2),
        "total_impact_pct": round((total_delta / total_value * 100.0) if total_value > 0 else 0.0, 2),
        "holding_impacts": impacts,
    }
