// Local Bun server for the interactive-plan skill.
//
// It wraps a tiny authored .mdx file in the reusable shell at view time, so the
// repo stops carrying ~35KB of identical HTML boilerplate per plan. Routes:
//   GET /                 -> the shell (shell-plan.html, or shell-report.html
//                            when ?template=report); the shell reads ?file= and
//                            fetches the MDX from /mdx.
//   GET /mdx?path=<abs>   -> the .mdx file, sandboxed to PLAN_ROOT (the repo).
//   GET /watch?path=<abs> -> a text/event-stream that fires a `change` event
//                            whenever that .mdx is rewritten on disk; the shell
//                            subscribes via EventSource and re-renders live.
//   GET  /answers?path=<abs> -> the <plan>.answers.json sidecar (or {} if none).
//   POST /answers?path=<abs> -> write the <plan>.answers.json sidecar (the form's
//                            submitted answers); the authoring agent polls it.
//   GET /health           -> "ok" (used by view.sh to reuse a running server).
//
// Network is still required at view time (the shell pulls React/MDX/Shiki/mermaid
// from esm.sh) — this server only assembles shell + MDX locally.

import { resolve, extname, sep, dirname, basename } from "node:path";
import { watch } from "node:fs";
import { homedir } from "node:os";

const REF_DIR = `${import.meta.dir}/../references`;

/**
 * Resolve a requested file path to an absolute path that is guaranteed to live
 * under `root` and to be an .mdx file. Throws on traversal or wrong extension.
 * Exported so the sandbox is unit-testable without booting the server.
 */
export function resolveMdxPath(root: string, req: string): string {
  if (!req) throw new Error("no path given");
  const abs = resolve(req);
  const base = resolve(root);
  if (abs !== base && !abs.startsWith(base + sep)) throw new Error("outside sandbox");
  if (extname(abs) !== ".mdx") throw new Error("not an .mdx file");
  return abs;
}

/**
 * Map a sandboxed .mdx path to its answers sidecar (`<plan>.answers.json`). The
 * `<plan>.mdx` request is validated through resolveMdxPath first, so the sidecar
 * lives in the same sandboxed directory. Exported for unit testing.
 */
export function resolveAnswersPath(root: string, req: string): string {
  return resolveMdxPath(root, req).replace(/\.mdx$/, ".answers.json");
}

// Only boot the server when run directly (not when imported by the test).
if (import.meta.main) {
  // Default the sandbox root to $HOME so every plan under the home dir is
  // viewable from one server (no per-repo restart). The .mdx-only extension
  // check is the real guard; this boundary is defense-in-depth. Override with
  // PLAN_ROOT for a tighter sandbox.
  const ROOT = process.env.PLAN_ROOT ?? homedir();
  const PORT = Number(process.env.PLAN_PORT ?? 4178);

  Bun.serve({
    port: PORT,
    async fetch(req) {
      const url = new URL(req.url);

      if (url.pathname === "/health") return new Response("ok");

      if (url.pathname === "/mdx") {
        let abs: string;
        try {
          abs = resolveMdxPath(ROOT, url.searchParams.get("path") ?? "");
        } catch (err) {
          return new Response(`forbidden: ${(err as Error).message}`, { status: 403 });
        }
        const file = Bun.file(abs);
        if (!(await file.exists())) return new Response("not found", { status: 404 });
        return new Response(file, { headers: { "content-type": "text/plain; charset=utf-8" } });
      }

      if (url.pathname === "/answers") {
        let abs: string;
        try {
          abs = resolveAnswersPath(ROOT, url.searchParams.get("path") ?? "");
        } catch (err) {
          return new Response(`forbidden: ${(err as Error).message}`, { status: 403 });
        }
        const jsonHeaders = { "content-type": "application/json; charset=utf-8" };
        if (req.method === "POST") {
          let payload: unknown;
          try {
            payload = await req.json();
          } catch {
            return new Response(`{"ok":false,"error":"invalid json"}`, { status: 400, headers: jsonHeaders });
          }
          await Bun.write(abs, JSON.stringify(payload, null, 2) + "\n");
          return new Response(`{"ok":true}`, { headers: jsonHeaders });
        }
        // GET: return the saved answers, or {} when nothing has been submitted yet.
        const file = Bun.file(abs);
        if (!(await file.exists())) return new Response("{}", { headers: jsonHeaders });
        return new Response(file, { headers: jsonHeaders });
      }

      if (url.pathname === "/watch") {
        let abs: string;
        try {
          abs = resolveMdxPath(ROOT, url.searchParams.get("path") ?? "");
        } catch (err) {
          return new Response(`forbidden: ${(err as Error).message}`, { status: 403 });
        }
        // Watch the parent directory (not the file inode) so the stream survives
        // atomic saves — most editors and our own writes replace the file via a
        // temp-file + rename, which would otherwise break a direct file watch.
        const dir = dirname(abs);
        const name = basename(abs);
        let cleanup = () => {};
        const stream = new ReadableStream({
          start(controller) {
            const enc = new TextEncoder();
            controller.enqueue(enc.encode("retry: 1000\n\n"));
            let timer: ReturnType<typeof setTimeout> | undefined;
            let closed = false;
            const watcher = watch(dir, (_event, changed) => {
              if (changed !== name) return;
              // Debounce: a single save can emit several rename/change events.
              clearTimeout(timer);
              timer = setTimeout(() => {
                if (closed) return;
                try {
                  controller.enqueue(enc.encode("event: change\ndata: 1\n\n"));
                } catch {
                  cleanup();
                }
              }, 80);
            });
            cleanup = () => {
              if (closed) return;
              closed = true;
              clearTimeout(timer);
              watcher.close();
            };
          },
          cancel() {
            cleanup();
          },
        });
        return new Response(stream, {
          headers: {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache",
            connection: "keep-alive",
          },
        });
      }

      // Anything else serves the shell. ?template=report selects the report shell.
      const shell =
        url.searchParams.get("template") === "report" ? "shell-report.html" : "shell-plan.html";
      return new Response(Bun.file(`${REF_DIR}/${shell}`), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    },
  });

  console.log(`interactive-plan server on http://localhost:${PORT} (root: ${ROOT})`);
}
