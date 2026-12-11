---
title: Convert one WebP to KTX2
created: 2026-12-08
updated: 2026-12-11
status: accepted
tags: [architecture, workflow, file-picker, ktx2]
---

# Convert one WebP to KTX2

**Accepted workflow.** An existing tile references `maps/inn.webp` in writable User Data. The GM can preview and create a fresh `maps/inn-<uuid>.ktx2` and use it on that tile. The dialog owns the conversion and the originating adapter owns optional field application. [Component owners](../../component-boundaries.md) · [Feature requirements](../../../features/convert-a-webp-from-the-file-picker.md)

The **Convert to KTX2** shortcut beside the Tile Appearance texture field starts from the current form value. Its adapter verifies exact directory membership and permission before opening the dialog and handles its optional field assignment after confirmation. The sequence below follows the File Picker row action. [Both entry paths](../../foundry-integration.md#tile-appearance-action)

The dialog reads and inspects the compressed source on open. The sequence follows an eligible WebP through conversion. Encoding starts on Convert. [Original-resolution preflight and worker contract](../04-component-implementation/conversion-contracts.md#size-preflight-and-encoding)

Each dialog generates its UUID when preparing the preview. In this sequence, UUID represents the full value shown to the GM. [Native upload integration](../../architecture-delivery-plan.md#native-upload-integration)

The [proposed transfer and settings workflow](../04-component-implementation/conversion-preview-and-upload.md) follows this same tile through measured upload, delayed confirmation and one optional field change. The maintainer retained UUID previews for this work.

```mermaid
sequenceDiagram
    actor GM
    participant Picker as Tile File Picker and adapter
    participant Dialog as Conversion dialog and job
    participant Worker as Encoder worker
    participant Upload as Upload adapter
    participant Writer as Foundry native FilePicker upload
    participant Data as Foundry User Data
    participant Tile as Tile sheet
    GM->>Picker: Click Convert to KTX2 on the inn.webp row
    Picker->>Dialog: Exact path, directory and original field binding
    Dialog->>Upload: Generate and capture one UUID sibling for preview
    Upload-->>Dialog: maps/inn-UUID.ktx2
    Dialog-->>GM: Show paths and remembered options
    Dialog->>Data: Read original WebP
    Data-->>Dialog: Source bytes
    Dialog->>Worker: Inspect source and retain bytes
    Worker-->>Dialog: Dimensions, active limits and encoding path
    Dialog-->>GM: Show eligible presets and any renderer warning, enable Convert
    GM->>Dialog: Press Convert
    Dialog->>Worker: Recheck source, decode and encode with captured options
    Worker-->>Dialog: Encoded KTX2 bytes
    Dialog->>Dialog: Retain encoded byte length for the report
    Dialog->>Upload: Create the previewed sibling
    Upload->>Upload: Recheck frozen writer, method and original folder permission after any preparation
    Upload->>Writer: On authorization, submit previewed filename and bytes as GM
    Writer->>Writer: Check upload permission and local destination
    opt Authorized
        Writer->>Data: Check for occupied name, then place file
    end
    alt Native success
        Writer-->>Upload: Success with reported path
        Upload-->>Dialog: Created status and reported path
        Dialog->>Dialog: Compare reported path with frozen preview
        alt Paths match
            Dialog-->>GM: Show saved path and encoded size, allow Close
            Dialog->>Picker: Start listing and optional field work
            par Relevant listing
                Picker->>Picker: Refresh only the latest relevant listing for this picker
                Picker-->>Dialog: Report listing outcome
            and Original field
                opt Field use checked and original binding still live
                    Picker->>Tile: Apply confirmed path once through native selection
                end
                Picker-->>Dialog: Report field outcome
            end
            Note over Dialog,GM: Append each issue as it arrives while the dialog is open
            opt GM saves the edited tile
                GM->>Tile: Submit normally to persist texture.src
            end
        else Path missing or different
            Dialog-->>GM: Creation unconfirmed, field untouched, zero retries
        end
    else Authoritative rejection
        Writer-->>Upload: Rejected with available reason
        Upload-->>Dialog: Upload failure
        Dialog-->>GM: Report failure and retain field value
    else Reply lost, bare false or otherwise ambiguous
        Upload-->>Dialog: Creation unconfirmed
        Dialog-->>GM: Report uncertainty, leave field untouched, zero retries
    end
```

## Native tile entry point

On installed Foundry 14.371, the Appearance tab renders `texture.src` in `templates/scene/tile/appearance.hbs`. The native file input opens a picker, retains that picker instance on the element, and supplies a callback that assigns the selected path to the element’s value (`client/applications/elements/file-picker.mjs`). This gives the adapter an identity to check even if several tiles are open. At application time the originating element must still be connected to the original form and associated with the same picker. Looking up a field by name alone could write to a different tile.

Foundry’s `TileConfig` and `PlaceableConfig` support previewing a texture change. Submitting the existing tile sheet reaches `DocumentSheetV2._processSubmitData`, which updates the document. The earlier native trial exercised manual selection. The module pilot exercised automatic selection, ordinary save and dismissal, and a closed originating sheet with another tile still open. [Native trial](#native-foundry-checks-on-2026-12-08) · [Module pilot](#live-module-pilot-on-2026-12-09)

## Branches the GM can observe

| When | Result |
|---|---|
| The GM changes an option and closes the dialog before pressing **Convert** | Remember the edit. The file, field and tile retain their prior state. **Restore defaults** also takes effect immediately. |
| The generated basename contains characters that native multipart upload would change | Display the paths and the reason to rename the WebP. **Convert** stays disabled and form submission starts no read, encoding or upload. |
| The conversion is running | Show reading, encoding and upload stages. Use measured progress when available and an indeterminate bar otherwise. A second press in this dialog cannot start another job. Browsing elsewhere cannot change the captured source or destination. |
| Reading fails, the worker detects animation, or encoding fails | Stop before upload and show the stage and reason. Preserve the WebP, any existing KTX2 and the field. |
| Two GMs convert the same WebP | Each dialog previews its own UUID path. With distinct names both uploads can succeed. If a generated name is already occupied at the native check, the request fails. A rare same-name race can replace bytes after both requests pass that check. |
| Upload succeeds with field use cleared | Refresh the relevant listing and report the saved path and actual size. The tile field retains its previous value. |
| The picker was opened without an identifiable field | Disable the field option, explain that the picker has no target field, retain its remembered value and allow file creation. |
| The original field closes during conversion, or selection or listing refresh fails after upload | Keep the successful file result and report the specific follow-up issue. Show the saved path and size. Do not retry the upload or redirect the selection to another form. |
| The GM closes the edited tile sheet without saving | Both files remain in User Data. The stored tile still references the WebP. |
| The GM saves the edited tile and a player reopens the scene | Foundry loads the tile’s persisted KTX2 path. Other references continue to use their existing assets. |

Close cancels through deferred forwarding preparation and releases the encoded bytes even if the provider never settles. After handoff Close waits for an outcome or the two-minute warning. On matching confirmation the GM can dismiss the saved report immediately, including while listing or field selection is pending. [Dialog ownership](../../component-boundaries.md#closing-the-conversion-dialog)

[Shipped picker adapter trace](../04-component-implementation/conversion-contracts.md#applying-a-confirmed-path-in-the-picker) · [Level 4 component contracts](../04-component-implementation/conversion-contracts.md)

## Acceptance checks

The live pilot exercises the deployed module in the designated GURPS world. The isolated 14.371 integration covered two independent GM uploads, occupied-name rejection, denied permission and unsupported filenames. The earlier native rendering baseline used manually selected fixtures. [Live pilot results](#live-module-pilot-on-2026-12-09) · [Integrated results](../../architecture-delivery-plan.md#native-upload-integration) · [Native rendering baseline](#native-foundry-checks-on-2026-12-08)

| Scenario | Expected result |
|---|---|
| GM opens the dialog, changes options, then restores defaults | On first use and after restore, Compact is selected and mipmaps and field use are checked. ETC1S is available on the single-pass route. Opening a strip-only file preserves a saved ETC1S choice for the next eligible file. Edits persist after closing before Convert and apply only to that GM in that world. |
| GM converts a transparent static WebP | The refreshed picker lists both files. The reported path and byte count match the saved KTX2. Existing tiles still reference their original images. |
| GM converts with the field option checked, saves the tile, then a player reopens the scene | The tile stores the saved KTX2 path. Both clients see the expected dimensions, orientation and transparency. The player can use the scene and has no conversion action. |
| GM converts with the field option cleared | The KTX2 is available in User Data and the tile field retains its previous value. |
| A plain sibling already exists | Compare the WebP and plain sibling hashes before and after the UUID upload. Both survive. The dialog reports the generated path. |
| Input is animated or unreadable, encoding fails, or the directory is read-only | Explain the failure. Preserve the source and existing destination files. A failed operation must never report success. |

Also exercise the row button with a different row selected, double submission, closing before **Convert**, a standalone picker, closing the originating sheet while a second tile sheet is open, and dismissing the filled form without submitting. Check the visible outcomes above and verify the persisted tile path after reopening. Run the two-GM and forced-collision cases below with distinct payloads.

Record the module revision, Foundry build, host system and observed result for each role. [Module smoke checklist](../../../how-to/check-a-foundry-module.md) · [Workflow index](_overview.md)

### Native upload checks

Exercise the module through the original tile picker on 14.371 local User Data. Use deterministic UUIDs and controlled replies in fixtures for rare cases. Compare the source WebP and any pre-existing plain sibling by hash before and after each case.

| Case | Expected result |
|---|---|
| Open two conversions on one row | Each previews a fresh full UUID path in the captured directory. Editing options, rerendering or browsing elsewhere preserves the displayed destination for that run. Use mixed-case WebP and encoded spaces. Compare the preview, submitted filename and canonical returned path. |
| Preview a generated basename with a double quote, CR, LF, backslash or a slash exposed by decoding the row name | The dialog explains why the WebP must be renamed and disables **Convert**. Attempt form submission and count zero reads and zero uploads. Verify the source, directory contents and original tile field retain their prior values. |
| Eligible GM and permitted folder | With only the module installed, one submit sends one native upload. Check downloaded bytes and reported size. With the adapter unavailable, Convert and form submission send zero uploads. Players have no row action. Exercise denied upload permission or a read-only destination and verify zero file changes or field updates. |
| Two GMs, same WebP, distinct UUIDs and KTX2 payloads | Both can succeed. Compare each downloaded output with its own payload. Each dialog reports its own path and size. Only the matching confirmation may reach that GM’s original live field. |
| Pre-occupy the generated name before upload | An authoritative rejection leaves the occupied bytes and field intact. Report its reason. A bare false from the stock promise fallback leaves creation unconfirmed. Count one request, zero retries and zero alternate names. |
| Force the same UUID in both jobs and model both passing the native existence check | Permit two matching acknowledgements for the same path. Each may apply that path to its own live field. One payload can replace the other. Record both replies and the final bytes without requiring a single winner response or claiming preservation. |
| Rejection, lost reply after placement, empty reply or wrong returned path | A known rejection reports the available reason. An uncertain reply reports **Creation unconfirmed**, even if the name appears in a later listing. Each case triggers zero listing refreshes, field applications or retries. |
| Optional field and normal save | On matching confirmation, refresh the relevant listing and independently apply the path if requested and the original field, form and picker still match. Exercise refresh failure, standalone picker and original tile closed with another open. Save and dismiss in separate checks, then reopen the tile to verify persistence. |

### Closing a running dialog

Use a controllable worker and upload adapter to exercise both sides of dispatch. Keep field use checked and the original tile open unless the case says otherwise. Repeat the file and field checks with the integrated native upload before the pilot.

| GM action and timing | File, field and visible result |
|---|---|
| Close during encoding, then deliver a late worker reply | The dialog closes and the GM receives one cancellation notice. The worker terminates and its buffers are released. Count zero upload requests. The WebP, destination and original field retain their prior state. |
| Try to close after dispatch while the upload reply is held, then confirm creation | The dialog stays open showing upload progress and then “Waiting for Foundry to confirm…”. Repeated close attempts still yield exactly one upload and one sibling. Verify the WebP hash, saved KTX2 bytes and reported path and size. The picker fills the original live field. The stored tile changes only on normal GM save. Hold either picker operation pending and verify the GM can close the saved report while the other operation settles independently. |
| Wait two minutes with no new bytes or with no acknowledgement after the body completed | The warning offers Close. Resume the transfer and confirm while open to apply the original field once. In a separate run, dismiss the warning and deliver a late success. The saved sibling can exist while the field keeps its prior value. |
| Repeat confirmed creation with field use cleared, or with the original tile closed while another is open | Both files survive. With field use cleared, the original field keeps its value. With the original tile closed, the other tile stays untouched and the report identifies the unavailable field. In both cases the dialog reports the saved path and size. |
| Try to close during upload, then return a collision or lose the reply | The dialog stays open until it reports the outcome and releases resources. On collision the existing sibling bytes survive and the GM sees the rejection. For a lost reply, simulate a completed write with no confirmation. The GM sees “creation unconfirmed.” In both cases the original WebP and field retain their values and no automatic retry occurs. |
| Race Close against the actual upload handoff after any deferred preparation | Exercise both orderings. Close first yields one cancellation and zero uploads. Dispatch first yields one upload and its final report. Each run produces exactly one terminal outcome. |

### Automatic writer checks

The withdrawn host design required an authorized GM, an occupied file surviving intact and exactly one successful creation for two concurrent payloads at the same path. Its offline results are recorded in the [host qualification observations](../../architecture-delivery-plan.md#writer-qualification-observations-on-2026-12-09). The module release uses the [native upload checks](#native-upload-checks).

## Native Foundry checks on 2026-12-08

Playwright MCP exercised Foundry 14.371 in the running `gurps-4e-x-test` world with the `gurps-4e-x` system. The installed compressor scaffold was at `ca76430` and inactive. The test used separate GM and player browser contexts and a disposable, inactive scene. The GM browser decoded a 128 × 64 WebP with red, green, blue and transparent quadrants and generated a UASTC KTX2 using the Khronos WebAssembly library shipped with this Foundry build.

| Role and action | Expected | Observed |
|---|---|---|
| GM uploads both fixtures through the native File Picker upload API | Both files appear in User Data | The listing contained the 564-byte WebP and the 8,400-byte KTX2. A later hash check confirmed the original WebP bytes. |
| GM opens the tile's texture picker, selects the KTX2, submits the tile sheet, reloads and reopens the scene | The saved tile displays the KTX2 | The tile retained the KTX2 path. The native texture measured 128 × 64, and the canvas showed the three colors in their original positions with the scene visible through the fourth quadrant. |
| Player views the scene, reloads and reopens it | The player sees the same tile | The saved path, texture dimensions, orientation and transparency matched the GM observation. Both clients initially returned to the world's active scene on reload. |
| GM uploads a different KTX2 to an existing fixture filename | The original bytes survive | Foundry rejected the second upload. SHA-256 matched before and after. |
| GM starts two simultaneous uploads of different KTX2 bytes to one unused name | One succeeds and its bytes survive | In one trial, one upload returned a saved path, the other returned a collision error, and the downloaded file matched the successful upload. An atomic create guarantee remains unverified. |

Both clients also reported missing PNG assets on the pre-existing active scene. The expected collision errors concerned only the disposable uploads. Source deletion remains outside the native File Picker operations identified for this build. The live module pilot below exercises the module’s encoder, dialog and automatic field selection. [Live pilot results](#live-module-pilot-on-2026-12-09)

## Live module pilot on 2026-12-09

The module was enabled at deployed runtime revision `59dd000` on Foundry 14.371 with local User Data in `gurps-4e-x-test`, system `gurps-4e-x`, at `https://foundry-dev.xidriel.me`. After the operator relaunched the world from Setup, the GM’s reload fetched `scripts/main.mjs` and the native picker showed the conversion action. The checks used isolated GM and Player sessions under normal world permissions. The separate inactive scene `KTX2 Native Pilot c1e52d39` contained no tokens and had token vision disabled. Fixtures were in `worlds/gurps-4e-x-test/assets/ktx2-native-c1e52d39`.

| Role and action | Expected | Observed |
|---|---|---|
| GM edits options, closes before conversion, reopens and restores defaults | Preferences persist and defaults can be restored. | The reopened dialog kept the GM’s edits. Restore defaults returned ETC1S, mipmaps checked and field use checked. |
| GM converts with field use checked and saves the tile | The dialog reports the saved output and updates the original live field. The stored tile changes on normal form save. | The dialog reported a 1,247-byte ETC1S output. The original field received the UUID path and the stored tile kept the WebP until the GM used the tile form’s Save action. |
| GM converts with field use checked and dismisses a separate edit | The KTX2 stays available and the dismissed tile retains its original WebP. | Reopening the tile showed the WebP. The new output remained in the refreshed listing. |
| GM converts with UASTC, mipmaps off and field use cleared | Save a sibling while retaining the current field value. | The dialog reported an 8,384-byte KTX2 and left the field on the WebP. |
| GM closes tile A with tile B open, then starts conversion | Save the output and report the unavailable original field. Preserve tile B’s field and both stored paths. | The dialog reported a 1,247-byte output and the unavailable original field. Tile B’s live field and stored value kept the WebP. Tile A retained its previously saved UUID path. |
| GM clicks the WebP row action in a standalone picker with the plain KTX2 row selected | Convert the clicked WebP and disable field use. Keep both tile paths. | The dialog reported the WebP as its source and showed field use unchecked and disabled. It saved a 1,247-byte output and both stored tile paths retained their values. |
| GM compares reports, downloads and original files | The new paths and sizes match the listing and downloads. Source and plain sibling bytes survive. | The save, dismissal and unchecked-field reports matched their listings and downloads. SHA-256 stayed the same for the 562-byte `Inn Yard.WeBp` and the 406-byte `Inn Yard.ktx2`. |
| GM reloads the browser and reopens the scene | The saved tile renders the correct KTX2 and its neighbor keeps the WebP. | The saved tile used `Inn Yard-7f0951d1-6797-4d2a-8295-2e64f29522a6.ktx2`. The native texture measured 128 × 64 with red, green and blue in the expected quadrants and the scene background visible in the fourth. The neighboring tile stayed on the WebP. |
| Player reloads and reopens the scene | The saved tile has the same path, dimensions, orientation and transparency as in the GM session. | The tile used the same saved UUID path and measured 128 × 64 with the expected red, green and blue quadrants. For both roles, pixels in the transparent quadrant matched the adjacent scene background. |
| Player attempts to open the native picker | The player has no conversion action. | Foundry left the picker closed because this Player role lacks `FILES_BROWSE`. There were zero conversion controls. The GM had a working row. The browser fixture separately verifies the non-GM gate when a picker renders. [Picker tests](../../../../tests/file-picker.test.mjs) |
| GM and player inspect the console after reload and reopening | The pilot texture loads and the module reports no runtime errors. | Both sessions showed pre-existing missing A/B/C PNGs on the `SMK-Hex-Arena` scene during initial load and reload. The pilot showed no module or KTX2 errors. |
