#!/usr/bin/env bash
#
# shoot.sh — capture a headless, full-page screenshot of an interactive-plan
# .mdx for the agent to review, WITHOUT opening a visible window (no focus steal).
#
#   shoot.sh <plan.mdx>                    # -> screenshot PNG path on stdout
#   shoot.sh <plan.mdx> /tmp/plan.png      # custom output path
#   shoot.sh <review.mdx> report           # architecture-review shell
#   shoot.sh <plan.mdx> --expand           # expand every Task first (see code blocks)
#
# It ensures the Bun server is running (via view.sh --no-open, so nothing is
# opened) and drives a private headless Chrome (scripts/shoot.ts) to render the
# served URL and write the PNG. Console errors print to stderr. The agent should
# then Read the PNG. Prefer the agent-browser skill when it is available; this is
# the zero-dependency fallback that works anywhere Bun + Chrome exist.
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [[ $# -lt 1 ]]; then
  echo "usage: shoot.sh <plan.mdx> [out.png] [report] [--expand] [--width N]" >&2
  exit 2
fi

# Split args: the .mdx file + "report" go to view.sh; out.png + --expand/--width
# go to shoot.ts.
FILE=""; TEMPLATE=""; OUT=""; PASS=()
i=0
for arg in "$@"; do
  case "$arg" in
    report)        TEMPLATE="report" ;;
    --expand)      PASS+=("--expand") ;;
    --width)       PASS+=("--width") ;;
    *.png)         OUT="$arg" ;;
    *)
      if [[ -z "$FILE" ]]; then FILE="$arg"; else PASS+=("$arg"); fi  # later bare arg = --width value
      ;;
  esac
done

if [[ -z "$FILE" ]]; then echo "no .mdx file given" >&2; exit 2; fi
[[ -z "$OUT" ]] && OUT="${TMPDIR:-/tmp}/interactive-plan-shot.png"

# Ensure the server is up and get the URL — view.sh --no-open prints ONLY the URL
# on stdout (info goes to stderr) and never opens a window.
URL="$("$SKILL_DIR/scripts/view.sh" "$FILE" ${TEMPLATE:+report} --no-open)"

# Render headlessly and write the PNG.
bun "$SKILL_DIR/scripts/shoot.ts" "$URL" "$OUT" "${PASS[@]}"
