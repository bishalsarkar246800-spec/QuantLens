from datetime import datetime
from pydantic import BaseModel, Field


class HoldingInput(BaseModel):
    ticker: str = Field(min_length=1, max_length=32)
    quantity: float = Field(gt=0)
    avg_buy_price: float = Field(gt=0)
    sector: str = Field(default="General", max_length=64)


class HoldingResponse(HoldingInput):
    id: str
    model_config = {"from_attributes": True}


class PortfolioCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    benchmark_ticker: str = Field(default="^NSEI", max_length=32)
    currency: str = Field(default="INR", max_length=8)
    holdings: list[HoldingInput] = Field(min_length=1)


class PortfolioResponse(BaseModel):
    id: str
    name: str
    benchmark_ticker: str
    currency: str
    created_at: datetime
    holdings: list[HoldingResponse]

    model_config = {"from_attributes": True}


class MonteCarloRequest(BaseModel):
    horizon_days: int = Field(default=252, ge=21, le=756)
    num_paths: int = Field(default=10000, ge=500, le=20000)


class StressTestRequest(BaseModel):
    preset: str | None = Field(default=None, description="covid_2020 | tech_2022 | rate_shock | custom")
    sector_shocks: dict[str, float] = Field(default_factory=dict)


class FilingAnalyzeRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=32)
    quarter: str = Field(default="Q3 FY26", max_length=32)
    title: str = Field(min_length=2, max_length=255)
    content: str = Field(min_length=20)


class FilingAskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)


class WhatIfTradeRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=32)
    action: str = Field(default="BUY", description="BUY or SELL")
    amount: float | None = Field(default=None, gt=0)
    quantity: float | None = Field(default=None, gt=0)
    sector: str = Field(default="General", max_length=64)


class TaxHarvestRequest(BaseModel):
    holding_days_map: dict[str, int] = Field(default_factory=dict)
    realized_stcg: float = Field(default=0.0, ge=0)
    realized_ltcg: float = Field(default=0.0, ge=0)


class SipGoalRequest(BaseModel):
    monthly_sip: float = Field(default=15000.0, ge=0, le=10000000)
    years: int = Field(default=5, ge=1, le=30)
    target_corpus: float = Field(default=1500000.0, gt=0)
    num_paths: int = Field(default=5000, ge=1000, le=10000)


class FilingCompareRequest(BaseModel):
    older_filing_id: str = Field(min_length=1)
    newer_filing_id: str = Field(min_length=1)
