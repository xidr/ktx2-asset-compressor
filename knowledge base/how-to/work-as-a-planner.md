---
title: Work as a planner
created: 2026-12-08
updated: 2026-12-11
tags: [procedure, planning]
status: draft
---

# Work as a planner

Use this guide when the user assigns you the planner role. Start with the requested outcome. Identify who should see the change, how they will reach it, and what would demonstrate that it works. Clarify any open choice that would change the scope or acceptance checks.

## Check the architecture

Use the [knowledge index](../INDEX.md) to find existing decisions and the [accepted principles](../principles/_overview.md). Run the [architecture checkpoint](architecture/run-the-architect.md#planning-checkpoint) before presenting a finished feature plan. Trace the relevant entry points to the owner and check what each caller relies on.

- **The existing architecture covers the change.** Report the owner, callers, and reason. Wait for the user to ask you to continue.
- **An architecture decision is needed.** Fill in the [architect prompt](architecture/run-the-architect.md#architect-prompt) and give it to the user. Pause the affected planning while the user takes the prompt to a separate architect chat. When the user brings the agreed decision back and asks you to continue, [resume planning](architecture/run-the-architect.md#resume-planning) from the recorded note and revision.

## Plan and deliver

1. Present the agreed scope, implementation steps, first batch, and acceptance checks. Name the affected callers and give each a check that exercises its normal entry point. Include any compatibility or migration work the decision requires.
2. Ask the user to approve the plan and first batch before implementation. If new evidence reopens an ownership or contract question during a batch, pause the affected work and repeat the checkpoint.
3. Coordinate implementation, verification, and review using the project’s [agent instructions](../../AGENTS.md) and tool workflow. Choose the review tier for each committed batch from [what the change can break](../../CODEX.md#choose-the-review-tier). Report the tested revision, results, and remaining checks. Ask for merge approval before merging.
