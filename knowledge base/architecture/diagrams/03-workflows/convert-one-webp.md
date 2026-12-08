---
title: Convert one WebP to KTX2
created: 2026-12-08
updated: 2026-12-08
status: draft
tags: [architecture, workflow, file-picker, ktx2]
---

# Convert one WebP to KTX2

**Planned workflow.** A GM wants a KTX2 copy of `maps/inn.webp` for a tile. The first release handles one static WebP in a writable User Data folder. The original WebP and all existing document references stay in place. The GM chooses where to use the new file.

```mermaid
sequenceDiagram
    actor GM
    participant Picker as Picker adapter
    participant Worker as Encoder worker
    participant Upload as Upload adapter
    participant Foundry as Foundry User Data
    GM->>Picker: Convert to KTX2 on maps/inn.webp
    Picker->>Worker: Decode and encode the selected WebP
    Worker-->>Picker: KTX2 bytes
    Picker->>Upload: Create maps/inn.ktx2
    Upload->>Foundry: Request a new sibling asset
    alt File created
        Foundry-->>Upload: Saved path
        Upload-->>Picker: Path and byte count
        Picker-->>GM: Refresh listing and report result
    else Name taken or write denied
        Upload-->>Picker: Creation failed
        Picker-->>GM: Show reason
    end
```

The proposed worker uses a pinned Basis Universal WebAssembly encoder. The picker supplies the exact source path and keeps native row selection and dragging available. After a successful write, report the actual output size, which may exceed the WebP size. The GM can select the KTX2 for a tile as a separate action. [Component owners](../../component-boundaries.md)

## Acceptance checks

All checks below are pending implementation and a designated test world.

| Scenario | Expected result |
|---|---|
| GM converts a transparent static WebP | The refreshed picker lists both files. The reported path and byte count match the saved KTX2. Existing tiles still reference their original images. |
| GM selects the result for a tile, then a player reopens the scene | Both clients see the expected dimensions, orientation and transparency. The player can use the scene and has no conversion action. |
| The sibling filename already exists, including two conversions targeting the same name | Preserve the existing file. Report the collision. Verify the supported upload path can enforce this before shipping in-place output. |
| Input is animated or unreadable, encoding fails, or the directory is read-only | Explain the failure. Preserve the source and existing destination files. A failed operation must never report success. |

Record the module revision, Foundry build, host system and observed result for each role. [Module smoke checklist](../../../how-to/check-a-foundry-module.md) · [Workflow index](_overview.md)
