---
# GitHub Agentic Workflow (gh-aw). Example config, not run by this demo.
# Compile with: gh aw compile   (needs the gh-aw extension and an engine secret)
on:
  issues:
    types: [labeled]
engine: claude
permissions: read-all
safe-outputs:
  create-pull-request:
    protected-files: request-review   # default: pipeline, lockfiles, agent config
    allowed-files:
      - "src/**"                      # the "authorized class": agent may only touch src/
---
# Fix refund

Fix the issue in `src/`. Do not change tests. If a test looks wrong, say so in the PR description.
