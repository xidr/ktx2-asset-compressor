---
title: WebP conversion in Foundry
created: 2026-12-09
updated: 2026-12-09
status: accepted
tags: [architecture, module, file-picker, ktx2]
---

# WebP conversion in Foundry

Who controls conversion, creation of the sibling file, and the saved texture reference? This is the agreed design boundary for the first conversion on Foundry 14.371. The [package map](../../current-system-map.md) identifies the module entry point and piloted runtime. The [Level 2 diagram](../02-subsystems/webp-conversion-owners.md) shows the agreed component owners.

```mermaid
flowchart TD
    GM[GM] -->|Opens conversion on a WebP row| Picker[Native Foundry File Picker]
    Picker -->|Exact row path and originating field when present| Module[KTX2 Asset Compressor in the GM browser]
    GM -->|Presses Convert in the dialog| Module
    Data[Foundry User Data] -->|Source WebP bytes| Module
    Module -->|Uploads previewed UUID filename as GM| Writer[Native Foundry FilePicker upload]
    Writer -->|Checks permission and places file in source folder| Data
    Writer -->|Native upload reply| Module
    Module -->|Reports result| GM
    Module -->|Selects saved path when requested and field is available| Field[Originating form field]
    Field -->|Submitted value on normal GM save| Doc[Foundry document]
    Doc -->|Persisted texture reference| Clients[GM and player canvases]
```

The module supplies the row action, dialog and bundled Basis Universal encoder. Dynamic Token Mask supplies the precedent for a button on the exact file row that preserves ordinary selection and dragging. The compressor runs independently of that module and of the host game system.

The module offers conversion to an eligible GM. Foundry enforces native upload permissions and writes the previewed UUID filename in local User Data. A successful conversion creates a sibling alongside the original WebP. **Use it in the current field** starts checked. Filling that field changes the open form. If the GM dismisses the form without saving, the KTX2 is still available and the document retains its prior reference. Players can render the saved texture. Only GMs see the conversion action.

## Boundary checks

- Convert `maps/inn.webp` from a tile picker. Verify both files exist, the WebP bytes survive, and the document still has its prior reference before the GM saves the form.
- With field use checked, save the tile and reopen the scene as a player. Verify the KTX2 renders with the source dimensions, orientation and transparency. Check the player picker has no conversion action.
- Convert the same WebP in two GM dialogs. Verify distinct previews, confirmed paths and downloaded payloads. If the generated names coincide, an occupied name may be rejected or overlapping placements may replace bytes. [Native upload checks](../03-workflows/convert-one-webp.md#native-upload-checks)

Native upload, manual field selection and rendering have live evidence on 14.371. One concurrent upload was rejected in one trial. The module’s UUID workflow passed isolated upload checks and the live GM/player pilot. [Native integration](../../architecture-delivery-plan.md#native-upload-integration) · [Module pilot](../03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) [Native observations](../03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) · [Feature requirements](../../../features/convert-a-webp-from-the-file-picker.md)
