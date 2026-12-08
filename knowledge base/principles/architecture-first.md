---
title: Architecture first
created: 2026-12-03
updated: 2026-12-07
tags: [principles, architecture, planning]
status: draft
---

# Architecture first

Start every runtime implementation with an approved architecture contract that covers the change. The planner traces the affected entry points to their current owner, compares the code with the approved contract, and identifies the contract in the plan. Cite the principles that materially affect the work and explain what they require of the design or acceptance checks. [Implementation index](../architecture/_overview.md#task-index), [principles overview](_overview.md)

Ask the user to run the architect when a contract is missing, when the contract or its ownership must change, or when evidence reveals an unresolved conflict between callers. The architect settles the owner, caller obligations and verification with the user. The planner uses the recorded decision to finish the plan and requests separate approval before implementation. [Architect workflow](../how-to/architecture/run-the-architect.md#planning-checkpoint)

Builders choose local implementation details, including private helpers, within the approved contract. If implementation reveals a contract conflict or gap, pause the affected work and return the evidence to the planner for escalation.

## Check

The plan names the approved contract and its owner, identifies affected callers and shows how the acceptance checks verify the obligations those callers rely on.
