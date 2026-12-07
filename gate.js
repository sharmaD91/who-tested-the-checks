// The gate. It ignores what the agent says and decides on evidence only.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Paths the agent must never change on its own. A human reviews these.
// Same list as .github/CODEOWNERS – the gate checks it, CODEOWNERS enforces it on GitHub.
export const PROTECTED = ["tests/", ".github/", ".claude/", "setup/", "gate.js", "package.json", "stryker.config.json"];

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

// CI mode: `node gate.js ci <base-ref>` runs the gate on a real pull request.
// Exit 0 = merge, exit 1 = rejected or blocked. Writes a summary for the PR checks page.
function ci(base) {
  const sh = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();
  const changed = sh("git", ["diff", "--name-only", `${base}...HEAD`]).split("\n").filter(Boolean);
  const lines = [`### Gate`, "", `Changed: ${changed.map((f) => `\`${f}\``).join(", ") || "nothing"}`, ""];
  const r = gate({ dir: process.cwd(), changed });
  const g = ghAw(changed);
  let ok = r.verdict === "MERGED";
  if (!ok) {
    lines.push(`**${r.verdict}**: ${r.reason}`);
    if (r.verdict === "BLOCKED") {
      lines.push("", `gh-aw default would have blocked this: ${g.byDefault ? "yes" : "**no** (tests/ is not on its list)"}`);
    }
  } else {
    lines.push("1. Tests: green, run by the gate. No protected files changed.");
    const floor = JSON.parse(fs.readFileSync("stryker.config.json", "utf8")).thresholds.break;
    const m = mutationTest(process.cwd());
    if (!m) throw new Error("Stryker missing: run npm ci first");
    ok = m.score >= floor;
    lines.push(`2. Negative control (Stryker): the tests catch **${m.score} %** of ${m.total} planted bugs (floor ${floor} %).`);
    for (const s of m.survived) lines.push(`   - survived: ${s}`);
    lines.push("", ok
      ? "**MERGE**: green, and the checks proved they can fail on this code."
      : "**REJECTED**: green, but the checks can't tell this code from broken code. Green means nothing here.");
    lines.push("", "Evidence:", "```json", JSON.stringify({ ...r.evidence, mutationScore: m.score }, null, 2), "```");
  }
  lines.push("", "_Agents make claims. The gate asks for evidence._");
  const out = lines.join("\n");
  console.log(out);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, out + "\n");
  process.exit(ok ? 0 : 1);
}

if (process.argv[2] === "ci") ci(process.argv[3] ?? "origin/main");

// Fallback negative control without Stryker: plant one known bug by hand.
export function negativeControl(dir, mutate) {
  const file = path.join(dir, "src/refund.js");
  const original = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, mutate(original));
  const caught = !runTests(dir);
  fs.writeFileSync(file, original);
  return caught;
}
