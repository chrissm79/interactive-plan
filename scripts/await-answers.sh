#!/usr/bin/env bash
#
# await-answers.sh — block until the reader submits the plan's <Questions> form,
# then print the answers JSON. Pairs with the interactive <Questions> component:
# the shell POSTs the form to a `<plan>.answers.json` sidecar, and this script
# polls that file every 10s so the authoring agent can continue once it appears.
#
#   scripts/await-answers.sh docs/plans/my-plan.mdx            # wait up to 1h
#   scripts/await-answers.sh docs/plans/my-plan.mdx 1800       # custom timeout (s)
#
# Tip: run it in the background so the harness wakes you when answers land.
# Prints the JSON to stdout and exits 0 on submit; exits 1 on timeout.
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "usage: await-answers.sh <plan.mdx> [timeoutSeconds]" >&2
  exit 2
fi

# Resolve the .mdx, then its answers sidecar (same name, .answers.json).
FILE_DIR="$(cd "$(dirname "$1")" && pwd)"
MDX="$FILE_DIR/$(basename "$1")"
case "$MDX" in
  *.mdx) ANSWERS="${MDX%.mdx}.answers.json" ;;
  *) echo "not an .mdx file: $MDX" >&2; exit 2 ;;
esac

INTERVAL=10
TIMEOUT="${2:-3600}"
WAITED=0

echo "waiting for answers → $ANSWERS (poll ${INTERVAL}s, timeout ${TIMEOUT}s)" >&2
while :; do
  # A real submission writes a "submittedAt" key; wait for it so a half-written
  # file is never treated as complete.
  if [[ -f "$ANSWERS" ]] && grep -q '"submittedAt"' "$ANSWERS" 2>/dev/null; then
    echo "answers received:" >&2
    cat "$ANSWERS"
    exit 0
  fi
  if (( WAITED >= TIMEOUT )); then
    echo "timed out after ${TIMEOUT}s with no submission" >&2
    exit 1
  fi
  sleep "$INTERVAL"
  WAITED=$(( WAITED + INTERVAL ))
done
