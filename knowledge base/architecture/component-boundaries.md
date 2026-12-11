---
title: "Conversion component ownership"
created: 2026-12-08
updated: 2026-12-11
status: accepted
tags: [architecture, module]
---

# Conversion component ownership

These are the agreed responsibilities for the first workflow. The [ownership decision](../decisions/2026-12-09-conversion-and-field-ownership.md) records why the dialog and picker have different lifetimes. Builders can keep related responsibilities in one file.

| Owner | What its caller can rely on |
|---|---|
| Picker adapter | Adds one action to each eligible GM row across native views, preserves selection and dragging, and opens the dialog with the exact source path, User Data directory and originating picker. Tracks the original field binding when identifiable. After a successful upload, refreshes the relevant live listing and applies the returned path only to the requested, still-live binding. Only the latest relevant refresh can install its listing. Reports each outcome as it settles. |
| Tile Appearance adapter | Reads the current editable texture field and opens the shared dialog after the source preflight verifies exact membership and destination permission through the configured FilePicker. Owns localized preflight and launch failures and optional application through the native field setter. [Tile adapter](../../scripts/tile-appearance.mjs) · [Source preflight](../../scripts/tile-source.mjs) |
| Field guard | Both entry adapters use the guard to retain the original value and observe edits, including an edit away and back. The guard checks the origin and live form at the moment of mutation and permits one application. [Field guard](../../scripts/field-guard.mjs) |
| Conversion dialog and job | Shows the source, destination and options. On open, reads the source once for worker inspection and warns if the eligible image exceeds the GM renderer’s texture limit. On **Convert**, captures the options, prevents repeat submission, requests encoding on the same worker, then requests upload. Owns stage reporting, measured or indeterminate progress, and the final message. Matches the adapter’s returned path against the frozen preview before asking the originating adapter to apply it. Uses the encoded payload’s byte length for the saved report. Keeps that path and size even if the picker closes or field selection fails. |
| Preferences | Reads the per-GM, per-world values, maps an absent, raw or unknown preset to Compact without writing, and preserves saved booleans. Persists deliberate edits and restores Compact with both checkboxes on. The dialog owns temporary field availability. Disabling a control for one picker must preserve the GM’s saved choice. |
| Encoder worker | Validates static WebP content, rejects animation before decoding a single frame, and runs the bundled Basis Universal encoder off the UI thread. Maps the chosen preset and mipmap setting to encoder parameters. Returns KTX2 bytes preserving the source dimensions, orientation and transparency, or a specific failure. |
| Upload adapter | Supplies one fresh UUID destination for the dialog preview. Sends the encoded file once under the GM’s session, using the stock same-origin 14.371 upload endpoint or the frozen custom writer’s upload API. At handoff it rechecks the writer, upload method and permission for the original source and directory. Maps native success to the path Foundry reported, passes on a known rejection with the available reason, and marks other replies unconfirmed. |
| Foundry | Supplies the session, permissions and local User Data. Its native picker supplies selection behavior, its settings store persists preferences, and the normal parent-form save persists the document reference used for rendering. |

## Accepted options and storage requirement

- **Encoding.** The worker offers Compact first and ETC1S second through the loaded build’s single-pass limit. Above it only Compact is eligible within the strip bounds. The worker validates the chosen format before transfer. Raw UASTC blocks are internal to Compact packing and the test comparator. The GM controls mipmaps on both routes. [Worker contract](diagrams/04-component-implementation/conversion-contracts.md#size-preflight-and-encoding) · [Preset decision](../decisions/2026-12-11-compact-default-and-size-estimate.md)
- **Preferences.** Save edits per GM per world using Foundry’s user setting scope. The installed 14.371 client resolves user settings against the world store and current user ID in `client/helpers/client-settings.mjs`.
- **Upload.** Use native upload to the previewed same-folder filename. Foundry checks for an occupied name before placement. The maintainer accepts the residual risk if concurrent requests target an identical generated name. [UUID sibling decision](../decisions/2026-12-09-uuid-sibling-native-upload.md)

The installed Dynamic Token Mask adapter at `8bbcc17` takes the exact row path and handles its button’s click and drag events in `scripts/mask-file-picker.mjs`. In Foundry 14.371, `client/applications/elements/file-picker.mjs` opens the picker with a selection callback. The native picker submission in `client/applications/apps/file-picker.mjs` supports both a field and a callback. A callback alone does not establish that its originating form is still open. The [tile workflow](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) traces the binding. The [live module pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) exercised automatic selection through the tile sheet.

## Closing the conversion dialog

The dialog owns the job on both sides of upload dispatch. [Accepted close behavior](../decisions/2026-12-09-closing-a-running-conversion.md)

| When the GM tries to close | GM experience and owner |
|---|---|
| During encoding | Close the dialog and notify the GM that conversion was canceled before upload. The dialog-owned job marks the run canceled before terminating the worker and releasing its buffers. It ignores late worker replies and never dispatches that run’s upload or field update. |
| During deferred forwarding preparation | Footer Close, frame Close or focused Escape cancels promptly and releases the encoded bytes even if the provider stays pending. A late reply cannot dispatch the file. |
| With an upload in flight | Show measured bytes or percentage when available. Hold Close during active upload and the initial wait for Foundry’s confirmation. After two minutes of inactivity or a delayed reply, the GM can keep waiting or dismiss observation. Dismissing releases the dialog and prevents a later reply from applying the field. On matching confirmation it displays the saved path and encoded size and allows Close immediately. The originating adapter handles optional field application. The picker also refreshes its relevant listing independently. Each issue appears as it arrives while the dialog is open. On rejection it reports the available reason. On an ambiguous response it reports creation unconfirmed and leaves the field alone. These upload outcomes also allow normal close. |

The job enters the upload stage as the adapter sends the stock request or calls the frozen writer. A Close racing that handoff has one outcome. The [workflow checks](diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog) cover both orderings.

[Component handoffs](diagrams/02-subsystems/webp-conversion-owners.md) · [Package context](current-system-map.md) · [Follow one conversion](diagrams/03-workflows/convert-one-webp.md)
