#!/bin/zsh
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "=========================================="
echo "  QuantLens — Institutional Risk Desk"
echo "=========================================="

# Start FastAPI Backend on :8002
cd "$ROOT_DIR/backend"
if [ ! -d ".venv" ]; then
  echo "[1/3] Creating Python 3.12 virtualenv..."
  python3.12 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt
fi

echo "[2/3] Starting QuantLens API on http://127.0.0.1:8002 ..."
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8002 &
BACK_PID=$!

# Start Next.js Frontend on :3002
cd "$ROOT_DIR/frontend"
if [ ! -d "node_modules" ]; then
  echo "[2.5/3] Installing frontend packages..."
  npm install
fi
if [ ! -d ".next" ]; then
  npm run build
fi

echo "[3/3] Starting Paper Broadsheet UI on http://127.0.0.1:3002 ..."
npm run start &
FRONT_PID=$!

cleanup() {
  echo "\nShutting down QuantLens..."
  kill $BACK_PID $FRONT_PID 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 3
open "http://127.0.0.1:3002"
echo "QuantLens is live at http://127.0.0.1:3002 (Press Ctrl+C to stop)"
wait
