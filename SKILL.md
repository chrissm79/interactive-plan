---
name: interactive-plan
description: Render an implementation plan OR an architecture review as a navigable, interactive page — you author ONLY a tiny pure-MDX file under docs/plans/, and a local Bun server wraps it in a fixed shell at view time (React 19 + @mdx-js/mdx compiled in-browser, beautiful-mermaid diagrams, Shiki poimandres code, a collapsible sidebar, forced dark theme). The repo carries only the small .mdx, not the HTML shell. Use when you want to turn a plan, spec, or architecture review into a polished, browsable artifact.
---

# interactive-plan

Turn a plan or architecture review into a navigable interactive page. You author
**only a small, pure-MDX file** (saved under `docs/plans/`). A local **Bun
server** serves a fixed shell that fetches your `.mdx` (named in a `?file=` query
param) and compiles it **in the browser** (React 19 + `@mdx-js/mdx` via an esm.sh
importmap; `htm` for components; `beautiful-mermaid` for diagrams; `Shiki` with
the `poimandres` theme for code; forced dark theme). The sidebar navigation is
**auto-derived** from your MDX — there is no NAV array to maintain.

The repo stores **only the `.mdx`** (a few KB). The ~35KB HTML shell lives once
in this skill and is served, not committed per plan.

## When to use
- You have an **implementation plan / spec** (phases, tasks, files, TDD steps)
  and want it navigable and readable as a browsable document → **plan** template.
- You have an **architecture review** (ranked deepening opportunities, before/after
  diagrams, recommendations) → **report** template.
- The reader will open it in a browser and benefit from a sidebar, collapsible
  sections, syntax-highlighted code, and diagrams.

## When NOT to use
- The deliverable is a markdown file, a PR description, or terminal output — just
  write markdown.
- You need a **single portable file** someone can open without this skill (e.g.
  AirDrop/email it). The new flow needs the local server to render — a bare `.mdx`
  won't open on its own. (This is the deliberate trade for the lighter repo.)
- You need **offline-at-view-time** guarantees: the shell fetches React / MDX /
  Shiki / mermaid from esm.sh at view time, so network is required to render. (A
  future upgrade could vendor those deps locally for true offline.)
- The content is a handful of paragraphs with no structure to navigate.

## Pick a template
- **Implementation plan** → copy `references/example-plan.mdx`
  (components: PlanHeader, Architecture, TechStack, ConstraintList, FileMap,
  PhaseOverview, Phase, Task, Step, Decision, Callout, Note, SectionNote,
  Questions/Question, VerificationMatrix, OutOfScope, deep-linkable H2, GFM
  tables, phase→task sidebar).
- **Architecture review** → copy `references/example-report.mdx`
  (components: Meta, Legend, CandidateCard, BeforeAfter, DiagramCard, Mermaid,
  MassDiagram, CallGraphCollapse, Callout, TopRecommendation, strength-filter sidebar).

The full vocabulary (every prop, every example) is in
`references/components.md` — read it before authoring.

> The skill is installed at `~/.agents/skills/interactive-plan` (the canonical
> path, always present) and symlinked into the per-tool skill dirs
> (`~/.claude/skills/`, `~/.codex/skills/`, `~/.config/agents/skills/`) — all
> resolve to the same files. If you were invoked via a `~/.claude/skills/...` or
> `~/.codex/skills/...` path, the `~/.agents/...` paths below still work — use them.

## Workflow

1. **Research the real material.** Read the actual plan/spec or the actual
   codebase you are reviewing. The artifact is only as good as its content; do the
   investigation first so the MDX is accurate (real file paths, real interfaces,
   real phases). Do not invent.

2. **Copy the example MDX into the working project's `docs/plans/`.** Resolve the
   project root (git root, else `$PWD`) and write
   `docs/plans/<timestamp>-<slug>.mdx`, creating the folder if needed. The
   **timestamp leads** so the folder sorts chronologically; `<slug>` is derived
   from the plan title:
   ```bash
   ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
   mkdir -p "$ROOT/docs/plans"
   OUT="$ROOT/docs/plans/$(date +%Y%m%d-%H%M%S)-myplan.mdx"
   cp ~/.agents/skills/interactive-plan/references/example-plan.mdx "$OUT"
   echo "$OUT"
   ```
   (Use `example-report.mdx` for a review.) Author in the copy. The `.mdx` is the
   **whole deliverable** — there is no per-plan HTML.

3. **Author ONLY the MDX**, between the author markers:
   `{/* ====== AUTHOR YOUR PLAN MDX BELOW ====== */}` …
   `{/* ====== END MDX ====== */}`. Compose **exclusively** from the components in
   `references/components.md`. Choose `id`s on `PlanHeader`/`H2`/`Phase`/`Task`
   (plan) or `Meta`/`CandidateCard`/`TopRecommendation` (report) — the sidebar is
   **auto-derived** from those ids, so there is no NAV array to edit. The browser
   tab title auto-syncs to your plan's title (the first `<h1>` — the
   `PlanHeader`/report `title`).

4. **Start the server WITHOUT opening a window.** Use `--no-open` so you can
   validate the plan headlessly — opening a visible browser **steals the user's
   focus** and ejects them from whatever they're doing, and at this point the plan
   isn't ready for them to review anyway. `--no-open` prints just the URL on
   stdout (info goes to stderr):
   ```bash
   URL="$(~/.agents/skills/interactive-plan/scripts/view.sh "$OUT" --no-open)"          # plan
   URL="$(~/.agents/skills/interactive-plan/scripts/view.sh "$OUT" report --no-open)"   # review
   ```
   The URL is `http://localhost:4178/?file=<abs>` [`&template=report`]. The page
   **auto-reloads** when you rewrite the `.mdx` (SSE), so re-render is free while
   you iterate. Stop the server with `scripts/view.sh --stop` when done.

5. **Validate headlessly — never steal the user's focus.** Review the rendered
   page through a headless mechanism, in this preference order:

   1. **The `agent-browser` skill, if available** — use it to load the **localhost
      URL** (not a `file://` path — the shell must be served so its `/mdx` fetch
      works), capture a screenshot, and check the console. It runs headless, so no
      window pops up.
   2. **`scripts/shoot.sh` (the built-in fallback)** — a zero-dependency headless
      screenshotter (Bun + a Chrome/Chromium binary, its own private profile, no
      focus steal). It prints a PNG path and reports console errors on stderr:
      ```bash
      ~/.agents/skills/interactive-plan/scripts/shoot.sh "$OUT"            # -> PNG path
      ~/.agents/skills/interactive-plan/scripts/shoot.sh "$OUT" --expand   # open every Task first (see code blocks)
      ~/.agents/skills/interactive-plan/scripts/shoot.sh "$OUT" report     # review shell
      ```
      Then **Read the PNG**. A non-zero exit + stderr lines means the MDX failed to
      compile (the message names a line/char — fix the footgun below and re-shoot).
      Use `--expand` to confirm code/diagrams inside Tasks render (collapsed Tasks
      contain no code blocks — don't misread that as "Shiki failed").
   3. **Only if neither is available**, fall back to a visible browser tool (e.g.
      a chrome-devtools MCP) — but know it **will** open a window and steal focus.
      Prefer to skip the visual pass and just report the URL for the user to open
      themselves over yanking them out of their flow.

   Check for: header renders, diagrams non-empty (no "diagram error"), code blocks
   colored, no horizontal overflow, no raw `<Component …` text leaking, sidebar
   matches your sections. Iterate until clean.

6. **Hand off the URL — don't auto-open it.** Tell the user the absolute `.mdx`
   path and the localhost URL, and let **them** open it when they're ready (the
   link is clickable, or they can run `scripts/view.sh "$OUT"` to open it). Don't
   pop the browser open for them as part of finishing — that interrupts whatever
   they're in the middle of.

## Asking the reader questions (use sparingly)

Sometimes a decision genuinely shapes the plan and you cannot pick a sane default
(e.g. a data-model choice the user must own). The **plan** template can carry an
interactive form so the reader answers *inside the artifact* instead of over
chat. **Strive to produce zero-question plans** — investigate, decide, and state
your reasoning. Only fall back to the form when a wrong guess would meaningfully
change the work, and keep it to a few questions.

The loop:

1. **Author a `<Questions>` block** near the top of the plan (right after the
   header/framing). Each `<Question>` lists `options` and **always** marks one
   `recommended`; an **"Other"** free-text choice is appended automatically. See
   `references/components.md` → `Questions` / `Question`.
2. **View it and tell the user in chat** that the plan has questions waiting:
   give them the localhost URL and say "answer them in the page and click **Submit
   answers**." (`Submit` enables once they change something.)
3. **Poll for the submission.** The form writes a `<plan>.answers.json` sidecar
   next to the `.mdx`. Wait for it with the helper (run it in the **background** so
   the harness wakes you when it lands):
   ```bash
   ~/.agents/skills/interactive-plan/scripts/await-answers.sh "$OUT"   # polls every 10s
   ```
   It prints the answers JSON and exits 0 on submit (exits 1 after a 1h timeout;
   pass a second arg for a different timeout in seconds).
4. **Bake the answers into the plan.** Read the JSON, rewrite the `.mdx` to encode
   the chosen decisions, and **remove the `<Questions>` block** (the open page
   live-reloads to the resolved plan). Optionally delete the now-stale
   `.answers.json`.
5. **Do not ask a second round in the plan.** If a submitted answer is ambiguous
   or you discover a follow-up, **ask in chat** — never bounce the user back into
   the artifact for another round of form-filling.

## Hard rules
- **Compose only from registered components.** No raw HTML, no raw `<div>`, no
  Tailwind `className` in the MDX. Use the components + plain Markdown only.
- **Force dark.** The theme is dark by design; do not add light-mode styling.
- **The `.mdx` is the deliverable.** Do not commit a per-plan `.html`; the shell
  is served from this skill, not copied. Do not edit the shells in `references/`
  to fit one plan — author the MDX instead.
- **NAV is auto-derived — never hand-write it.** The sidebar is built at render
  time from the `data-nav` attributes the components emit. You only choose ids.
- **Server lifecycle.** `view.sh` reuses a running server (health check on port
  4178) and never double-spawns. Stop it with `view.sh --stop`. The server
  **sandboxes** file reads: it serves only `.mdx` files, and only those **under
  its root — which defaults to `$HOME`**. That means every plan under your home
  directory works from one server, no per-repo restart. (Set `PLAN_ROOT=<dir>`
  before the first launch for a tighter boundary; a plan outside the root returns
  403.) The server also exposes `/watch?path=<abs>` — an SSE stream that fires a
  `change` event whenever that `.mdx` is rewritten; the shells subscribe to it for
  live reload.
- **Network is required at view time** — the shell fetches its libraries from
  esm.sh when opened. *Future upgrade:* precompile the MDX and inline every
  dependency to produce a frozen, fully offline bundle. Not implemented today;
  note it if the user needs offline viewing.
- **Keep the importmap pins** in the shells (`react@19.0.0`, `react-dom@19.0.0` —
  both the bare `react-dom` and `react-dom/client` entries, `react/jsx-runtime`,
  `@mdx-js/mdx@3.1.0`, `remark-gfm@4`, `htm@3.1.1`, `@pierre/diffs@1.2.11/react`,
  `diff@8.0.3`, and the `beautiful-mermaid@1.1.3` / `shiki@3` esm.sh imports). Do
  not change versions. (The bare `react-dom` entry is required — `@pierre/diffs`
  imports bare `react-dom` internally.)
- **Shiki loads a fixed language set.** The plan shell's highlighter loads
  `ts, tsx, bash, json, swift, diff`; other languages fall back to plain text. Add
  a language via an `@shikijs/langs@3/<lang>` import in the shell (details in
  `references/components.md`). **Diff rendering no longer goes through Shiki** —
  ```` ```diff ```` fences and the `<Diff>` component render via `@pierre/diffs`
  (per-token highlighting); Shiki's `diff` grammar is kept only as the `<Diff>`
  fallback for a malformed patch.

## MDX footguns (these break the in-browser compile)
- **Comments are `{/* ... */}`, never `<!-- ... -->`.** An HTML comment inside the
  MDX throws `Unexpected character !`. (The author markers already use the curly
  form.)
- **No inner double-quotes inside a double-quoted JSX attribute.** Use single
  quotes inside (`goal="the 'foo' path"`) or a `{`...`}` expression.
- **No bare `{...}` in prose or attribute strings** — `{` starts a JS expression
  in MDX. Put generics/object literals inside fenced or inline code.
- Keep mermaid source in a backtick template (`chart={`...`}`); `-->` there is an
  edge, not a comment.
- **Diffs:** prefer `<Diff file="…" old={`…`} new={`…`} />` (the diff is computed
  for you) — pass `file` with a real extension for per-token coloring. A raw
  `patch={`…`}` MUST be a full unified diff (`---` / `+++` / `@@` headers + every
  body line prefixed `" "`/`"+"`/`"-"`; a blank context line is a single space).
  ```` ```diff ```` fences auto-upgrade to `<Diff>`.
- **No `</script>` restriction anymore.** Because the MDX is its own `.mdx` file
  (not embedded in a `<script type="text/mdx">` block), you can write literal
  `<script>` / `</script>` inside inline code freely — the old "the outer script
  tag closes early" footgun is gone.

## Pointers
- **`references/components.md`** — full component vocabulary, every prop, examples,
  the beautiful-mermaid notes, the Shiki setup, and the browser-verify checklist.
- **`references/example-plan.mdx`** — the implementation-plan starting point (copy this).
- **`references/example-report.mdx`** — the architecture-review starting point (copy this).
- **`references/shell-plan.html` / `references/shell-report.html`** — the served
  shells (you do not edit these per plan; they fetch your `.mdx` and auto-derive NAV).
- **`scripts/serve.ts`** — the Bun server (shell at `/`, sandboxed `.mdx` at `/mdx`,
  `/watch` live-reload SSE, `/answers` GET+POST for the `<Questions>` sidecar,
  `/health`). **`scripts/serve.test.ts`** — sandbox unit tests (`bun test`).
- **`scripts/view.sh`** — ensure-server launcher (`view.sh <file.mdx> [report]`
  opens the browser; **`--no-open`** prints just the URL and opens nothing — use
  this for headless validation; `view.sh --stop`).
- **`scripts/shoot.sh` / `scripts/shoot.ts`** — headless full-page screenshot for
  the agent's own review: ensures the server (no window), drives a private
  headless Chrome over CDP, writes a PNG, and reports console errors on stderr.
  `shoot.sh <file.mdx> [out.png] [report] [--expand]`. The zero-dep fallback when
  the `agent-browser` skill isn't available.
- **`scripts/await-answers.sh`** — block (poll every 10s) until the reader submits
  a `<Questions>` form, then print the `<plan>.answers.json` sidecar.
