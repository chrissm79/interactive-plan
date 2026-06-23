#!/usr/bin/env bash
#
# view.sh — open an interactive-plan .mdx in the browser.
#
#   scripts/view.sh docs/plans/my-plan.mdx          # plan shell
#   scripts/view.sh docs/plans/my-review.mdx report # report shell
#   scripts/view.sh --stop                          # stop the local server
#
# It ensures the Bun server is running (reusing it if already up — never
# double-spawns) and opens http://localhost:$PORT/?file=<abs-path>.
set -euo pipefail

PORT="${PLAN_PORT:-4178}"
SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SERVE="$SKILL_DIR/scripts/serve.ts"
LOG="${TMPDIR:-/tmp}/interactive-plan-server.log"

if [[ "${1:-}" == "--stop" ]]; then
  PIDS="$(lsof -ti ":$PORT" 2>/dev/null || true)"
  if [[ -n "$PIDS" ]]; then echo "$PIDS" | xargs kill && echo "stopped server on :$PORT"; else echo "no server on :$PORT"; fi
  exit 0
fi

if [[ $# -lt 1 ]]; then
  echo "usage: view.sh <plan.mdx> [report] | --stop" >&2
  exit 2
fi

# Absolute path to the .mdx (resolve from wherever the caller is).
FILE_DIR="$(cd "$(dirname "$1")" && pwd)"
FILE="$FILE_DIR/$(basename "$1")"
if [[ ! -f "$FILE" ]]; then echo "no such file: $FILE" >&2; exit 1; fi

# Sandbox root = $HOME by default, so every plan under your home dir is viewable
# from one server — no per-repo restart. The server's .mdx-only check is the real
# guard. Override with PLAN_ROOT=<dir> for a tighter boundary.
ROOT="${PLAN_ROOT:-$HOME}"

# Reuse a running server; otherwise start one detached and wait for /health.
if ! curl -sf "http://localhost:$PORT/health" >/dev/null 2>&1; then
  echo "starting interactive-plan server on :$PORT (root: $ROOT)"
  PLAN_ROOT="$ROOT" PLAN_PORT="$PORT" nohup bun "$SERVE" >"$LOG" 2>&1 &
  for _ in $(seq 1 50); do
    curl -sf "http://localhost:$PORT/health" >/dev/null 2>&1 && break
    sleep 0.1
  done
  if ! curl -sf "http://localhost:$PORT/health" >/dev/null 2>&1; then
    echo "server failed to start; see $LOG" >&2
    exit 1
  fi
fi

URL="http://localhost:$PORT/?file=$FILE"
if [[ "${2:-}" == "report" ]]; then URL="$URL&template=report"; fi

echo "$URL"
open "$URL"
