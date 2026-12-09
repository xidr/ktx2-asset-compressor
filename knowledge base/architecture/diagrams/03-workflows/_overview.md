---
title: "Level 3 · Workflows"
created: 2026-12-07
updated: 2026-12-09
status: draft
tags: [architecture, template]
---

# Level 3 · Workflows

What happens from one real trigger to its observable outcome? Trace the normal entry point, input, owner, meaningful branches, side effects, and final reader. Name which client acts at each boundary. Link the path to source, tests, or a role-specific observation.

## Example diagram

**Proposed example.** The viewer opens the preview on their client. The Preview control passes the selected document ID and viewer to the Preview service, then displays its result.

```mermaid
sequenceDiagram
  actor Viewer
  participant Control as Preview control
  participant Service as Preview service
  participant Reader as Document reader
  Viewer->>Control: Open selected document preview
  Control->>Service: buildPreview(documentId, viewer)
  Service->>Reader: Look up selected document
  Reader-->>Service: Document or missing result
  alt Document exists and viewer may see it
    Service-->>Control: Visible fields
    Control-->>Viewer: Display preview
  else Document missing or viewer lacks access
    Service-->>Control: Unavailable
    Control-->>Viewer: Display unavailable message
  end
```

[Parent: owners of the preview](../02-subsystems/_overview.md#example-diagram) · [Next: how buildPreview selects fields or returns unavailable](../04-component-implementation/_overview.md#example-diagram)

## Register a diagram

Add a short, named Markdown page beside this index. Give the page its reader question, parent view, diagram, implementation or design status, source or decision, and evidence or pending checks. Register it below and link it from the relevant parent page.

| Diagram | Parent or entry point | Status, revision, and evidence |
|---|---|---|
| [Convert one WebP to KTX2](convert-one-webp.md) | [Agreed component owners](../02-subsystems/webp-conversion-owners.md) | Accepted workflow. Native tile entry point traced on 14.371. The [GM/player pilot](convert-one-webp.md#live-module-pilot-on-2026-12-09) passed at `59dd000`. |

[Subsystems](../02-subsystems/_overview.md) · [Component implementation](../04-component-implementation/_overview.md) · [Architecture index](../../_overview.md)
