---
title: Conversion component contracts
created: 2026-12-09
updated: 2026-12-09
status: accepted
tags: [architecture, file-picker, ktx2, conversion]
---

# Conversion component contracts

**Accepted builder contracts.** The operation names below describe internal calls. File layout and private symbols are builder choices. The [tile workflow](../03-workflows/convert-one-webp.md) and [ownership decision](../../../decisions/2026-12-09-conversion-and-field-ownership.md) define the behavior these calls must deliver.

| Operation and caller | Required input, guard and result | Observable check |
|---|---|---|
| Open from row · native picker render and row activation | On eligible GM WebP rows in writable User Data, bind one control per row. Recheck eligibility on activation. Capture the row’s exact read path, storage source and directory, originating picker and optional live field binding. Preserve native keyboard activation, selection and dragging. | Exercise list, thumbnail, tile and image views, rerender, and click a row other than the selected one. Open a standalone picker and two tile sheets. Players have no action. |
| Load, change and restore options · dialog | Return effective preset, mipmaps and field-use choices. Save deliberate edits on change and preserve their order across rapid edits and reopen. Restore the original values and persist them. If a preference write fails, tell the GM. For a new GM in a world or after Restore defaults, use ETC1S with mipmaps and field use checked. Offer UASTC and allow mipmaps to be cleared. Disable an unavailable target in this dialog without saving a change to that preference. | Edit, close before Convert, reopen, restore, reopen again. Check field use survives a visit to a standalone picker. Verify two GMs in one world can use different values and one GM’s edits in one world leave the other world’s values intact. |
| Run conversion · Convert button | Capture one immutable request per submission and claim it before asynchronous work. Read from the captured path, dispatch encoding, then submit the resulting bytes for the previewed destination. Emit stage and measured progress when available, otherwise indeterminate progress. Release temporary buffers and worker resources on completion or failure. | Double-submit and browse elsewhere during encoding. Verify one upload request, the original directory, responsive picker, stage-specific read/encode/upload errors and no selection on an unconfirmed upload. |
| Close a running dialog · GM | During encoding, claim cancellation before worker cleanup and suppress late replies. Claim the upload stage at dispatch. From then on keep the dialog open through cleanup and the final report. | Exercise close on both sides of dispatch with a delayed worker or upload reply. Verify the request count, file and field outcomes, and GM message. [Workflow checks](../03-workflows/convert-one-webp.md#closing-a-running-dialog) |
| Encode · running job | Accept WebP bytes and captured encoding choices. Validate the container and reject animation before decoding. Use the bundled, pinned Basis Universal encoder in a worker. Return KTX2 bytes or the failed stage and reason. Preserve dimensions, orientation and transparency at the base level. The worker has no storage or form responsibilities. | Check a static asymmetric transparent fixture, malformed data, animated WebP and encoder failure. Inspect the KTX2 for ETC1S and UASTC with mipmaps both on and off. Verify lower-resolution levels when enabled and only the base level when disabled. |
| Preview destination and upload · dialog and running job | Generate one cryptographically random UUID for this conversion. Replace the final WebP suffix with `-<uuid>.ktx2` in the captured User Data directory. Retain the source read path separately. Freeze the destination before preview. Submit those bytes once with the previewed filename through native FilePicker upload. The adapter returns the native success path. The dialog compares it to the frozen preview before calling the picker and reports the encoded payload’s byte length. Preserve a known rejection reason. For missing, ambiguous or mismatched replies report creation unconfirmed. | Use a mixed-case suffix and an encoded space. Compare preview, submitted filename and returned path. Exercise two GMs with distinct and forced-identical names, occupied targets, permission denial and a lost reply. [Native upload checks](../03-workflows/convert-one-webp.md#native-upload-checks) |
| Finish in picker · dialog after confirmed upload | Refresh the relevant live listing. Independently, if requested, use native selection on the original binding after rechecking field, form and picker identity. Return refresh and field outcomes separately. A closed or replaced field yields an unavailable result. The dialog retains the saved path and size through either follow-up error. | Close the original sheet while a second tile is open. Simulate a refresh failure. Confirm one upload, accurate reporting and an untouched second form. Save or dismiss the first sheet in separate checks and reopen the document. |

## Conversion result

### Applying a confirmed path in the picker

**Traced at `b05e061` on Foundry 14.371.** For the native tile element, the dialog checks the upload reply against the preview and calls the picker with the originating context, confirmed path and field-use choice captured on Convert. The dialog waits for the listing and field outcomes before displaying the saved path and encoded size. [Dialog caller](../../../../scripts/conversion-dialog.mjs) · [Picker implementation](../../../../scripts/file-picker.mjs) · [Live tile pilot](../03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

```mermaid
flowchart TD
    Call["Tile picker adapter<br/>finishInPicker(context, path, useField)"] --> Listing{"Original picker still showing<br/>the source directory?"}
    Listing -->|Yes| Refresh["Browse captured directory<br/>Recheck picker and directory on reply"]
    Listing -->|No| Skip["Record listing unavailable"]
    Refresh -->|Still relevant| Render["Install listing and await render"]
    Refresh -->|Moved or closed| Skip
    Refresh -->|Browse failed or timed out| Choice{"Use original field?"}
    Render -->|Rendered or threw| Choice
    Skip --> Choice
    Choice -->|No| Off["Field skipped"]
    Choice -->|Yes| Identity{"Same connected field,<br/>original form and picker instance?"}
    Identity -->|"No · tile A closed, B still open"| Gone["Field unavailable<br/>Leave tile B untouched"]
    Identity -->|Yes| Select["Apply confirmed path once<br/>through native selection"]
    Select -->|Success| Applied["Field applied"]
    Select -->|Error| Failed["Field error"]
    Off --> Return["Return listing and field outcomes to dialog"]
    Gone --> Return
    Applied --> Return
    Failed --> Return
```

A settled refresh failure still allows field handling to run. At this revision a stalled render or selection callback can hold the report open, refreshes can finish out of order, and a direct button picker uses a weaker binding check than the native tile element shown here. [Audit and acceptance checks](../../2026-12-09-conversion-conformance-audit.md#implementation-findings)

Immediately before selection, verify that the captured field is connected, still belongs to the captured form, and still identifies the same picker that opened the job. A callback held from an old picker or a matching field name in tile B is insufficient. Exercise a failed refresh followed by successful selection, and a successful refresh followed by an unavailable field or selection error. In each case the dialog reports the saved file once. [Field-lifetime decision](../../../decisions/2026-12-09-conversion-field-lifetime.md)

A confirmed file result survives a failed field callback or listing refresh. An unconfirmed upload cannot select a path or trigger an automatic retry. Finding the name in a later listing cannot establish which request wrote it.

## Storage evidence and shipping condition

**Batch 5 finding, 2026-12-09.** No supported operation was found that lets an ordinary world GM create the exact sibling exclusively in stock local User Data with only this module installed. The installed Foundry `package.json` identifies generation 14, stable build 371. The public FilePicker reference for 14.371 documents upload to a directory and extra form data, with no create-if-absent condition. [Foundry FilePicker API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html)

1. **Permission and destination.** `FilePicker.upload` in `client/applications/apps/file-picker.mjs` posts the source, target directory and file. For a world user without a setup-admin session, `FileUploadView.handlePost` in `dist/server/views/upload.mjs` checks `FILES_UPLOAD`. The GM can submit an upload to a permitted User Data folder. The client can return a saved path, false, an empty object or no value. Preserve a reason when available and avoid inferring a collision from a generic failure.
2. **Occupied sibling.** `Files.upload` in `dist/files/files.mjs` sets the overwrite flag from the server’s file-type rules. The installed `common/constants.mjs` maps KTX2 to `image/ktx2`, which is outside `MEDIA_MIME_TYPES`, so the flag is false. `LocalFileStorage.upload` in `dist/files/local.mjs` rejects a KTX2 destination it sees already occupied.
3. **Final write.** The local writer checks existence before moving the temporary file. The bundled `express-fileupload/lib/fileFactory.js` and `lib/utilities.js` use a rename with a copy fallback. Neither placement operation requires the destination still to be absent. The native GM trial preserved the occupied file’s SHA-256. In one simultaneous trial it returned one success and one rejection, and the downloaded bytes matched the winner. Those observations cover the tested requests only. [Dated native observations](../03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)

**Other entry points.** `FilePicker.uploadPersistent` selects the package’s storage directory and calls the same upload. `ImageHelper.uploadBase64` also calls it. The picker’s remaining storage operations browse listings, configure directory privacy or create directories. None publishes a sibling file. The document-asset branch of `FileUploadView.handlePost` generates a filename under the document’s asset location. S3 targets a separate backend. [FilePicker API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html) · [ImageHelper API](https://foundryvtt.com/api/v14/classes/foundry.helpers.media.ImageHelper.html)

**Historical host candidate contract.** The upload adapter sends the captured source and intended sibling to the qualified operator-installed writer. The host resolves the source and recomputes or validates the exact sibling in permitted local User Data. It enforces the current Foundry session’s GM and upload authority and the directory restrictions at the write. It acknowledges creation with the canonical picker path only after atomic publication of all bytes. A known collision or denied request returns a rejection. A missing, ambiguous or mismatched reply yields creation unconfirmed, an untouched field and zero retries.

**Shipping condition.** Integrate native upload for a previewed UUID sibling under normal GM permissions. A matching native success confirms acknowledgement for that destination. A same-name race can replace the payload even after acknowledgement. The module-only upload passed isolated integration and the live tile pilot. [Live module pilot](../03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) [Accepted naming and collision risk](../../../decisions/2026-12-09-uuid-sibling-native-upload.md) · [Integration and pilot gates](../../architecture-delivery-plan.md#native-upload-integration)

[Accepted options](../../component-boundaries.md#accepted-options-and-storage-requirement) · [Historical exclusive creation requirement](../../../decisions/2026-12-09-exclusive-sibling-creation.md) · [Planner handoff](../../architecture-delivery-plan.md)
