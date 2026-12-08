---
title: "Merge a task branch"
updated: 2026-12-08
tags: [git, deploy, workflow]
status: draft
---

# Merge a task branch

1. Read the base branch and delivery destination from **What this is** in the receiving package’s `AGENTS.md`. Identify the task and destination checkouts with `git worktree list`. If Foundry serves the destination directly, include the live update in the merge approval and check the [deployment preconditions](deploy-to-live.md) before merging.
2. In the task checkout, rebase onto the agreed base as needed. Resolve conflicts while retaining both sides’ knowledge entries. Run the applicable [verification](commit-and-test.md#codex-checks) on the resulting revision. Inspect the delivery diff. Confirm `git ls-tree --name-only HEAD -- PLAN.md` prints nothing and record `git rev-parse HEAD`.
3. Check the destination branch and working tree with `git status --short --branch`. Preserve local changes. With approval, fast-forward the intended base branch using `git merge --ff-only <verified-commit>` in its checkout. If the branch diverged, revisit the candidate and its checks.
4. Confirm the destination’s `git rev-parse HEAD` matches the tested commit. For an approved live update, follow [Deploy to live](deploy-to-live.md). Report merge and deployment status separately when the package has a build or release step.
5. The user pushes. Before releasing a finished task checkout, confirm its path, branch, clean status and that the chat has moved away from it. Remove only the worktree and merged branch assigned to that task.
