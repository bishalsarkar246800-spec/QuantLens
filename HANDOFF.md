# QuantLens — Developer Handoff Notes

## Architecture & Ports
- **Backend (`backend/`, Port `8002`):** FastAPI + SQLAlchemy SQLite (`quantlens.db`) + NumPy/SciPy/pandas/yfinance + pypdf.
- **Frontend (`frontend/`, Port `3002`):** Next.js 15 App Router (Paper Broadsheet Editorial UI, pure responsive SVG charts, same-origin `/api/*` rewrite to `127.0.0.1:8002`).

## Key Security & Quality Invariants
- Sliding-window rate limiting (`app/rate_limit.py`) on CSV import, PDF upload, and Monte Carlo runs.
- Strict 10 MB upload cap (`413 Content Too Large`) on CSV and PDF uploads.
- Strict security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).
- Long-only SLSQP portfolio optimizer enforces `sum(weights) == 1.0` and `0 <= w_i <= 1`.
- Educational disclaimer displayed both in API responses and UI broadsheet colophon.

## Verification Commands
```bash
cd backend && PYTHONPATH=. .venv/bin/python -m pytest -v
cd frontend && npm test && npm run build
```
