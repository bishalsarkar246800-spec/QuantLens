from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import Base, get_db
from app.main import app


def _make_client() -> TestClient:
    settings.allow_live_yfinance = False  # deterministic offline tests
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


def test_health_and_security_headers():
    client = _make_client()
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["service"] == "quantlens-api"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("x-content-type-options") == "nosniff"


def test_demo_portfolio_quant_risk_monte_carlo_optimizer_and_stress():
    client = _make_client()
    seeded = client.post("/api/v1/portfolios/seed-demo")
    assert seeded.status_code == 201
    pid = seeded.json()["id"]
    assert len(seeded.json()["holdings"]) == 6

    # 1. Risk Summary mathematical invariants
    risk = client.get(f"/api/v1/portfolios/{pid}/risk-summary")
    assert risk.status_code == 200
    r = risk.json()
    assert r["total_value"] > 0
    assert r["metrics"]["cvar_95_daily_pct"] >= r["metrics"]["var_95_daily_pct"]
    assert r["metrics"]["max_drawdown_pct"] <= 0
    assert len(r["correlation"]["tickers"]) == 6

    # 2. 10,000-path Monte Carlo monotonicity (P5 < P50 < P95)
    mc = client.post(
        f"/api/v1/portfolios/{pid}/monte-carlo",
        json={"horizon_days": 252, "num_paths": 3000},
    )
    assert mc.status_code == 200
    m = mc.json()
    assert m["terminal_p5"] < m["terminal_p50"] < m["terminal_p95"]
    assert 0.0 <= m["prob_loss_pct"] <= 100.0

    # 3. Markowitz Efficient Frontier weight constraints (sum == 100%, all >= 0)
    opt = client.get(f"/api/v1/portfolios/{pid}/optimize")
    assert opt.status_code == 200
    o = opt.json()
    for bucket in ["current", "min_volatility", "max_sharpe"]:
        weights = list(o[bucket]["weights"].values())
        assert all(w >= 0 for w in weights)
        assert abs(sum(weights) - 100.0) <= 0.2
    assert o["min_volatility"]["volatility_pct"] <= o["current"]["volatility_pct"] + 0.1

    # 4. Historical Crash Stress Test
    st = client.post(f"/api/v1/portfolios/{pid}/stress-test", json={"preset": "covid_2020"})
    assert st.status_code == 200
    assert st.json()["total_impact_pct"] < -10.0


def test_csv_import_and_financial_filing_rag():
    client = _make_client()

    csv_data = "ticker,quantity,avg_buy_price,sector\nTCS.NS,10,3800,IT\nHDFCBANK.NS,20,1600,Banking\n"
    imp = client.post(
        "/api/v1/portfolios/import-csv",
        files={"file": ("zerodha_holdings.csv", csv_data.encode("utf-8"), "text/csv")},
    )
    assert imp.status_code == 201
    assert len(imp.json()["holdings"]) == 2

    filing = client.post(
        "/api/v1/filings/analyze",
        json={
            "ticker": "INFY.NS",
            "quarter": "Q3 FY26",
            "title": "Infosys Q3 Commentary",
            "content": (
                "Strong AI deal wins drove pipeline expansion.\n\n"
                "Management warned of margin compression and macro headwind causing client spend pause in Europe."
            ),
        },
    )
    assert filing.status_code == 201
    fid = filing.json()["id"]
    flag_names = [f["flag"] for f in filing.json()["risk_flags"]]
    assert "Margin Compression" in flag_names

    qa = client.post(f"/api/v1/filings/{fid}/ask", json={"question": "Why is there margin compression?"})
    assert qa.status_code == 200
    assert "margin compression" in qa.json()["answer"].lower()


def test_rebalance_trade_tickets_and_upload_guards():
    client = _make_client()
    seeded = client.post("/api/v1/portfolios/seed-demo")
    pid = seeded.json()["id"]

    opt = client.get(f"/api/v1/portfolios/{pid}/optimize")
    assert opt.status_code == 200
    trades = opt.json()["rebalance_trades"]
    assert len(trades) == 6
    assert all(t["action"] in {"BUY", "SELL", "HOLD"} for t in trades)
    # Net cash delta across rebalance should stay near zero (self-financing rebalance)
    assert abs(sum(t["delta_amount"] for t in trades)) < 15.0

    # Malformed CSV returns clean 400
    bad_csv = client.post(
        "/api/v1/portfolios/import-csv",
        files={"file": ("broken.csv", b"ticker,quantity,avg_buy_price\nTCS.NS,notanumber,3000\n", "text/csv")},
    )
    assert bad_csv.status_code == 400

    # Oversized upload (>10 MB) returns 413
    oversized = b"x" * (10 * 1024 * 1024 + 32)
    too_big = client.post(
        "/api/v1/filings/upload-pdf",
        files={"file": ("huge.txt", oversized, "text/plain")},
    )
    assert too_big.status_code == 413


def test_duplicate_ticker_aggregation_single_stock_edge_and_archive_roundtrip():
    client = _make_client()

    # 1. Duplicate buy lots in CSV should merge via weighted-average buy price
    dup_csv = (
        "ticker,quantity,avg_buy_price,sector\n"
        "TCS.NS,10,3600,IT\n"
        "TCS.NS,10,4000,IT\n"
    )
    imp = client.post(
        "/api/v1/portfolios/import-csv",
        files={"file": ("tradebook.csv", dup_csv.encode("utf-8"), "text/csv")},
    )
    assert imp.status_code == 201
    p = imp.json()
    assert len(p["holdings"]) == 1
    assert p["holdings"][0]["quantity"] == 20.0
    assert p["holdings"][0]["avg_buy_price"] == 3800.0

    # 2. Single-holding portfolio edge case must not crash any quant endpoint
    pid = p["id"]
    assert client.get(f"/api/v1/portfolios/{pid}/risk-summary").status_code == 200
    assert client.post(f"/api/v1/portfolios/{pid}/monte-carlo", json={"horizon_days": 63, "num_paths": 1000}).status_code == 200
    assert client.get(f"/api/v1/portfolios/{pid}/optimize").status_code == 200
    assert client.post(f"/api/v1/portfolios/{pid}/stress-test", json={"preset": "rate_shock"}).status_code == 200

    # 3. Add a 2nd holding, verify 2 holdings, then remove 1st holding
    added = client.post(
        f"/api/v1/portfolios/{pid}/holdings",
        json={"ticker": "INFY.NS", "quantity": 15, "avg_buy_price": 1700, "sector": "IT"},
    )
    assert added.status_code == 200
    assert len(added.json()["holdings"]) == 2
    first_hid = added.json()["holdings"][0]["id"]
    removed = client.delete(f"/api/v1/portfolios/{pid}/holdings/{first_hid}")
    assert removed.status_code == 200
    assert len(removed.json()["holdings"]) == 1

    # 4. Portable JSON archive export & restore
    exported = client.get(f"/api/v1/portfolios/{pid}/export")
    assert exported.status_code == 200
    assert exported.json()["schema"] == "quantlens-archive-v1"
    restored = client.post(
        "/api/v1/portfolios/import-json",
        files={"file": ("backup.quantlens.json", exported.content, "application/json")},
    )
    assert restored.status_code == 201
    assert len(restored.json()["holdings"]) == 1

    # 5. Filing delete works cleanly
    f = client.post(
        "/api/v1/filings/analyze",
        json={
            "ticker": "TCS.NS",
            "quarter": "Q3 FY26",
            "title": "Temp Filing",
            "content": "Strong revenue growth with resilient operating margins and solid cash flow.",
        },
    )
    assert f.status_code == 201
    fid = f.json()["id"]
    assert client.delete(f"/api/v1/filings/{fid}").status_code == 204


def test_all_six_advanced_institutional_engines():
    client = _make_client()
    seeded = client.post("/api/v1/portfolios/seed-demo")
    assert seeded.status_code == 201
    pid = seeded.json()["id"]

    # 1. Euler Risk Decomposition (sum of risk weights == 100%, Risk-Parity weights sum == 100%)
    rd = client.get(f"/api/v1/portfolios/{pid}/risk-decomposition")
    assert rd.status_code == 200
    rd_data = rd.json()
    assert abs(sum(a["risk_weight_pct"] for a in rd_data["assets"]) - 100.0) <= 0.3
    assert abs(sum(a["risk_parity_weight_pct"] for a in rd_data["assets"]) - 100.0) <= 0.3

    # 2. Underwater Drawdown Forensics
    dd = client.get(f"/api/v1/portfolios/{pid}/drawdowns")
    assert dd.status_code == 200
    dd_data = dd.json()
    assert dd_data["max_drawdown_pct"] <= 0.0
    assert dd_data["ulcer_index"] >= 0.0
    assert len(dd_data["series"]) >= 10

    # 3. Pre-Trade What-If Simulator (BUY candidate & SELL guard)
    wi = client.post(
        f"/api/v1/portfolios/{pid}/what-if",
        json={"ticker": "ITC.NS", "action": "BUY", "amount": 50000, "sector": "FMCG"},
    )
    assert wi.status_code == 200
    wi_data = wi.json()
    assert wi_data["after"]["total_value"] > wi_data["before"]["total_value"]
    assert len(wi_data["candidate_correlations"]) == 6

    bad_sell = client.post(
        f"/api/v1/portfolios/{pid}/what-if",
        json={"ticker": "NONEXISTENT.NS", "action": "SELL", "quantity": 5},
    )
    assert bad_sell.status_code == 400

    # 4. Indian Tax-Loss Harvesting Optimizer (STCG 20% / LTCG 12.5% > 1.25L)
    tx = client.post(
        f"/api/v1/portfolios/{pid}/tax-harvest",
        json={"realized_stcg": 40000, "realized_ltcg": 160000},
    )
    assert tx.status_code == 200
    tx_data = tx.json()
    assert tx_data["estimated_tax_after_harvest"] <= tx_data["estimated_tax_before_harvest"]
    assert len(tx_data["positions"]) == 6

    # 5. Stochastic SIP Goal-Probability Planner
    sip = client.post(
        f"/api/v1/portfolios/{pid}/sip-planner",
        json={"monthly_sip": 15000, "years": 5, "target_corpus": 1500000, "num_paths": 2000},
    )
    assert sip.status_code == 200
    sip_data = sip.json()
    assert sip_data["terminal_p10"] < sip_data["terminal_p50"] < sip_data["terminal_p90"]
    assert 0.0 <= sip_data["success_probability_pct"] <= 100.0
    assert sip_data["recommended_sip_for_85pct"] >= 0

    # 6. Quarter-over-Quarter Earnings Tone Drift & Red-Flag Diff
    filings = client.get("/api/v1/filings").json()
    assert len(filings) >= 2
    q2 = next(f for f in filings if f["quarter"] == "Q2 FY26")
    q3 = next(f for f in filings if f["quarter"] == "Q3 FY26")
    cmp = client.post(
        "/api/v1/filings/compare",
        json={"older_filing_id": q2["id"], "newer_filing_id": q3["id"]},
    )
    assert cmp.status_code == 200
    cmp_data = cmp.json()
    new_flag_names = [f["flag"] for f in cmp_data["new_red_flags"]]
    assert "Margin Compression" in new_flag_names
    assert cmp_data["sentiment_delta"] < 0
