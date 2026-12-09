---
title: "Level 2 · Subsystems"
created: 2026-12-07
updated: 2026-12-09
status: draft
tags: [architecture, template]
---

# Level 2 · Subsystems

Which owners cooperate to produce the result? Name the caller, each subsystem, and its responsibility. Show where data, execution or write authority passes between them. A subsystem can be a small set of callbacks in a module.

## Example diagram

**Proposed example.** Inside the package, the Preview control owns display, the Preview service decides what the viewer may see, and the Document reader owns the Foundry lookup.

```mermaid
flowchart LR
  Control[Preview control] -->|document ID and viewer| Service[Preview service]
  Service -->|visible fields or unavailable result| Control
  Service -->|document ID| Reader[Document reader]
  Reader -->|document or missing result| Service
  Reader -->|lookup| Foundry[Foundry document API]
```

[Parent: the package in Foundry](../01-system/_overview.md#example-diagram) · [Next: follow one preview request through these owners](../03-workflows/_overview.md#example-diagram)

## Register a diagram

Add a short, named Markdown page beside this index. Give the page its reader question, parent view, diagram, implementation or design status, source or decision, and evidence or pending checks. Register it below and link it from the relevant parent page.

| Diagram | Parent or entry point | Status, revision, and evidence |
|---|---|---|
| [WebP conversion owners](webp-conversion-owners.md) | [Level 1 conversion boundary](../01-system/webp-conversion.md) | Agreed handoffs for the GM picker workflow. The [module pilot](../03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) exercised the tile workflow. |

[Package view](../01-system/_overview.md) · [Workflows](../03-workflows/_overview.md) · [Architecture index](../../_overview.md)
