#!/usr/bin/env bun
// Headless screenshot for the interactive-plan agent loop: a served plan URL ->
// a full-page PNG, with NO visible window (so Chrome never steals the user's
// focus while the agent is still validating). Console errors / exceptions are
// printed to stderr so the agent can catch MDX compile failures without a UI.
//
//   bun shoot.ts <url> [out.png] [--expand] [--width N]
//
// It launches a private headless Chrome (its own temp profile + debug port, so
// it is isolated from your real browser), drives it over the Chrome DevTools
// Protocol, waits for the in-browser MDX compile to finish, optionally expands
// every Task, and writes the PNG. Prints the PNG path on stdout.
//
// Zero dependencies beyond Bun + a Chrome/Chromium binary. Prefer the
// agent-browser skill when it is available; this is the universal fallback.

import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const url = argv.find((a) => /^https?:\/\//.test(a));
const out = argv.find((a) => /\.png$/i.test(a)) ?? join(tmpdir(), "interactive-plan-shot.png");
const expand = argv.includes("--expand");
const wi = argv.indexOf("--width");
const width = wi >= 0 && argv[wi + 1] ? Number(argv[wi + 1]) : 1280;

if (!url) {
  console.error("usage: bun shoot.ts <url> [out.png] [--expand] [--width N]");
  process.exit(2);
}

function findChrome(): string {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const macApps = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ];
  for (const p of macApps) if (existsSync(p)) return p;
  for (const name of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "brave-browser", "microsoft-edge"]) {
    const p = Bun.which(name);
    if (p) return p;
  }
  throw new Error("no Chrome/Chromium found. Set CHROME_PATH, or use the agent-browser skill instead.");
}

const chrome = findChrome();
const profile = mkdtempSync(join(tmpdir(), "ip-shoot-"));
const proc = Bun.spawn(
  [
    chrome,
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--mute-audio",
    `--window-size=${width},900`,
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "about:blank",
  ],
  { stdout: "ignore", stderr: "ignore", stdin: "ignore" },
);

let cleaned = false;
const cleanup = () => {
  if (cleaned) return;
  cleaned = true;
  try { proc.kill(); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
const die = (msg: string) => { console.error(msg); cleanup(); process.exit(1); };
process.on("SIGINT", () => { cleanup(); process.exit(1); });

// Chrome writes the chosen debug port (line 1) and the browser WS path (line 2)
// to DevToolsActivePort once it is listening.
const portFile = join(profile, "DevToolsActivePort");
async function browserWsUrl(): Promise<string> {
  for (let i = 0; i < 200; i++) {
    if (existsSync(portFile)) {
      const [port, path] = readFileSync(portFile, "utf8").split("\n");
      if (port && path) return `ws://127.0.0.1:${port.trim()}${path.trim()}`;
    }
    await Bun.sleep(50);
  }
  throw new Error("headless Chrome did not expose a debugging port in time");
}

// Minimal CDP client over the browser-level WebSocket (flatten mode → sessionId).
function connect(wsUrl: string) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map<number, (m: any) => void>();
  const listeners: Array<(m: any) => void> = [];
  const ready = new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error("could not connect to headless Chrome"));
  });
  ws.onmessage = (ev) => {
    const m = JSON.parse(typeof ev.data === "string" ? ev.data : "{}");
    if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
    else for (const l of listeners) l(m);
  };
  const send = (method: string, params: any = {}, sessionId?: string) =>
    new Promise<any>((res) => {
      const myId = ++id;
      pending.set(myId, res);
      ws.send(JSON.stringify({ id: myId, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  return { ready, send, on: (l: (m: any) => void) => listeners.push(l), close: () => ws.close() };
}

let cdp: ReturnType<typeof connect>;
try {
  cdp = connect(await browserWsUrl());
  await cdp.ready;
} catch (e) {
  die(String((e as Error).message || e));
}
cdp = cdp!;

// Collect console errors + uncaught exceptions to report (skip the known Tailwind
// CDN production warning, which is expected and not an MDX problem).
const problems: string[] = [];
cdp.on((m) => {
  if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning")) {
    const text = (m.params.args || []).map((a: any) => a.value ?? a.description ?? a.unserializableValue ?? "").join(" ");
    if (!/cdn\.tailwindcss\.com should not be used in production/.test(text)) problems.push(`[console.${m.params.type}] ${text}`.trim());
  } else if (m.method === "Runtime.exceptionThrown") {
    const d = m.params.exceptionDetails;
    problems.push(`[exception] ${d?.exception?.description || d?.text || "unknown"}`.split("\n")[0]);
  }
});

const target = await cdp.send("Target.createTarget", { url: "about:blank" });
const targetId = target.result.targetId;
const attach = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
const sessionId = attach.result.sessionId;
const S = (method: string, params?: any) => cdp.send(method, params, sessionId);

await S("Page.enable");
await S("Runtime.enable");
await S("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
await S("Page.navigate", { url });

async function evalBool(expr: string): Promise<boolean> {
  const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true });
  return !!r?.result?.result?.value;
}

// Wait for the in-browser compile: the MDX is rendered once <main h1> exists and
// the "Compiling plan…" placeholder is gone. Also stop early on the error page.
const deadline = Date.now() + 20000;
let ready = false;
while (Date.now() < deadline) {
  if (await evalBool("!!document.querySelector('main h1, .text-rose-400') && !/Compiling plan/.test(document.body.innerText||'')")) {
    ready = true;
    break;
  }
  await Bun.sleep(200);
}
if (!ready) console.error("warning: page did not finish compiling within 20s — capturing anyway");

if (expand) {
  await S("Runtime.evaluate", { expression: "document.querySelectorAll('main article[id] > header').forEach(h => h.click())" });
  await Bun.sleep(400);
}
await Bun.sleep(500); // settle fonts / Shiki / mermaid

// Full-page capture sized to the rendered content.
const sizeR = await S("Runtime.evaluate", {
  expression: "JSON.stringify({w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})",
  returnByValue: true,
});
const { w, h } = JSON.parse(sizeR.result.result.value);
const shot = await S("Page.captureScreenshot", {
  format: "png",
  captureBeyondViewport: true,
  clip: { x: 0, y: 0, width: Math.max(w, width), height: Math.min(h, 24000), scale: 1 },
});
writeFileSync(out, Buffer.from(shot.result.data, "base64"));

cdp.close();
cleanup();

if (problems.length) {
  console.error(`\n${problems.length} console problem(s) — the MDX may have failed to compile:`);
  for (const p of problems.slice(0, 20)) console.error("  " + p);
}
console.log(out);
process.exit(problems.length ? 3 : 0);
