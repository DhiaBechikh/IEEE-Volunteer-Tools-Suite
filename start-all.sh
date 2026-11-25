#!/usr/bin/env bash
# ==============================================================================
# IEEE VTS (Volunteer Tools Suite) - Unified Localhost Launcher (macOS / Linux)
# ==============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIDS=()

cleanup() {
  echo ""
  echo "Stopping all processes..."
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
  echo "All processes stopped cleanly."
}
trap cleanup INT TERM EXIT

echo ""
echo "Launching IEEE VTS (Volunteer Tools Suite) on localhost..."
echo ""

echo " [1/4] Starting Event Command Center API (Port 4000)..."
(cd "$ROOT/event-command-center" && node src/server.js) &
PIDS+=($!)

echo " [2/4] Starting Event Command Center Frontend (Port 3000)..."
(cd "$ROOT/event-command-center/frontend" && npm run dev) &
PIDS+=($!)

echo " [3/4] Starting Email Template Studio (Port 4300)..."
(cd "$ROOT/email-template" && node server.js) &
PIDS+=($!)

echo " [4/4] Starting Jury Scoring System (Port 8080)..."
(cd "$ROOT/jury-scoring-system" && node serve.js) &
PIDS+=($!)

echo ""
echo "======================================================="
echo "All services started!"
echo "======================================================="
echo " - Event Command Center UI:   http://localhost:3000"
echo " - Event Command Center API:  http://localhost:4000"
echo " - Email Template Studio:     http://localhost:4300"
echo " - Jury Scoring System:       http://localhost:8080/index-legacy.html"
echo ""
echo "Default Admin Credentials (from .env.example):"
echo " - Email:    admin@events.local"
echo " - Password: AdminPassword123!"
echo ""
echo "Press Ctrl+C to stop all servers."

wait
