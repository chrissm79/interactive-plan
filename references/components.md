# interactive-plan — component vocabulary

The authoring surface is a standalone `.mdx` file (copied from
`references/example-plan.mdx` or `example-report.mdx`). You compose from the
components below; the served shell + registry render them.
**Never write raw HTML or Tailwind classes in the MDX** — only these components,
plus normal Markdown (headings, prose, lists, GFM tables, fenced code blocks).

Each entry lists: the template(s) it lives in, its props, when to use it, and a
minimal example. Props marked `(MDX expression)` take a `{...}` value (array /
object / template-literal); plain props take a `"string"`.

> **The sidebar NAV is auto-derived** from the rendered DOM — there is no NAV
> array to maintain. Each nav-eligible component emits a `data-nav` attribute, so
> you only choose `id`s: plan = `PlanHeader` (Overview), `<H2 id>`, `<Phase id>`,
> `<Task id>` (nested under its phase); report = `<Meta>` (Introduction),
> `<CandidateCard id strength>` (strength drives the nav dot + filter),
> `<TopRecommendation>`.

> The skill is installed at `~/.agents/skills/interactive-plan` (the canonical
> path, always present) and symlinked into the per-tool skill dirs
> (`~/.claude/skills/`, `~/.codex/skills/`, `~/.config/agents/skills/`) — all
> resolve to the same files. If you were invoked via a `~/.claude/skills/...` or
> `~/.codex/skills/...` path, the `~/.agents/...` paths in these docs still work —
> use them.

---

## Shared base elements (both templates)

Plain Markdown is styled on-brand automatically — you rarely need raw elements:

- `# H1`, `## H2`, `### H3` → on-brand headings. In the **plan** template, prefer
  the `<H2 id="...">` component for deep-linkable section headers (the sidebar
  links to those ids).
- Paragraphs, `**bold**`, `*italic*`, `` `inline code` ``, bullet / numbered
  lists, `> blockquote`, `---` (hr), and GFM tables all render styled.
- Fenced code blocks (```` ```ts ````) route through Shiki — see **Code blocks**.
  A ```` ```diff ```` fence is special: it auto-upgrades to the rich `<Diff>`
  renderer (`@pierre/diffs`, per-token highlighting) — see **`Diff`** below.

---

## Plan template components (`references/shell-plan.html`)

### `PlanHeader` — plan title block + stat row
**Template:** plan. Renders `id="overview"` (sidebar links here).
**Props:**
- `title` (string) — plan name. Rendered as the H1, verbatim (no suffix).
- `date` (string), `status` (string, e.g. `"Planned"`), `repo` (string).
- `goal` (string) — one-sentence outcome statement.
- `stats` (MDX expression) — array of `{ n: string, label: string }`; rendered
  as a 4-up row with vertical dividers.

**Use:** always first in a plan. **Example:**
```mdx
<PlanHeader
  title="Offline export"
  date="January 1, 2026"
  status="Planned"
  repo="apps/web"
  goal="Let users export their workspace to a single file that re-imports losslessly."
  stats={[
    { n: "3", label: "phases" },
    { n: "9", label: "tasks" },
    { n: "TDD", label: "red to green" },
    { n: "web", label: "only" },
  ]}
/>
```

### `Architecture` — narrative architecture section
**Template:** plan. Renders `id="architecture"` + an H2.
**Props:** children (prose). **Use:** one paragraph describing the load-bearing
design idea, after the header. **Example:**
```mdx
<Architecture>
A single **ExportBundle** module owns serialize and deserialize as inverse
transforms, so the round-trip is testable in one place.
</Architecture>
```

### `TechStack` — chip row of technologies
**Template:** plan. **Props:** `items` (MDX expression: array of strings).
```mdx
<TechStack items={["TypeScript", "Zod", "bun test"]} />
```

### `H2` — deep-linkable section header
**Template:** plan. **Props:** `id` (string), children.
**Use:** for `Global constraints`, `File map`, `Phase progress`, `Verification
matrix`, `Out of scope`, etc. The sidebar is **auto-derived** from this `id`
(the component emits `data-nav` for you) — there is no NAV array to edit.
```mdx
<H2 id="constraints">Global constraints</H2>
```

### `ConstraintList` — key/value constraint table
**Template:** plan. **Props:** `items` (MDX expression: array of
`{ k: string, v: string }`). `k` is the label column, `v` the description.
```mdx
<ConstraintList items={[
  { k: "Typecheck", v: "Run tsc after each task; it must stay clean." },
  { k: "No new deps", v: "Reuse existing libraries only." },
]} />
```

### `FileMap` — grouped create/modify/test file inventory
**Template:** plan. **Props:** `groups` (MDX expression). Each group is
`{ title: string, dir: string, files: File[] }`. Each file is
`{ p: string (path), k: "create" | "modify" | "test", n?: string (note), test?: boolean }`.
`k` drives the badge color (create=green "new", modify=amber, test=indigo). Set
`test: true` as a shortcut to force the test badge regardless of `k`.
```mdx
<FileMap groups={[
  { title: "New — core logic", dir: "apps/web/lib/", files: [
    { p: "export.ts", k: "create", n: "serialize + deserialize" },
    { p: "export.test.ts", k: "test", n: "round-trip tests" },
  ]},
  { title: "Modified — wiring", dir: "apps/web/", files: [
    { p: "index.ts", k: "modify", n: "export the module" },
  ]},
]} />
```

### `PhaseOverview` — phase summary cards (links to phases)
**Template:** plan. **Props:** `phases` (MDX expression: array of
`{ id: string, n: string, title: string, note: string, tasks: number }`). `id`
must match the corresponding `<Phase id="...">`.
```mdx
<PhaseOverview phases={[
  { id: "phase-1", n: "1", title: "Core logic", note: "pure · unit-tested", tasks: 4 },
  { id: "phase-2", n: "2", title: "UI", note: "validate in browser", tasks: 5 },
]} />
```

### `Phase` — phase section wrapper (muted number badge + per-phase expand/collapse)
**Template:** plan. **Props:** `id` (string, deep-link target), `n` (string,
phase number badge), `title` (string), `note?` (string), `count?` (string, e.g.
`"Tasks 1–4"`). Children are the `<Task>` elements. Each phase has its own
Expand-all / Collapse-all that also responds to the sidebar's global buttons.
```mdx
<Phase id="phase-1" n="1" title="Core logic" note="pure · unit-tested" count="Tasks 1–4">
  ...tasks...
</Phase>
```

### `Task` — collapsible unit of work (Files + Interfaces + steps)
**Template:** plan. Collapsed by default; expands on click or via expand-all.
**Props:**
- `id` (string, deep-link + sidebar target), `n` (string, number badge),
  `title` (string).
- `summary?` (string) — optional intro paragraph shown at the top of the body.
- `files` (MDX expression: array of `{ p, k, n? }` like FileMap files) — shows
  the file count in the header and a Files list in the body.
- `produces?` (string), `consumes?` (string) — render the neutral **Interfaces**
  card (Produces in green, Consumes in indigo). Describe the exported / imported
  surface so dependency order is legible.
- children — the `<Step>` elements, plus optional `<Decision>`, `<Callout>`,
  `<Note>`, `<DiagramCard>`, prose, and code blocks.

Body order (full-width stack): summary → Files → Interfaces → callouts → steps.
```mdx
<Task id="task-1" n="1" title="Add the export module"
  files={[
    { p: "apps/web/lib/export.ts", k: "create" },
    { p: "apps/web/lib/export.test.ts", k: "test" },
  ]}
  produces="serialize(ws), deserialize(buf) — inverse transforms."
  consumes="Workspace type from ../types.">
  <Step n="1" label="Write the failing test" kind="test-red"> ... </Step>
</Task>
```

### `Step` — a single step (tinted "Step N" pill + title, optional code/command/expected)
**Template:** plan. **Props:**
- `n` (string/number), `label` (string title).
- `kind?` — one of `"test-red"` | `"run-red"` (rose), `"test-green"` |
  `"run-green"` (green), `"commit"` (indigo), `"default"` (neutral). Tints the
  pill only; there is no left rail.
- `command?` (string) — rendered as a `bash` code block below the title.
- `expected?` (string) — rendered as an "Expected" callout (auto-green when it
  matches PASS/round-trip/etc., red on FAIL).
- children — freeform body (most commonly one fenced code block).

The pill is a toggleable checkbox (click strikes through the step).
```mdx
<Step n="1" label="Write the failing test" kind="test-red">

```ts
import { test, expect } from "bun:test";
import { serialize } from "./export";
test("serialize emits a header", () => { expect(serialize(ws)).toContain("v1"); });
```

</Step>

<Step n="2" label="Run it" command="bun test lib/export.test.ts" expected="FAIL — module not found." kind="run-red" />

<Step n="3" label="Commit" kind="commit">

```bash
git add apps/web/lib/export.ts && git commit -m "feat: add export module"
```

</Step>
```

### `Decision` — neutral "Decision" rationale card
**Template:** plan. Same neutral Interfaces-card style (NOT purple). **Props:**
`title` (string), children (prose).
```mdx
<Decision title="Why one module, not two">
Inverse transforms living together makes the round-trip testable in one place.
</Decision>
```

### `Callout` — tone-aware aside
**Template:** both. **Props:** `tone?` — `"info"` (default, neutral card),
`"decision"` (neutral, plan only), `"warning"` (amber), `"risk"` (rose). `title?`
(string), children. Use `warning`/`risk` only for genuinely semantic asides.
```mdx
<Callout tone="warning" title="Ordering note">
Implement Task 7 before running this test green — it imports the mock.
</Callout>
```

### `Note` — small dashed inline note
**Template:** plan. **Props:** children. For "abbreviated for the visual" / minor
caveats.
```mdx
<Note>Field-by-field bodies are elided; the tests pin the exact behaviour.</Note>
```

### `SectionNote` — boxed framing paragraph
**Template:** plan. **Props:** children. For a slightly emphasized paragraph
(framing, self-review).
```mdx
<SectionNote>Most of this work is new code behind a seam; the edits are surgical.</SectionNote>
```

### `Questions` / `Question` — interactive decisions the reader answers in the page
**Template:** plan. An **interactive form** for plan-shaping decisions you cannot
settle on your own. The reader picks an option (or writes their own) and clicks
**Submit answers**; the choices are saved to a `<plan>.answers.json` sidecar next
to the `.mdx` and reloaded on refresh (so a submitted form persists). You then
poll that sidecar and continue. **Use sparingly — strive to make zero-question
plans;** only ask when a wrong default would meaningfully change the work.

`<Questions>` is the container (renders `id="questions"`, a "Needs your input"
header, and the Submit bar). **Props:** `id?` (default `"questions"`), `title?`
(default `"Questions to confirm"`), `intro?` (string), children = `<Question>`s.

`<Question>` is one decision. **Props:**
- `id` (string) — the key written into the sidecar JSON. Stable + kebab-case.
- `prompt` (string) — the question.
- `options` (MDX expression: array of `{ value, label, detail? }`) — the choices.
- `recommended` (string) — the `value` to badge **Recommended**. Always set one.
- `multiple` (boolean, default `false`) — render **checkboxes** instead of radios
  so the reader can pick several. Shows a "Select all that apply" hint.
- `allowOther` (boolean, default `true`) — when `false`, **no "Other" choice** is
  appended (use for genuinely closed sets where free text makes no sense).

Unless `allowOther={false}`, an **"Other"** choice is appended automatically;
selecting it reveals a textarea for a free-text answer. Submit is disabled until
the form differs from what was last saved. **Place `<Questions>` near the top**
(right after `PlanHeader` / framing) so the reader sees it first; it auto-appears
in the sidebar as "Questions".
```mdx
<Questions intro="A few choices would change the plan — pick (or write your own), then Submit.">
  <Question
    id="owner-field"
    prompt="How should records carry their owner?"
    recommended="reuse"
    options={[
      { value: "reuse", label: "Reuse familyMemberId", detail: "Matches conditionSchema; null = primary user." },
      { value: "new", label: "New ownerId column", detail: "Distinct from conditions; fragments the vocabulary." },
    ]}
  />
  <Question
    id="surfaces"
    prompt="Which surfaces should show the owner badge?"
    multiple={true}
    recommended="detail"
    options={[
      { value: "detail", label: "Person detail screen", detail: "The primary read surface." },
      { value: "tree", label: "Family tree nodes" },
    ]}
  />
  <Question
    id="edit-scope"
    prompt="What is in scope for v1 editing?"
    recommended="demographics"
    allowOther={false}
    options={[
      { value: "demographics", label: "Demographics + Managed toggle" },
      { value: "full", label: "Everything including relationships" },
    ]}
  />
</Questions>
```
**Sidecar shape** (`<plan>.answers.json`, what you poll for) — single-select
questions carry `value`/`label`; `multiple` questions carry parallel
`values`/`labels` arrays:
```json
{
  "submittedAt": "2026-06-23T18:00:00.000Z",
  "complete": true,
  "answers": {
    "owner-field": { "prompt": "How should…", "value": "reuse", "label": "Reuse familyMemberId", "other": null },
    "surfaces": { "prompt": "Which surfaces…", "multiple": true, "values": ["detail", "__other__"], "labels": ["Person detail screen", "Other"], "other": "Also the printable summary." }
  }
}
```
`"__other__"` (in `value` or in a multi `values` array) carries the free text in
`other`. An unanswered question has `value: null` (or empty `values`) and sets
`complete: false`.
After reading answers, **rewrite the plan to bake the decisions in and remove the
`<Questions>` block.** If you still need clarification, **ask in chat — do not add
a second round of questions to the plan.** See SKILL.md → "Asking the reader
questions" for the full loop (prompt → poll `scripts/await-answers.sh` → continue).

### `VerificationMatrix` — capability × environment table
**Template:** plan. **Props:** `rows` (MDX expression: array of
`{ cap: string, sim: string, dev: string }`). Columns are
Capability / Simulator (mock) / Device (native). (For non-mobile plans, repurpose
the column meanings or use a plain GFM table instead, e.g.

```md
| Capability | CI | Local |
| --- | --- | --- |
| Round-trip | bun test | manual smoke |
```
)
```mdx
<VerificationMatrix rows={[
  { cap: "Round-trip", sim: "bun test", dev: "n/a" },
]} />
```

### `OutOfScope` — bulleted scope-exclusion list
**Template:** plan. **Props:** `items` (MDX expression: array of strings).
```mdx
<OutOfScope items={["Real-time sync.", "Conflict resolution UI."]} />
```

### `Diff` — rich before/after diff (per-token syntax highlighting)
**Template:** both. Renders a real unified (or split) diff via `@pierre/diffs`
with **per-token** syntax highlighting inside the changed lines (the poimandres
theme), wrapped in the standard panel chrome (filename header + Copy button). This
replaces flat Shiki `diff`-grammar rendering. **Props:**
- `file?` (string) — shown in the header and used as the patch filename. The
  library infers the syntax grammar from the filename's **extension**, so
  `file="lib/foo.ts"` gives TS token coloring; omit it (or use no extension) and
  you get the +/- diff with line-level tints but no per-token grammar coloring.
- `old?` (string), `new?` (string) — the before/after text. **The easy path:**
  the patch is computed for you (via jsdiff `createTwoFilesPatch`). Each side is
  newline-terminated automatically.
- `patch?` (string) — a raw unified diff; **overrides** `old`/`new`. Must be
  well-formed: `--- a/path`, `+++ b/path`, and at least one `@@ -x,y +x,y @@` hunk
  header, with every body line prefixed by `" "` (context), `"+"` (added) or
  `"-"` (removed). A blank context line must be a single space `" "`, never an
  empty string.
- `split?` (boolean) — side-by-side (two-column) layout. **Default is unified**
  (single column); add `split` to opt into side-by-side.

**Two authoring forms** (prefer `old`/`new`):
```mdx
{/* Easy path — pass before/after text; the diff is computed. */}
<Diff file="apps/web/lib/export.ts" old={`export function run(x) {
  return stepOne(x);
}
`} new={`export function run(x) {
  return new Pipeline().run(x);
}
`} />

{/* Side-by-side */}
<Diff file="apps/web/lib/export.ts" split old={`...`} new={`...`} />

{/* Raw patch — overrides old/new; MUST have ---/+++/@@ headers + prefixed lines */}
<Diff file="apps/web/lib/export.ts" patch={`--- a/lib/export.ts
+++ b/lib/export.ts
@@ -1,3 +1,3 @@
 export function run(x) {
-  return stepOne(x);
+  return new Pipeline().run(x);
 }
`} />
```

**Fenced ```` ```diff ```` blocks are auto-upgraded** to `<Diff>` automatically —
a bare hunk (unprefixed context lines, `+`/`-` edits, no headers) is normalized
to a well-formed patch and rendered rich. Because a bare fence carries no
filename, it renders the +/- structure with line tints but **without** per-token
grammar coloring — use `<Diff file="…" old new>` when you want colored tokens.

**Authoring gotchas:**
- A raw `patch` MUST include the `---` / `+++` / `@@` headers and every body line
  must be prefixed (`" "`, `"+"`, `"-"`). A bare hunk passed as `patch` is
  normalized like a fenced block; a malformed one with no `@@` falls back to a
  plain Shiki `diff` block rather than erroring.
- A blank context line is a **single space**, not an empty string (the empty
  string throws `parseLineType: Invalid firstChar` inside the lib).
- `old`/`new` is the easy path — no headers, no prefixing; just paste the two
  versions. Pass `file` with a real extension for token coloring.
- Layout: **unified by default**; add `split` for side-by-side. Both fit the
  content column without horizontal overflow.

---

## Report template components (`references/shell-report.html`)

### `Meta` — report subtitle line
**Template:** report. Renders `id="overview"`. **Props:** `repo` (string),
`date` (string), `note?` (string, italic).
```mdx
<Meta repo="apps/web" date="January 1, 2026" note="Illustrative sample." />
```

### `Legend` — diagram legend chips
**Template:** report. **Props:** none. Explains the diagram conventions (red edge
= leak, arrow = depends on, indigo = deep/accent, hub node = consolidation).
```mdx
<Legend />
```

### `CandidateCard` — a recommendation (strength badge + collapsible)
**Template:** report. Open by default; respects the sidebar strength filter and
expand/collapse-all. **Props:**
- `id` (string, deep-link + auto-derived nav target), `n` (string number), `title` (string).
- `strength` — `"strong"` (green) | `"worth-exploring"` (amber) |
  `"speculative"` (slate). Drives the badge + the sidebar filter/dot.
- `tag?` (string) — small mono chip (e.g. `"in-process"`).
- `files` (MDX expression: array of path strings).
- `problem` (string), `solution` (string) — the two-column body.
- `wins` (MDX expression: array of strings) — bulleted wins.
- children — diagrams (`BeforeAfter` / `DiagramCard` / `Mermaid` /
  `MassDiagram` / `CallGraphCollapse`), code, and `Callout`s.
```mdx
<CandidateCard id="candidate-1" n="1" title="Collapse the pipeline"
  strength="strong" tag="in-process"
  files={["apps/web/lib/a.ts", "apps/web/lib/b.ts"]}
  problem="Two shallow modules; the bug lives in how they call each other."
  solution="One deep module owns both steps behind one interface."
  wins={["locality", "one interface", "delete the wrappers"]}>
  <BeforeAfter> ...two DiagramCards... </BeforeAfter>
</CandidateCard>
```

### `BeforeAfter` — two-up diagram grid
**Template:** report. **Props:** children (typically two `<DiagramCard>`s).
```mdx
<BeforeAfter>
  <DiagramCard title="Before"> <Mermaid chart={`...`} /> </DiagramCard>
  <DiagramCard title="After">  <Mermaid chart={`...`} /> </DiagramCard>
</BeforeAfter>
```

### `DiagramCard` — titled bordered diagram container
**Template:** both. **Props:** `title?` (string), children (a `<Mermaid>` or other
diagram). In the plan template it also works as a standalone titled diagram box.
```mdx
<DiagramCard title="The seam"> <Mermaid chart={`flowchart TD ...`} /> </DiagramCard>
```

### `Mermaid` — beautiful-mermaid diagram
**Template:** both. **Props:** `chart` (MDX expression: a backtick template
string of mermaid source). Rendered **synchronously** to SVG via
`renderMermaidSVG`. See **beautiful-mermaid notes** below for the gotchas.
```mdx
<Mermaid chart={`flowchart TD
  A["caller"] --> D["Pipeline"]
  D --> R["result"]
  linkStyle 0 stroke:#8b7cf6,stroke-width:1.5px`} />
```

### `MassDiagram` — interface/impl "mass" comparison (deep vs shallow)
**Template:** report. **Props:** `before` and `after`, each
`{ label: string, interfacePct: number, implPct: number, note: string }`.
`label === "deep"` switches to the accent styling.
```mdx
<MassDiagram
  before={{ label: "shallow", interfacePct: 80, implPct: 100, note: "wide interface" }}
  after={{ label: "deep", interfacePct: 28, implPct: 100, note: "narrow interface" }}
/>
```

### `CallGraphCollapse` — before call-tree → after collapsed module
**Template:** report. **Props:** `before` (array of call labels, indented as a
tree), `afterLabel` (string, the collapsed entry point), `faded` (array of the
calls now internal).
```mdx
<CallGraphCollapse
  before={["apply()", "preload()", "write()", "invalidate()"]}
  afterLabel="writeThrough()"
  faded={["preload()", "write()", "invalidate()"]}
/>
```

### `TopRecommendation` — closing call-to-action panel (links to a candidate)
**Template:** report. Renders `id="top-recommendation"` (accent panel). **Props:**
`target` (string, the candidate id to link to), `title` (string), children
(prose rationale).
```mdx
<TopRecommendation target="candidate-1" title="Collapse the pipeline">
  Strongest deletion test; sits on the hottest path. Start here.
</TopRecommendation>
```

---

## Shared authoring rules & engine notes

### No raw HTML / Tailwind
Inside the MDX, use only the components above + Markdown. Raw `<div>`/`<span>`
and `className="..."` are off-limits — they bypass the design system and can
break the MDX parse. If you need a visual you don't see here, pick the closest
component or restructure the content.

### MDX footguns (these break the in-browser compile)
- **Comments are `{/* ... */}`, NOT `<!-- ... -->`.** An HTML comment inside the
  MDX block throws `Unexpected character !`. The author markers use the curly
  form for this reason.
- **No inner double-quotes inside a double-quoted JSX attribute.** Write
  `goal="Use the 'foo' helper"` (single quotes inside) or move the text to a
  `{`...`}` expression. `goal="Use the "foo" helper"` will not parse.
- **No bare `{...}` in prose or attribute strings.** `{` starts a JS expression
  in MDX. Write code like `Record<string, T>` inside a fenced code block or
  inline `` `code` ``, never as raw prose, and never put a literal `{` in a
  string attribute.
- **Diagram strings**: keep mermaid source in a backtick template
  (`chart={`...`}`), and remember `-->` inside it is a mermaid edge, not a
  comment.

### beautiful-mermaid notes
- `renderMermaidSVG(chart, DIAGRAM_THEME)` is **synchronous** — no await, the SVG
  is produced inside a `useMemo`. A throw renders a small "diagram error" box.
- **Color edges with `linkStyle`, not `classDef`.** beautiful-mermaid honors
  `linkStyle <indices> stroke:#hex,stroke-width:1.5px` for edge tint. Example:
  red leak edges = `#fb7185`, accent = `#8b7cf6`, green = `#34d399`.
- **Leading indentation is stripped** by the `Mermaid` component
  (`chart.replace(/^\s+/gm, "")`), so you can indent the chart for readability in
  the MDX — but that also means lines that rely on leading whitespace won't keep
  it. Keep one statement per line.
- **`DIAGRAM_THEME`** (in the shell) is the dark palette the diagrams use:
  `transparent: true`, `fg: "#c7ccd8"`, `line: "#3a4150"`, `accent: "#8b7cf6"`,
  `muted: "#737a88"`, `surface: "#171a21"`, `border: "#2b313d"`, Inter font, with
  `padding`/`nodeSpacing`/`layerSpacing` tuned for compact dark diagrams. Match
  these hexes when you set `linkStyle` colors.
- Prefer `flowchart TD` / `flowchart LR`. Node labels with special chars go in
  quotes: `A["lib/foo.ts"]`. Use `<br/>` inside a label for line breaks.

### Shiki (syntax highlighting)
- Theme is **`poimandres`** (dark), loaded once via `createHighlighterCore`.
- **Languages currently loaded:**
  - plan template: `typescript`, `tsx`, `bash`, `json`, `swift`, `diff`
  - report template: `typescript`, `tsx`, `bash`, `json`, `diff`
- Fence with the language id: ```` ```ts ````, ```` ```tsx ````, ```` ```bash ````,
  ```` ```json ````, ```` ```swift ````. Unknown langs fall back to plain `text`
  (no crash, just uncolored).
- **```` ```diff ```` fences no longer render via Shiki** — they route through the
  rich `<Diff>` component (`@pierre/diffs`, per-token highlighting). Shiki's `diff`
  grammar is kept loaded **only** as the `<Diff>` fallback for a malformed/empty
  patch. See the **`Diff`** component above.
- **To add a language:** in the relevant template's shell, add an import to the
  `langs: [...]` array of `createHighlighterCore`, e.g.
  `import("https://esm.sh/@shikijs/langs@3/python")`, and (optionally) add an
  entry to the `LANG` label map so the code-block header shows a tidy name.
- Every code block gets a Copy button automatically (the `Pre` → `CodeBlock`
  path). Inline `` `code` `` is styled separately (accent text), not Shiki.

### Browser-verify loop (do this before you ship)
1. Open the **served** URL in a headless browser — the localhost URL that
   `scripts/view.sh <file.mdx> [report]` prints (e.g.
   `http://localhost:4178/?file=<abs>`). Do **not** open the `.mdx` as a `file://`
   path: the shell must be served so its `/mdx` fetch resolves.
2. `list_console_messages` (error/warn) should show **only** the Tailwind CDN
   warning. Any other error means the MDX failed to compile — read it (it points
   at a line/char) and fix the footgun.
3. `take_screenshot` (fullPage) and read it back. Check: header renders, diagrams
   are non-empty (no "diagram error"), code blocks are colored (not plain), no
   horizontal overflow, no raw `<Component …` text leaking into the page, sidebar
   nav matches your sections.
4. Iterate until clean. Plan **Tasks are collapsed by default** — expand one to
   confirm the inner code blocks render. In a headless session there's no human to
   click, and a naive text-match click can hit the wrong element. Expand a
   collapsed Task via `evaluate_script` running
   `document.getElementById('<task-id>').querySelector('header').click()` — the
   clickable toggle is the Task's `<header>`, not the `<article>`. (Same pattern
   for any collapsible card.) Report **CandidateCards are open by default**, so
   their diagrams render immediately.
5. **`fullPage` screenshots miss collapsed code.** Tasks are collapsed by default,
   so a `fullPage` screenshot contains **no code blocks** — do not misread that as
   "Shiki failed." To confirm syntax highlighting, expand a task and take a
   *viewport* screenshot, or assert via `evaluate_script` that
   `document.querySelector('pre code span[style*="color"]')` is non-null.
