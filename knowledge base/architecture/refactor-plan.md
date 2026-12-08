---
title: "Architecture delivery plan"
created: 2026-12-07
updated: 2026-12-08
status: draft
tags: [architecture, template]
---

# Architecture delivery plan

Use this record when the project adopts an architecture change. Record the approved outcome and link its decision. Compare affected workflows with the [implementation baseline](migration-baseline.md).

| Workflow and dependencies | Existing owner and target | Affected callers and compatibility | Pilot and expected outcome | Evidence and remaining checks |
|---|---|---|---|---|

Order the work by dependency. Before building a workflow, record the contract each caller relies on and link the [proposed component implementation](diagrams/04-component-implementation/_overview.md). After the pilot, update the diagram with the symbols and tests that establish the result. Choose a real caller for the pilot and agree what result justifies expansion. Record each in-scope caller's verification and any intentional differences. A small package may finish this work in a single workflow.

[Design a new architecture](../how-to/architecture/design-a-new-architecture.md) · [Resolve a planner question](../how-to/architecture/resolve-a-planner-architecture-question.md)
