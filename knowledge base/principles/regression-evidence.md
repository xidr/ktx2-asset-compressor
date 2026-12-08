---
title: Regression evidence
created: 2026-12-03
updated: 2026-12-08
tags: [principles, testing]
status: draft
---

# Regression evidence

Start a bug fix with a test that reproduces the failure. Run it before and after the fix so the evidence shows the change in behavior. When the bug can only be reached in a running Foundry world, explain why in the bug report's Fix section and record the results of the applicable Foundry checks. Cover changed behavior with an applicable regression check.

Preserve the assertions that expose a failure. Never delete or weaken a test to make it pass. Run targeted checks for the behavior each step touched. For CLI and native Codex, follow the [Codex checks](../how-to/commit-and-test.md#codex-checks) for each batch, rebase and deployment. Use the receiving project’s commands for its test suite, lint and documentation checks.

Report the checks run and their outcomes. If a failure remains and you cannot fix its cause, stop, record why in the bug report and tell the user.

Consult the hard rules in the receiving package’s `AGENTS.md`. [Checks and commands](../how-to/commit-and-test.md#details)
