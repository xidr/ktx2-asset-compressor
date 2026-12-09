# Picker conversion conformance on Foundry 14.371

The approved plan uses fresh CLI builders and independent read-only CLI reviewers. Checkout `.worktree/picker-conformance/` on `task/picker-conformance` branches from `92ff3a0` on `task/architecture-webp-conversion`. This architecture revision has the same runtime and tests as audited baseline `b05e061`. The user authorized execution through Batch 2.

## Contracts and constraints

Follow the [conversion audit](knowledge%20base/architecture/2026-12-09-conversion-conformance-audit.md), [component contracts](knowledge%20base/architecture/diagrams/04-component-implementation/conversion-contracts.md), [field lifetime decision](knowledge%20base/decisions/2026-12-09-conversion-field-lifetime.md), [reuse existing owners](knowledge%20base/principles/reuse-existing-owners.md) and [regression evidence](knowledge%20base/principles/regression-evidence.md).

The native row opens a dialog with the captured picker, source, directory and optional binding. Convert freezes the request. Preserve the source WebP and the previewed same-folder UUID destination. Cancellation before dispatch sends zero uploads. Missing, ambiguous or mismatched acknowledgements trigger zero retries, listings or field applications. The dialog owns confirmation and encoded byte count. Only a matching confirmation may reach the relevant picker and the original eligible field and form. Foundry persists the tile reference on normal GM save.

## Batches in priority order

1. **High — direct picker ownership.** Difficult CLI builder. In `scripts/file-picker.mjs`, record current direct-picker ownership of a field at first render. Recheck field, form and picker at native application. An old rerender cannot reclaim the input. In `tests/conversion-job.test.mjs` with fixture support as needed, open A through FilePicker.fromButton and start a conversion from its row. Open B on the same connected input and form and select a different path in B. Rerender A and deliver the matching reply. Verify B's value survives and A reports both its saved path and actual size and the unavailable field. In a separate case dismiss A without replacing its binding, confirm the upload and verify one field application. Keep the existing tile-element, standalone, replaced-form and native save coverage.
2. **High — independent completion after confirmation.** In `scripts/conversion-dialog.mjs` publish the confirmed path and byte count immediately and enable dismissal. In `scripts/file-picker.mjs` bound picker work, run listing and field application independently and report their outcomes as each settles. In caller regressions, hold the upload reply and require Close to keep the dialog open. Confirm, then separately hold render or the selection callback. While render stalls observe field application. While selection stalls observe the listing outcome. Assert the saved report and dismissal are available within one second in the fixture. Release each late operation and check one upload, at most one field application, no reopened dialog or replacement of the saved result. Update the Close test to cover the confirmation boundary.
3. **Medium — same-picker listing freshness.** In `scripts/file-picker.mjs` supersede a previous refresh for the picker and check relevance before installing its reply. Run two row conversions in one picker and directory with distinct destinations and payload sizes. Return A+B to the newer browse and A to the older one. Check both visible rows and installed listing, exactly two browses and both dialogs' individual saved paths and sizes.

## Verification and delivery

For each batch first run the permanent regression against the audited runtime, then against the fix. Keep the failing assertions. Run targeted controls and full `npm test` with the Foundry 14.371 installation and headless Chromium. Record the tested commit, commands, observed outcomes and any pending evidence. Distinguish fixture results from the earlier live GM/player pilot. Planner commits the builder's tested changes and passes the commit to an independent CLI reviewer. Report each reviewed batch to the user before further implementation. At finish update owning knowledge records and remove this task plan before delivery.

## Batch evidence

1. Direct picker ownership shipped on the task branch at `cb2a510`. The caller regression reproduced a second field change on `b05e061`, while the dismissal control passed. All 58 tests passed with Foundry 14.371 and headless Chromium after the fix. The independent CLI reviewer reported no findings.
