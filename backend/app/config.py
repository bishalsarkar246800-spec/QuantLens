from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "QuantLens Portfolio Risk & Earnings API"
    database_url: str = "sqlite:///./quantlens.db"
    risk_free_rate: float = 0.068  # India 10Y G-Sec / T-Bill proxy (~6.8%)
    allow_live_yfinance: bool = True
    cors_origins: list[str] = [
        "http://localhost:3002",
        "http://127.0.0.1:3002",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
