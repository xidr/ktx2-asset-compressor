---
title: Convert a WebP from Tile Appearance or the File Picker
created: 2026-12-09
updated: 2026-12-11
tags: [feature, file-picker, ktx2]
status: done
source: Maintainer discussion and live Foundry checks, December 2026
---

# Convert a WebP from Tile Appearance or the File Picker

## Request

A GM can convert one static WebP in a writable Foundry User Data folder to a sibling KTX2. The standalone module bundles the Basis Universal WebAssembly encoder and runs conversion in the GM’s browser. Installing and enabling the Foundry module alone must provide the full workflow.

## Agreed behavior and acceptance checks

| Action | Expected result |
|---|---|
| Convert the current Tile Appearance texture as a GM | **Convert to KTX2** beside the editable texture field uses its current value, including an unsaved edit. The action verifies the exact WebP and writable local User Data directory before opening the dialog. A listing wait expires after 15 seconds and the GM can retry. An active dialog launch failure gives a localized reason and permits retry. [Tile preflight and launch](../architecture/foundry-integration.md#tile-appearance-action) |
| Browse an eligible WebP as a GM | Each WebP row has a conversion button labeled **Convert {name} to KTX2**. It opens the dialog for that exact file and preserves ordinary selection and dragging. Players can render converted assets. |
| Open the dialog | Preview the source and a fresh same-folder `<stem>-<uuid>.ktx2`. Keep that destination for the conversion. The initial and restored preset is **Compact KTX2 (UASTC + Zstandard)**. Single-pass files also offer **Smaller file (ETC1S)**. **Mipmaps** and **Use it in the current field** start checked. Conversion always retains the original WebP. |
| Inspect a setting | The preset, mipmaps and field controls have immediate English or Russian accessible descriptions. Hover or focus for one second to show a floating hint. Opening or dismissing it keeps the dialog and its controls in place. Move onto the hint to keep reading, or click Mipmaps directly from the preset hint. Escape dismisses it and preserves focus and preferences. |
| Preview a basename that native multipart upload would change | Show why the WebP must be renamed and disable **Convert**. Attempting to submit leaves the field and files intact and sends zero uploads. |
| Change options, close the dialog and reopen it | Foundry remembers each change for this GM in this world, including the field checkbox, even when the GM closes the dialog before converting. **Restore defaults** displays and saves the original values. |
| Press **Convert** | Start encoding only on this action. Show the current stage and a progress bar through reading, encoding and upload. Use an indeterminate bar when a stage cannot report measurable progress. Keep the picker responsive and prevent duplicate submissions from the dialog. |
| Close the conversion dialog while it is running | During reading, encoding or deferred forwarding preparation, cancel promptly, notify the GM and release the worker or encoded bytes even if the provider never replies. After dispatch, keep the dialog open during active transfer and the initial confirmation wait. After two minutes without progress or acknowledgement, the GM can keep waiting or close the dialog. Closing ends observation and leaves the original field alone. A matching confirmation immediately displays the saved path and encoded size and allows Close. [Close behavior and acceptance checks](../architecture/diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog) |
| Save the sibling KTX2 | After Foundry confirms the expected path, show the saved path and actual KTX2 size in localized decimal megabytes (1 MB = 1,000,000 bytes). The row action independently refreshes its relevant listing. Preserve dimensions, orientation and transparency. A larger output than the WebP is a valid result. |
| Convert from a bound texture field | With **Use it in the current field** checked, fill the originating field once if its binding is still live, editable and unchanged. An edit away and back also prevents application. Report a changed or unavailable field alongside the saved path and size. Clearing the checkbox retains the existing field value. The native Tile **Save** persists the pending texture reference. Dismissal keeps the original reference and the uploaded sibling. |
| Convert from a picker with no identifiable target | Disable the field option with a reason and preserve its remembered value. The GM can still create the sibling. |
| Handle failure | Identify the failing stage and reason, including unsupported animation, unreadable input, encoding failure, denied upload or filename collision. Report a known rejection without retry. A missing, ambiguous or mismatched reply triggers zero retries, listing refreshes or field applications. If upload succeeded and field selection failed, report the saved path and the field error. |

### Large maps and device texture limits

Through 12,582,912 pixels the worker offers Compact and ETC1S in one pass, even when an axis exceeds 12,800. Above that cutoff only Compact is available, through 12,800 per axis and 163,840,000 pixels inclusive. Both routes preserve display dimensions and honor the selected mipmap setting. Outside both routes the localized preset field explains the size rejection and **Convert** stays disabled. A forced Compact selection preserves the GM’s preferred preset for the next eligible file. Missing, obsolete raw UASTC and unknown saved presets read as Compact without a write. [Accepted preset decision](../decisions/2026-12-11-compact-default-and-size-estimate.md) · [Size policy](../decisions/2026-12-10-expanded-strip-bounds.md)

On **Convert**, strip preparation, WebP decode and the first strip each have a status message and an indeterminate bar. Compact also identifies Zstandard startup. After the first strip completes, the bar shows the fraction of UASTC block bytes processed across all requested mip levels and the dialog displays a whole percentage. At 100% all strips are complete. Compact then shows an indeterminate bar while assembling the final KTX2. Upload starts when the adapter hands the file to the authorized writer. Single-pass encoding keeps its indeterminate bar.

Before **Convert**, the dialog warns if either dimension exceeds the active GM renderer’s texture limit. The GM can still convert the image. An unavailable limit leaves conversion available. In the 14.371 pilot, the GM saved a strictly validated 11,200-square KTX2. The GM and player devices each reported an 8,192-pixel limit and rejected the full-size texture on reload. [Full-size GM and player results](../architecture/architecture-delivery-plan.md#batch-5-live-full-size-tile-2026-12-10)

## Shipping condition

Integrate the previewed UUID path with native FilePicker upload under ordinary GM permissions. Two GMs can save independent outputs for the same WebP. The maintainer accepts the residual risk that requests racing for an identical generated name can replace one another’s bytes. The live pilot follows passing integrated checks. [Accepted decision](../decisions/2026-12-09-uuid-sibling-native-upload.md) · [Delivery dependencies](../architecture/architecture-delivery-plan.md#native-upload-integration)

## Implementation and evidence

The dialog keeps the worker’s preset availability reason visible beside the select. A GM can Tab to the explanation even when every preset is disabled. A standalone picker exposes its missing-field explanation the same way. The dialog owns the hint and its timer in the picker’s window and releases them on rerender or close. [Hint contract](../architecture/diagrams/04-component-implementation/conversion-preview-and-upload.md#one-second-settings-hints) · [Browser coverage](../../tests/setting-hints.test.mjs)

In an earlier Chromium File Picker qualification with a 12,800 × 12,800 WebP and the shipped encoder, the Russian dialog reached 100% with mipmaps enabled (14 levels) and disabled (one level). The saved KTX2 in each run matched the SHA-256 digest from the corresponding size qualification.

The module connects the GM picker row, remembered options and bundled browser worker to Foundry’s native FilePicker upload. Two authenticated GMs saved independent ETC1S and UASTC outputs through the installed 14.371 upload route in an isolated integration test. The tests compare the reported path and byte count with the stored file, check the original field and preserve the source and plain sibling. [Native upload results](../architecture/architecture-delivery-plan.md#native-upload-integration) · [Encoder qualification](../architecture/architecture-delivery-plan.md#bundled-encoder-qualification)

Browser fixtures verified that the original picker still targets tile A after its form moves into a detached window with tile B open. They also checked folder previews containing spaces and literal percent signs, preference isolation between GMs and worlds, and immediate restore and reopen. [Picker and preference tests](../../tests/file-picker.test.mjs)

An offline Chromium check used Foundry 14.371’s installed dialog class with a fixture application shell. During a simulated upload, both Escape and the footer Close button kept the dialog open. After the simulated upload confirmed the requested path, the dialog reported the 405-byte output, the picker refreshed once and the original field received the returned path once.

The native upload regression verified the filename warning, disabled **Convert** and zero uploads. Independent review passed. [Filename regression evidence](../architecture/architecture-delivery-plan.md#native-upload-integration)

In the live 14.371 GURPS pilot at `59dd000`, the GM converted the WebP using both presets and matched each reported path and size to the listing and download. The original WebP and plain sibling survived. The GM verified save, dismissal and preference restore. Converting after closing the original tile or from a standalone picker left both stored tile paths intact. Both roles rendered the saved tile after reload, and the player had no conversion controls under normal world permissions. [Live pilot results](../architecture/diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

On Foundry 14.371 the stock picker reports measured upload progress. A custom picker can upload to the User Data root when its writer permits it. The stock 14.371 picker requires a subfolder. A custom picker using a promise-only upload discloses that progress is unavailable before conversion. The dialog starts a fresh two-minute wait when the body has been sent. Either a stall or a delayed confirmation allows the GM to dismiss observation. A matching reply while the dialog is still open can confirm the original request after either warning. A lost or mismatched reply reports the previewed path for the GM to check. [Transfer and confirmation contract](../architecture/diagrams/04-component-implementation/conversion-preview-and-upload.md#measured-upload-and-confirmation) After matching confirmation, listing and optional field application proceed independently, each with a 15-second deadline. A newer picker for the same input retains its selection, and a newer refresh on the same picker owns the listing. Dismissing a picker can still allow one application to its original connected field. Each dialog keeps its own saved result. [Conformance fixes and caller verification](../architecture/2026-12-09-conversion-conformance-audit.md#fixes-and-caller-verification)

### Compact preset verification on 2026-12-11

At reviewed `5bc4e15` (production runtime identical to `8a3cdd2`), independent review verified all four accepted fixes and reported no findings. The Foundry 14.371 suite on that runtime passed 292/292 with zero skips, including the opt-in authenticated 208.3 MiB upload. One POST, a matching path and digest, and one field application were observed. A previously referenced raw KTX2 rendered after reload at its original path. Picker checks covered both locales, user/world isolation, restore, standalone fields, forced Compact with a saved ETC1S choice, route boundaries and the GPU advisory. Compact startup and invalid-output failures reported localized reasons with zero fallback encodes, uploads or field writes. Cancel during band encoding, final assembly or before worker transfer returned zero bytes, issued zero writes and left zero workers. [Batch 1 measurements and deferred live checks](../architecture/large-map-supercompression.md#qualification-and-release)

### Audit fix verification on 2026-12-11

The architecture audit at `7122ce1` examined runtime `b292cda`. Independent reviewers accepted the following fixes. The browser checks used isolated Foundry 14.371 fixtures.

| Reviewed revision | GM action and observed result | Focused / full suite passed |
|---|---|---:|
| `58124c2` | Revoking stock package-folder permission during encoding blocked upload both in place and after browsing to a writable folder. A denied, changed or unverifiable custom writer also received zero files. With permission intact, navigation allowed one write to the original folder, including an authorized custom root. Close during deferred preparation left the field intact and sent zero writes. With the unresolved provider promise still reachable, the canceled 16 MiB buffer was collected. [Writer permission](../architecture/foundry-integration.md#upload-permission-for-a-custom-filepicker) | 155 / 235 |
| `d54571b` | At the cutoff, ETC1S and UASTC converted a 3,072 × 4,096 EXIF 6 WebP to 4,096 × 3,072. Above it, raw UASTC strips converted 3,073 × 4,096 to 4,096 × 3,073. Native, EXIF-ignoring and EXIF-applying decoders all yielded blue and red top corners, yellow and green bottom corners, each pair read left to right. Incompatible decoded dimensions closed the bitmap and stopped conversion with zero uploads, refreshes or field changes. [Worker and corner tests](../../tests/encoder.test.mjs) | 28 / 250 |
| `eb30fde` | After storage, a custom writer returned bare `false`. The stock promise fallback also returned `false` after storage followed by a gateway 504, and after a 403 denial. Each reported **Creation unconfirmed** at the frozen UUID, including after navigation. One dispatch produced zero retries, alternate names, refreshes, field selections or tile saves. The measured transport retained the authoritative 403 reason and reported rejection. Only a matching success could fill the requested live field once. The stored tile changed on normal GM save. [Native endpoint and picker tests](../../tests/native-foundry-upload.test.mjs) | 30 / 263 |

Each full suite had zero failures and skipped the opt-in 208.3 MiB upload. The planner repeated the final suite with 263 passes and the same skip. Live-world GM and player checks remain pending at these revisions.

### Tile Appearance verification on 2026-12-11

Independent Difficult read-only CLI review approved `aa9a079` and all three fixes. The rebase onto `b74831a` changed workflow files only. Runtime and tests are byte-identical at `7d23d99`. The checks covered all 346 tests. `npm test` passed 345 with the gated slow upload skipped. The entry and native upload run passed 131, including that slow test. English and Russian catalogs matched all 60 keys and their placeholders. The focused checks covered expired browse and manual retry, row compatibility with a throwing custom browse getter, and localized dialog launch failure for a current origin. [Browser checks](../../tests/conversion-job.test.mjs) · [Upload adapter checks](../../tests/native-upload.test.mjs) · [Native upload checks](../../tests/native-foundry-upload.test.mjs)

The live trial used Foundry 14.371 in the local GURPS world `gurps-4e-x-test`, host system `gurps-4e-x`, on loopback port 30000. Installed main `b74831a` differs from `0076a51` in workflow files only. All 20 task asset hashes matched the `7d23d99` candidate loaded only for isolated GM and player Chromium sessions. Uploads and world storage were real.

| Role and action | Expected and observed result |
|---|---|
| GM converts from Tile Appearance and the native File Picker row, then dismisses or saves in separate operations | Each operation created one 1,597-byte UUID-named sibling and applied one native 128 × 64 preview on matching confirmation. The stored document still held the original value before **Save**. Dismissal kept the original reference. |
| GM and player reload independently after each entry’s **Save** | The saved tile retained the KTX2 path and rendered with the correct 128 × 64 mesh in both sessions. |
| GM edits the original Tile field before the matching receipt | The edit survived with zero native preview writes. The dialog reported the saved sibling and its decimal size, **0.001597 MB**. |
| Player checks both entry points | Neither conversion action was visible. |

The source WebP SHA-256 stayed `2fe06c69fb74346fe3fa864baac070f08ec160e0dfdde81de1bc79b60d27d415`. The only observed console issues were existing missing world PNGs. Batch 2 and the public 12,800-square GURPS release gate remain deferred. [Deferred release checks](../architecture/large-map-supercompression.md#deferred-client-and-live-world-release-checks)

### v0.3.0 release qualification

The maintainer waived the 12,800 × 12,800 Compact GM/player rendering check for public release v0.3.0. That check remains pending. The 128 × 64 Tile Appearance trial above covers both entry points. The pre-conversion size estimator remains deferred.
