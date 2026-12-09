---
title: Architecture delivery plan
created: 2026-12-07
updated: 2026-12-09
status: active
tags: [architecture, conversion]
---

# Architecture delivery plan

The first caller is an existing tile’s native texture picker on Foundry 14.371. The installed scaffold at `ca76430` contains a manifest and two language catalogs. The [feature record](../features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence) tracks implementation on the task branch. The [tile workflow](diagrams/03-workflows/convert-one-webp.md) and [builder contracts](diagrams/04-component-implementation/conversion-contracts.md) define the remaining delivery checks.

| Order | Work and dependencies | Evidence the planner needs |
|---|---|---|
| 1 | Use the reviewed picker, preferences, worker and dialog from batches 1–4. Batch 5 ruled out ordinary native upload as the exclusive writer. | Browser fixtures verified the conversion job with simulated storage. [Feature evidence](../features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence) |
| 2 | Replace the fixed sibling preview with one fresh UUID per conversion. Wire its captured destination to native FilePicker upload under the signed-in GM. | The preview, dispatched file and acknowledged path identify one KTX2 in the source folder, including escaped filenames. |
| 3 | Verify the module-only path through the tile picker on 14.371 local User Data. | Exercise normal GM permissions, concurrent distinct outputs, occupied generated names, cancellation, ambiguous replies and original-field selection. |
| 4 | After integrated checks pass, run the tile pilot on the operator-designated world, system and URL. | Record the deployed module revision and Foundry build. Use isolated GM/player sessions to verify field use, normal save or dismissal, reload, rendering and GM-only controls. |

## Native upload integration

The [production picker row](../../scripts/main.mjs) opens the [conversion dialog](../../scripts/conversion-dialog.mjs) with the [native upload adapter](../../scripts/native-upload.mjs). Each conversion captures one UUID filename before preview and submits it once through the signed-in GM’s FilePicker. A matching success identifies the path and the dialog reports the submitted byte count. [Accepted naming and collision behavior](../decisions/2026-12-09-uuid-sibling-native-upload.md)

In the [14.371 local User Data integration check](../../tests/native-foundry-upload.test.mjs), two signed-in GM sessions encoded the same WebP with different presets. Both native uploads succeeded. Each dialog’s path and size, original field, refreshed listing and file on disk matched its own submission. An occupied generated name survived, an assistant GM denied upload permission received HTTP 403, and both the WebP and plain sibling retained their original bytes. The browser picker and world documents were fixtures. The FilePicker upload method, Foundry session handling, HTTP route and local storage were the installed implementation.

The [controlled browser checks](../../tests/conversion-job.test.mjs) covered the accepted identical-name race, cancellation before dispatch and missing, ambiguous or mismatched replies. Independent review at `9de50af` found that a quoted source basename can produce a false confirmation. Native multipart upload wrote literal `%22` where the preview showed a quote, while the returned URL string still matched. Deployment and the live tile pilot are on hold for a regression and fresh review. [Pilot procedure and acceptance](diagrams/03-workflows/convert-one-webp.md#acceptance-checks)

<a id="storage-integration-is-blocked"></a>

## Historical gate for exact sibling creation

This was the gate for the previous exact-name design. The [UUID decision](../decisions/2026-12-09-uuid-sibling-native-upload.md) retires that gate. The following observations preserve the evidence for the earlier design.

### Writer qualification observations on 2026-12-09

The operator designated the GURPS test instance for writer qualification. Its installed Foundry package reports `14.371.0`. The world manifest identifies `gurps-4e-x-test` and system `gurps-4e-x`. At `d9eb849eeab4`, the task tree, host deployment note and inspected system unit names did not identify a versioned KTX2 writer. The operator approved building a candidate for this instance. [Native GURPS test-world baseline](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)

**Local filesystem check.** `findmnt -T` reported ext4 device `8:1` for local User Data and the disposable fixture directory in the task checkout. The trial copied the baseline 564-byte WebP and 8,400-byte UASTC output, transcoded the latter to RGBA and encoded a distinct 427-byte ETC1S payload with the bundled Basis build. Both KTX2 files transcoded successfully. Each staged file was complete and closed before Python's `os.link(staged, sibling)`. A hard link adds a name for the same file and fails with `EEXIST` when that name is occupied. [GNU C Library hard-link semantics](https://sourceware.org/glibc/manual/latest/html_node/Hard-Links.html)

| Disposable `fixture.ktx2` case | Observed outcome |
|---|---|
| Link ETC1S when UASTC already occupies the sibling | `EEXIST`. All 8,400 existing bytes survived. SHA-256 `66d4d250f620b8b84110ed10ded6a03ab18f5501a15a34a83540ad8cb2c51576`. |
| Release two local callers together at a barrier with the sibling absent | One link succeeded and one returned `EEXIST`. Reading the sibling returned the winning 427 ETC1S bytes, SHA-256 `3bbb4104a89c917f12a44703f49d4434856afe972a5824d0c323696c50a66c46`. |
| Compare the source after each case | WebP SHA-256 remained `64eb8d6c9a5869b66e2a8529d308f967b4520891b86d99c4088024555bedd7e7`. |

This trial exercised a candidate final filesystem operation directly. Qualification would have required tracing the installed writer from the authenticated world session through permission and destination checks to its actual publication operation. This filesystem trial did not exercise live GM sessions. [Automatic writer checks](diagrams/03-workflows/convert-one-webp.md#automatic-writer-checks)

**Candidate checks before installation.** The [host writer](../../host-writer/README.md) mounts a route on Foundry’s own Express app. It checks the world session, current GM status, `FILES_UPLOAD` and the operator’s permitted asset directory before accepting bytes and again before publication. On Linux the helper stages the complete KTX2 in an unnamed file and creates its final directory entry with a hard link. The browser module has no connection to the candidate.

An [offline check](../../tests/host-writer-foundry.test.mjs) exercised the installed 14.371 join route, session middleware, server User class and candidate writer using an in-memory world and document store with disposable files. A missing session, a player granted upload, an assistant GM denied upload, and an authorized GM requesting an out-of-scope sibling each received a denial with zero file changes. Two signed-in fixture GMs sent distinct ETC1S and UASTC payloads to one unused name. One received a creation confirmation, the other a collision. The saved bytes matched the winner, a later collision preserved them, and the WebP remained byte-identical.

All 72 offline tests passed for writer candidate `2a9a5b9`. The 21 writer checks also passed on the same ext4 filesystem as User Data. An independent reviewer reported no findings, reran the writer checks and verified that the Node preload mounted the route on an isolated Foundry Express app.

### Live qualification preparation

The operator approved installing writer `2a9a5b9` and restarting `foundry-dev.service`. The running status endpoint confirmed Foundry 14.371, world `gurps-4e-x-test` and system `gurps-4e-x`. The module checkout served by Foundry was `ca76430`. The service account could not create the administrator-owned install directory because sudo required a password. The maintainer subsequently required module-only installation and the host rollout stopped before installation or restart.

Disposable fixtures are under `worlds/gurps-4e-x-test/assets/ktx2-writer-qualification-2a9a5b9/`. The proposed writer scope was `permitted/` within that directory. Before qualification, `permitted/Collision.WebP` had no KTX2 sibling. The source WebPs had SHA-256 `27a4deb43d3987b104f570fd731ab534d688a4c4efc29931e675f84f74b4030a`. The existing `permitted/Occupied.ktx2` had SHA-256 `47d45febdeaa678147e25ed62ab5ed022dc687dbccd413b7b7b053fe8223bbbf`. The scope-denial fixture is `outside/Scope.webp`. Live checks against the host candidate were not run.

## Bundled encoder qualification

The task branch pins the single-threaded WASM32 encoder from Basis Universal `v2_50` at `9bebe16726b3a61c8c213eeee3b7cffb462ef34e`. Its ETC1S and UASTC presets accept up to 12,582,912 source pixels. The [bundled encoder record](../../vendor/basis-universal/README.md) lists the upstream source, file hashes and notices.

The browser worker encoded a 64 × 32 WebP with opaque, semitransparent and transparent regions. All four combinations of preset and mipmap setting opened in the installed Foundry 14.371 KTX2 transcoder in an offline check. Each produced one level with mipmaps off and seven with mipmaps on. RGBA samples retained the expected orientation and alpha values, and all four outputs transcoded to BC7. The live GM/player pilot remains in the [tile workflow](diagrams/03-workflows/convert-one-webp.md#acceptance-checks).

## Designated GM/player pilot

The operator designated Foundry 14.371 world `gurps-4e-x-test`, system `gurps-4e-x`, at `https://foundry-dev.xidriel.me` for the module pilot. Record the deployed module revision and use separate GM and player sessions after the integrated checks pass.

[Accepted ownership](component-boundaries.md) · [Architecture index](_overview.md)
