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
| Preview destination and create sibling · dialog and running job | Derive the target once from the captured storage directory and basename, replacing only the final WebP suffix. Keep the exact source read path separate from the storage filename. On Convert, request creation of that target with the encoded bytes and GM permissions. Confirm a saved path identifying the intended sibling before returning that path and byte length. Report a confirmed rejection with its available reason. If the reply is missing or ambiguous, report that creation is unconfirmed. | Use a mixed-case suffix and an encoded space. Compare preview, returned path, listing and downloaded byte count. Exercise denied, occupied and unconfirmed results. Preserve every pre-existing file. |
| Finish in picker · dialog after confirmed upload | Refresh the relevant live listing. Independently, if requested, use native selection on the original binding after rechecking field, form and picker identity. Return refresh and field outcomes separately. A closed or replaced field yields an unavailable result. The dialog retains the saved path and size through either follow-up error. | Close the original sheet while a second tile is open. Simulate a refresh failure. Confirm one upload, accurate reporting and an untouched second form. Save or dismiss the first sheet in separate checks and reopen the document. |

## Conversion result

### Applying a confirmed path in the picker

**Proposed** · One internal call from the [tile workflow](../03-workflows/convert-one-webp.md#native-tile-entry-point). After upload, the dialog keeps the confirmed path and byte count. It calls the picker adapter with that path, the field-use choice captured on Convert, and the original picker context. The adapter returns two outcomes. This sketch uses an illustrative method name.

```mermaid
flowchart TD
    Call["Proposed · Picker adapter<br/>finishInPicker(maps/inn.ktx2, useField, original)"] --> Listing{"Original picker still showing<br/>the source directory?"}
    Listing -->|Yes| Refresh["Refresh that listing<br/>Record refreshed or refresh error"]
    Listing -->|No| Skip["Record listing unavailable"]
    Refresh --> Choice{"Use original field?"}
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

Refresh errors are captured locally so field handling still runs. Immediately before selection, verify that the captured field is connected, still belongs to the captured form, and still identifies the same picker that opened the job. A callback held from an old picker or a matching field name in tile B is insufficient. Exercise a failed refresh followed by successful selection, and a successful refresh followed by an unavailable field or selection error. In each case the dialog reports the saved file once. [Field-lifetime decision](../../../decisions/2026-12-09-conversion-field-lifetime.md)

A confirmed file result survives a failed field callback or listing refresh. An unconfirmed upload cannot select a path or trigger an automatic retry. Finding the name in a later listing cannot establish which request wrote it.

## Storage evidence and shipping condition

In installed Foundry 14.371, the native client method in `client/applications/apps/file-picker.mjs` posts the file and target. It can return a response with a path, a false value, an empty object or no value. Some errors are displayed directly by Foundry. Preserve a reason when available and avoid guessing whether a generic failure was a collision.

The native upload handler in `dist/server/views/upload.mjs` sends the file through `Files.upload` to local storage. In `dist/files/local.mjs`, the destination existence check and placement of the temporary upload are separate operations. The installed `express-fileupload` move in `lib/fileFactory.js` and `lib/utilities.js` uses a rename with a copy fallback. Neither path reserves the destination exclusively at creation. This source trace is specific to local User Data on this build. The [earlier concurrent trial](../03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) observed a rejected upload and intact winning bytes.

**Shipping condition.** Before shipping conversion, verify a supported storage-side create-if-absent operation for the exact sibling path under GM permissions with module-only installation. A prior browse or client lock cannot protect against another writer. If no compatible operation is identified, bring the conflict between fixed sibling names, host setup and overwrite protection back to the maintainer. Independent picker, preference and encoder work can proceed.

[Accepted options](../../component-boundaries.md#accepted-options-and-storage-requirement) · [Shipping decision](../../../decisions/2026-12-09-exclusive-sibling-creation.md) · [Planner handoff](../../architecture-delivery-plan.md)
