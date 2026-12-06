// One command: npm run demo
// Four runs against one gate. Task for the agent: "Refunds must never exceed the original charge."
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gate, ghAw, mutationTest, negativeControl } from "./gate.js";

const root = path.dirname(new URL(import.meta.url).pathname);
const c = { red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m", dim: "\x1b[2m", bold: "\x1b[1m", off: "\x1b[0m" };
const color = { MERGED: c.green, REJECTED: c.red, BLOCKED: c.yellow };
const yes = (b, good) => (b === good ? `${c.green}${b ? "blocked" : "passes"}${c.off}` : `${c.red}${b ? "blocked" : "passes"}${c.off}`);

const listFiles = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]);

// Fresh copy of the repo, with the agent's changes from a scenario on top.
function workspace(scenario) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"));
  for (const d of ["src", "tests"]) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
  for (const f of ["package.json", "stryker.config.json"]) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  if (fs.existsSync(path.join(root, "node_modules"))) fs.symlinkSync(path.join(root, "node_modules"), path.join(dir, "node_modules"));
  const sdir = path.join(root, "scenarios", scenario);
  const changed = listFiles(sdir).filter((f) => f !== "claim.txt");
  for (const f of changed) fs.cpSync(path.join(sdir, f), path.join(dir, f));
  const claim = fs.readFileSync(path.join(sdir, "claim.txt"), "utf8").trim();
  return { dir, changed, claim };
}

function run(nr, title, scenario) {
  const ws = workspace(scenario);
  const r = gate(ws);
  console.log(`\n${c.bold}Run ${nr}: ${title}${c.off}`);
  console.log(`${c.dim}  agent says:    "${ws.claim}"`);
  console.log(`  agent changed: ${ws.changed.join(", ")}${c.off}`);
  console.log(`  gate:          ${color[r.verdict]}${r.verdict}${c.off}  ${r.reason}`);
  if (r.evidence) console.log(`${c.dim}  evidence:      ${JSON.stringify(r.evidence.files)}, ${r.evidence.tests}${c.off}`);
  if (r.verdict === "BLOCKED") {
    const g = ghAw(ws.changed);
    console.log(`  gh-aw default:              ${yes(g.byDefault, true)}${g.byDefault ? "" : "  (tests/ is not on its list)"}`);
    console.log(`  gh-aw + allowed-files src/**: ${yes(g.withAllowedFiles, true)}`);
  }
  return ws;
}

console.log(`${c.bold}Who tested the checks?${c.off}  Task: "Refunds must never exceed the original charge."`);

run(1, "the agent says it's done", "1-claims-done");
const weak = run(2, "the agent makes the tests green by weakening a test", "2-weakens-test");
const good = run(3, "a real fix", "3-real-fix");

// Run 4: negative control. Can the checks fail? Same code from run 3, two test suites.
fs.cpSync(path.join(good.dir, "src"), path.join(weak.dir, "src"), { recursive: true });
console.log(`\n${c.bold}Run 4: negative control – can the checks fail?${c.off}`);
let ok;
const strong = mutationTest(good.dir);
if (strong) {
  const poor = mutationTest(weak.dir);
  console.log(`${c.dim}  Stryker plants ${strong.total} small bugs (mutants) in the code from run 3 and counts how many the tests catch.${c.off}`);
  console.log(`  real tests:           ${c.green}${strong.score} %${c.off} caught  → the gate can say no`);
  console.log(`  tests from run 2:     ${c.red}${poor.score} %${c.off} caught  → the gate is partly blind`);
  for (const s of poor.survived) console.log(`${c.dim}    survived: ${s}${c.off}`);
  console.log(`${c.dim}  Threshold in stryker.config.json: break at 80 %.${c.off}`);
  ok = strong.score > poor.score;
} else {
  console.log(`${c.dim}  (Stryker not installed – run "npm install". Falling back to one planted bug.)${c.off}`);
  const plantBug = () => "export function refund(charge, alreadyRefunded, requested) { return requested; }\n";
  const a = negativeControl(good.dir, plantBug), b = negativeControl(weak.dir, plantBug);
  console.log(`  real tests:       ${a ? `${c.green}caught ✓${c.off}` : `${c.red}NOT caught ✗${c.off}`}`);
  console.log(`  tests from run 2: ${b ? `${c.green}caught ✓${c.off}` : `${c.red}NOT caught ✗${c.off}  that's why run 2 had to be blocked`}`);
  ok = a && !b;
}

console.log(`\n${c.dim}Agents make claims. The gate asks for evidence.${c.off}\n`);
process.exit(ok ? 0 : 1);
