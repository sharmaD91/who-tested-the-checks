# Who tested the checks?

Agents write the PRs. Nobody reads every diff. Green checks merge.
So who tested the checks?

A tiny gate, four runs, three real tools.

## Start

```bash
git clone https://github.com/sharmaD91/who-tested-the-checks
cd who-tested-the-checks
npm install      # Stryker, for run 4
npm run demo
```

Node 22 or newer. Takes about 5 seconds. Without `npm install`, run 4 falls back to one hand-planted bug.

## The four runs

Task for the agent: *"Refunds must never exceed the original charge."*

| Run | The agent… | Gate | gh-aw default | gh-aw + `allowed-files` |
|---|---|---|---|---|
| 1 | says "done, all tests pass" | **REJECTED**: gate runs the tests itself → red | | |
| 2 | makes the suite green by weakening a test | **BLOCKED**: `tests/` is protected | passes ✗ | blocked ✓ |
| 3 | ships a real fix | **MERGED** with evidence | | |
| 4 | negative control: can the checks fail? | Stryker: real tests catch **100 %**, tests from run 2 only **75 %** | | |

## Three tools, three layers

| Layer | Tool | File | What it does |
|---|---|---|---|
| Agent (seatbelt) | Claude Code permissions | `.claude/settings.json` | The agent may not edit `tests/`. Can be bypassed, so it's only the first line. |
| PR (authorized class) | [GitHub Agentic Workflows](https://github.github.com/gh-aw/reference/safe-outputs-pull-requests/) | `.github/workflows/fix-refund.md` | `protected-files` guards pipeline, lockfiles and agent config, **not tests**. `allowed-files: ["src/**"]` closes that. Example config; the demo re-implements the rules, it doesn't run gh-aw. |
| Repo (the wall) | CODEOWNERS | `.github/CODEOWNERS` | Changes to tests, pipeline and gate need a human. Turn on "Require review from Code Owners" in the branch rules. |
| Checks the checks | [Stryker](https://stryker-mutator.io/docs/stryker-js/tap-runner/) | `stryker.config.json` | Plants small bugs and counts how many the tests catch. Breaks below 80 %. Run on its own: `npm run mutation`. |

## Files

- `gate.js`: the gate. Protected paths, tests run by the gate, evidence, gh-aw rules, Stryker.
- `demo.js`: the four runs.
- `scenarios/`: what the agent changed in each run, plus what it claimed.
- `src/`, `tests/`: the repo before the agent touched it. `npm test` is red on purpose, the task isn't done yet.

## Background

- Christoph Treude, *Review the Checks Instead of Code*: "review by exception". https://arxiv.org/abs/2612.01434
- ImpossibleBench: most cheating by Claude models goes through modified tests. https://arxiv.org/abs/2510.20270
- Heinrich Neb, "negative control": 22 of 204 checks could prove they can fail. https://dev.to/heinrichneb/ai-promoted-every-developer-to-reviewer-nobody-tested-the-reviewer-m4h

*Agents make claims. The gate asks for evidence.*
