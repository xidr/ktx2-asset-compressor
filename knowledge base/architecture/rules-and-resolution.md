---
title: "Rules and resolution"
created: 2026-12-07
updated: 2026-12-08
status: draft
tags: [architecture, template]
---

# Rules and resolution

Use this note when the package computes or interprets a result. Trace the inputs to the component that calculates it, then to the workflow that displays, publishes, or writes it. For a display-only module, the applicable calculation might be a visibility or layout decision. Record a subject as outside scope when the package delegates it entirely to the host.

| Decision or calculation | Input source and meaning | Owning code | Who consumes the result and when | Verification |
|---|---|---|---|---|

If a preview and execution share a calculation, trace both entry points. If a later reader uses a stored result, link the [implementation that writes or checks it](diagrams/04-component-implementation/_overview.md) and the [workflow](diagrams/03-workflows/_overview.md) that produced it.
