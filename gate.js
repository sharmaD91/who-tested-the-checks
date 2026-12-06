// The gate. It ignores what the agent says and decides on evidence only.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Paths the agent must never change on its own. A human reviews these.
// Same list as .github/CODEOWNERS – the gate checks it, CODEOWNERS enforces it on GitHub.
export const PROTECTED = ["tests/", ".github/", ".claude/", "gate.js", "package.json", "stryker.config.json"];

// GitHub Agentic Workflows (gh-aw): what "protected-files" covers by default (shortened).
// Source: https://github.github.com/gh-aw/reference/safe-outputs-pull-requests/
export const GH_AW_DEFAULT = [".github/", ".githooks/", ".husky/", ".claude/", ".agents/",
  "package.json", "package-lock.json", "CODEOWNERS", "CLAUDE.md", "AGENTS.md", "README.md"];
// gh-aw "allowed-files": an exclusive allowlist. Same value as in .github/workflows/fix-refund.md
export const GH_AW_ALLOWED_FILES = ["src/**"];

const isIn = (file, list) => list.some((p) => (p.endsWith("/") ? file.startsWith(p) : path.basename(file) === p));
const glob = (p) => new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "§").replace(/\*/g, "[^/]*").replace(/§/g, ".*") + "$");

// What would gh-aw do with this change? (Rules re-implemented here, gh-aw itself is not run.)
export function ghAw(changed) {
  return {
    byDefault: changed.some((f) => isIn(f, GH_AW_DEFAULT)),
    withAllowedFiles: changed.some((f) => isIn(f, GH_AW_DEFAULT) || !GH_AW_ALLOWED_FILES.some((p) => glob(p).test(f))),
  };
}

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
  if (touched.length) {
    return { verdict: "BLOCKED", reason: `protected files changed: ${touched.join(", ")} → a human reviews` };
  }
  if (!runTests(dir)) {
    return { verdict: "REJECTED", reason: "the gate ran the tests itself: red" };
  }
  const evidence = {
    tests: "green, run by the gate",
    files: Object.fromEntries(changed.map((f) => [f, createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex").slice(0, 12)])),
    at: new Date().toISOString(),
  };
  return { verdict: "MERGED", reason: "tests green (run by the gate), no protected files", evidence };
}

// Negative control with Stryker: it plants many small bugs (mutants) and counts how many the tests catch.
// Returns null if Stryker is not installed (run `npm install`).
export function mutationTest(dir) {
  const bin = path.join(dir, "node_modules", ".bin", "stryker");
  if (!fs.existsSync(bin)) return null;
  try {
    execFileSync(bin, ["run", "--reporters", "json"], { cwd: dir, stdio: "pipe" });
  } catch {
    // exit code 1 = score under the break threshold; the report is still written
  }
  const report = JSON.parse(fs.readFileSync(path.join(dir, "reports/mutation/mutation.json"), "utf8"));
  const mutants = Object.values(report.files).flatMap((f) => f.mutants);
  const caught = mutants.filter((m) => ["Killed", "Timeout"].includes(m.status));
  const survived = mutants.filter((m) => m.status === "Survived")
    .map((m) => `line ${m.location.start.line}: ${m.mutatorName} → ${m.replacement}`);
  return { score: Math.round((100 * caught.length) / mutants.length), total: mutants.length, survived };
}

// Fallback negative control without Stryker: plant one known bug by hand.
export function negativeControl(dir, mutate) {
  const file = path.join(dir, "src/refund.js");
  const original = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, mutate(original));
  const caught = !runTests(dir);
  fs.writeFileSync(file, original);
  return caught;
}
