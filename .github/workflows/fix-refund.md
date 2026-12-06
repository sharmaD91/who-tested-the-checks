---
# GitHub Agentic Workflow (gh-aw): a coding agent fixes an issue and opens a PR.
# Trigger: put the label "agent" on an issue.
# Engine: GitHub Copilot with a small included model, so it runs on Copilot Free (no premium requests).
# Secrets: COPILOT_GITHUB_TOKEN (PAT, Copilot Requests), GH_AW_CI_TRIGGER_TOKEN (so the gate runs on the agent's PR).
# With an Anthropic key instead: engine: claude, drop model, set ANTHROPIC_API_KEY.
on:
  issues:
    types: [labeled]
    names: [agent]
engine: copilot
model: gpt-5-mini
permissions:
  contents: read
  issues: read
  pull-requests: read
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
