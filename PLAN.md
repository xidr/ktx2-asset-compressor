# Installed conversion audit fixes

Approved for three separately reviewed batches. Use separate CLI sessions for each Difficult builder and read-only reviewer. The planner owns Git writes and this plan. Batch 1 passed independent review at `58124c2`. Batch 2 passed independent review at `d54571b`. The user approved batch 3 with a fresh Difficult CLI builder and a separate CLI reviewer. Report the tested commit, tests and review for step 3.

- Checkout `/opt/foundry-dev/foundrydata/Data/modules/ktx2-asset-compressor/.worktree/conversion-audit-fixes`
- Branch `task/conversion-audit-fixes`, runtime base `b292cda`, Foundry 14.371
- Architecture evidence in `knowledge base/architecture/2026-12-10-installed-conversion-audit.md` at `7122ce1` on `task/architecture-conformance-b292cda`
- Follow the existing picker, dialog, upload and worker contracts, the reuse-existing-owners and regression-evidence principles, and the isolated delivery workflow.

1. Recheck the frozen source and directory at dispatch in `scripts/native-upload.mjs`. Show the regression first. Exercise the normal picker row and dialog through paused encoding, plus adapter controls, in `tests/conversion-job.test.mjs` and `tests/native-upload.test.mjs` or their existing fixtures. Cover stock and custom pickers with and without navigation, and a custom writable User Data root. Denied or unverifiable permission means zero requests and an untouched original field. An expressly authorized original destination after navigation receives exactly one dispatch with the captured source and directory. Preserve provider authority, live picker state and existing transport selection.
2. Reconcile decoded dimensions and orientation with inspection in `scripts/encoder-worker.js`, including its strip consumer as needed. Check an EXIF 6 rectangular WebP with four distinct corners at the cutoff (3,072 × 4,096 encoded, 4,096 × 3,072 displayed) with ETC1S and UASTC. Repeat above the cutoff on the strip route. Exercise applying and ignoring decoders, inspect output dimensions and corners, prevent double rotation, and stop on unsafe orientation with zero uploads or field changes. Cover the worker and normal dialog failure path.
3. Normalize undocumented bare false from a custom provider as unconfirmed in `scripts/native-upload.mjs`. Verify the dialog after a writer stores bytes then returns false. Show the frozen UUID path, one dispatch, zero retries, no new filename, refresh or field change. Verify authoritative denial and matching success separately. Only matching success may fill the original live field once when requested. The GM saves the parent tile normally.

For each batch reproduce the failure, run targeted regressions, then the full npm suite with the isolated Foundry fixture. Review the committed, tested diff. Record results and pending evidence. Move lasting evidence to owning notes and remove PLAN.md before delivery.

## Approved batch 1 correction

The first review of `5d679b9` found two gaps in dispatch authorization and one gap in the provider integration. Its 96 targeted passes and 176 full-suite passes (one opt-in skip) did not cover conflicting permission from the receiving writer. The user accepted all three findings.

1. Verify the actual receiving writer and its permission for the frozen source and directory immediately before dispatch. Cover disagreement between the displayed picker and the configured receiver, both in place and after navigation from a custom writable User Data root. Unknown authority or denial sends zero uploads and leaves the original field untouched.
2. Freeze and recheck the writer used by an inherited delegating upload method. A change to the receiver or its method after preview must send zero uploads. Verify successful authorization still sends exactly one call for the original destination.
3. Resolve the fixture-only permission extension. Keep the provider check attributable to the actual receiver. Document the supported integration, evidence and limits in the owning architecture record, and exercise it through the picker row and dialog. Preserve the stock path and direct custom behavior within the agreed permission contract.

Use a fresh Difficult CLI builder and a separate read-only CLI reviewer. Run focused regressions against the prior commit, the corrected tests, and the full suite with installed Foundry 14.371. Report the tested commit, checks and review before batch 2.

## Accepted follow-up for batch 1

The review of `5a1e9e2` found that a displayed override can wait before forwarding through Foundry, and that the stock browser denial test changes an option Foundry freezes. The user accepted both findings.

1. Make deferred forwarding safe at the actual handoff. Bind the write to the frozen destination and receiver, recheck after the wait, and prevent an unverifiable handoff from writing. Verify denied permission, replacement of writer or method, and an authorized single write after navigation. Preserve provider-owned behavior and document the supported integration.
2. Exercise real stock package-folder permission through the row and dialog, using the installed Foundry 14.371 permission getters. Pause encoding and revoke the package upload flag both in place and after navigating to another writable User Data folder. Verify zero requests and unchanged fields. Include an authorized control.

Use a fresh Difficult CLI builder and separate read-only CLI reviewer. Report the tested commit, regression evidence, full tests and review before batch 2.

## Accepted batch 1 cancellation fixes

The review of `bc16e1c` found ordinary Close ineffective during forwarding preparation and the encoded buffer retained until the provider settles. The user accepted both findings.

1. Keep deferred preparation cancellable through the normal dialog Close action until the actual writer takes the file. Closing before handoff must finish promptly with zero writes or field changes, including after a late provider reply. Preserve the existing close behavior once the writer has been called.
2. Release the encoded buffer on cancellation even if the preparation promise remains pending indefinitely. Verify release with a retained, unresolved provider promise and exercise both sides of the Close/dispatch boundary. Keep permission and writer identity checks at handoff.

Use a fresh Difficult CLI builder and separate CLI reviewer. Run regression checks and the full suite, then report the tested commit and review before batch 2.

## Accepted batch 3 stock fallback finding

The review of `6605e8c` reproduced the same bare false reply from the installed stock promise fallback for a 403 denial and a 504 after storage. The user accepted the finding. Report creation unconfirmed at the frozen UUID path whenever the fallback discards the response evidence. Verify the 504 after storage through the picker, including one dispatch and no new filename, retry, refresh, field selection or tile save. Verify rejection with an authoritative 403 where the transport retains the response evidence. Preserve matching-success and custom-writer behavior. Use a fresh Difficult CLI builder and separate CLI reviewer, then report the tested commit, checks and review.

## Separate public-release qualification

Keep raw UASTC the local strip default and Compact selectable per conversion. Before public release compare the two shipped presets on the same representative 12,800 × 12,800 art with mipmaps off and on (1 and 14 levels). Require valid textures, equal blocks and rendered pixels at every mip, preserved alpha and seams, cancellation with zero uploads, and repeatable savings within agreed time and memory budgets. Verify full-size tile rendering after reload in independent GM and player sessions on capable GPUs using a module-manager install.
