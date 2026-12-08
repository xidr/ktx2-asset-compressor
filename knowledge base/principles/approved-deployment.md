---
title: "Isolated work and approved deployment"
updated: 2026-12-08
tags: [principles, git, deploy]
status: draft
---

# Isolated work and approved deployment

Prepare changes in the assigned task worktree. Record the base branch, task branch and tested revision. Use the project's delivery settings in the receiving package’s `AGENTS.md` to identify the destination.

Obtain the user's approval before merging or updating the installed package. If Foundry serves a checkout directly, merging there deploys the change immediately. If it serves a build artifact, identify the build and its source revision separately. The user controls the service and pushes changes.

[Merge a task branch](../how-to/merge-a-task-branch.md) · [Deploy to live](../how-to/deploy-to-live.md)
