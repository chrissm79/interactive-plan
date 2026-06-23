# interactive-plan

Turn an implementation plan or an architecture review into a navigable,
interactive page — from a tiny, pure-MDX file.

You author **only a small `.mdx` file**. A local **Bun server** wraps it in a
fixed shell at view time and compiles it **in the browser** (React 19 +
`@mdx-js/mdx`, `beautiful-mermaid` diagrams, Shiki `poimandres` code, `@pierre/diffs`
rich diffs, a collapsible auto-derived sidebar, forced dark theme). The repo
carries only the few-KB `.mdx`, not the ~50KB HTML shell.

It's packaged as an [agent skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills)
(`SKILL.md` + `references/` + `scripts/`), usable by Claude Code, Codex, and other
skill-aware agents — but the renderer is just a Bun server, so you can drive it by hand too.

## Highlights

- **Author tiny MDX, render rich.** A fixed component vocabulary (PlanHeader,
  Phase, Task, Step, FileMap, Decision, Diff, Mermaid, …) keeps plans consistent
  and the source small.
- **Auto-derived sidebar + scroll-spy.** Navigation is built from the rendered
  DOM (you only choose `id`s); the active section tracks as you scroll.
- **Interactive questions.** A `<Questions>` block lets the reader settle
  plan-shaping decisions in the page — single- or multi-select, an optional
  free-text "Other", always with a recommendation. Answers persist to a sidecar
  JSON the authoring agent can poll, so a plan can pause for input and resume.
- **Live reload.** Editing the `.mdx` re-renders the open page over SSE.
- **Two templates.** Implementation **plan** and architecture **review**.

## Requirements

- [Bun](https://bun.sh) (runs the local server; no `npm install` needed)
- A modern browser
- Network at view time (the shell pulls React / MDX / Shiki / mermaid from
  esm.sh; everything else is local)

## Quick start

```bash
# 1. Copy a template into your project's docs/plans/
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
mkdir -p "$ROOT/docs/plans"
OUT="$ROOT/docs/plans/$(date +%Y%m%d-%H%M%S)-my-plan.mdx"
cp references/example-plan.mdx "$OUT"   # or example-report.mdx for a review

# 2. Author the MDX in $OUT (see references/components.md for the vocabulary)

# 3. View it — starts the server if needed and opens the browser
scripts/view.sh "$OUT"            # plan
scripts/view.sh "$OUT" report     # architecture review
scripts/view.sh --stop            # stop the local server
```

`view.sh` prints a `http://localhost:4178/?file=<abs>` URL and reuses a running
server. The server sandboxes file reads to `.mdx` files under its root (defaults
to `$HOME`; set `PLAN_ROOT=<dir>` for a tighter boundary).

## Headless review (no focus steal)

When an agent authors a plan it should validate it **without** popping a visible
browser window — opening one steals the user's focus, and the plan isn't ready
for them to look at yet. Two headless paths:

```bash
# Ensure the server + get the URL, but DON'T open a window:
URL="$(scripts/view.sh "$OUT" --no-open)"

# Capture a full-page screenshot headlessly (private Chrome, own profile):
scripts/shoot.sh "$OUT"            # prints a PNG path; console errors -> stderr
scripts/shoot.sh "$OUT" --expand   # expand every Task first (to see code blocks)
```

`shoot.sh` drives a private headless Chrome over the DevTools Protocol — it never
touches your real browser or steals focus, and a non-zero exit means the MDX
failed to compile (the message names the line). It needs a Chrome/Chromium binary
(set `CHROME_PATH` to override the lookup). If an `agent-browser` skill is
available, prefer that; `shoot.sh` is the zero-dependency fallback. Either way,
hand the URL to the human and let *them* open it when ready.

## Asking the reader questions

When a decision genuinely shapes the plan, add a `<Questions>` block. The reader
picks options (or writes their own) and clicks **Submit answers**; the choices
save to a `<plan>.answers.json` sidecar and reload on refresh. Poll for the
submission, then bake the answers in:

```bash
scripts/await-answers.sh "$OUT"   # blocks (polls every 10s), prints the answers JSON on submit
```

## Layout

```
SKILL.md                      # agent entry point: when/how to use, workflow, rules
README.md                     # this file
references/
  components.md               # full component vocabulary (every prop + examples)
  example-plan.mdx            # implementation-plan starting point (copy this)
  example-report.mdx          # architecture-review starting point (copy this)
  shell-plan.html             # served plan shell (renders your .mdx)
  shell-report.html           # served report shell
scripts/
  serve.ts                    # Bun server (shell, sandboxed /mdx, /watch SSE, /answers)
  serve.test.ts               # sandbox unit tests (bun test)
  view.sh                     # ensure-server launcher (--no-open to skip the window)
  shoot.sh / shoot.ts         # headless full-page screenshot (no focus steal)
  await-answers.sh            # poll for a submitted <Questions> form
```

## Develop

```bash
bun test scripts/serve.test.ts   # sandbox path-resolution tests
```

The shells are intentionally framework-light (htm + esm.sh import maps, no build
step). When editing them, prefer solid `var(--…)` colors — the Tailwind v3 Play
CDN can't apply an opacity modifier to an arbitrary CSS-variable color.

## License

[MIT](./LICENSE) © Christopher Moore
