---
title: "Check and commit a package change"
updated: 2026-12-08
tags: [git, testing, workflow]
status: draft
---

# Check and commit a package change

## Codex checks

In the assigned package checkout, use the commands listed in its `AGENTS.md`. Apply each row that matches the change. Record what you ran, the result, the tested revision, and any check still pending.

| Change | Evidence for the batch |
|---|---|
| Package behavior, rules, tests or shared tooling | Exercise each affected entry point. Run the configured full suite before batch review and the applicable lint checks. For a bug, demonstrate the failure before and success after the fix. |
| Pack sources, builders or translations | Run the project's build and validation steps for the affected content. Inspect the emitted pack or translated entries. |
| Markdown | Run the knowledge checks in the receiving project’s authoring guide and follow changed routes from its agent entry point. |
| Codex role settings | Parse the changed TOML profiles and check the effective model, effort and compaction settings. When a CLI launcher is configured, exercise its argument forwarding. |
| Behavior observable only in Foundry | Use the [live procedure](run-live-foundry-checks/run-live-foundry-checks.md) on the authorized build and record the role, action and result. |

After a rebase or deployment, reuse a result only when its files, dependencies and execution environment are equivalent. Rerun affected checks and identify any behavior that still requires the installed build.

## Details

Use the project's commit conventions. Inspect the staged diff and record the tested commit. Follow [regression evidence](../principles/regression-evidence.md) for fixes and [merge a task branch](merge-a-task-branch.md) for delivery.
