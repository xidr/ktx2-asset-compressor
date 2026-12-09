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
| Upload adapter | Derives the sibling destination once for both the dialog preview and the upload. Requests creation of that exact sibling through the qualified host-side writer, under the GM’s authority. Returns the confirmed path and size of the uploaded bytes or reports the upload failure. Requires storage-side protection to preserve existing files under concurrent writes. |
| Host-side writer | Installed by the operator. Authenticates each request against Foundry, checks the GM’s upload authority and the permitted local sibling, then atomically publishes complete bytes only at an absent name. Acknowledges creation only after success. |
| Foundry | Supplies the session, permissions and local User Data. Its native picker supplies selection behavior, its settings store persists preferences, and the normal parent-form save persists the document reference used for rendering. |

## Accepted options and storage requirement

- **Encoding.** Start with **Smaller file** (ETC1S) and mipmaps on. Offer **Higher detail** (UASTC) and allow mipmaps to be cleared with either preset. [Encoder and preference decision](../decisions/2026-12-09-conversion-options.md)
- **Preferences.** Save edits per GM per world using Foundry’s user setting scope. The installed 14.371 client resolves user settings against the world store and current user ID in `client/helpers/client-settings.mjs`.
- **Upload.** Before shipping, verify that the supported storage operation rejects an occupied name as part of creating the sibling. The installed local upload separates the existence check and write. The operator may install a separate writer. Convert stays disabled pending qualification. [Writer decision](../decisions/2026-12-09-operator-installed-sibling-writer.md)

The installed Dynamic Token Mask adapter at `8bbcc17` takes the exact row path and handles its button’s click and drag events in `scripts/mask-file-picker.mjs`. In Foundry 14.371, `client/applications/elements/file-picker.mjs` opens the picker with a selection callback. The native picker submission in `client/applications/apps/file-picker.mjs` supports both a field and a callback. A callback alone does not establish that its originating form is still open. The [tile workflow](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) traces the binding and names the outstanding module check.

## Closing the conversion dialog

The dialog owns the job on both sides of upload dispatch. [Accepted close behavior](../decisions/2026-12-09-closing-a-running-conversion.md)

| When the GM tries to close | GM experience and owner |
|---|---|
| During encoding | Close the dialog and notify the GM that conversion was canceled before upload. The dialog-owned job marks the run canceled before terminating the worker and releasing its buffers. It ignores late worker replies and never dispatches that run’s upload or field update. |
| With an upload in flight | Keep the dialog open and show “Finishing upload.” The dialog-owned job waits for the upload adapter’s outcome. On confirmed creation it asks the picker to finish against the original binding and reports the saved path, size and any field or refresh issue. On rejection it reports the available reason. On an ambiguous response it reports creation unconfirmed and leaves the field alone. The job releases resources, displays the outcome and allows normal close. |

The job claims the upload stage immediately before dispatch so a close racing the worker’s final reply has one outcome. The [workflow checks](diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog) cover both orderings.

[Component handoffs](diagrams/02-subsystems/webp-conversion-owners.md) · [Package context](current-system-map.md) · [Follow one conversion](diagrams/03-workflows/convert-one-webp.md)
