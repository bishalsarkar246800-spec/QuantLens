"""Market data provider with live yfinance fetch and calibrated deterministic fallback."""

import hashlib
import math
import time

import numpy as np
import pandas as pd

from app.config import settings

# Calibrated sector return & volatility priors (annualized) when offline or rate-limited
_TICKER_PRIORS: dict[str, tuple[float, float, float]] = {
    "^NSEI": (0.125, 0.145, 24500.0),
    "RELIANCE.NS": (0.135, 0.225, 1295.0),
    "TCS.NS": (0.120, 0.195, 4120.0),
    "HDFCBANK.NS": (0.115, 0.185, 1740.0),
    "INFY.NS": (0.128, 0.235, 1890.0),
    "ICICIBANK.NS": (0.155, 0.215, 1310.0),
    "SUNPHARMA.NS": (0.148, 0.205, 1825.0),
    "TATAMOTORS.NS": (0.165, 0.310, 785.0),
    "ITC.NS": (0.110, 0.165, 475.0),
    "AAPL": (0.155, 0.240, 248.0),
    "NVDA": (0.280, 0.440, 140.0),
    "MSFT": (0.160, 0.225, 435.0),
}

_CACHE: dict[tuple[tuple[str, ...], int], tuple[float, pd.DataFrame, str]] = {}
_CACHE_TTL_SEC = 900  # 15 minutes


def _synthetic_prices(tickers: list[str], days: int = 260) -> pd.DataFrame:
    """Generates correlated market + idiosyncratic log-return price series deterministically."""
    dates = pd.bdate_range(end=pd.Timestamp.now("UTC").normalize(), periods=days)
    rng_mkt = np.random.default_rng(20261226)
    market_shock = rng_mkt.normal(0.0, 1.0, size=days)

    series: dict[str, np.ndarray] = {}
    for ticker in tickers:
        mu, sigma, last_px = _TICKER_PRIORS.get(ticker.upper(), (0.12, 0.24, 500.0))
        seed = int(hashlib.sha256(ticker.upper().encode("utf-8")).hexdigest()[:8], 16)
        rng = np.random.default_rng(seed)

        dt = 1.0 / 252.0
        beta_load = 0.95 if ticker.startswith("^") else 0.58
        idio = rng.normal(0.0, 1.0, size=days)
        z = beta_load * market_shock + math.sqrt(max(0.0, 1.0 - beta_load**2)) * idio
        daily_log_ret = (mu - 0.5 * sigma**2) * dt + sigma * math.sqrt(dt) * z
        daily_log_ret[0] = 0.0
        cum = np.exp(np.cumsum(daily_log_ret))
        prices = last_px * (cum / cum[-1])
        series[ticker] = np.round(prices, 2)

    return pd.DataFrame(series, index=dates)


def fetch_price_matrix(tickers: list[str], benchmark: str = "^NSEI", days: int = 260) -> tuple[pd.DataFrame, str]:
    """Returns aligned daily adjusted-close DataFrame + data source label."""
    ordered = list(dict.fromkeys([*tickers, benchmark]))
    cache_key = (tuple(ordered), days)
    cached = _CACHE.get(cache_key)
    if cached and (time.monotonic() - cached[0] < _CACHE_TTL_SEC):
        return cached[1].copy(), cached[2]

    if settings.allow_live_yfinance:
        try:
            import yfinance as yf

            raw = yf.download(
                ordered,
                period="1y",
                interval="1d",
                auto_adjust=True,
                progress=False,
                threads=False,
                timeout=8,
            )
            if not raw.empty:
                close = raw["Close"] if isinstance(raw.columns, pd.MultiIndex) else raw[["Close"]].rename(columns={"Close": ordered[0]})
                if isinstance(close, pd.Series):
                    close = close.to_frame(name=ordered[0])
                close = close.ffill().dropna()
                if len(close) >= 60 and all(t in close.columns for t in ordered):
                    df = close[ordered].tail(days)
                    _CACHE[cache_key] = (time.monotonic(), df, "live_yfinance")
                    return df.copy(), "live_yfinance"
        except Exception:
            pass

    df = _synthetic_prices(ordered, days=days)
    _CACHE[cache_key] = (time.monotonic(), df, "calibrated_offline_model")
    return df.copy(), "calibrated_offline_model"
