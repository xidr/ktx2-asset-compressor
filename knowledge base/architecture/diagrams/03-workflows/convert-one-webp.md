---
title: Convert one WebP to KTX2
created: 2026-12-08
updated: 2026-12-09
status: draft
tags: [architecture, workflow, file-picker, ktx2]
---

# Convert one WebP to KTX2

**Planned workflow.** A GM opens the conversion dialog for `maps/inn.webp` from a tile’s File Picker. Conversion creates a sibling KTX2 and preserves the WebP. The **Use it in the current field** option controls whether the saved path fills the tile form. The GM saves the form separately. [Agreed requirements and open choices](../../../features/convert-a-webp-from-the-file-picker.md)

```mermaid
sequenceDiagram
    actor GM
    participant Picker as Picker adapter
    participant Worker as Encoder worker
    participant Upload as Upload adapter
    participant Foundry as Foundry User Data
    GM->>Picker: Convert to KTX2 on maps/inn.webp
    Picker-->>GM: Show conversion settings
    GM->>Picker: Press Convert
    Picker->>Worker: Decode and encode the selected WebP
    Worker-->>Picker: KTX2 bytes
    Picker->>Upload: Create maps/inn.ktx2
    Upload->>Foundry: Request a new sibling asset
    alt File created
        Foundry-->>Upload: Saved path
        Upload-->>Picker: Path and byte count
        opt Use it in the current field is checked and the field is available
            Picker-->>GM: Fill the tile field with the saved path
        end
        Picker-->>GM: Refresh listing and report the saved path and any field error
    else Name taken or write denied
        Upload-->>Picker: Creation failed
        Picker-->>GM: Show reason
    end
```

The proposed worker uses a pinned Basis Universal WebAssembly encoder. The picker supplies the exact source path and keeps native row selection and dragging available. The GM sees progress through upload and the actual saved size, which may exceed the WebP size. [Component owners](../../component-boundaries.md)

## Acceptance checks

The module acceptance checks below await implementation. The native Foundry checks following the table cover upload and rendering.

| Scenario | Expected result |
|---|---|
| GM converts a transparent static WebP | The refreshed picker lists both files. The reported path and byte count match the saved KTX2. Existing tiles still reference their original images. |
| GM converts with the field option checked, saves the tile, then a player reopens the scene | The tile stores the saved KTX2 path. Both clients see the expected dimensions, orientation and transparency. The player can use the scene and has no conversion action. |
| GM converts with the field option cleared | The KTX2 is available in User Data and the tile field retains its previous value. |
| The sibling filename already exists, including two conversions targeting the same name | Preserve the existing file. Report the collision. Verify the supported upload path can enforce this before shipping in-place output. |
| Input is animated or unreadable, encoding fails, or the directory is read-only | Explain the failure. Preserve the source and existing destination files. A failed operation must never report success. |

Record the module revision, Foundry build, host system and observed result for each role. [Module smoke checklist](../../../how-to/check-a-foundry-module.md) · [Workflow index](_overview.md)

## Native Foundry checks on 2026-12-08

Playwright MCP exercised Foundry 14.371 in the running `gurps-4e-x-test` world with the `gurps-4e-x` system. The installed compressor scaffold was at `ca76430` and inactive. The test used separate GM and player browser contexts and a disposable, inactive scene. The GM browser decoded a 128 × 64 WebP with red, green, blue and transparent quadrants and generated a UASTC KTX2 using the Khronos WebAssembly library shipped with this Foundry build.

| Role and action | Expected | Observed |
|---|---|---|
| GM uploads both fixtures through the native File Picker upload API | Both files appear in User Data | The listing contained the 564-byte WebP and the 8,400-byte KTX2. A later hash check confirmed the original WebP bytes. |
| GM opens the tile's texture picker, selects the KTX2, submits the tile sheet, reloads and reopens the scene | The saved tile displays the KTX2 | The tile retained the KTX2 path. The native texture measured 128 × 64, and the canvas showed the three colors in their original positions with the scene visible through the fourth quadrant. |
| Player views the scene, reloads and reopens it | The player sees the same tile | The saved path, texture dimensions, orientation and transparency matched the GM observation. Both clients initially returned to the world's active scene on reload. |
| GM uploads a different KTX2 to an existing fixture filename | The original bytes survive | Foundry rejected the second upload. SHA-256 matched before and after. |
| GM starts two simultaneous uploads of different KTX2 bytes to one unused name | One succeeds and its bytes survive | In one trial, one upload returned a saved path, the other returned a collision error, and the downloaded file matched the successful upload. An atomic create guarantee remains unverified. |

Both clients also reported missing PNG assets on the pre-existing active scene. The expected collision errors concerned only the disposable uploads. Source deletion remains outside the native File Picker operations identified for this build. The module's encoder, dialog and automatic field selection still require their own live checks once implemented.
