---
title: KTX2 Asset Compressor knowledge index
created: 2026-12-07
updated: 2026-12-11
tags: [index]
status: active
---

# KTX2 Asset Compressor knowledge index

Start here for the compressor’s design, module-specific records and acceptance checks. This repository includes the Foundry procedures and note templates used by the module.

## Start by task

| What do you need? | Where to start |
|---|---|
| Find the agreed conversion requirements and live verification | [Convert a WebP from Tile Appearance or the File Picker](features/convert-a-webp-from-the-file-picker.md) |
| Follow conversion through the native picker row | [Convert one WebP to KTX2](architecture/diagrams/03-workflows/convert-one-webp.md) |
| Find the rules that apply to a change | [Project principles and adoption status](principles/_overview.md) |
| Check for a recurring Foundry trap | [Shared Foundry gotchas](gotchas.md) |
| Find a component owner, a caller, or a diagram | [Architecture task index](architecture/_overview.md#task-index) |
| Plan a feature and define its acceptance checks | [Work as a planner](how-to/work-as-a-planner.md) |
| Check a feature plan against the architecture | [Planner’s architecture checkpoint](how-to/architecture/run-the-architect.md#planning-checkpoint) |
| Design, document, or review architecture, or answer a planner’s question | [Work as an architect](how-to/architecture/work-as-an-architect.md) |
| Verify behavior in a running test world | [Run live Foundry checks](how-to/run-live-foundry-checks/run-live-foundry-checks.md) · [Use Playwright MCP](how-to/run-live-foundry-checks/use-playwright-mcp-for-foundry.md) |
| Check or deliver a change | [Commit and test](how-to/commit-and-test.md) · [Merge a task branch](how-to/merge-a-task-branch.md) · [Deploy to live](how-to/deploy-to-live.md) |
| Add or maintain a knowledge note | [Write notes](how-to/write-notes.md) |

## Project records

Paths below are relative to this index. When setting up from a snapshot, create these directories even if they have no notes yet. As records are added, list them here or link their area overview.

| Location | What to look for |
|---|---|
| `topics/` | How a project area works today. Start at its `_overview.md` when present. |
| `reference/` | Identifiers, formats, paths, and conventions used by this package. |
| `decisions/` | Dated choices, the alternatives considered, and the reasons for the outcome. |
| `features/` | What was requested, what was agreed, what shipped, and how it was checked. |
| `bugs/` | Open reports. Search `bugs/fixed/` for an earlier occurrence of a symptom. |
| `archive/` | Retired material retained for historical lookup. |

## Note templates

[Bug](templates/bug.md) · [Decision](templates/decision.md) · [Feature](templates/feature.md) · [How-to](templates/how-to.md) · [Principle](templates/principle.md) · [Reference](templates/reference.md) · [Topic](templates/topic.md)

## Package guide

[Set up and check this module](topics/module/_overview.md)
