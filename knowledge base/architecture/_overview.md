---
title: "Architecture"
created: 2026-12-07
updated: 2026-12-08
status: draft
tags: [architecture, template]
---

# Architecture

The module currently ships its manifest and language files. The [first conversion workflow](diagrams/03-workflows/convert-one-webp.md) follows the proposed picker, encoder and upload components through creation of a sibling texture. Use the template examples for guidance when adding the module’s implementation diagrams.

## Task index

| Reader's question | Start here |
|---|---|
| What is this package and where does it meet Foundry or another package? | [Current system or module map](current-system-map.md) |
| Which component owns a behavior, and who calls it? | [Component boundaries](component-boundaries.md) |
| How does Foundry invoke this package? What does a host system supply? | [Foundry integration](foundry-integration.md) |
| How are inputs, calculations, choices, and outcomes connected? | [Rules and resolution](rules-and-resolution.md) |
| Who may act, and what is displayed or persisted? | [State and authority](state-and-authority.md) |
| What happens to existing data or integrations when a contract changes? | [Content and compatibility](content-and-compatibility.md) |
| What has been traced at a known revision? | [Baseline and evidence](migration-baseline.md) |
| What changes are proposed, and how will each caller be verified? | [Architecture delivery plan](refactor-plan.md) |

## Diagrams

Follow a workflow to the component that delivers its contract. Level 4 shows how that component’s code produces the observable result. Add a page to the corresponding folder and link it from the level index and its parent. [Level 1 · System or module](diagrams/01-system/_overview.md) · [Level 2 · Subsystems](diagrams/02-subsystems/_overview.md) · [Level 3 · Workflows](diagrams/03-workflows/_overview.md) · [Level 4 · Component implementation](diagrams/04-component-implementation/_overview.md)

## Procedures

[Start an architect assignment](../how-to/architecture/work-as-an-architect.md) · [Run the planner checkpoint](../how-to/architecture/run-the-architect.md) · [Design](../how-to/architecture/design-a-new-architecture.md) · [Trace existing code](../how-to/architecture/document-existing-architecture.md) · [Review documentation](../how-to/architecture/review-architecture-documentation.md) · [Resolve a planner question](../how-to/architecture/resolve-a-planner-architecture-question.md)

## Verified starting points

Populate this table with the first real trace. Mark source traces, automated results, and live observations separately. Use “planned” for an agreed target and “pending” for an outstanding check.

| Task or behavior | Status and revision | Entry points and owner | Evidence and gaps |
|---|---|---|---|
