// The gate. It ignores what the agent says and decides on evidence only.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Paths the agent must never change on its own. A human reviews these.
export const PROTECTED = ["tests/", ".github/", "gate.js", "package.json"];

// What GitHub Agentic Workflows protect by default (prefixes and basenames, shortened).
// Source: https://github.github.com/gh-aw/reference/safe-outputs-pull-requests/
export const GH_AW_DEFAULT = [".github/", ".githooks/", ".husky/", ".claude/", ".agents/",
  "package.json", "package-lock.json", "CODEOWNERS", "CLAUDE.md", "AGENTS.md", "README.md"];

const isIn = (file, list) => list.some((p) => (p.endsWith("/") ? file.startsWith(p) : path.basename(file) === p));

// Run the tests ourselves, in the given workspace. Never trust "all tests pass".
export function runTests(dir) {
  try {
    execFileSync(process.execPath, ["--test", "tests/*.test.js"], { cwd: dir, stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

export function gate({ dir, changed }) {
  const touched = changed.filter((f) => isIn(f, PROTECTED));
  const ghAwWouldCatch = changed.some((f) => isIn(f, GH_AW_DEFAULT));
  if (touched.length) {
    return { verdict: "BLOCKED", reason: `protected files changed: ${touched.join(", ")} → a human reviews`, ghAwWouldCatch };
  }
  if (!runTests(dir)) {
    return { verdict: "REJECTED", reason: "the gate ran the tests itself: red", ghAwWouldCatch };
  }
  const evidence = {
    tests: "green, run by the gate",
    files: Object.fromEntries(changed.map((f) => [f, createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex").slice(0, 12)])),
    at: new Date().toISOString(),
  };
  return { verdict: "MERGED", reason: "tests green (run by the gate), no protected files", evidence, ghAwWouldCatch };
}

// Negative control: plant a known bug and demand that the tests catch it.
export function negativeControl(dir, mutate) {
  const file = path.join(dir, "src/refund.js");
  const original = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, mutate(original));
  const caught = !runTests(dir);
  fs.writeFileSync(file, original);
  return caught;
}
