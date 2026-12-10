# Original-resolution WebP conversion

The approved design is at [architecture delivery plan](knowledge%20base/architecture/architecture-delivery-plan.md). Apply the [accepted principles](knowledge%20base/principles/_overview.md). Use separate CLI builder and reviewer sessions. The implementation checkout is `/opt/foundry-dev/foundrydata/Data/modules/ktx2-asset-compressor/.worktree/encoder-size-policy` on `task/encoder-size-policy`, based on architecture commit `e18bf4df06511eca553712fd20a6c3aafee41c38`.

1. **Worker inspection and single-pass routing (approved, Difficult builder).** In `scripts/encoder.mjs`, `scripts/encoder-worker.js` and relevant encoder tests, introduce an inspect/encode job. The worker inspects static RIFF/WebP headers, reports dimensions, loaded encoder profile and path, retains the original input, and checks it and the same build again on encode. At or below the active pixel limit, honor ETC1S or UASTC and the mipmap selection. Keep the existing conversion entry point usable while the dialog awaits batch 3. Exercise invalid/animated/disagreeing headers, stale job/build, incompatible requests, initialization failure, cancellation/cleanup and below/at/above boundary decisions. Verify actual single-pass output for both presets at 4096 × 3072 on shipped WASM32. Keep unqualified strips unavailable. Use the existing package suite and relevant targeted checks.
2. **UASTC strips and assembly.** Implement the worker strip path with aligned 256-row bands, partial final bands and an original-resolution mip chain. Use full-image coordinates and preserve orientation, sRGB and alpha. Inspect output codec, transcode each level, and strictly validate unmodified worker output, including the 5743 × 2191 case one pixel above the cutoff. Honor mipmaps both on and off.
3. **Dialog integration.** In the conversion dialog, picker, preferences, locales and browser checks, perform existing filename/writer checks first, then read the captured file once. Disable Convert, including keyboard submission, until inspection succeeds. For qualified large files, show a localized warning before submission and select UASTC for this file, disabling ETC1S. Preserve the saved preset, including after reopening a small file, and honor explicit mipmap edits. Block out-of-range files. Cover English and Russian, stale replies and failed preflights.
4. **Qualification and write lifecycle.** Qualify a candidate ceiling of 11200 per axis and 125440000 pixels for strips. Test landscape, portrait, odd sizes, incomplete strips and rejection beyond bounds, while allowing legal single-pass inputs such as 11201 × 1024. At 11200 square require 14 mip levels or one when disabled. Validate raw KTX2, transcode all levels, and compare alpha, orientation and seams. Record runtime and memory observations. Cancel during inspection, strips and assembly, and assert zero uploads and field updates. On success verify one UUID sibling, unchanged source bytes, field update and normal tile save.
5. **Live rendering and delivery evidence.** Reload the saved full-size tile in separate Foundry 14.371 GM and player sessions on the designated test world and system. Record deployed revision, GPU texture limits, actual texture dimensions and observed rendering for each role. Publish a qualified range only after these results support it. Record any narrower validated range. Exclude the isolated WASM64 experiment from the shipping profile. Update owning knowledge notes and remove this task plan before delivery.

The planner verifies and commits each approved batch, sends its tested revision to a fresh read-only CLI reviewer, and reports findings before the next batch.

## Approved batch 1 fixes for `9b7ac1e`

- During inspection, validate the lossy VP8 frame tag. Reject hidden keyframes, reserved profiles and first partitions larger than the available payload before encoder initialization. Exercise each case and valid input.
- Use the first EXIF chunk for orientation when metadata is repeated. Convert an asymmetric WebP with conflicting orientations and verify the dimensions and orientation of the output against the browser.
- Exercise the build identity check in Chromium with the shipped WASM plus a harmless custom section. Establish that the modified module can load and that the production worker rejects it during inspection.

Assign these fixes to a fresh Difficult CLI builder, rerun targeted checks and the full suite, and have a fresh read-only CLI reviewer inspect the resulting commit before batch 2.

## Approved batch 2 routing fixes for `01dc9f6`

- Apply the loaded profile to the EXIF-oriented dimensions during inspection and submission. Confirm that the actual decoded bitmap fits its route before encoding. Cover both directions of a quarter turn with asymmetric strip bounds, including a decoder that leaves the raw axes in place. Preserve single-pass priority and release the bitmap on failure.
- When a request is outside the profile’s strip bounds, report its applicable width, height and pixel limits. Preserve the single-pass limit message for a build without a strip range.

Assign these fixes to a fresh Difficult CLI builder. Run the routing regressions and full suite, then have a fresh read-only CLI reviewer check the tested commit before batch 3.

## Approved batch 4 fixes for `780a908`

- Resolve strict KTX validator warning 7010 in the worker's single-pass output. Verify the legal 11,201 × 1,024 control, both single-pass presets, and the mipmap choices. Check the unmodified output and preserve its encoded texture data.
- Separate qualification matrix and package-suite evidence paths so both commands can use one evidence root in either order. Verify both 5,743 × 2,191 outputs against their own fixtures.

Use a fresh Difficult CLI builder, rerun the tests and the qualification matrix, and have a fresh read-only CLI reviewer inspect the tested commit before batch 5.
