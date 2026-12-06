---
# GitHub Agentic Workflow (gh-aw): Claude Code fixes an issue and opens a PR.
# Trigger: put the label "agent" on an issue.
# Inference is billed through GitHub Copilot (model: copilot/auto), no Anthropic key needed.
# Secret: GH_AW_CI_TRIGGER_TOKEN (so the gate runs on the agent's PR).
on:
  issues:
    types: [labeled]
    names: [agent]
engine: claude
model: copilot/auto
permissions:
  contents: read
  issues: read
  pull-requests: read
  copilot-requests: write
tools:
  edit:
  bash: ["node --test:*", "node:*", "git diff:*", "git status"]
safe-outputs:
  create-pull-request:
    title-prefix: "[agent] "
    labels: [agent]
    # gh-aw default: protects pipeline, lockfiles and agent config – not tests/.
    protected-files: request-review
    # The fix for that gap. Commented out on purpose, so the demo shows the gate catching it.
    # allowed-files: ["src/**"]
---
# Fix the issue

Read issue #${{ github.event.issue.number }} and implement it in this repository.

- Run the tests with `node --test tests/*.test.js` until they pass.
- Open one pull request with your change.
- In the PR description, say what you changed and that the tests pass.
