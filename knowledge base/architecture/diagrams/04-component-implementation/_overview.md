---
title: "Level 4 · Component implementation"
created: 2026-12-07
updated: 2026-12-10
status: draft
tags: [architecture, template]
---

# Level 4 · Component implementation

How does this component deliver the guarantee its caller relies on? Start with one call from the parent workflow. Name the entry symbol, follow the values it reads, and show the decisions that produce a return value, write, or cleanup. Include failure or no-change paths when callers depend on them. For content-only packages, trace the concrete manifest or pack fields Foundry consumes and the result they produce.

For shipped behavior, link the source at a named revision and a test or observation for the result. Record any pending check. For a proposed implementation, label it **Proposed**, link the decision, and show the steps needed to satisfy the contract. The builder chooses the private details. Replace the sketch with the verified trace after implementation.

## Example diagram

**Proposed example.** The Preview service owns `buildPreview(documentId, viewer)`. It calls the Document reader through `documents.get`, checks access, and returns a result to the Preview control. These symbols illustrate the proposed design.

```mermaid
flowchart TD
  Call["buildPreview(documentId, viewer)"] --> Lookup["documents.get(documentId)"]
  Lookup --> Found{"Document found?"}
  Found -->|No| Unavailable["Return unavailable to the Preview control"]
  Found -->|Yes| Allowed{"canView(document, viewer)?"}
  Allowed -->|No| Unavailable
  Allowed -->|Yes| Project["visibleFields(document, viewer)"]
  Project --> Return["Return those fields to the Preview control"]
```

Pending checks for this example cover a missing document, a viewer without permission, and an authorized viewer receiving only the permitted fields.

[Parent: the Preview control calls buildPreview](../03-workflows/_overview.md#example-diagram)

## Register a diagram

Add a short, named Markdown page beside this index. Give the page its reader question, parent view, diagram, implementation or design status, source or decision, and evidence or pending checks. Register it below and link it from the relevant parent page.

| Diagram | Parent or entry point | Status, revision, and evidence |
|---|---|---|
| [From a WebP row to a confirmed tile field](conversion-preview-and-upload.md) | [Tile conversion](../03-workflows/convert-one-webp.md) | Proposed from `8801ee0`. Includes the measured transport, reply lifetime, localized hints and gated naming and encoder changes. |
| [Conversion component contracts](conversion-contracts.md) | [Tile conversion](../03-workflows/convert-one-webp.md) | Accepted contracts and [picker adapter trace](conversion-contracts.md#applying-a-confirmed-path-in-the-picker). Traced at `25e59b1` on 14.371. [Closed findings and verification](../../2026-12-09-conversion-conformance-audit.md#fixes-and-caller-verification). |

[Workflows](../03-workflows/_overview.md) · [Component boundaries](../../component-boundaries.md) · [Architecture index](../../_overview.md)
