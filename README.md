<div align="center">
  <img src="./frontend/public/icon.svg" alt="QuantLens Logo" width="112" height="112" />
  <h1>QuantLens</h1>
  <p><strong>Institutional-Grade Retail Portfolio Risk, 10,000-Path Monte Carlo &amp; Earnings Red-Flag Desk</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Version-1.0.0-171614?style=flat-square" alt="Version 1.0.0" />
    <img src="https://img.shields.io/badge/Next.js-15-171614?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/FastAPI-Python%203.12-1b5e3a?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Quant-NumPy%20%7C%20SciPy-26486b?style=flat-square&logo=scipy&logoColor=white" alt="NumPy SciPy" />
    <img src="https://img.shields.io/badge/License-MIT-a6631b?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Why QuantLens?

Retail broker dashboards (Zerodha Kite, Groww, Robinhood) show daily green/red P&L — they hide tail risk, concentration clusters, and management red flags buried in quarterly filings. **QuantLens** brings an institutional Paper Broadsheet risk desk directly to your Mac and phone, running **100% locally** with zero paid APIs.

| Capability | Standard Broker Apps | QuantLens |
| :--- | :---: | :---: |
| **1-Day 95% / 99% VaR & CVaR (Expected Shortfall in ₹)** | No | **Yes** |
| **Euler Risk Decomposition ("Hidden Risk Hog" Detector + Risk Parity)** | No | **Yes** |
| **Underwater Drawdown Forensics (Ulcer Index, Pain Index & Recovery Days)** | No | **Yes** |
| **Pre-Trade "What-If" Impact Simulator (Before vs After VaR/Sharpe/Corr)** | No | **Yes** |
| **Indian Tax-Loss Harvesting & STCG/LTCG Exit Optimizer (FY25–26 Rules)** | No | **Yes** |
| **10,000-Path Monte Carlo Wealth Cone & Stochastic SIP Goal Planner** | No | **Yes** |
| **Markowitz SLSQP Efficient Frontier + Exact Share Trade Ticket** | No | **Yes** |
| **Synchronized Correlation Constellation Network Graph & Matrix** | No | **Yes** |
| **1-Click Historical Crash Replay (`COVID 2020`, `Tech 2022`, `RBI Shock`)** | No | **Yes** |
| **Earnings Red-Flag Detector, Grounded `[Section N]` Q&A & QoQ Tone Diff** | No | **Yes** |
| **Live `yfinance` Feed + Calibrated Offline Deterministic Fallback** | Online Only | **Hybrid Local-First** |

---

## Architecture

```mermaid
flowchart LR
    UI["Paper Broadsheet UI (Next.js 15 · :3002)"] -->|"Same-Origin /api/* Proxy"| API["FastAPI Risk Desk (:8002)"]
    API --> DB[("SQLite Ledger (Portfolios, Holdings, Filings)")]
    API --> MKT["Market Feed (yfinance 15m Cache + Offline Model)"]
    API --> Q["Quant Engine (NumPy GBM · SciPy SLSQP · VaR/CVaR)"]
    API --> RAG["Earnings Co-Pilot (pypdf · 5 Red-Flag Detectors · Grounded Q&A)"]
```

---

## Core Modules

1. **Risk Desk (`RiskSummary`)** — Sharpe, Sortino, Beta vs `^NSEI`, Max Drawdown, Calmar Ratio, 1-Day 95%/99% Value-at-Risk, Conditional VaR (Tail Average in `₹`), Indexed Equity Curve vs Benchmark, Sector Concentration Guard (>35% highlight), and Pairwise Correlation Matrix.
2. **Monte Carlo Wealth Cone** — Vectorized Geometric Brownian Motion (`2,000–10,000` trajectories across `6M / 1Y / 2Y / 3Y`) rendering interactive `P5 / P25 / P50 / P75 / P95` percentile bands, Probability of Net Loss, and Probability of `+20%` Gain.
3. **Markowitz Optimizer & Rebalance Blotter** — Long-only SciPy `SLSQP` solver comparing **Current**, **Min Volatility**, and **Max Sharpe Optimal** portfolios, paired with a self-financing **BUY / SELL / HOLD Share Order Ticket**.
4. **Crash Stress-Test Lab** — Replay `2020 COVID Market Crash`, `2022 Global Tech & IT Rate Drawdown`, or `RBI +150 bps Hawkish Rate Shock`, or drag live **Custom Sector Shock Sliders** to see exact per-stock `₹` drawdowns.
5. **Earnings & Filing Red-Flag Co-Pilot** — Upload quarterly PDFs or paste earnings call transcripts for instant management tone scoring, 5 automated red-flag detectors (*Margin Compression*, *Guidance Cut*, *Deal Delay*, *Regulatory Risk*, *Attrition*), and citation-grounded Q&A.
6. **Hardening & Portability** — Sliding-window rate limiting (`429`), 10 MB upload cap (`413`), strict HTTP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`), Zerodha/Groww CSV import with automatic **duplicate buy-lot weighted-average merging**, downloadable sample CSV template, inline **Add / Merge / Remove Stock**, portable `.quantlens.json` backup & restore, filing archive cleanup, and built-in GitHub Release Auto-Updater.

---

## Quick Start

### Option A — 1-Click macOS Launcher
Double-click [`scripts/Launch-QuantLens-Mac.command`](./scripts/Launch-QuantLens-Mac.command) in Finder (or run it in Terminal). It starts both FastAPI (`:8002`) and Next.js (`:3002`) and opens QuantLens in your browser.

### Option B — Manual Local Development

```bash
# 1. Backend (FastAPI + NumPy/SciPy)
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8002

# 2. Frontend (Next.js 15 Paper Broadsheet UI)
cd frontend
npm install
npm run build && npm run start
```

Open **`http://127.0.0.1:3002`** and click **"Load NSE Core Compounders Demo"**.

### Option C — Docker Compose

```bash
docker compose up --build
```

---

## Verification & Automated Tests

```bash
# Backend mathematical invariants, SLSQP constraints, CSV & 10 MB guards
cd backend && PYTHONPATH=. .venv/bin/python -m pytest -v

# Frontend Indian currency formatting, risk grading & semver tests + production build
cd frontend && npm test && npm run build
```

---

## Disclaimer & License

> **Educational Use Only:** QuantLens provides quantitative risk analytics and text-retrieval tooling strictly for educational and research purposes. Nothing in this application constitutes SEBI-registered investment, tax, or financial advice.

Licensed under the [MIT License](./LICENSE).
