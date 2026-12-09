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
| Close a running dialog · GM | During encoding, claim cancellation before worker cleanup and suppress late replies. Claim the upload stage at dispatch. Hold Close until the upload outcome is displayed. A matching reply makes the saved report dismissible before picker work begins. | Exercise close on both sides of dispatch with a delayed worker or upload reply. Verify the request count, file and field outcomes, and GM message. [Workflow checks](../03-workflows/convert-one-webp.md#closing-a-running-dialog) |
| Encode · running job | Accept WebP bytes and captured encoding choices. Validate the container and reject animation before decoding. Use the bundled, pinned Basis Universal encoder in a worker. Return KTX2 bytes or the failed stage and reason. Preserve dimensions, orientation and transparency at the base level. The worker has no storage or form responsibilities. | Check a static asymmetric transparent fixture, malformed data, animated WebP and encoder failure. Inspect the KTX2 for ETC1S and UASTC with mipmaps both on and off. Verify lower-resolution levels when enabled and only the base level when disabled. |
| Preview destination and upload · dialog and running job | Generate one cryptographically random UUID for this conversion. Replace the final WebP suffix with `-<uuid>.ktx2` in the captured User Data directory. Retain the source read path separately. Freeze the destination before preview. Submit those bytes once with the previewed filename through native FilePicker upload. The adapter returns the native success path. The dialog compares it to the frozen preview before calling the picker and reports the encoded payload’s byte length. Preserve a known rejection reason. For missing, ambiguous or mismatched replies report creation unconfirmed. | Use a mixed-case suffix and an encoded space. Compare preview, submitted filename and returned path. Exercise two GMs with distinct and forced-identical names, occupied targets, permission denial and a lost reply. [Native upload checks](../03-workflows/convert-one-webp.md#native-upload-checks) |
| Finish in picker · dialog after confirmed upload | Refresh the relevant live listing. Independently, if requested, use native selection on the original binding after rechecking field, form and picker identity. Report each outcome as it settles within its own 15-second deadline. A closed or replaced field yields an unavailable result. The dialog retains the saved path and size through either follow-up error. | Close the original sheet while a second tile is open. Simulate a refresh failure. Confirm one upload, accurate reporting and an untouched second form. Save or dismiss the first sheet in separate checks and reopen the document. |

## Conversion result

### Applying a confirmed path in the picker

**Traced at `25e59b1` on Foundry 14.371.** The dialog compares the upload reply with the frozen preview. On a match it displays the path and encoded byte count, leaves the upload stage and allows Close. It calls `finishInPicker(context, path, useField, report)` with the original context and the choice captured on Convert. [Dialog caller](../../../../scripts/conversion-dialog.mjs) · [Picker implementation](../../../../scripts/file-picker.mjs)

```mermaid
flowchart TD
    Start["Dialog displays saved result and allows Close"] --> Picker["Picker adapter starts independent operations"]
    Picker --> Browse["If picker still shows source and directory,<br/>browse with its type and extensions"]
    Browse --> Guard{"Newest refresh for this picker, within deadline,<br/>and reply still relevant after any active render?"}
    Guard -->|Yes| Render["Install listing and request unforced render"]
    Guard -->|No| Listing["Listing unavailable"]
    Picker --> Field{"Field use requested?"}
    Field -->|No| Skip["Field skipped"]
    Field -->|Yes| Binding{"Same connected field and original form,<br/>still owned by this picker?"}
    Binding -->|Yes| Apply["Apply confirmed path once through native selection"]
    Binding -->|No| Gone["Field unavailable"]
    Render --> Report["Report each outcome to its dialog as it settles"]
    Browse -->|Unavailable, failure or expiry| Report
    Apply -->|Applied, failure or expiry| Report
    Listing --> Report
    Skip --> Report
    Gone --> Report
```

**Listing.** A new refresh supersedes the older request on that picker. A connected picker rendering the same directory may finish its transition. The adapter waits via an unforced render and rechecks the deadline, latest request, open state, source and directory before installing the reply. A queued close can therefore finish without reopening the picker. After rendering, the adapter checks that the installed result is still current.

**Field.** The native tile element identifies its picker. For `FilePicker.fromButton`, the adapter records the direct input’s current owner on each instance’s first render. An older rerender cannot reclaim it. At application the captured field and form must still be connected, in a live window, and bound to the same picker. Dismissing the picker alone can leave a valid field. [Field-lifetime decision](../../../decisions/2026-12-09-conversion-field-lifetime.md)

Each operation has its own 15-second reporting deadline. While the dialog is open, it appends unavailable or failed outcomes to the saved report. Late settlements cannot replace that result or reopen a dismissed dialog. A timeout bounds the wait for native work already in progress. [Caller regressions and limits](../../2026-12-09-conversion-conformance-audit.md#fixes-and-caller-verification)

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
