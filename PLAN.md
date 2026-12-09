# WebP conversion implementation plan

Approved roadmap and first batch. Use visible native builders and reviewers. The assigned checkout is `/opt/foundry-dev/foundrydata/Data/modules/ktx2-asset-compressor/.worktree/architecture-webp-conversion` on `task/architecture-webp-conversion`, based on `55f82c16f40ef150756b3aca36878e7fc327a2ed`. Keep this plan on the task branch and remove it before delivery.

Follow the [feature requirements](knowledge%20base/features/convert-a-webp-from-the-file-picker.md), [component contracts](knowledge%20base/architecture/diagrams/04-component-implementation/conversion-contracts.md), [tile workflow and race checks](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md) and [delivery dependencies](knowledge%20base/architecture/architecture-delivery-plan.md). The four architecture findings are closed. Live module acceptance is pending. Apply the project principles for ownership, language coverage, caller verification and isolated delivery.

## Implementation checklist

### 1. Native picker and field capture · reviewed

- [x] Wire the GM-only WebP row and English/Russian source preview into the native picker, following Dynamic Token Mask at `8bbcc17`. Recheck eligibility on activation and hand the preview the clicked row’s exact path, basename, source, directory, original picker and optional live field/form binding.
- [x] Verify the four native views in Chromium fixtures, including rerenders, activating a different row from the selection, keyboard and drag behavior, ineligible sources, folders, permissions, player visibility, standalone and two-tile callers. Ten tests passed at `b452107`.
- [x] Preserve tile A’s original binding across a window move and picker rerender while tile B stays open. The fix passed independent review at `d73d07b`. [Batch 1 evidence](#batch-1-evidence)

### 2. Dialog options and preferences

- [ ] Show the source and exact sibling preview in both locales. Default to ETC1S with mipmaps and field use checked. Offer UASTC.
- [ ] Persist each edit and Restore defaults per GM per world. Check rapid edits, reopening without converting, two GMs in one world and one GM across worlds. An unbound picker disables field use with a reason and preserves the saved choice.

### 3. Bundled worker

- [ ] Qualify Basis Universal `v2_50` (`9bebe16`) as the candidate pin. Inspect ETC1S and UASTC outputs with mipmaps on and off. Verify dimensions, orientation, transparency and mip levels with an asymmetric fixture.
- [ ] Bundle the verified JS/WASM pair and notices. Reject animation before decoding and report malformed input and encoder failures.

### 4. Dialog job and picker follow-up with simulated storage

- [ ] Capture options and paths on Convert, preserve the WebP, prevent duplicate submission and report reading, encoding and upload progress. Use measured progress when available.
- [ ] Exercise both orderings of close versus upload dispatch. Closing during encoding cancels the job, releases resources and gives one notice. A late worker reply sends zero uploads. Once dispatch wins, keep the dialog open through cleanup and the final report.
- [ ] On confirmed creation, refresh the relevant listing and apply the returned path only if field use was checked and the original field, form and picker still match. Check cleared field use, no target, a closed tile with another open, and separate refresh and selection failures. Preserve the saved path and actual size in the report.
- [ ] Simulate a collision and a completed write with a lost reply. Preserve the original field in both cases. Report the collision or “creation unconfirmed” and verify zero automatic retries.

### 5. Storage investigation and conditional integration

- [ ] Trace a supported operation to storage-side creation of the exact sibling only if absent, under normal GM permissions with module-only installation. Record the supported backend, authority and guarantee. The investigation may proceed independently.
- [ ] Verify occupied and concurrently requested names using distinct payloads and downloaded bytes. Atomicity remains unverified after the earlier collision trial.
- [ ] **Blocked on the verified writer.** Integrate the operation and repeat file and field checks, including source hash, mixed-case extension, encoded spaces and a valid output larger than the WebP.

### 6. Live Foundry VTT checks

- [x] **Native baseline, 2026-12-08.** On Foundry 14.371, isolated GM and player sessions in `gurps-4e-x-test` (`gurps-4e-x`) verified native fixture upload, manual KTX2 tile selection and save, and rendering after reopening the scene. The compressor scaffold at `ca76430` was inactive. [Recorded observations](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)
- [ ] Record the operator-designated world, system and server URL for the module pilot.
- [ ] **Module pilot · blocked on verified storage integration and environment designation.** Confirm the deployed revision and enabled module on 14.371. In a GM session, open the row from a tile, convert a transparent WebP and compare the reported path and size with the saved sibling. Check the original WebP hash. With field use cleared, verify the original field value.
- [ ] Dismiss and save the edited tile in separate runs. Reopen the scene and verify the persisted path for each case. In isolated GM and player sessions, check dimensions, orientation and transparency. Confirm only the GM sees the conversion action. Record role, action, expectation, observation and any reason a check is pending. [Live procedure](knowledge%20base/how-to/run-live-foundry-checks/run-live-foundry-checks.md)

The planner commits tested changes and requests a fresh review for each batch. Run applicable metadata, locale, targeted behavior and full suite checks. Record gaps separately from observations. Only batch 1 is approved for implementation, with a Standard builder.

## Batch 1 evidence

Tested commit `b452107` on Foundry 14.371-shaped browser fixtures. All ten Chromium tests passed, including native keyboard activation, click and drag behavior, rerenders, picker identity with two tile sheets, English and Russian labels, and Dynamic Token Mask hit targets. Manifest paths and language keys, JavaScript syntax, whitespace and knowledge checks passed. An independent fixture rendered all four installed native picker body templates. No module deployment or live acceptance run took place.

Independent review of `a9abab1..b452107` found a field-binding issue. Open a tile's picker, move the still-open tile sheet into a detached window, then activate the WebP row. In the reviewer's Chromium reproduction the original field was still connected and associated with the picker, but the adapter returned no binding after the move. The approved fix captures the binding on first render and checks the original field, form and picker again on activation. Both new Chromium regressions failed at `e0ea010`. At `d73d07b`, the detached-window check kept tile A’s binding through a rerender with tile B open, and the replacement and standalone checks returned no binding. All 12 tests passed. The independent reviewer reran the suite and reported no findings.
