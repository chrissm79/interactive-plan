#!/usr/bin/env bash
#
# view.sh — serve (and optionally open) an interactive-plan .mdx.
#
#   view.sh <plan.mdx>                 # plan shell, opens the browser
#   view.sh <review.mdx> report        # architecture-review shell
#   view.sh <plan.mdx> --no-open       # ensure server + print URL, DON'T open
#   view.sh --stop                     # stop the local server
#
# It ensures the Bun server is running (reusing it if already up — never
# double-spawns) and prints `http://localhost:$PORT/?file=<abs-path>` on STDOUT.
# All informational messages go to STDERR, so `URL=$(view.sh f.mdx --no-open)`
# captures just the URL.
#
# Use --no-open for headless agent validation so Chrome never steals the user's
# focus — pair it with scripts/shoot.sh (or the agent-browser skill) to review
# the page without a visible window. Let the human open the URL when they're ready.
set -euo pipefail

PORT="${PLAN_PORT:-4178}"
SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SERVE="$SKILL_DIR/scripts/serve.ts"
LOG="${TMPDIR:-/tmp}/interactive-plan-server.log"

if [[ "${1:-}" == "--stop" ]]; then
  PIDS="$(lsof -ti ":$PORT" 2>/dev/null || true)"
  if [[ -n "$PIDS" ]]; then echo "$PIDS" | xargs kill && echo "stopped server on :$PORT" >&2; else echo "no server on :$PORT" >&2; fi
  exit 0
fi

# First non-flag arg is the file; "report" picks the report shell; "--no-open"
# suppresses opening a browser window.
FILE=""; TEMPLATE=""; NOOPEN=0
for arg in "$@"; do
  case "$arg" in
    report)    TEMPLATE="report" ;;
    --no-open) NOOPEN=1 ;;
    *)         [[ -z "$FILE" ]] && FILE="$arg" ;;
  esac
done

if [[ -z "$FILE" ]]; then
  echo "usage: view.sh <plan.mdx> [report] [--no-open] | --stop" >&2
  exit 2
fi

# Absolute path to the .mdx (resolve from wherever the caller is).
FILE_DIR="$(cd "$(dirname "$FILE")" && pwd)"
FILE="$FILE_DIR/$(basename "$FILE")"
if [[ ! -f "$FILE" ]]; then echo "no such file: $FILE" >&2; exit 1; fi

# Sandbox root = $HOME by default, so every plan under your home dir is viewable
# from one server. The server's .mdx-only check is the real guard. Override with
# PLAN_ROOT=<dir> for a tighter boundary.
ROOT="${PLAN_ROOT:-$HOME}"

# Reuse a running server; otherwise start one detached and wait for /health.
if ! curl -sf "http://localhost:$PORT/health" >/dev/null 2>&1; then
  echo "starting interactive-plan server on :$PORT (root: $ROOT)" >&2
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
[[ -n "$TEMPLATE" ]] && URL="$URL&template=report"

echo "$URL"

if [[ "$NOOPEN" -eq 0 ]]; then
  if command -v open >/dev/null 2>&1; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1 || true
  fi
fi
