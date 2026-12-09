# WebP conversion implementation plan

Approved roadmap and first batch. Use visible native builders and reviewers. The assigned checkout is `/opt/foundry-dev/foundrydata/Data/modules/ktx2-asset-compressor/.worktree/architecture-webp-conversion` on `task/architecture-webp-conversion`, based on `55f82c16f40ef150756b3aca36878e7fc327a2ed`. Keep this plan on the task branch and remove it before delivery.

Follow the [feature requirements](knowledge%20base/features/convert-a-webp-from-the-file-picker.md), [component contracts](knowledge%20base/architecture/diagrams/04-component-implementation/conversion-contracts.md), [tile workflow and race checks](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md) and [delivery dependencies](knowledge%20base/architecture/architecture-delivery-plan.md). The four architecture findings are closed. Live module acceptance is pending. Apply the project principles for ownership, language coverage, caller verification and isolated delivery.

## Implementation checklist

### 1. Native picker and field capture · reviewed

- [x] Wire the GM-only WebP row and English/Russian source preview into the native picker, following Dynamic Token Mask at `8bbcc17`. Recheck eligibility on activation and hand the preview the clicked row’s exact path, basename, source, directory, original picker and optional live field/form binding.
- [x] Verify the four native views in Chromium fixtures, including rerenders, activating a different row from the selection, keyboard and drag behavior, ineligible sources, folders, permissions, player visibility, standalone and two-tile callers. Ten tests passed at `b452107`.
- [x] Preserve tile A’s original binding across a window move and picker rerender while tile B stays open. The fix passed independent review at `d73d07b`. [Batch 1 evidence](#batch-1-evidence)

### 2. Dialog options and preferences · reviewed

- [x] Show the exact source and sibling paths in both locales. Decode the captured directory once for display and replace only the final WebP suffix in the basename. Verify spaces and a literal percent in folder names, and preserve the encoded source URL and original storage target.
- [x] Default to **Smaller file** (ETC1S) with mipmaps and field use checked. Offer **Higher detail** (UASTC) and allow mipmaps to be cleared with either preset.
- [x] Persist each edit in order per GM per world. Close before Convert, reopen, restore defaults and reopen again. Check two GMs in one world, one GM across worlds, and a visible error if a preference write fails. A standalone picker disables field use with a reason and preserves the saved choice. [Batch 2 evidence](#batch-2-evidence)

### 3. Bundled worker · reviewed

- [x] Pin Basis Universal `v2_50` (`9bebe16`). Inspect ETC1S and UASTC with mipmaps on and off. Verify dimensions, orientation and transparency with an asymmetric fixture. Expect lower-resolution levels with mipmaps on and only the base level with them off. [Batch 3 evidence](#batch-3-evidence)
- [x] Bundle the verified JS/WASM pair and notices. Run encoding in a worker in the GM’s browser. Validate the WebP container and reject animation before decoding.

### 4. Dialog job and picker follow-up with simulated storage · reviewed

- [x] Start work only on **Convert**. Read the exact captured row path, including URL encoding. Double-submit and browse elsewhere during encoding. Verify the picker stays responsive, the WebP survives, and exactly one upload targets the previewed sibling using the captured options. The dialog shows reading, encoding and upload stages with measured progress when available and an indeterminate bar otherwise.
- [x] Fail the read, supply animated or malformed WebP, and force an encoder failure. Each case reports the failing stage and available reason, releases resources and sends zero uploads. Verify the field and existing files retain their original values.
- [x] Race close against the worker reply in both orders. Close first cancels encoding, terminates the worker, releases buffers and gives one cancellation notice. A late reply sends zero uploads. After dispatch, repeated close attempts show **Finishing upload** and keep the dialog open through cleanup and the final report. Expect one upload and one terminal outcome.
- [x] Only confirmed creation of the intended sibling triggers picker follow-up. Refresh the relevant live listing and independently apply the returned path through native selection if field use was checked and the original field, form and picker still match. Check cleared field use, successful creation from a standalone picker, and tile A closed with tile B still open.
- [x] Fail the listing refresh with a valid field, then fail field selection after a successful refresh. In each case complete the independent follow-up, report the saved path and actual byte count with the specific issue, and verify one upload.
- [x] Simulate a denied write, a collision and a completed write with a lost or ambiguous reply. Report a confirmed rejection with its available reason. Report **creation unconfirmed** for an ambiguous result, even if the filename subsequently appears. Preserve the field in every case and verify zero automatic retries. [Batch 4 evidence](#batch-4-evidence)

### 5. Host writer qualification and conditional integration

- [x] Investigate whether a module running with normal GM permissions can create the exact sibling atomically in local User Data on Foundry 14.371. No qualifying operation was found. [Batch 5 evidence](#batch-5-evidence)
- [x] Apply the [operator-installed writer decision](knowledge%20base/decisions/2026-12-09-operator-installed-sibling-writer.md) at `d9eb849eeab4`. Convert requires a qualified, available writer.
- [x] Identify the operator’s GURPS test instance for qualification. The 14.371 world manifest under the development host’s User Data identifies `gurps-4e-x-test` and system `gurps-4e-x`.
- [x] Build and independently review the host writer candidate for that instance. The opt-in candidate at `2a9a5b9` is separate from the module’s entry points. [Candidate evidence](knowledge%20base/architecture/architecture-delivery-plan.md#writer-qualification-observations-on-2026-12-09)
- [x] Operator approved installing writer `2a9a5b9` on the GURPS development instance and restarting `foundry-dev.service` for qualification.
- [ ] Install the reviewed files outside User Data under administrator ownership, restart the service, and verify the loaded revision and world. The service account needs an administrator to perform the installation. [Live preparation](knowledge%20base/architecture/architecture-delivery-plan.md#live-qualification-preparation)
- [ ] Identify the writer installation and revision, its Foundry 14.371 session integration, and its target local filesystem. Exercise the actual write as an ordinary authorized GM. Verify zero file changes for a missing world session, disallowed role, missing `FILES_UPLOAD`, and a destination outside the permitted sibling scope. Recheck authority on each write.
- [ ] Verify the candidate’s final operation publishes the complete KTX2 at the exact absent sibling. Check that an occupied sibling retains its bytes and that two authorized GMs submitting distinct valid payloads receive one confirmation and one collision. Download the sibling, match the winner’s bytes and verify the source WebP hash for every case.
- [ ] **Blocked on writer qualification.** Integrate through the dialog’s upload adapter and run the [automatic writer checks](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md#automatic-writer-checks). Verify cancellation sends zero uploads, an ambiguous reply preserves the field without retrying, and confirmed creation reaches only the original live field, form and picker. Check writer unavailability, mixed-case extensions, encoded spaces and a valid output larger than the WebP. Compare the preview, returned path, refreshed listing and downloaded bytes.

### 6. Live Foundry VTT checks

- [x] **Native baseline, 2026-12-08.** On Foundry 14.371, isolated GM and player sessions in `gurps-4e-x-test` (`gurps-4e-x`) verified native fixture upload, manual KTX2 tile selection and save, and rendering after reopening the scene. The compressor scaffold at `ca76430` was inactive. [Recorded observations](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)
- [ ] Record the operator-designated world, system and server URL for the module pilot and identify the deployed module and writer revisions.
- [ ] **Module pilot · blocked on verified storage integration and environment designation.** Confirm the deployed revision and enabled module on 14.371. In a GM session, open the row from a tile, convert a transparent WebP and compare the reported path and size with the saved sibling. Verify both files appear in the refreshed picker and the original WebP hash matches. With field use cleared, verify the original field value.
- [ ] Dismiss and save the edited tile in separate runs. Reopen the scene. After dismissal the tile still uses the WebP. Only a normal parent-form save persists the KTX2 path. Other tiles keep their original references in both cases. In isolated GM and player sessions, check dimensions, orientation and transparency. Confirm only the GM sees the conversion action. Record role, action, expectation, observation and any reason a check is pending. [Live procedure](knowledge%20base/how-to/run-live-foundry-checks/run-live-foundry-checks.md)

The planner commits tested changes and requests a fresh review for each batch. Run applicable metadata, locale, targeted behavior and full suite checks. Record gaps separately from observations. Batches 1 and 2 used Standard builders. Batches 3 and 4 use Difficult builders for worker qualification and the dialog’s cancellation and upload races. The maintainer approved batch 4 with simulated upload outcomes.

## Batch 1 evidence

Tested commit `b452107` on Foundry 14.371-shaped browser fixtures. All ten Chromium tests passed, including native keyboard activation, click and drag behavior, rerenders, picker identity with two tile sheets, English and Russian labels, and Dynamic Token Mask hit targets. Manifest paths and language keys, JavaScript syntax, whitespace and knowledge checks passed. An independent fixture rendered all four installed native picker body templates. No module deployment or live acceptance run took place.

Independent review of `a9abab1..b452107` found a field-binding issue. Open a tile's picker, move the still-open tile sheet into a detached window, then activate the WebP row. In the reviewer's Chromium reproduction the original field was still connected and associated with the picker, but the adapter returned no binding after the move. The approved fix captures the binding on first render and checks the original field, form and picker again on activation. Both new Chromium regressions failed at `e0ea010`. At `d73d07b`, the detached-window check kept tile A’s binding through a rerender with tile B open, and the replacement and standalone checks returned no binding. All 12 tests passed. The independent reviewer reran the suite and reported no findings.

## Batch 2 evidence

All 16 Chromium fixture tests passed at `134ed54`. They exercised both locales, a mixed-case WebP suffix with an encoded space and percent sign, queued edits across immediate close and reopen, Restore defaults, standalone field availability and recovery from a preference write failure. The settings fixture exercised two GM identities in one world and the same GM identity in two worlds. The installed Foundry 14.371 settings implementation stores user-scoped records by user ID in the active world's settings collection. Live module acceptance is tracked in batch 6.

Independent review of `de2f4f9..134ed54` found one issue. For a folder named `GM Assets`, the sibling preview showed `maps/GM%20Assets/Inn Yard.ktx2`. Foundry returns an encoded directory and a decoded row basename. The native picker decodes the directory for display. The reviewer also rerendered the dialog and observed the selected preset and one save per edit.

The approved regression failed at `e9a306f`. At `50bb16d`, activating the picker row displayed `maps/GM Assets/%20/50% Keep.webp.ktx2` and preserved both the original source URL and the encoded picker target. The subfolder is literally named `%20`. A fresh reviewer reran all 16 Chromium fixture tests and reported no findings.

## Batch 3 evidence

All 25 Chromium tests passed at `873e29a`. The encoder tests covered both presets and mipmap settings, EXIF orientation, a one-pixel image, cancellation, invalid and animated inputs, oversized dimensions and encoder initialization failure. The JS, WASM and license files matched the pinned upstream revision. The worker checks the build’s 12,582,912-pixel limit before decoding.

In an offline check, the installed Foundry 14.371 transcoder read all four worker outputs from the 64 × 32 fixture. Both presets produced one level with mipmaps off and seven with them on. The decoded samples retained orientation and transparency. The live GM/player pilot remains pending in batch 6. [Encoder qualification](knowledge%20base/architecture/architecture-delivery-plan.md#bundled-encoder-qualification)

A fresh reviewer reported no findings for `3bb6a73..873e29a`. All nine encoder tests passed on independent rerun. The reviewer also encoded a 19 × 5 lossless WebP with partial transparency using both presets and verified five mip levels for each output.

## Batch 4 evidence

All 48 Chromium tests passed at `75ba8fe`, including 23 dialog job checks. With a simulated writer, the row read the original encoded URL, the real worker returned KTX2 bytes and the dialog reported the exact sibling and uploaded byte count. The original form persisted the new path only on its own submit. The packaged dialog disables **Convert** and explains the storage requirement.

Closing during encoding produced one cancellation notice and zero uploads even when the worker replied late. When upload won the race, the dialog stayed open through picker follow-up and the final report. The tests covered a closed tile with another tile open, cleared field use, standalone and direct-field pickers, independent listing and field failures, rejection, collision, and missing, lost or mismatched replies. Every ambiguous result preserved the field and issued zero retries. The [feature record](knowledge%20base/features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence) records the separate offline check with the installed Foundry dialog class.

Independent review found two waits that could keep the dialog open indefinitely. The existing lost-reply fixture rejected its promise. When the writer stayed silent after creating the file, the dialog still showed **Finishing upload** after 24 simulated hours. When the writer confirmed but the native listing callback stayed silent, the dialog also hung and the original field never received the confirmed path.

The maintainer approved both fixes and a fresh review. Bound the wait for upload confirmation, report **creation unconfirmed** on expiry, and ignore late replies without retrying. Bound the listing refresh separately, keep a confirmed path and size, complete the independent original-field check, and prevent a late listing from changing the picker. Add regressions through the dialog for both silent operations.

All three new regressions failed at `44aa17c`. At `a48a546`, all 51 Chromium tests passed. Upload confirmation now expires two minutes after dispatch or the last increase in transferred bytes. The native listing reply has a separate 15-second deadline. In the offline Foundry dialog check, an unanswered upload yielded one request, zero field changes and **Creation unconfirmed**. An unanswered refresh yielded the confirmed 405-byte result, one original-field change and a refresh warning. Delivering each late acknowledgement left its terminal result intact.

A fresh reviewer reported no findings for `44aa17c..a48a546`. Six Chromium checks passed on independent rerun, including both close orderings, both late upload outcomes, the silent refresh and the production storage gate. A separate timer check verified deadline extension on progress and cleanup on success, expiry and synchronous failure.

## Batch 5 evidence

The 14.371 investigation traced the public picker API through GM upload authorization and the local User Data backend. KTX2 uploads reject a name already occupied when checked. The subsequent file move has no condition requiring that name to remain absent. The other supported entry points examined provide no independent way to create the requested sibling exclusively. [Storage evidence and shipping condition](knowledge%20base/architecture/diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

The December 8 GM checks preserved an existing sibling and produced one matching winner in a concurrent trial. Batch 5 used those recorded observations and ran an offline Chromium check confirming that neither the Convert button nor form submission can dispatch a production upload. Storage integration and the live GM/player pilot remain blocked. [Native observations](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)

A fresh reviewer reported no findings for `423e6dc..26b3c80`. The reviewer independently traced GM authorization and KTX2 file placement in the installed build, checked the public API and alternate upload destinations, and reran the offline dialog check.

At the start of host-writer qualification (`d9eb849eeab4`), seven offline Chromium checks passed. The packaged dialog prevented conversion by button and form submission. With simulated storage, the checks covered both close orderings, the closed original tile, collision, and late confirmation or rejection after upload timeout. The actual host and integrated checks remain pending.

The candidate was exercised offline through the installed Foundry 14.371 join and session code with a fixture world, real server User objects and disposable assets. Four denied requests left all files unchanged. Two signed-in fixture GMs sent distinct valid payloads to one unused name. One request confirmed creation, the other reported a collision, the saved bytes matched the winner and the WebP survived. [Candidate evidence](knowledge%20base/architecture/architecture-delivery-plan.md#writer-qualification-observations-on-2026-12-09)

All 72 offline tests passed for the candidate. A fresh reviewer reported no findings for `d9eb849..2a9a5b9`, reran all 21 writer checks against the installed 14.371 libraries, and verified that the Node preload registered the prefixed route on an isolated Foundry Express app.
