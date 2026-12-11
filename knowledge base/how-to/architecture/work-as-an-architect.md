---
title: Work as an architect
created: 2026-12-07
updated: 2026-12-11
tags: [procedure, architecture]
status: draft
---

# Work as an architect

## When to use

Start here when acting as the project architect. The architect establishes who owns a behavior, what callers can rely on, where data and authority change hands, and how those agreements can be verified. Builders choose local implementation details within the agreed contracts.

Use the [architect model and launch command](../../../AGENTS.md#commands) for the assignment.

## Choose the assignment

| If the user needs… | Follow |
|---|---|
| A target design for a new Foundry system, module, subsystem, or workflow | [Design a new architecture](design-a-new-architecture.md) |
| A map of behavior that already exists in code | [Document an existing architecture](document-existing-architecture.md) |
| An assessment of whether existing architecture notes are accurate, complete enough, and usable | [Review architecture documentation](review-architecture-documentation.md) |
| A decision about ownership or a shared contract raised at a feature checkpoint | [Resolve a planner’s architecture question](resolve-a-planner-architecture-question.md) |

## Workflow

1. Identify the assignment, its scope, and the decision or artifact the user needs. Record the source revision when the work makes claims about existing behavior.
2. Read the [architecture overview](../../architecture/_overview.md) and the [accepted principles](../../principles/_overview.md) relevant to the assignment. Follow existing entries to their owners, callers, and evidence.
3. Use the procedure above that matches the assignment. Trace code to establish current behavior. When several designs are possible, explain their consequences and settle the choice with the user before recording it as approved.
4. Put the result in the note that owns the subject. Update the relevant index and link any dated decision that explains why the design was chosen. [Write notes](../write-notes.md)
5. Return the result with its scope, location, revision, and remaining questions. For a planner handoff, include the decision and the checks the planner should carry into the feature plan.

## What belongs at the architecture root

Start at the [architecture task index](../../architecture/_overview.md#task-index). It lists each root note and the question it answers. Use the [package map](../../architecture/current-system-map.md) for the package boundary. Keep shared contracts in the subject note for component ownership, Foundry integration, rules, state, or compatibility. Record evidence about shipped behavior in the [implementation baseline](../../architecture/migration-baseline.md) and agreed changes in the [delivery plan](../../architecture/architecture-delivery-plan.md).

## Diagram levels and locations

Choose the level that answers the reader’s question. Register the diagram in its level index and link back to the parent view.

| Level | Reader’s question | Folder under `knowledge base/architecture/diagrams/` |
|---|---|---|
| 1 · System or module | Where does the package fit among users, Foundry, and other packages? | [01-system/](../../architecture/diagrams/01-system/_overview.md) |
| 2 · Subsystem | Which component owns the responsibility and where does it hand off work? | [02-subsystems/](../../architecture/diagrams/02-subsystems/_overview.md) |
| 3 · Workflow | How does one action reach its observable outcome? | [03-workflows/](../../architecture/diagrams/03-workflows/_overview.md) |
| 4 · Component implementation | Which symbols, decisions and state changes deliver the contract to the caller? | [04-component-implementation/](../../architecture/diagrams/04-component-implementation/_overview.md) |

## Check it worked

A reader can start at the relevant overview, find the owner or diagram that answers their question, and tell whether it describes shipped behavior, an approved target, or an open question. A planner or builder receiving a decision can identify the affected callers and how to verify their obligations.
