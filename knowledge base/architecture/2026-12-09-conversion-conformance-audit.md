---
title: WebP conversion architecture audit
created: 2026-12-09
verified: 2026-12-09
tags: [architecture, review, file-picker, conversion]
---

# WebP conversion architecture audit

Reviewed the module and its four conversion diagrams at `b05e061` against the [component contracts](diagrams/04-component-implementation/conversion-contracts.md). The native tile workflow follows the agreed ownership. Three offline picker cases exposed gaps after upload confirmation. All three are closed on the task branch. [Fixes and caller verification](#fixes-and-caller-verification)

## Implementation findings

The following observations describe the audited runtime at `b05e061`.

| Priority and location | Reproduction and consequence | Correction and acceptance check |
|---|---|---|
| High · direct picker identity in [liveBinding](../../scripts/file-picker.mjs) | Foundry 14.371’s `FilePicker.fromButton` constructs a new picker each time for the same input. Render picker A, then B for the same connected input and form. Select a value through B, then finish A’s confirmed conversion. The adapter returns field `applied` and overwrites B’s value because A still points at the input. The native tile element has a reverse picker reference and passes its replacement check. | Track which direct picker currently owns the field. An old instance finishing or rerendering must leave B’s selection intact and report field unavailable while retaining A’s saved-file result. Keep the existing behavior for a dismissed picker whose binding still belongs to it. |
| High · completion in [finishInPicker](../../scripts/file-picker.mjs) and [the dialog](../../scripts/conversion-dialog.mjs) | After matching upload success, let browse resolve and hold the promise from `picker.render()` pending. Field application and the saved report both wait. Releasing the promise lets both complete. Only browse has a deadline. An unresolved selection callback can likewise prevent the report. The dialog remains in its upload stage and refuses Close. | Expose the confirmed path and byte count as soon as the reply matches. Bound outstanding picker work and keep listing and field completion independent. Exercise a stalled render and a stalled callback separately. Verify a dismissible saved result, one upload and no second field application when follow-up settles late. |
| Medium · listing freshness in [refreshListing](../../scripts/file-picker.mjs) | Start two completions for one picker in the same directory. Resolve the newer browse with files A and B, then the earlier browse with A alone. Both return `refreshed`. The picker ends with A alone, hiding B until another browse. The uploaded files remain available on disk. | Supersede an older refresh when a newer refresh starts on that picker. Reverse the replies and check that A and B remain listed and each job retains its own saved result. |

The direct-picker and listing cases used the exported adapter with disposable inputs and controlled replies. The stalled-render case held and released the render promise. The dialog close consequence and callback variant follow from the awaited calls in source. The live trial used the tile’s native element binding. [Existing conversion-job tests](../../tests/conversion-job.test.mjs) · [Field-lifetime decision](../decisions/2026-12-09-conversion-field-lifetime.md)

## Documentation findings · corrected

- **Acknowledgement ownership.** At the audited revision the ownership table and tile sequence attributed path matching and size to the upload adapter. The adapter maps a native success to its reported path. The dialog checks that path against its frozen destination and supplies the encoded byte count. The current caller handles a mismatch as unconfirmed. The corrected table and diagram arrows identify the dialog as the owner of path matching and size reporting. [Component ownership](component-boundaries.md) · [Tile sequence](diagrams/03-workflows/convert-one-webp.md) · [Upload adapter](../../scripts/native-upload.mjs) · [Dialog](../../scripts/conversion-dialog.mjs)
- **Implementation and pilot status.** The overview and baseline now link the completed module pilot at `59dd000`. The audit traced the three-argument picker call and its tile-element check at `b05e061`. The current Level 4 trace includes per-operation reporting and direct-picker ownership. [Architecture overview](_overview.md#verified-starting-points) · [Baseline](migration-baseline.md) · [Level 4 trace](diagrams/04-component-implementation/conversion-contracts.md#applying-a-confirmed-path-in-the-picker) · [Pilot observations](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

## What passed at the audit baseline

- Traced the GM-only native row through the dialog, per-GM/world options, bundled encoder worker and one native upload to the previewed same-folder UUID path. The dialog gates field use on a matching reply. Cancellation before dispatch sends zero uploads. An ambiguous reply leaves the field untouched and triggers zero retries. The source remains a read input. The accepted identical-name race still applies. [Entry point](../../scripts/main.mjs) · [Workflow checks](diagrams/03-workflows/convert-one-webp.md#acceptance-checks) · [Storage decision](../decisions/2026-12-09-uuid-sibling-native-upload.md)
- All 56 repository tests passed against installed Foundry 14.371 and headless Chromium. Rendered all four conversion diagrams and checked their participants, handoffs and destination outcomes against the code.
- The recorded pilot at `59dd000` verified ordinary tile save and dismissal, the unavailable original tile with another open, preserved source bytes, and rendering after reload for GM and Player. The player lacked native browse permission. The fixture separately exercises a rendered picker for a non-GM. The manifest, scripts, styles, language files and vendor assets match the audited revision. This audit used the existing live evidence and offline checks. [Live module pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

## Fixes and caller verification

The permanent row-to-dialog regressions reproduced all three findings on `b05e061`, whose runtime and tests match architecture base `92ff3a0`. The counts below are full `npm test` results using installed Foundry 14.371 and headless Chromium. [Row and dialog regressions](../../tests/conversion-job.test.mjs) · [Native upload checks](../../tests/native-foundry-upload.test.mjs)

| Finding or follow-up | Observed through the caller | Passing revision |
|---|---|---|
| Direct picker replacement | On the baseline, A changed the input a second time after B selected another path. With the fix, rerendering A preserves B’s selection and A reports its own saved path, size and unavailable field. Dismissing A while it still owns the input permits exactly one field change. | `cb2a510` · 58 passed |
| Stalled picker work | A held render and a held selection callback each delayed the saved report on the baseline. Both cases now refuse Close during upload and allow dismissal within one second of confirmation in the fixture. The field receives its path while render waits, and the listing error appears while selection waits. Releasing either after dismissal leaves one upload, one application and the next dialog untouched. | `d1807b0` · 61 passed |
| Native tile dismissal control | Review identified missing coverage for dismissing the tile picker before confirmation. The tile-row check keeps its field connected, dismisses the picker during upload, then confirms one upload, one application and the saved path and size with a listing-unavailable notice. The separate dismissal-during-browse case also passes. Fresh review closed the coverage gap. | `5cc8f43` · 62 passed |
| Reversed listings | On the baseline, the older A-only reply hid B after the newer A+B reply. Two conversions from one picker now retain both rows and each dialog’s own path and size. Separate pickers refresh independently. | `28fc589` · 64 passed |
| Rerender, texture filtering and exact outcomes | At `28fc589`, a reply during an open same-directory rerender left both new rows missing. Review also found that the fixture bypassed extension filtering and A’s assertion accepted a timeout. With Foundry’s texture extensions, two browses now leave both KTX2s installed and visible and exclude the text control. A reports its 3-byte path plus listing unavailable on the same picker, or just its saved result on a separate picker. B reports its own 4-byte path. Controls cover close, source or directory change and expiry during render. | `25e59b1` · 9 targeted passed, 71 full-suite passed, zero skips |

Fresh independent review closed all three rerender follow-up findings. The timing and race evidence comes from controlled browser fixtures and adapter checks. The [live GM/player pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) exercised ordinary tile behavior at `59dd000`. The conformance revisions have had no live-world race trial, merge or deployment.
