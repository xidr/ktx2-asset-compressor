---
title: Architecture delivery plan
created: 2026-12-07
updated: 2026-12-11
status: active
tags: [architecture, conversion]
---

# Architecture delivery plan

The first caller is an existing tile’s native texture picker on Foundry 14.371. The delivery checks follow the [tile workflow](diagrams/03-workflows/convert-one-webp.md) and [component contracts](diagrams/04-component-implementation/conversion-contracts.md).

- [x] Build and review the native picker row, options and preferences, bundled worker, and dialog job with simulated storage. [Feature evidence](../features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence)
- [x] Establish the limits of exact sibling creation on Foundry 14.371 and adopt module-only upload to a UUID sibling. [Naming decision](../decisions/2026-12-09-uuid-sibling-native-upload.md)
- [x] Integrate the captured preview path with native FilePicker and verify the module-only path on isolated 14.371 local User Data. [Native upload results](#native-upload-integration)
- [x] Fix filenames that native multipart upload changes and verify that the dialog starts zero uploads for them. [Filename regression](#native-upload-integration)
- [x] Complete fresh independent review of the filename fix.
- [x] Deploy the reviewed module to the served checkout at `59dd000` and verify the served upload adapter against the installed file.
- [x] Verify GM conversion, field selection, normal tile save and dismissal, and rendering after reload on the deployed module. [Live pilot results](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)
- [x] Verify player rendering after reload and GM-only controls under the world’s normal permissions in an isolated player session. Record console observations. [Live pilot results](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

## Direct conversion from Tile Appearance

From `0076a51`, add the GM shortcut beside the native texture field. First make the dialog accept either origin and verify the existing picker-row callers. Then wire the Tile entry through the configured FilePicker’s exact directory listing and destination permission checks. Both entries must protect edits made to the original field while the job runs. Existing tiles, textures and preferences need no migration. [Decision](../decisions/2026-12-11-tile-appearance-conversion.md) · [Entry contracts](foundry-integration.md#tile-appearance-action)

- [ ] Verify both origins, permission changes and late completion in the browser fixtures.
- [ ] Run the two-entry GM/player Save and dismissal trial on Foundry 14.371. The earlier pilot covered the picker row. [Planner acceptance checks](foundry-integration.md#planner-acceptance-checks)

## Next conversion workflow at 8801ee0

This table records the scheduling decisions at that revision. The later audit fixes have [dated review and suite results](../features/convert-a-webp-from-the-file-picker.md#audit-fix-verification-on-2026-12-11). Compact public-release qualification remains open under its [separate release criteria](large-map-supercompression.md#qualification-and-release).

| Scheduling status | Work and completion evidence |
|---|---|
| Ready, first priority | Measured stock upload and reliable acknowledgement with the current UUID preview. Verify a transfer advancing beyond two minutes, stalled and resumed transfers, late success, lost replies, permissions, custom pickers and original field lifetime. [Transport contract and checks](diagrams/04-component-implementation/conversion-preview-and-upload.md#measured-upload-and-confirmation) |
| Ready independently | English and Russian one-second settings hints for pointer and keyboard, including unavailable presets. [Hint copy and interaction](diagrams/04-component-implementation/conversion-preview-and-upload.md#one-second-settings-hints) |
| Experiment, then conditional integration | Qualify per-level Zstandard on UASTC strips in the bundled browser worker. Compare against raw UASTC on representative art including 12,800 square with mipmaps on and off, and verify both roles render on capable hardware. [Full-size feasibility and qualification gates](large-map-supercompression.md) |
| Deferred by maintainer | Keep UUID naming until module-only storage supports permission-checked exclusive creation. Then qualify first-free readable names and explicit re-preview on conflict. [Naming decision](../decisions/2026-12-10-readable-names-require-exclusive-creation.md) |

Carry the [cross-component acceptance checks](diagrams/04-component-implementation/conversion-preview-and-upload.md#planner-acceptance-checks) into the implementation plan. The results below describe earlier revisions.

## Native upload integration

The [production picker row](../../scripts/main.mjs) opens the [conversion dialog](../../scripts/conversion-dialog.mjs) with the [native upload adapter](../../scripts/native-upload.mjs). Each conversion captures one UUID filename before preview and submits it once through the signed-in GM’s FilePicker. A matching success identifies the path and the dialog reports the submitted byte count. [Accepted naming and collision behavior](../decisions/2026-12-09-uuid-sibling-native-upload.md)

In the [14.371 local User Data integration check](../../tests/native-foundry-upload.test.mjs), two signed-in GM sessions encoded the same WebP with different presets. Both native uploads succeeded. Each dialog’s path and size, original field, refreshed listing and file on disk matched its own submission. An occupied generated name survived, an assistant GM denied upload permission received HTTP 403, and both the WebP and plain sibling retained their original bytes. The browser picker and world documents were fixtures. The FilePicker upload method, Foundry session handling, HTTP route and local storage were the installed implementation.

The controlled browser checks covered the accepted same-name race, cancellation before dispatch and missing, ambiguous or mismatched replies. [Conversion job tests](../../tests/conversion-job.test.mjs)

Independent review at `9de50af` found that a quoted basename could yield false confirmation. Foundry stored literal `%22` and returned a URL string that matched the preview encoding, so the picker selected a missing file. Browser multipart escapes double quotes and line breaks. Foundry’s parser can strip path components from multipart filenames. At `2370cd4`, the dialog explains when native upload cannot preserve the generated filename and disables **Convert**. Attempted form submission leaves the field and all files intact, starts zero source reads and sends zero uploads. The isolated 14.371 regression covers a double quote, CR, LF, backslash and a row whose decoded name contains a slash from a literal `%2F` on disk. A supported `Café 50%!.WeBp` fixture still produces both independent outputs with the expected UUID paths and bytes. With the installed Foundry 14.371 build configured, the full suite passed 77 of 77 tests with zero skips. Fresh independent review at `2370cd4` reported no findings and passed all 31 checks on rerun. [Native Foundry upload regression](../../tests/native-foundry-upload.test.mjs)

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

**Candidate checks before installation.** The retired host writer at `2a9a5b9` mounted a route on Foundry’s own Express app. It checked the world session, current GM status, `FILES_UPLOAD` and the operator’s permitted asset directory before accepting bytes and again before publication. On Linux the helper staged the complete KTX2 in an unnamed file and created its final directory entry with a hard link. The browser module never connected to the candidate.

The offline check in `tests/host-writer-foundry.test.mjs` at `2a9a5b9` exercised the installed 14.371 join route, session middleware, server User class and candidate writer using an in-memory world and document store with disposable files. A missing session, a player granted upload, an assistant GM denied upload, and an authorized GM requesting an out-of-scope sibling each received a denial with zero file changes. Two signed-in fixture GMs sent distinct ETC1S and UASTC payloads to one unused name. One received a creation confirmation, the other a collision. The saved bytes matched the winner, a later collision preserved them, and the WebP remained byte-identical.

All 72 offline tests passed for writer candidate `2a9a5b9`. The 21 writer checks also passed on the same ext4 filesystem as User Data. An independent reviewer reported no findings, reran the writer checks and verified that the Node preload mounted the route on an isolated Foundry Express app.

### Live qualification preparation

The operator approved installing writer `2a9a5b9` and restarting `foundry-dev.service`. The running status endpoint confirmed Foundry 14.371, world `gurps-4e-x-test` and system `gurps-4e-x`. The module checkout served by Foundry was `ca76430`. The service account could not create the administrator-owned install directory because sudo required a password. The maintainer subsequently required module-only installation and the host rollout stopped before installation or restart.

Disposable fixtures are under `worlds/gurps-4e-x-test/assets/ktx2-writer-qualification-2a9a5b9/`. The proposed writer scope was `permitted/` within that directory. Before qualification, `permitted/Collision.WebP` had no KTX2 sibling. The source WebPs had SHA-256 `27a4deb43d3987b104f570fd731ab534d688a4c4efc29931e675f84f74b4030a`. The existing `permitted/Occupied.ktx2` had SHA-256 `47d45febdeaa678147e25ed62ab5ed022dc687dbccd413b7b7b053fe8223bbbf`. The scope-denial fixture is `outside/Scope.webp`. Live checks against the host candidate were not run.

## Bundled encoder qualification

The task branch pins the single-threaded WASM32 encoder from Basis Universal `v2_50` at `9bebe16726b3a61c8c213eeee3b7cffb462ef34e`. In a single pass its ETC1S and UASTC presets accept up to 12,582,912 source pixels. The [bundled encoder record](../../vendor/basis-universal/README.md) lists the upstream source, file hashes and notices.

The browser worker encoded a 64 × 32 WebP with opaque, semitransparent and transparent regions. All four combinations of preset and mipmap setting opened in the installed Foundry 14.371 KTX2 transcoder in an offline check. Each produced one level with mipmaps off and seven with mipmaps on. RGBA samples retained the expected orientation and alpha values, and all four outputs transcoded to BC7. The live results are recorded in the tile workflow. [Live module pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

## Original-resolution strip qualification

The pinned WASM32 worker enables UASTC strips above its 12,582,912-pixel single-pass cutoff, up to 12,800 pixels per axis and 163,840,000 pixels total, inclusive. Chromium 159.0.8154.6 ran the shipping worker on the 12,800-square map with mipmaps off and on, 12,800 × 1,125 and its transpose with mipmaps on, the odd 5,743 × 2,191 strip case and the 11,201 × 1,024 single-pass control. All six files passed Khronos KTX 4.4.2 validation with warnings treated as errors, and every level transcoded to BC3 RGBA. The earlier 11,200-square pilot is recorded below. [Current product decision](../decisions/2026-12-10-expanded-strip-bounds.md) · [Envelope harness](../../tests/qualification/size-envelope.mjs)

| 12,800 × 12,800 | KTX2 bytes | Mip levels | SHA-256 |
|---|---:|---:|---|
| Mipmaps off | 163,840,160 | 1 | `1364875cd7d0a3040488e37b9375d683a5f4628f1389f851a07e8db48a2eb074` |
| Mipmaps on | 218,454,192 | 14 | `9c457dc3f312dd0f99ddb06f5ade3e27c6b412bdb93184f0c67754709162c57f` |

In a Russian-language picker fixture, a real WebGL 2 context reported a limit of 8,192 pixels. The dialog selected UASTC and kept Convert available. One click read the 12,800-square WebP once and saved a single UUID sibling to the fixture upload adapter. Its 14-level KTX2 matched the mipmapped SHA-256 above. The English and Russian rejection checks also verified the disabled no-preset field and preserved preferences. [Picker checks](../../tests/conversion-job.test.mjs) · [Worker lifecycle checks](../../tests/strip-lifecycle.test.mjs)

**Observed evidence.** The Chromium prototype used the shipped encoder for a synthetic 11,200 × 11,200 WebP. Header inspection confirmed 14 levels. On 2026-12-10, Khronos KTX Tools v4.4.2 with warnings treated as errors rejected the retained browser output (`result.ktx2`, key/value metadata diagnostic 7010). The repacked 14-level file (`clean.ktx2`, SHA-256 `2d8e8c04fe24a28497ad10df553a3cb8211685f49895971e6027415151c15dfc`) and its Zstd variant both passed. The production worker must emit conforming bytes directly. The [batch 5 pilot](#batch-5-live-full-size-tile-2026-12-10) records the live renderer checks. The separate isolated 64-bit experiment demonstrated 16,777,216 single-pass pixels with both presets. The module at this revision distributes only WASM32. [Validator reference](https://github.khronos.org/KTX-Software/ktxtools/ktx_validate.html) · [Bundled encoder](../../vendor/basis-universal/README.md)

| Acceptance case | Required evidence |
|---|---|
| Exact cutoff and one pixel above | On WASM32, 4,096 × 3,072 = 12,582,912. Offer both presets and encode each in one pass. 5,743 × 2,191 = 12,582,913. With strips qualified, warn before Convert, disable ETC1S and emit UASTC. Exercise below the limit too. Inspect actual output codec and worker path. Repeat policy checks with a different loaded profile. A 4,096-square input takes single-pass only when the loaded build’s qualified limit includes it. |
| Rectangle and outer bounds | Test landscape and portrait transposes, odd widths/heights, a partial last band, maximum width, maximum height and the maximum-area map. Include a legal single-pass rectangle with an axis above the candidate strip bound. Just outside each applicable bound above the single-pass limit, both click and keyboard submission stay disabled with a localized reason and zero encodes/uploads. Attempt a conflicting direct worker request and verify rejection. |
| Preferences and preflight | With ETC1S saved, open a strip-eligible file, change mipmaps, close, then open a small file. ETC1S is restored and only the deliberate mipmap edit persists. Repeat with UASTC saved and Restore defaults. Verify both locales, a late inspection reply, failed encoder initialization, and malformed, animated or disagreeing headers. Existing filename/writer guards still prevent preflight reads. |
| One file, mipmaps, alpha and seams | Use an asymmetric fixture with opaque, semitransparent and transparent landmarks across strip edges and the final rows. Run with mipmaps on and off. Validate the worker’s unmodified bytes with `ktx validate --warnings-as-errors`, transcode each level, check orientation, dimensions and alpha against the source within codec tolerance, and inspect transitions at band boundaries. Expect 14 levels for the 12,800-square file with mipmaps on and one with them off. Confirm one upload to the previewed UUID path and unchanged WebP hash. |
| Cancellation and resource use | Close while inspecting, between strips and during final assembly before dispatch. Include a late completion. Count zero upload requests, zero field updates and worker termination. Record browser, build hash, dimensions, band height, peak memory and completion at the candidate maximum for both mipmap choices. Check the UI remains responsive and repeated jobs release their temporary resources. |
| Full-size Foundry pilot (historical renderer check) | On the designated 14.371 world, convert the 11,200-square fixture through the native tile picker, select the confirmed path and save the tile normally. Reload and reopen in isolated GM and player sessions. Record deployed revision, browser/GPU and maximum texture size for each client. Verify the loaded texture’s native dimensions, edge landmarks, orientation, transparency, strip boundaries and zoomed-out appearance. Check for texture upload or transcode errors. A downscaled preview or a client unable to display the full texture cannot qualify that renderer. |

### Batch 4 worker and write qualification, 2026-12-10

The host exercised the initial candidate based on `b151a7b` and reran the matrix, release check and package suite with the single-pass fix based on `780a908`. The table records the rerun in Chromium 159.0.8154.6 on 8 GB Linux. The fixture supplied an inclusive 11,200 × 11,200, 125,440,000-pixel strip profile to the real worker. It used 256-row bands and the shipped WASM32 binary, SHA-256 `48d4e39ccaa1e290a17d00c13b353a728227bb439108d5e6c944fe6ab80552db`. At the time, the shipping profile had `stripBounds: null` pending the live GM/player pilot.

The envelope harness generates a static WebP with asymmetric color, opaque, semitransparent and transparent landmarks, alternating band edges and marked final rows. It retains the unmodified worker file. Khronos KTX Tools v4.4.2 checks it with warnings as errors. A fresh transcoder process checks the native dimensions, decodes every level to BC3 RGBA and compares sampled premultiplied color and alpha against the browser-decoded source. Lower-level references use whole-image scaling. Samples cover both sides of each 256-row boundary and the last row of each level. [Fixture generator](../../tests/qualification/make-webp.py) · [Source sampling](../../tests/qualification/reference.mjs) · [Transcode checks](../../tests/qualification/verify-texture.mjs)

| Dimensions | Mips | Worker path | Raw bytes | Levels | Texels checked | Inspect + encode (s) | Peak RSS (KiB) | Strict KTX result |
|---|---|---|---:|---:|---:|---:|---:|---|
| 11,200 × 11,200 | Off | Strips | 125,440,160 | 1 | 872 | 27.812 | 1,164,992 | Pass |
| 11,200 × 11,200 | On | Strips | 167,255,840 | 14 | 1,786 | 48.252 | 1,514,948 | Pass |
| 11,200 × 1,125 | On | Strips | 16,851,344 | 14 | 266 | 7.737 | 948,184 | Pass |
| 1,125 × 11,200 | On | Strips | 16,851,344 | 14 | 1,760 | 10.769 | 904,500 | Pass |
| 5,743 × 2,191 | On | Strips | 16,790,352 | 13 | 429 | 7.369 | 943,616 | Pass |
| 11,201 × 1,024 | Off | Single pass | 11,473,088 | 1 | 68 | 3.768 | 959,224 | Pass |

**Single-pass diagnostic 7010 resolved.** The original wide UASTC control (SHA-256 `2c189b5eacf3aa12f970c30d1348691d5c10976848c99d8151da270c826e89fe`) failed strict validation on the encoder’s trailing two-byte `0x7f 0x7f` alignment key. The worker now emits those eight record bytes as zero padding outside the key/value data. Only four bytes changed in the wide file (new SHA-256 `a592c5758c2cbee58ca103e0cee780121668f2cb95e16c6114d1b4a6a6e082cd`). The writer metadata, data format descriptor, level index and encoded level matched the original. All six raw files passed strict validation with zero messages and every level transcoded. The five strip files matched their original bytes. [Worker implementation](../../scripts/encoder-worker.js)

Sixteen Chromium comparisons covered 1 × 1, 5 × 7, 17 × 15 and 65 × 33 inputs with both presets and both mipmap settings. Each output passed strict validation and retained its original texture properties, data format descriptor, supercompression global data and encoded bytes in every level. The package regression checks also require the writer key and check that the alignment key is absent. [Encoder checks](../../tests/encoder.test.mjs)

Across both square runs, maximum sampled alpha and premultiplied color differences were 7.6 and 10.5 out of 255 respectively. The harness requires both differences to be ≤ 24, or, for single-band mips of ≤ 4,096 texels, requires the *entire raw UASTC level* to match an independent whole-image encode byte for byte. It checks every such small mip even when its samples pass. Six portrait samples exceeded 24 (largest color difference 112.6) and one odd-size sample exceeded 24 (alpha difference 25.1). All eight small portrait levels and all seven small odd-size levels matched the whole-image control exactly. Every larger level passed the sample tolerance, including across partial last bands.

During the square conversions, the 50 ms UI timer fired 556 times with mipmaps off and 964 times with mipmaps on, with a maximum gap of 55 ms in each run. Linux process RSS summed across Chromium processes was sampled every 250 ms, including transfer of the finished file to the recorder. Baseline, peak and post-collection idle RSS were 289,132 / 1,164,992 / 466,580 KiB with mipmaps off and 467,948 / 1,514,948 / 700,404 KiB with mipmaps on. Each worker exited. Shared pages can be counted in more than one process, and the sampled peak depends on the host.

In a fresh browser session, three successive 5,743 × 2,191 strip jobs on one page discarded their 16,790,352-byte results before transfer. After garbage collection and one idle second per job, Chromium reported zero workers and 2,610 bytes of renderer backing storage each time (cold baseline zero). Aggregate idle browser RSS was 311,592 KiB before the jobs, then 362,288, 362,748 and 363,668 KiB. No full result buffer survived collection.

The eight picker lifecycle checks passed. Dismissal after WASM initialization during inspection, after one complete strip, and before the final encoded band's copy into the assembled file terminated the observed worker once each. Each case had one source read, zero uploads and zero field changes, including after a late reply. Out-of-range width, height and area cases blocked mouse and keyboard submission, showed the applicable English or Russian bounds, and rejected a forged strip-encode message. For an area-only rejection the fixture reduced the area limit by one pixel while keeping both axes inside the limits. A successful odd-size conversion uploaded exactly its previewed UUID sibling, retained the source hash and updated the originating field once. Submitting the fixture tile form then saved the selected path. [Worker and picker lifecycle checks](../../tests/strip-lifecycle.test.mjs)

In separate authenticated fixture-GM runs on installed Foundry 14.371, the native FilePicker and local User Data HTTP endpoint returned 200 for one upload to each square's previewed UUID sibling. Each dialog read the WebP once, changed the field once and left the saved fixture tile path at the source until ordinary form submission. The source retained SHA-256 `0fa52373e8bb42b508c526b1126fe6d321e1b18a6c84dbad1ab835e215e1218a`. The stored files matched the raw worker outputs, SHA-256 `f0d1edf56d6227d29cd307ea559b28ed820a9bacd659363acb7224dede84a5d8` with mipmaps off and `27a6dde063dac72ece54c06f7f4da8dee6a505d8f30e0bae90c9c187201ffffe` with mipmaps on. All stored levels also transcoded to BC7 RGBA. Conversion through field selection and fixture save took 28.8 s and 49.5 s respectively. The live-world tile save and renderer checks belong to batch 5. [Installed Foundry fixture](../../tests/foundry-world-fixture.mjs)

The serial package suite passed all 109 tests with zero skips on the installed 14.371 host. This included both single-pass presets at 4,096 × 3,072, the alternate-profile route checks, preference restoration and filename guards. Its separate 5,743 × 2,191 strip fixture passed strict validation with mipmaps off and on, with one and 13 levels and worst sampled RGBA channel differences of 1.0 and 12.7 out of 255. [Encoder checks](../../tests/encoder.test.mjs)

Both harnesses used the same `KTX2_EVIDENCE_DIR`. The package suite retained `suite/5743x2191-mips-on.ktx2` (SHA-256 `7330c40583a42c68a45768f353218243379c13c10482e410e9cfd1d5a93bc573`). The matrix retained `qualification/5743x2191-mips-on.ktx2` (SHA-256 `30e22088c9f33335c7bedb4d6afe234e830db84d6373ffb79b5e82d5a86edd76`) alongside its reference and validation report. Both files matched their own fixtures after the matrix followed by the suite, and again after rerunning the odd-size qualification.

To reproduce the serial envelope, set `KTX2_EVIDENCE_DIR` to an output directory and run `node tests/qualification/size-envelope.mjs` on a Linux host with Playwright Chromium, Python, libwebp and the KTX CLI. The optional `WEBP_LIBRARY`, `CHROMIUM_PATH` and `KTX_CLI` variables select their paths. Run the same command with `--release` for repeated conversions. Run `node --test --test-concurrency=1 tests/strip-lifecycle.test.mjs` for the worker and picker lifecycle. [Envelope harness](../../tests/qualification/size-envelope.mjs)

### Batch 5 live full-size tile, 2026-12-10

Foundry 14.371 served module 0.1.0 at `6680b41359ec32197d1973571011a3b55b6f9256` on `https://foundry-dev.xidriel.me`, world `gurps-4e-x-test`, system `gurps-4e-x` 0.1.0. The installed worker matched SHA-256 `82045bdc1cfda606fd275fc8c895529bf0152b6e35748bffaff111ff77680348`. For conversion, the host substituted task scripts and locales from `f92471b` in the isolated GM pilot browser. Both roles used the installed assets when they reloaded the tile. The GM’s conversion worker used the batch 4 candidate bounds and the pinned WASM32 binary. The generated candidate worker script had SHA-256 `a12f63112d1642a6ba36637d31084fc703f2a4a2028c866d84c0816fcbd0c049`. The GM and player signed in separately and viewed a private, inactive scene with explicit player observer access. [Batch 4 candidate profile and results](#batch-4-worker-and-write-qualification-2026-12-10)

The GM confirmed the 11,200-square WebP had the batch 4 source hash. The native picker showed the localized size warning, selected UASTC, disabled ETC1S and retained mipmaps and field selection. On the first attempt the browser automation lost its connection while intercepting the large request. No HTTP result was observed and the disposable directory contained only the source afterward.

For an independent renderer check, the host staged the previously validated 167,255,840-byte, 14-level file as `render-control.ktx2` and verified its batch 4 SHA-256. The GM selected it in the native picker. The tile still referenced the WebP until the GM submitted its sheet, which saved the control path.

The GM then confirmed the directory had no UUID sibling, reloaded the candidate and opened the original WebP from the same tile’s unsaved texture field. The pilot detached browser request interception after loading the strip worker. One native upload POST returned HTTP 200. The dialog reported 167,255,840 bytes and filled the field with its previewed `pilot-square-64548ae2-8332-48ed-b341-be0e776389aa.ktx2` sibling. The tile still referenced the control until the GM submitted the native sheet. The saved sibling matched the batch 4 output (SHA-256 `27a6dde063dac72ece54c06f7f4da8dee6a505d8f30e0bae90c9c187201ffffe`) and passed strict KTX validation with zero diagnostics. The original WebP retained SHA-256 `0fa52373e8bb42b508c526b1126fe6d321e1b18a6c84dbad1ab835e215e1218a`.

Each role reloaded Foundry and opened the same persisted tile twice, first with the staged control and then with the natively saved UUID sibling. A host interruption stopped the first UUID player check after it read the saved path. A fresh player sign-in completed the entire reload, view and screenshot check. Both roles used Chromium 159.0.8154.6, PIXI 7.4.3 and WebGL 2 on ANGLE Vulkan SwiftShader (Subzero). The control and UUID sibling produced the same GPU error.

| Fresh view of the saved UUID | Asset GET | Measured `MAX_TEXTURE_SIZE` | PIXI base pixels / resource levels | Native WebGL result |
|---|---:|---:|---|---|
| GM | 200 | 8,192 | 11,200 × 11,200 / 14 | Full-size compressed texture upload rejected, `GL_INVALID_VALUE` (1281) |
| Player with observer access | 200 | 8,192 | 11,200 × 11,200 / 14 | Full-size compressed texture upload rejected, `GL_INVALID_VALUE` (1281) |

Both clients submitted compressed mip levels 0 through 13, from 11,200 × 11,200 down to 1 × 1. Each reported 12 WebGL diagnostics that the requested resource exceeded its texture size limit. Neither allocated the full-size base level. Both WebGL contexts remained live.

Private screenshots of the UUID tile covered the whole image at 7.94% zoom and the first strip boundary, final rows and alpha transition at 100%. The expected orange top-right marker sampled gray (RGB 153, 153, 153) for both roles. On the GM view the red stripe and green bottom marker both sampled (173, 167, 184). On the player view they sampled (91, 88, 98) and (83, 83, 88). Both roles sampled (81, 81, 85) on both sides of the semitransparent-to-clear boundary. The missing landmarks prevented verification of orientation, alpha and seam continuity on the rendered tile.

**Historical release decision.** The 11,200-square candidate failed the live renderer check. This pilot qualified no narrower strip range, so the WASM32 profile kept strips disabled at that revision. The maintainer subsequently approved full-resolution conversion within the tested worker bounds with a local renderer warning. [Superseding decision](../decisions/2026-12-10-full-resolution-strip-conversion.md)

### Shipping worker and GPU warning verification, 2026-12-10

The serial package suite passed all 113 tests with zero skips. The six-case matrix above ran again using the shipping worker directly. Every KTX2 matched the earlier qualified file byte for byte, passed strict validation with zero diagnostics and transcoded at every mip level. The 11,200-square outputs retained the original dimensions with one level when mipmaps were off and 14 when on. [Qualification harness](../../tests/qualification/size-envelope.mjs)

In a separate Chromium picker fixture, the GM renderer used a real WebGL 2 context that reported an 8,192-pixel texture limit. Opening the 11,200-square WebP showed the device warning and left Convert enabled with UASTC selected. Clicking Convert read the source once and produced one 167,255,840-byte sibling at the previewed path in the fixture upload adapter. The file had 14 levels and matched the live pilot sibling’s SHA-256. The GM and player rendering observations on the installed Foundry revision are recorded above.

## Designated GM/player pilot

The operator designated Foundry 14.371 world `gurps-4e-x-test`, system `gurps-4e-x`, at `https://foundry-dev.xidriel.me` for the module pilot. The GM enabled the module at `59dd000`. The served manifest listed `scripts/main.mjs` and the served upload adapter matched the installed SHA-256. The first client reload still used the running world’s empty entry-point list. After the operator relaunched the world from Setup, GM reload loaded `scripts/main.mjs` and the native conversion action appeared. The GM save, dismissal and original-field checks passed. Both roles rendered the saved KTX2 after reload, and the player had no conversion controls under the world’s normal permissions. The pilot console logs showed only pre-existing missing assets on the world’s active scene. [Live pilot results](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09)

[Accepted ownership](component-boundaries.md) · [Architecture index](_overview.md)
