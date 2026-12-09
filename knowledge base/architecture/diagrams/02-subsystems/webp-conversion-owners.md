---
title: WebP conversion owners
created: 2026-12-09
updated: 2026-12-09
status: accepted
tags: [architecture, module, file-picker, ktx2]
---

# WebP conversion owners

Which component does the dialog call, and what does each return? The [Level 1 boundary](../01-system/webp-conversion.md) is agreed. These internal handoffs are agreed for the first conversion.

```mermaid
flowchart TD
    Picker[Picker adapter] -->|Exact row path, directory and original binding if available| Job[Conversion dialog and job]
    Job -->|Load, change or restore options| Prefs[Preferences]
    Prefs -->|User options| Job
    Job -->|Static WebP candidate bytes and encoding options| Worker[Encoder worker]
    Worker -->|Progress, KTX2 bytes or failure| Job
    Job -->|Request UUID sibling for preview, then upload on Convert| Upload[Upload adapter]
    Upload -->|Preview, then native success path or failure outcome| Job
    Upload -->|Send captured destination and bytes as GM| Writer[Native Foundry FilePicker upload]
    Writer -->|Check permission and name before placement| Data[Local User Data]
    Job -->|After matching reply to preview, refresh and optionally apply path| Picker
    Picker -->|Field and listing outcomes| Job
```

See the [component responsibilities and accepted options](../../component-boundaries.md) for the installed picker precedent and native Foundry integration points. Exercise the components together through the [tile conversion workflow](../03-workflows/convert-one-webp.md). The [live module pilot](../03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) verified the tile path. The [audit](../../2026-12-09-conversion-conformance-audit.md) records three picker follow-up gaps.
