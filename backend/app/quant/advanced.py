"""Advanced Institutional Analytics: Euler Risk Parity, Underwater Drawdowns, What-If Trade, Indian Tax-Loss Harvesting, and Stochastic SIP Goal Engine."""

import math

import numpy as np
import pandas as pd
from scipy.optimize import minimize

from app.config import settings
from app.quant.engine import TRADING_DAYS, compute_portfolio_weights, compute_risk_summary


def compute_risk_decomposition(price_df: pd.DataFrame, holdings: list[dict]) -> dict:
    """Euler Risk Decomposition (MCTR & Component Risk %) + Long-Only Risk-Parity solver."""
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    tickers, weights, total_value, enriched = compute_portfolio_weights(holdings, latest)
    returns_df = price_df[tickers].pct_change().dropna()
    cov = returns_df.cov().to_numpy(dtype=float) * TRADING_DAYS
    n = len(tickers)

    port_var = max(1e-12, float(weights @ cov @ weights))
    port_vol = math.sqrt(port_var)

    # Marginal Contribution to Risk: (Sigma * w)_i / sigma_p
    sigma_w = cov @ weights
    mctr = sigma_w / port_vol
    comp_risk = weights * mctr  # sums exactly to port_vol (Euler's theorem)
    risk_pct = (comp_risk / port_vol) * 100.0

    # Risk-Parity optimization: equalize component risk percentages to 1/N
    def rp_objective(w: np.ndarray) -> float:
        pv = max(1e-12, float(w @ cov @ w))
        sw = cov @ w
        rc = (w * sw) / pv
        target = 1.0 / n
        return float(np.sum((rc - target) ** 2))

    if n > 1:
        bounds = tuple((0.02, 1.0) for _ in range(n))
        cons = [{"type": "eq", "fun": lambda w: np.sum(w) - 1.0}]
        res = minimize(rp_objective, np.full(n, 1.0 / n), method="SLSQP", bounds=bounds, constraints=cons)
        rp_weights = res.x if res.success else np.full(n, 1.0 / n)
    else:
        rp_weights = np.array([1.0])

    rp_vol = math.sqrt(max(1e-12, float(rp_weights @ cov @ rp_weights)))

    assets = []
    risk_hogs = []
    for item, w_pct, r_pct, m_val, rp_w in zip(
        enriched,
        weights * 100.0,
        risk_pct,
        mctr * 100.0,
        rp_weights * 100.0,
    ):
        ratio = float(r_pct / w_pct) if w_pct > 1e-6 else 1.0
        is_hog = ratio >= 1.25 and float(r_pct) >= 18.0
        row = {
            "ticker": item["ticker"],
            "sector": item["sector"],
            "capital_weight_pct": round(float(w_pct), 2),
            "risk_weight_pct": round(float(r_pct), 2),
            "mctr_pct": round(float(m_val), 2),
            "risk_to_capital_ratio": round(ratio, 2),
            "risk_parity_weight_pct": round(float(rp_w), 2),
            "is_risk_hog": is_hog,
        }
        assets.append(row)
        if is_hog:
            risk_hogs.append(item["ticker"])

    assets.sort(key=lambda x: -x["risk_weight_pct"])
    return {
        "total_value": total_value,
        "portfolio_volatility_pct": round(port_vol * 100.0, 2),
        "risk_parity_volatility_pct": round(rp_vol * 100.0, 2),
        "volatility_reduction_pct": round((port_vol - rp_vol) * 100.0, 2),
        "risk_hogs": risk_hogs,
        "assets": assets,
    }


def compute_drawdown_forensics(
    price_df: pd.DataFrame,
    holdings: list[dict],
    benchmark: str,
) -> dict:
    """Underwater Drawdown curve, Ulcer Index, Pain Index, and Top 3 Worst Drawdown Episodes."""
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    tickers, weights, _, _ = compute_portfolio_weights(holdings, latest)
    returns_df = price_df.pct_change().dropna()
    asset_rets = returns_df[tickers].to_numpy(dtype=float)
    port_rets = asset_rets @ weights
    bench_rets = (
        returns_df[benchmark].to_numpy(dtype=float)
        if benchmark in returns_df.columns
        else port_rets
    )

    port_cum = np.cumprod(1.0 + port_rets)
    bench_cum = np.cumprod(1.0 + bench_rets)

    port_peak = np.maximum.accumulate(port_cum)
    bench_peak = np.maximum.accumulate(bench_cum)

    port_dd = (port_cum - port_peak) / port_peak * 100.0
    bench_dd = (bench_cum - bench_peak) / bench_peak * 100.0

    ulcer_index = float(math.sqrt(float(np.mean(port_dd**2))))
    pain_index = float(np.mean(np.abs(port_dd)))
    current_dd = float(port_dd[-1]) if len(port_dd) else 0.0
    max_dd = float(np.min(port_dd)) if len(port_dd) else 0.0

    # Extract distinct underwater episodes
    episodes = []
    dates = [str(d.date()) for d in returns_df.index]
    in_dd = False
    peak_idx = 0
    trough_idx = 0
    trough_val = 0.0
    longest_streak = 0
    current_streak = 0

    for i, dd in enumerate(port_dd):
        if dd < -0.05:
            current_streak += 1
            longest_streak = max(longest_streak, current_streak)
            if not in_dd:
                in_dd = True
                peak_idx = max(0, i - 1)
                trough_idx = i
                trough_val = float(dd)
            elif dd < trough_val:
                trough_val = float(dd)
                trough_idx = i
        else:
            if in_dd:
                episodes.append(
                    {
                        "peak_date": dates[peak_idx],
                        "trough_date": dates[trough_idx],
                        "recovery_date": dates[i],
                        "depth_pct": round(trough_val, 2),
                        "duration_days": i - peak_idx,
                        "recovered": True,
                    }
                )
                in_dd = False
            current_streak = 0

    if in_dd:
        episodes.append(
            {
                "peak_date": dates[peak_idx],
                "trough_date": dates[trough_idx],
                "recovery_date": "Ongoing",
                "depth_pct": round(trough_val, 2),
                "duration_days": len(port_dd) - 1 - peak_idx,
                "recovered": False,
            }
        )

    episodes.sort(key=lambda e: e["depth_pct"])
    step = max(1, len(port_dd) // 60)
    series = [
        {
            "date": dates[i],
            "portfolio_dd_pct": round(float(port_dd[i]), 2),
            "benchmark_dd_pct": round(float(bench_dd[i]), 2),
        }
        for i in range(0, len(port_dd), step)
    ]
    if len(dates) and series[-1]["date"] != dates[-1]:
        series.append(
            {
                "date": dates[-1],
                "portfolio_dd_pct": round(float(port_dd[-1]), 2),
                "benchmark_dd_pct": round(float(bench_dd[-1]), 2),
            }
        )

    return {
        "max_drawdown_pct": round(max_dd, 2),
        "current_drawdown_pct": round(current_dd, 2),
        "ulcer_index": round(ulcer_index, 2),
        "pain_index_pct": round(pain_index, 2),
        "longest_underwater_days": int(longest_streak),
        "episodes": episodes[:4],
        "series": series,
    }


def simulate_what_if_trade(
    price_df: pd.DataFrame,
    holdings: list[dict],
    benchmark: str,
    data_source: str,
    ticker: str,
    action: str,
    amount: float | None,
    quantity: float | None,
    sector: str,
) -> dict:
    """Compares full BEFORE vs AFTER portfolio risk profile without mutating saved DB holdings."""
    t_norm = ticker.strip().upper()
    act = action.strip().upper()
    before_summary = compute_risk_summary(price_df, holdings, benchmark=benchmark, data_source=data_source)

    spot_px = float(price_df[t_norm].iloc[-1]) if t_norm in price_df.columns else 1000.0
    trade_qty = float(quantity) if (quantity and quantity > 0) else (float(amount) / spot_px if amount and amount > 0 else 0.0)
    trade_value = trade_qty * spot_px

    # Build simulated holdings copy
    sim_holdings = [dict(h) for h in holdings]
    existing = next((h for h in sim_holdings if h["ticker"].upper() == t_norm), None)

    if act == "BUY":
        if existing:
            new_qty = float(existing["quantity"]) + trade_qty
            new_cost = float(existing["quantity"]) * float(existing["avg_buy_price"]) + trade_qty * spot_px
            existing["quantity"] = round(new_qty, 4)
            existing["avg_buy_price"] = round(new_cost / new_qty, 2)
        else:
            sim_holdings.append(
                {
                    "ticker": t_norm,
                    "quantity": round(trade_qty, 4),
                    "avg_buy_price": round(spot_px, 2),
                    "sector": sector.strip() or "General",
                }
            )
    elif act == "SELL":
        if not existing:
            raise ValueError(f"Cannot SELL {t_norm}: not currently held in portfolio.")
        remaining = float(existing["quantity"]) - trade_qty
        if remaining <= 1e-6:
            if len(sim_holdings) <= 1:
                raise ValueError("Cannot sell entire remaining portfolio (at least 1 holding required).")
            sim_holdings = [h for h in sim_holdings if h["ticker"].upper() != t_norm]
        else:
            existing["quantity"] = round(remaining, 4)
    else:
        raise ValueError("Action must be BUY or SELL.")

    after_summary = compute_risk_summary(price_df, sim_holdings, benchmark=benchmark, data_source=data_source)

    # Compute candidate correlation vs existing holdings
    rets = price_df.pct_change().dropna()
    candidate_corrs = []
    if t_norm in rets.columns:
        for h in holdings:
            other = h["ticker"].upper()
            if other != t_norm and other in rets.columns:
                c = float(rets[t_norm].corr(rets[other]))
                if not math.isnan(c):
                    candidate_corrs.append({"ticker": other, "correlation": round(c, 2)})
        candidate_corrs.sort(key=lambda x: -x["correlation"])

    bm = before_summary["metrics"]
    am = after_summary["metrics"]
    sharpe_delta = round(am["sharpe_ratio"] - bm["sharpe_ratio"], 2)
    vol_delta = round(am["annualized_volatility_pct"] - bm["annualized_volatility_pct"], 2)
    var_delta = round(am["var_95_daily_amount"] - bm["var_95_daily_amount"], 2)
    beta_delta = round(am["beta"] - bm["beta"], 2)
    before_top_sec = max(before_summary["sector_allocation"].values()) if before_summary["sector_allocation"] else 0.0
    after_top_sec = max(after_summary["sector_allocation"].values()) if after_summary["sector_allocation"] else 0.0

    if sharpe_delta >= 0.03 and vol_delta <= 0.4:
        verdict = "Risk-Adjusted Upgrade"
        verdict_tone = "good"
    elif vol_delta > 1.0 or after_top_sec > 42.0 or sharpe_delta <= -0.08:
        verdict = "Caution: Increases Risk / Concentration"
        verdict_tone = "bad"
    else:
        verdict = "Neutral Portfolio Impact"
        verdict_tone = "neutral"

    return {
        "trade": {
            "ticker": t_norm,
            "action": act,
            "spot_price": round(spot_px, 2),
            "quantity": round(trade_qty, 3),
            "trade_value": round(trade_value, 2),
            "sector": sector.strip() or (existing["sector"] if existing else "General"),
        },
        "verdict": verdict,
        "verdict_tone": verdict_tone,
        "before": {
            "total_value": before_summary["total_value"],
            "sharpe_ratio": bm["sharpe_ratio"],
            "volatility_pct": bm["annualized_volatility_pct"],
            "return_pct": bm["annualized_return_pct"],
            "beta": bm["beta"],
            "var_95_amount": bm["var_95_daily_amount"],
            "max_sector_pct": round(before_top_sec, 2),
        },
        "after": {
            "total_value": after_summary["total_value"],
            "sharpe_ratio": am["sharpe_ratio"],
            "volatility_pct": am["annualized_volatility_pct"],
            "return_pct": am["annualized_return_pct"],
            "beta": am["beta"],
            "var_95_amount": am["var_95_daily_amount"],
            "max_sector_pct": round(after_top_sec, 2),
        },
        "deltas": {
            "sharpe_delta": sharpe_delta,
            "volatility_delta_pct": vol_delta,
            "var_95_delta_amount": var_delta,
            "beta_delta": beta_delta,
            "max_sector_delta_pct": round(after_top_sec - before_top_sec, 2),
        },
        "candidate_correlations": candidate_corrs,
    }


def compute_indian_tax_harvest(
    price_df: pd.DataFrame,
    holdings: list[dict],
    holding_days_map: dict[str, int] | None = None,
    realized_stcg: float = 0.0,
    realized_ltcg: float = 0.0,
) -> dict:
    """Indian FY25-26 Equity Capital Gains Optimizer: STCG 20% (<365d), LTCG 12.5% (>₹1.25L exemption)."""
    STCG_RATE = 0.20
    LTCG_RATE = 0.125
    LTCG_EXEMPTION = 125000.0

    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    _, _, total_value, enriched = compute_portfolio_weights(holdings, latest)
    days_override = {k.upper(): int(v) for k, v in (holding_days_map or {}).items()}

    # Realistic default holding ages if user hasn't customized yet
    default_ages = [420, 210, 348, 175, 490, 390]

    rows = []
    unrealized_stcg_gain = 0.0
    unrealized_ltcg_gain = 0.0
    harvestable_stcl = 0.0
    harvestable_ltcl = 0.0
    near_ltcg_alerts = []

    for idx, item in enumerate(enriched):
        t = item["ticker"].upper()
        days_held = max(1, days_override.get(t, default_ages[idx % len(default_ages)]))
        is_ltcg = days_held >= 365
        pnl = float(item["pnl"])
        days_to_ltcg = max(0, 365 - days_held)

        if pnl >= 0:
            if is_ltcg:
                unrealized_ltcg_gain += pnl
                est_tax = pnl * LTCG_RATE
            else:
                unrealized_stcg_gain += pnl
                est_tax = pnl * STCG_RATE
            action_tag = "HOLD_FOR_LTCG" if (not is_ltcg and days_to_ltcg <= 45 and pnl > 5000) else "LTCG_EXEMPT_ZONE" if is_ltcg else "STCG_GAIN"
            if not is_ltcg and days_to_ltcg <= 45 and pnl > 2000:
                savings_if_wait = round(pnl * (STCG_RATE - LTCG_RATE), 2)
                near_ltcg_alerts.append(
                    {
                        "ticker": item["ticker"],
                        "days_remaining": days_to_ltcg,
                        "unrealized_gain": round(pnl, 2),
                        "tax_saved_by_waiting": savings_if_wait,
                    }
                )
        else:
            loss_abs = abs(pnl)
            if is_ltcg:
                harvestable_ltcl += loss_abs
                est_tax = 0.0
            else:
                harvestable_stcl += loss_abs
                est_tax = 0.0
            action_tag = "HARVEST_LOSS"

        rows.append(
            {
                "ticker": item["ticker"],
                "sector": item["sector"],
                "market_value": item["market_value"],
                "unrealized_pnl": round(pnl, 2),
                "days_held": days_held,
                "tax_bucket": "LTCG (12.5%)" if is_ltcg else "STCG (20%)",
                "days_to_ltcg": days_to_ltcg,
                "estimated_exit_tax": round(est_tax, 2),
                "recommendation": action_tag,
            }
        )

    # Offset calculation under Indian Income Tax rules:
    # STCL can offset BOTH STCG and LTCG; LTCL offsets LTCG.
    total_stcg_pool = realized_stcg + unrealized_stcg_gain
    total_ltcg_pool = realized_ltcg + unrealized_ltcg_gain
    taxable_ltcg_before = max(0.0, total_ltcg_pool - LTCG_EXEMPTION)
    tax_before = total_stcg_pool * STCG_RATE + taxable_ltcg_before * LTCG_RATE

    stcl_used_on_stcg = min(harvestable_stcl, total_stcg_pool)
    rem_stcl = harvestable_stcl - stcl_used_on_stcg
    stcg_after = max(0.0, total_stcg_pool - stcl_used_on_stcg)
    ltcg_after = max(0.0, total_ltcg_pool - harvestable_ltcl - rem_stcl)
    taxable_ltcg_after = max(0.0, ltcg_after - LTCG_EXEMPTION)
    tax_after = stcg_after * STCG_RATE + taxable_ltcg_after * LTCG_RATE

    tax_savings = max(0.0, tax_before - tax_after)
    exemption_used = min(LTCG_EXEMPTION, total_ltcg_pool)

    return {
        "regime": "India Budget FY25-26 Equity Capital Gains (STCG 20% | LTCG 12.5% > ₹1.25L)",
        "total_value": total_value,
        "harvestable_loss_total": round(harvestable_stcl + harvestable_ltcl, 2),
        "harvestable_stcl": round(harvestable_stcl, 2),
        "harvestable_ltcl": round(harvestable_ltcl, 2),
        "ltcg_exemption_limit": LTCG_EXEMPTION,
        "ltcg_exemption_used": round(exemption_used, 2),
        "ltcg_exemption_remaining": round(max(0.0, LTCG_EXEMPTION - exemption_used), 2),
        "estimated_tax_before_harvest": round(tax_before, 2),
        "estimated_tax_after_harvest": round(tax_after, 2),
        "potential_tax_savings": round(tax_savings, 2),
        "near_ltcg_alerts": near_ltcg_alerts,
        "positions": rows,
    }


def run_sip_goal_planner(
    price_df: pd.DataFrame,
    holdings: list[dict],
    monthly_sip: float = 15000.0,
    years: int = 5,
    target_corpus: float = 1500000.0,
    num_paths: int = 5000,
) -> dict:
    """Stochastic Monte Carlo SIP Goal-Probability Engine using portfolio's real volatility."""
    latest = {col: float(price_df[col].iloc[-1]) for col in price_df.columns}
    tickers, weights, initial_value, _ = compute_portfolio_weights(holdings, latest)
    returns_df = price_df[tickers].pct_change().dropna()
    port_rets = returns_df.to_numpy(dtype=float) @ weights

    ann_mu = float(np.mean(port_rets) * TRADING_DAYS)
    # Clamp extreme historical 1Y drift gently for realistic multi-year planning while preserving risk
    planning_mu = max(0.04, min(0.22, ann_mu if ann_mu > 0.04 else 0.11))
    ann_sigma = max(0.08, float(np.std(port_rets, ddof=1) * math.sqrt(TRADING_DAYS)))

    months = years * 12
    dt = 1.0 / 12.0
    drift = (planning_mu - 0.5 * ann_sigma**2) * dt
    vol_step = ann_sigma * math.sqrt(dt)

    rng = np.random.default_rng(108)
    z = rng.normal(0.0, 1.0, size=(num_paths, months))
    monthly_factors = np.exp(drift + vol_step * z)

    def simulate_with_sip(sip_amt: float) -> np.ndarray:
        wealth = np.full(num_paths, initial_value, dtype=float)
        history = np.zeros((num_paths, months), dtype=float)
        for m in range(months):
            wealth = (wealth + sip_amt) * monthly_factors[:, m]
            history[:, m] = wealth
        return history

    hist = simulate_with_sip(monthly_sip)
    terminal = hist[:, -1]
    success_prob = float(np.mean(terminal >= target_corpus) * 100.0)

    # Binary search recommended monthly SIP to reach >= 85% probability of hitting target_corpus
    low_sip, high_sip = 0.0, max(monthly_sip * 4.0, target_corpus / max(1, months))
    for _ in range(18):
        mid = (low_sip + high_sip) / 2.0
        w_end = simulate_with_sip(mid)[:, -1]
        if float(np.mean(w_end >= target_corpus)) >= 0.85:
            high_sip = mid
        else:
            low_sip = mid
    recommended_sip_85 = round(high_sip / 500.0) * 500.0

    # Sample trajectory points (yearly or semi-annual)
    sample_months = sorted(set(np.linspace(0, months - 1, min(24, months), dtype=int).tolist()))
    trajectory = [
        {
            "month": int(m + 1),
            "year": round((m + 1) / 12.0, 1),
            "invested": round(initial_value + monthly_sip * (m + 1), 2),
            "p10": round(float(np.percentile(hist[:, m], 10)), 2),
            "p50": round(float(np.percentile(hist[:, m], 50)), 2),
            "p90": round(float(np.percentile(hist[:, m], 90)), 2),
        }
        for m in sample_months
    ]

    total_invested = round(initial_value + monthly_sip * months, 2)
    return {
        "initial_value": initial_value,
        "monthly_sip": round(monthly_sip, 2),
        "years": years,
        "target_corpus": round(target_corpus, 2),
        "total_invested": total_invested,
        "assumed_annual_return_pct": round(planning_mu * 100.0, 2),
        "portfolio_volatility_pct": round(ann_sigma * 100.0, 2),
        "success_probability_pct": round(success_prob, 1),
        "terminal_p10": round(float(np.percentile(terminal, 10)), 2),
        "terminal_p50": round(float(np.percentile(terminal, 50)), 2),
        "terminal_p90": round(float(np.percentile(terminal, 90)), 2),
        "recommended_sip_for_85pct": round(recommended_sip_85, 2),
        "trajectory": trajectory,
    }
