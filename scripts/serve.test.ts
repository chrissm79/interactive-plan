import { describe, expect, test } from "bun:test";
import { resolveAnswersPath, resolveMdxPath } from "./serve";

describe("resolveMdxPath", () => {
  test("accepts an .mdx under the root", () => {
    expect(resolveMdxPath("/root", "/root/docs/plans/a.mdx")).toBe("/root/docs/plans/a.mdx");
  });

  test("normalizes a path that stays inside the root", () => {
    expect(resolveMdxPath("/root", "/root/docs/../docs/plans/a.mdx")).toBe(
      "/root/docs/plans/a.mdx",
    );
  });

  test("rejects traversal outside the root", () => {
    expect(() => resolveMdxPath("/root", "/root/../etc/passwd.mdx")).toThrow("outside sandbox");
  });

  test("rejects a path that merely shares a prefix with the root", () => {
    // "/rootkit/..." must not be treated as inside "/root".
    expect(() => resolveMdxPath("/root", "/rootkit/a.mdx")).toThrow("outside sandbox");
  });

  test("rejects a non-.mdx extension", () => {
    expect(() => resolveMdxPath("/root", "/root/docs/plans/a.html")).toThrow("not an .mdx");
  });

  test("rejects an empty path", () => {
    expect(() => resolveMdxPath("/root", "")).toThrow("no path given");
  });
});

describe("resolveAnswersPath", () => {
  test("maps a sandboxed .mdx to its .answers.json sibling", () => {
    expect(resolveAnswersPath("/root", "/root/docs/plans/a.mdx")).toBe(
      "/root/docs/plans/a.answers.json",
    );
  });

  test("inherits the sandbox guard (traversal rejected)", () => {
    expect(() => resolveAnswersPath("/root", "/root/../etc/passwd.mdx")).toThrow("outside sandbox");
  });

  test("inherits the extension guard (non-.mdx rejected)", () => {
    expect(() => resolveAnswersPath("/root", "/root/a.json")).toThrow("not an .mdx");
  });
});
