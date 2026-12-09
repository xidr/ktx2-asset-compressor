---
title: "Conversion component ownership"
created: 2026-12-08
updated: 2026-12-09
status: accepted
tags: [architecture, module]
---

# Conversion component ownership

These are the agreed responsibilities for the first workflow. The [ownership decision](../decisions/2026-12-09-conversion-and-field-ownership.md) records why the dialog and picker have different lifetimes. Builders can keep related responsibilities in one file.

| Owner | What its caller can rely on |
|---|---|
| Picker adapter | Adds one action to each eligible GM row across native views, preserves selection and dragging, and opens the dialog with the exact source path, User Data directory and originating picker. Tracks the original field binding when identifiable. After a successful upload, refreshes the relevant live listing and applies the returned path only to the requested, still-live binding. Reports refresh and field outcomes separately. |
| Conversion dialog and job | Shows the source, destination and options. On **Convert**, captures the options for this run, prevents repeat submission, reads the source, sends bytes to the worker, then requests upload. Owns stage reporting, measured or indeterminate progress, and the final message. Keeps the confirmed path and byte count even if the picker closes or field selection fails. |
| Preferences | Supplies the initial options, persists each edit when made, and restores and saves defaults on request. The dialog owns temporary field availability. Disabling a control for one picker must preserve the GM’s saved choice. |
| Encoder worker | Validates static WebP content, rejects animation before decoding a single frame, and runs the bundled Basis Universal encoder off the UI thread. Maps the chosen preset and mipmap setting to encoder parameters. Returns KTX2 bytes preserving the source dimensions, orientation and transparency, or a specific failure. |
| Upload adapter | Derives the sibling destination once for both the dialog preview and the upload. Requests creation of that exact sibling through Foundry, under the GM’s authority. Returns the confirmed path and size of the uploaded bytes or reports the upload failure. Requires storage-side protection to preserve existing files under concurrent writes. |
| Foundry | Enforces upload permission and controls storage. Its native picker supplies selection behavior, its settings store persists preferences, and the normal parent-form save persists the document reference used for rendering. |

## Choices for discussion

- **Preset and mipmaps.** Recommend **Smaller file** (ETC1S) initially, with **Higher detail** (UASTC) for artwork where fine features matter. Recommend mipmaps on for maps viewed at different zoom levels, with an off switch to omit the extra levels. Both presets can produce a file larger than the source WebP. [Basis Universal encoder](https://github.com/BinomialLLC/basis_universal)
- **Preference scope.** Recommend per GM in the current world, using Foundry’s user setting scope. Another GM can choose different defaults for their own conversions. The installed 14.371 client resolves user settings against the world store and current user ID in `client/helpers/client-settings.mjs`.
- **Concurrent upload.** Recommend requiring a verified storage operation that rejects an occupied name as part of creating the file before enabling fixed-name uploads. Checking a listing or locking one dialog leaves other clients free to write. The installed native local upload checks existence separately from the write. A compatible mechanism remains open. [Storage assessment](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition) [Native observations](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)

The installed Dynamic Token Mask adapter at `8bbcc17` takes the exact row path and handles its button’s click and drag events in `scripts/mask-file-picker.mjs`. In Foundry 14.371, `client/applications/elements/file-picker.mjs` opens the picker with a selection callback. The native picker submission in `client/applications/apps/file-picker.mjs` supports both a field and a callback. A callback alone does not establish that its originating form is still open. The [tile workflow](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) traces the binding and names the outstanding module check.

[Component handoffs](diagrams/02-subsystems/webp-conversion-owners.md) · [Package context](current-system-map.md) · [Follow one conversion](diagrams/03-workflows/convert-one-webp.md)
