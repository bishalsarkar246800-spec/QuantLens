"""Portfolio, Quant Risk, Monte Carlo, Optimizer, Stress-Test, and Financial Filing API routes."""

import csv
import io
import json

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Filing, Holding, Portfolio
from app.rate_limit import client_ip, simulation_limiter, upload_limiter
from app.quant.advanced import (
    compute_drawdown_forensics,
    compute_indian_tax_harvest,
    compute_risk_decomposition,
    run_sip_goal_planner,
    simulate_what_if_trade,
)
from app.quant.engine import (
    HISTORICAL_PRESETS,
    compute_efficient_frontier,
    compute_risk_summary,
    run_monte_carlo,
    run_stress_test,
)
from app.quant.filings import analyze_filing_text, ask_filing, compare_filings
from app.quant.market import fetch_price_matrix
from app.schemas import (
    FilingAnalyzeRequest,
    FilingAskRequest,
    FilingCompareRequest,
    HoldingInput,
    MonteCarloRequest,
    PortfolioCreate,
    PortfolioResponse,
    SipGoalRequest,
    StressTestRequest,
    TaxHarvestRequest,
    WhatIfTradeRequest,
)

router = APIRouter(prefix="/api/v1", tags=["quantlens"])
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB cap for CSV and PDF uploads


def _require_portfolio(db: Session, portfolio_id: str) -> Portfolio:
    p = db.get(Portfolio, portfolio_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portfolio not found")
    return p


def _holdings_as_dicts(p: Portfolio) -> list[dict]:
    return [
        {
            "ticker": h.ticker,
            "quantity": h.quantity,
            "avg_buy_price": h.avg_buy_price,
            "sector": h.sector,
        }
        for h in p.holdings
    ]


def _aggregate_holdings(raw_rows: list[tuple[str, float, float, str]]) -> list[tuple[str, float, float, str]]:
    """Merges duplicate ticker buy lots using weighted-average buy price (real Zerodha/Groww tradebooks)."""
    merged: dict[str, dict[str, object]] = {}
    for ticker, qty, price, sector in raw_rows:
        t = ticker.strip().upper()
        sec = sector.strip() or "General"
        if t not in merged:
            merged[t] = {"qty": qty, "cost": qty * price, "sector": sec}
        else:
            prev_qty = float(merged[t]["qty"])  # type: ignore[arg-type]
            prev_cost = float(merged[t]["cost"])  # type: ignore[arg-type]
            merged[t]["qty"] = prev_qty + qty
            merged[t]["cost"] = prev_cost + qty * price
            if merged[t]["sector"] == "General" and sec != "General":
                merged[t]["sector"] = sec
    return [
        (t, round(float(d["qty"]), 6), round(float(d["cost"]) / float(d["qty"]), 4), str(d["sector"]))  # type: ignore[arg-type]
        for t, d in merged.items()
    ]


@router.get("/portfolios", response_model=list[PortfolioResponse])
def list_portfolios(db: Session = Depends(get_db)):
    return list(db.scalars(select(Portfolio).order_by(Portfolio.created_at.desc())).all())


@router.post("/portfolios", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
def create_portfolio(payload: PortfolioCreate, db: Session = Depends(get_db)):
    portfolio = Portfolio(
        name=payload.name.strip(),
        benchmark_ticker=payload.benchmark_ticker.strip().upper(),
        currency=payload.currency.strip().upper(),
    )
    db.add(portfolio)
    db.flush()
    aggregated = _aggregate_holdings(
        [(h.ticker, h.quantity, h.avg_buy_price, h.sector) for h in payload.holdings]
    )
    for ticker, qty, avg_px, sector in aggregated:
        db.add(
            Holding(
                portfolio_id=portfolio.id,
                ticker=ticker,
                quantity=qty,
                avg_buy_price=avg_px,
                sector=sector,
            )
        )
    db.commit()
    db.refresh(portfolio)
    return portfolio


@router.post("/portfolios/seed-demo", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
def seed_demo_portfolio(db: Session = Depends(get_db)):
    """Creates a realistic Indian NSE Bluechip Retail Portfolio + sample earnings filing."""
    portfolio = Portfolio(
        name="NSE Core Compounders (India)",
        benchmark_ticker="^NSEI",
        currency="INR",
    )
    db.add(portfolio)
    db.flush()
    demo_holdings = [
        ("RELIANCE.NS", 40, 1210.0, "Energy"),
        ("TCS.NS", 15, 3850.0, "IT"),
        ("HDFCBANK.NS", 45, 1610.0, "Banking"),
        ("INFY.NS", 32, 1680.0, "IT"),
        ("ICICIBANK.NS", 50, 1140.0, "Banking"),
        ("SUNPHARMA.NS", 25, 1590.0, "Pharma"),
    ]
    for ticker, qty, avg_px, sector in demo_holdings:
        db.add(
            Holding(
                portfolio_id=portfolio.id,
                ticker=ticker,
                quantity=qty,
                avg_buy_price=avg_px,
                sector=sector,
            )
        )

    # Seed sample earnings call transcripts (Q2 & Q3 FY26) for instant QoQ Diff & RAG
    if not db.scalars(select(Filing)).first():
        q2_transcript = (
            "Q2 FY26 Earnings Call — TCS & Indian IT Sector Update:\n\n"
            "Broad-based growth momentum returned across BFSI and Manufacturing with strong cloud migration demand and record pipeline expansion.\n\n"
            "Operating profitability expanded 60 bps on utilization efficiency and resilient pricing, with zero major client deferrals while attrition eased slightly."
        )
        q2_analysis = analyze_filing_text(q2_transcript)
        db.add(
            Filing(
                ticker="TCS.NS",
                quarter="Q2 FY26",
                title="TCS Q2 FY26 Earnings Call Transcript (Sample)",
                content=q2_transcript,
                sentiment_score=q2_analysis["sentiment_score"],
                tone_label=q2_analysis["tone_label"],
                risk_flags_json=json.dumps(q2_analysis["risk_flags"]),
                chunk_count=q2_analysis["chunk_count"],
            )
        )
        sample_transcript = (
            "Q3 FY26 Earnings Call — TCS & Indian IT Sector Update:\n\n"
            "Revenue growth remained resilient with record deal wins of $10.2B and strong AI cloud pipeline acceleration across North America and BFSI.\n\n"
            "However, management highlighted near-term margin pressure due to wage hikes and macro headwinds in European discretionary client spend, with several discretionary deal delays pushing revenue recognition by one quarter.\n\n"
            "Free cash flow conversion stayed robust at 104% of net profit, supporting an interim dividend payout while attrition eased to 12.1%."
        )
        analysis = analyze_filing_text(sample_transcript)
        db.add(
            Filing(
                ticker="TCS.NS",
                quarter="Q3 FY26",
                title="TCS Q3 FY26 Earnings Call Transcript (Sample)",
                content=sample_transcript,
                sentiment_score=analysis["sentiment_score"],
                tone_label=analysis["tone_label"],
                risk_flags_json=json.dumps(analysis["risk_flags"]),
                chunk_count=analysis["chunk_count"],
            )
        )

    db.commit()
    db.refresh(portfolio)
    return portfolio


@router.post("/portfolios/import-csv", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
async def import_csv_portfolio(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Imports Zerodha/Groww/Standard CSV with columns: ticker/symbol, quantity/qty, avg_buy_price/avg_cost, sector."""
    upload_limiter.check(client_ip(request))
    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File exceeds 10 MB limit.",
        )
    raw = raw_bytes.decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(raw))
    rows: list[tuple[str, float, float, str]] = []
    for row in reader:
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        ticker = norm.get("ticker") or norm.get("symbol") or norm.get("instrument")
        qty_str = norm.get("quantity") or norm.get("qty") or "0"
        px_str = norm.get("avg_buy_price") or norm.get("avg_cost") or norm.get("average_price") or "0"
        sector = norm.get("sector") or "General"
        if not ticker:
            continue
        try:
            qty, px = float(qty_str.replace(",", "")), float(px_str.replace(",", ""))
        except ValueError:
            continue
        if qty > 0 and px > 0:
            rows.append((ticker.upper(), qty, px, sector))

    if not rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV must include valid ticker/symbol, quantity, and avg_buy_price columns.",
        )

    portfolio = Portfolio(name=(file.filename or "Imported Portfolio").replace(".csv", ""), benchmark_ticker="^NSEI", currency="INR")
    db.add(portfolio)
    db.flush()
    for t, q, px, sec in _aggregate_holdings(rows):
        db.add(Holding(portfolio_id=portfolio.id, ticker=t, quantity=q, avg_buy_price=px, sector=sec))
    db.commit()
    db.refresh(portfolio)
    return portfolio


@router.post("/portfolios/{portfolio_id}/holdings", response_model=PortfolioResponse)
def add_or_merge_holding(portfolio_id: str, payload: HoldingInput, db: Session = Depends(get_db)):
    """Adds a new holding or merges into an existing ticker using weighted-average buy price."""
    p = _require_portfolio(db, portfolio_id)
    ticker = payload.ticker.strip().upper()
    existing = next((h for h in p.holdings if h.ticker == ticker), None)
    if existing:
        total_qty = existing.quantity + payload.quantity
        total_cost = existing.quantity * existing.avg_buy_price + payload.quantity * payload.avg_buy_price
        existing.quantity = round(total_qty, 6)
        existing.avg_buy_price = round(total_cost / total_qty, 4)
        if existing.sector == "General" and payload.sector.strip():
            existing.sector = payload.sector.strip()
    else:
        db.add(
            Holding(
                portfolio_id=p.id,
                ticker=ticker,
                quantity=payload.quantity,
                avg_buy_price=payload.avg_buy_price,
                sector=payload.sector.strip() or "General",
            )
        )
    db.commit()
    db.refresh(p)
    return p


@router.delete("/portfolios/{portfolio_id}/holdings/{holding_id}", response_model=PortfolioResponse)
def remove_holding(portfolio_id: str, holding_id: str, db: Session = Depends(get_db)):
    """Removes a single holding while preventing an empty 0-holding portfolio."""
    p = _require_portfolio(db, portfolio_id)
    target = next((h for h in p.holdings if h.id == holding_id), None)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Holding not found")
    if len(p.holdings) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A portfolio must keep at least 1 holding. Delete the portfolio instead.",
        )
    db.delete(target)
    db.commit()
    db.refresh(p)
    return p


@router.get("/portfolios/{portfolio_id}/export")
def export_portfolio_archive(portfolio_id: str, db: Session = Depends(get_db)):
    """Exports portable .quantlens.json backup archive."""
    p = _require_portfolio(db, portfolio_id)
    return {
        "schema": "quantlens-archive-v1",
        "name": p.name,
        "benchmark_ticker": p.benchmark_ticker,
        "currency": p.currency,
        "holdings": _holdings_as_dicts(p),
    }


@router.post("/portfolios/import-json", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
async def import_portfolio_archive(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Restores a portable .quantlens.json portfolio backup."""
    upload_limiter.check(client_ip(request))
    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="Archive exceeds 10 MB limit.")
    try:
        data = json.loads(raw_bytes.decode("utf-8"))
        holdings_raw = data.get("holdings", [])
        rows = [
            (str(h["ticker"]), float(h["quantity"]), float(h["avg_buy_price"]), str(h.get("sector", "General")))
            for h in holdings_raw
            if float(h.get("quantity", 0)) > 0 and float(h.get("avg_buy_price", 0)) > 0
        ]
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid QuantLens JSON archive.") from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Archive contains no valid holdings.")

    portfolio = Portfolio(
        name=str(data.get("name") or "Restored Portfolio")[:160],
        benchmark_ticker=str(data.get("benchmark_ticker") or "^NSEI").upper()[:32],
        currency=str(data.get("currency") or "INR").upper()[:8],
    )
    db.add(portfolio)
    db.flush()
    for t, q, px, sec in _aggregate_holdings(rows):
        db.add(Holding(portfolio_id=portfolio.id, ticker=t, quantity=q, avg_buy_price=px, sector=sec))
    db.commit()
    db.refresh(portfolio)
    return portfolio


@router.delete("/portfolios/{portfolio_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_portfolio(portfolio_id: str, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    db.delete(p)
    db.commit()


@router.get("/portfolios/{portfolio_id}/risk-summary")
def risk_summary(portfolio_id: str, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    tickers = [h["ticker"] for h in holdings]
    price_df, source = fetch_price_matrix(tickers, benchmark=p.benchmark_ticker)
    return compute_risk_summary(price_df, holdings, benchmark=p.benchmark_ticker, data_source=source)


@router.post("/portfolios/{portfolio_id}/monte-carlo")
def monte_carlo_endpoint(
    portfolio_id: str,
    payload: MonteCarloRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    simulation_limiter.check(client_ip(request))
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return run_monte_carlo(price_df, holdings, horizon_days=payload.horizon_days, num_paths=payload.num_paths)


@router.get("/portfolios/{portfolio_id}/optimize")
def optimize_portfolio(portfolio_id: str, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return compute_efficient_frontier(price_df, holdings)


@router.post("/portfolios/{portfolio_id}/stress-test")
def stress_test_endpoint(portfolio_id: str, payload: StressTestRequest, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return run_stress_test(price_df, holdings, preset=payload.preset, custom_shocks=payload.sector_shocks)


@router.get("/stress-presets")
def get_stress_presets():
    return HISTORICAL_PRESETS


@router.get("/portfolios/{portfolio_id}/risk-decomposition")
def risk_decomposition_endpoint(portfolio_id: str, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return compute_risk_decomposition(price_df, holdings)


@router.get("/portfolios/{portfolio_id}/drawdowns")
def drawdowns_endpoint(portfolio_id: str, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return compute_drawdown_forensics(price_df, holdings, benchmark=p.benchmark_ticker)


@router.post("/portfolios/{portfolio_id}/what-if")
def what_if_endpoint(portfolio_id: str, payload: WhatIfTradeRequest, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    if not payload.amount and not payload.quantity:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a positive trade amount or share quantity.",
        )
    all_tickers = [h["ticker"] for h in holdings] + [payload.ticker.strip().upper()]
    price_df, source = fetch_price_matrix(all_tickers, benchmark=p.benchmark_ticker)
    try:
        return simulate_what_if_trade(
            price_df=price_df,
            holdings=holdings,
            benchmark=p.benchmark_ticker,
            data_source=source,
            ticker=payload.ticker,
            action=payload.action,
            amount=payload.amount,
            quantity=payload.quantity,
            sector=payload.sector,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/portfolios/{portfolio_id}/tax-harvest")
def tax_harvest_endpoint(portfolio_id: str, payload: TaxHarvestRequest, db: Session = Depends(get_db)):
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return compute_indian_tax_harvest(
        price_df=price_df,
        holdings=holdings,
        holding_days_map=payload.holding_days_map,
        realized_stcg=payload.realized_stcg,
        realized_ltcg=payload.realized_ltcg,
    )


@router.post("/portfolios/{portfolio_id}/sip-planner")
def sip_planner_endpoint(
    portfolio_id: str,
    payload: SipGoalRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    simulation_limiter.check(client_ip(request))
    p = _require_portfolio(db, portfolio_id)
    holdings = _holdings_as_dicts(p)
    price_df, _ = fetch_price_matrix([h["ticker"] for h in holdings], benchmark=p.benchmark_ticker)
    return run_sip_goal_planner(
        price_df=price_df,
        holdings=holdings,
        monthly_sip=payload.monthly_sip,
        years=payload.years,
        target_corpus=payload.target_corpus,
        num_paths=payload.num_paths,
    )


@router.get("/filings")
def list_filings(db: Session = Depends(get_db)):
    rows = list(db.scalars(select(Filing).order_by(Filing.created_at.desc())).all())
    return [
        {
            "id": f.id,
            "ticker": f.ticker,
            "quarter": f.quarter,
            "title": f.title,
            "sentiment_score": f.sentiment_score,
            "tone_label": f.tone_label,
            "risk_flags": json.loads(f.risk_flags_json),
            "chunk_count": f.chunk_count,
            "created_at": f.created_at,
        }
        for f in rows
    ]


@router.post("/filings/analyze", status_code=status.HTTP_201_CREATED)
def analyze_filing_endpoint(payload: FilingAnalyzeRequest, db: Session = Depends(get_db)):
    analysis = analyze_filing_text(payload.content)
    filing = Filing(
        ticker=payload.ticker.strip().upper(),
        quarter=payload.quarter.strip(),
        title=payload.title.strip(),
        content=payload.content.strip(),
        sentiment_score=analysis["sentiment_score"],
        tone_label=analysis["tone_label"],
        risk_flags_json=json.dumps(analysis["risk_flags"]),
        chunk_count=analysis["chunk_count"],
    )
    db.add(filing)
    db.commit()
    db.refresh(filing)
    return {
        "id": filing.id,
        "ticker": filing.ticker,
        "quarter": filing.quarter,
        "title": filing.title,
        **analysis,
    }


@router.post("/filings/upload-pdf", status_code=status.HTTP_201_CREATED)
async def upload_filing_pdf(
    request: Request,
    ticker: str = "NSE",
    quarter: str = "Q3 FY26",
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    upload_limiter.check(client_ip(request))
    raw = await file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Uploaded filing exceeds 10 MB limit.",
        )
    if (file.filename or "").lower().endswith(".pdf"):
        reader = PdfReader(io.BytesIO(raw))
        text = "\n\n".join((page.extract_text() or "").strip() for page in reader.pages if page.extract_text())
    else:
        text = raw.decode("utf-8", errors="replace")

    if len(text.strip()) < 20:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded filing contains insufficient text.")

    analysis = analyze_filing_text(text)
    filing = Filing(
        ticker=ticker.strip().upper(),
        quarter=quarter.strip(),
        title=file.filename or "Uploaded Filing",
        content=text.strip(),
        sentiment_score=analysis["sentiment_score"],
        tone_label=analysis["tone_label"],
        risk_flags_json=json.dumps(analysis["risk_flags"]),
        chunk_count=analysis["chunk_count"],
    )
    db.add(filing)
    db.commit()
    db.refresh(filing)
    return {"id": filing.id, "ticker": filing.ticker, "quarter": filing.quarter, "title": filing.title, **analysis}


@router.post("/filings/{filing_id}/ask")
def ask_filing_endpoint(filing_id: str, payload: FilingAskRequest, db: Session = Depends(get_db)):
    filing = db.get(Filing, filing_id)
    if not filing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Filing not found")
    return ask_filing(filing.content, payload.question)


@router.delete("/filings/{filing_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_filing(filing_id: str, db: Session = Depends(get_db)):
    filing = db.get(Filing, filing_id)
    if not filing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Filing not found")
    db.delete(filing)
    db.commit()


@router.post("/filings/compare")
def compare_filings_endpoint(payload: FilingCompareRequest, db: Session = Depends(get_db)):
    older = db.get(Filing, payload.older_filing_id)
    newer = db.get(Filing, payload.newer_filing_id)
    if not older or not newer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or both filings were not found.")
    return compare_filings(
        older_meta={
            "id": older.id,
            "ticker": older.ticker,
            "quarter": older.quarter,
            "title": older.title,
            "sentiment_score": older.sentiment_score,
            "tone_label": older.tone_label,
        },
        older_flags=json.loads(older.risk_flags_json),
        newer_meta={
            "id": newer.id,
            "ticker": newer.ticker,
            "quarter": newer.quarter,
            "title": newer.title,
            "sentiment_score": newer.sentiment_score,
            "tone_label": newer.tone_label,
        },
        newer_flags=json.loads(newer.risk_flags_json),
    )
