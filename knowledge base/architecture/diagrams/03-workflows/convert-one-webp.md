---
title: Convert one WebP to KTX2
created: 2026-12-08
updated: 2026-12-09
status: accepted
tags: [architecture, workflow, file-picker, ktx2]
---

# Convert one WebP to KTX2

**Accepted workflow.** An existing tile references `maps/inn.webp` in writable User Data. The GM wants to create `maps/inn.ktx2` and use it on that tile. The dialog owns the conversion and the picker owns the original field. [Level 2 owners](../02-subsystems/webp-conversion-owners.md) · [Feature requirements](../../../features/convert-a-webp-from-the-file-picker.md)

The sequence below records the previous host-writer design. The maintainer requires module-only installation. The automatic storage step is open and the remaining dialog and picker checks still apply. [Current delivery plan](../../architecture-delivery-plan.md#storage-integration-is-blocked)

```mermaid
sequenceDiagram
    actor GM
    participant Picker as Tile File Picker and adapter
    participant Dialog as Conversion dialog and job
    participant Worker as Encoder worker
    participant Upload as Upload adapter
    participant Writer as Qualified host writer
    participant Data as Foundry User Data
    participant Tile as Tile sheet
    GM->>Picker: Click Convert to KTX2 on the inn.webp row
    Picker->>Dialog: Exact path, directory and original field binding
    Dialog->>Upload: Derive sibling path for preview
    Upload-->>Dialog: maps/inn.ktx2
    Dialog-->>GM: Show paths and remembered options
    GM->>Dialog: Press Convert
    Dialog->>Data: Read original WebP
    Data-->>Dialog: Source bytes
    Dialog->>Worker: Validate, decode and encode with captured options
    Worker-->>Dialog: Encoded KTX2 bytes
    Dialog->>Upload: Create the previewed sibling
    Upload->>Writer: Request exact sibling as GM
    Writer->>Writer: Check Foundry authority and local destination
    opt Authorized
        Writer->>Data: Atomically publish complete sibling if absent
    end
    alt Creation confirmed
        Writer-->>Upload: Confirmed exact path
        Upload-->>Dialog: Confirmed path and uploaded byte count
        Dialog->>Picker: Refresh relevant listing and request optional selection
        opt Field use checked and original binding still live
            Picker->>Tile: Apply returned path through native selection
        end
        Picker-->>Dialog: Listing and field outcomes
        Dialog-->>GM: Report saved path, size and any follow-up issue
        opt GM saves the edited tile
            GM->>Tile: Submit normally to persist texture.src
        end
    else Collision or permission denied
        Writer-->>Upload: Rejected with reason
        Upload-->>Dialog: Upload failure
        Dialog-->>GM: Report failure and retain field value
    else Reply lost or ambiguous
        Upload-->>Dialog: Creation unconfirmed
        Dialog-->>GM: Report uncertainty, leave field untouched, zero retries
    end
```

## Native tile entry point

On installed Foundry 14.371, the Appearance tab renders `texture.src` in `templates/scene/tile/appearance.hbs`. The native file input opens a picker, retains that picker instance on the element, and supplies a callback that assigns the selected path to the element’s value (`client/applications/elements/file-picker.mjs`). This gives the adapter an identity to check even if several tiles are open. At application time the originating element must still be connected to the original form and associated with the same picker. Looking up a field by name alone could write to a different tile.

Foundry’s `TileConfig` and `PlaceableConfig` support previewing a texture change. Submitting the existing tile sheet reaches `DocumentSheetV2._processSubmitData`, which updates the document. Verify automatic selection in the module through this caller, including with another tile sheet open. The live observations below exercised manual native selection.

## Branches the GM can observe

| When | Result |
|---|---|
| The GM changes an option and closes the dialog before pressing **Convert** | Remember the edit. The file, field and tile retain their prior state. **Restore defaults** also takes effect immediately. |
| The conversion is running | Show reading, encoding and upload stages. Use measured progress when available and an indeterminate bar otherwise. A second press in this dialog cannot start another job. Browsing elsewhere cannot change the captured source or destination. |
| Reading fails, the worker detects animation, or encoding fails | Stop before upload and show the stage and reason. Preserve the WebP, any existing KTX2 and the field. |
| The sibling exists or two GMs target the same unused name | Preserve the existing or winning file. A rejected request reports a collision and never selects the other request’s file. Shipping requires a verified storage-side create-if-absent operation. The module-only storage step is unresolved. |
| Upload succeeds with field use cleared | Refresh the relevant listing and report the saved path and actual size. The tile field retains its previous value. |
| The picker was opened without an identifiable field | Disable the field option, explain that the picker has no target field, retain its remembered value and allow file creation. |
| The original field closes during conversion, or selection or listing refresh fails after upload | Keep the successful file result and report the specific follow-up issue. Show the saved path and size. Do not retry the upload or redirect the selection to another form. |
| The GM closes the edited tile sheet without saving | Both files remain in User Data. The stored tile still references the WebP. |
| The GM saves the edited tile and a player reopens the scene | Foundry loads the tile’s persisted KTX2 path. Other references continue to use their existing assets. |

Closing during encoding cancels the job. Once upload starts, the dialog stays open through the final report. [Dialog ownership](../../component-boundaries.md#closing-the-conversion-dialog)

[Proposed picker adapter trace](../04-component-implementation/conversion-contracts.md#applying-a-confirmed-path-in-the-picker) · [Level 4 component contracts](../04-component-implementation/conversion-contracts.md)

## Acceptance checks

Live acceptance of the module is pending. The [feature record](../../../features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence) distinguishes the worker and simulated-upload checks from the earlier native Foundry upload and rendering observations below.

| Scenario | Expected result |
|---|---|
| GM opens the dialog, changes options, then restores defaults | Initially and after restore, ETC1S is selected, mipmaps and field use are checked, and UASTC is available. Edits persist after closing before Convert and apply only to that GM in that world. |
| GM converts a transparent static WebP | The refreshed picker lists both files. The reported path and byte count match the saved KTX2. Existing tiles still reference their original images. |
| GM converts with the field option checked, saves the tile, then a player reopens the scene | The tile stores the saved KTX2 path. Both clients see the expected dimensions, orientation and transparency. The player can use the scene and has no conversion action. |
| GM converts with the field option cleared | The KTX2 is available in User Data and the tile field retains its previous value. |
| The sibling filename already exists, including two conversions targeting the same name | Preserve the existing file. Report the collision. Verify the supported upload path can enforce this before shipping in-place output. |
| Input is animated or unreadable, encoding fails, or the directory is read-only | Explain the failure. Preserve the source and existing destination files. A failed operation must never report success. |

Also exercise the row button with a different row selected, double submission, closing before **Convert**, a standalone picker, closing the originating sheet while a second tile sheet is open, and dismissing the filled form without submitting. Check the visible outcomes above and verify the persisted tile path after reopening. For a concurrent trial, use different output bytes and verify that the downloaded sibling matches the successful request. Record this as an observation alongside the separate storage guarantee assessment.

Record the module revision, Foundry build, host system and observed result for each role. [Module smoke checklist](../../../how-to/check-a-foundry-module.md) · [Workflow index](_overview.md)

### Automatic writer checks

Run the host checks on the target local backend, then repeat the file, dialog and field checks through the integrated tile picker. Compare the WebP hash before and after each case.

| Case | Expected result |
|---|---|
| Writer absent or unqualified | Convert is disabled. Clicking or submitting the dialog dispatches zero uploads. |
| Check authority at the writer | A signed-in ordinary GM with upload permission can create the exact sibling in a permitted local folder. Missing session, disallowed role, missing upload authority or a destination outside the permitted sibling scope is rejected at the host. Verify zero file changes for each denial. |
| Occupied sibling | Record its hash before conversion. The GM sees a collision, the hash survives and the field retains its value. |
| Two GMs, same unused sibling, distinct valid KTX2 payloads | With both replies delivered, exactly one request confirms creation and the other reports a collision. Download the sibling and compare it with the winner’s payload. Only the winning request may apply its confirmed path to its original live field. |
| Creation succeeds but its reply is lost, ambiguous or identifies another path | Exactly one upload is dispatched. The dialog reports **Creation unconfirmed**, preserves the field and issues zero retries, even if a later listing shows the name. |
| Close before or after dispatch | Before dispatch expect cancellation and zero uploads even after a late encoder reply. After dispatch keep the dialog open through the final report. On exact-path confirmation refresh the listing and independently apply the path only if requested and the original binding is live. Only the GM’s normal parent-form save persists the reference. |

### Closing a running dialog

Use a controllable worker and upload adapter to exercise both sides of dispatch. Keep field use checked and the original tile open unless the case says otherwise. Repeat the file and field checks with the verified storage operation before the pilot.

| GM action and timing | File, field and visible result |
|---|---|
| Close during encoding, then deliver a late worker reply | The dialog closes and the GM receives one cancellation notice. The worker terminates and its buffers are released. Count zero upload requests. The WebP, destination and original field retain their prior state. |
| Try to close after dispatch while the upload reply is held, then confirm creation | The dialog stays open showing “Finishing upload.” Repeated close attempts still yield exactly one upload and one sibling. Verify the WebP hash, saved KTX2 bytes and reported path and size. The picker fills the original live field. The stored tile changes only on normal GM save. The job releases resources and the GM can close after the result. |
| Repeat confirmed creation with field use cleared, or with the original tile closed while another is open | Both files survive. With field use cleared, the original field keeps its value. With the original tile closed, the other tile stays untouched and the report identifies the unavailable field. In both cases the dialog reports the saved path and size. |
| Try to close during upload, then return a collision or lose the reply | The dialog stays open until it reports the outcome and releases resources. On collision the existing sibling bytes survive and the GM sees the rejection. For a lost reply, simulate a completed write with no confirmation. The GM sees “creation unconfirmed.” In both cases the original WebP and field retain their values and no automatic retry occurs. |
| Race close against the worker’s final reply | Exercise both orderings. Close first yields one cancellation and zero uploads. Dispatch first yields one upload and its final report. Each run produces exactly one terminal outcome. |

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
