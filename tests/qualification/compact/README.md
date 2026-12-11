# Qualify the compact UASTC worker

The Linux runner clicks the GM File Picker action and exercises the shipping Compact encoder. A separate qualification worker uses the same Basis input and mip filter to produce a raw UASTC control. [Paired runner](../compact.mjs) · [Raw control](encoder-strips.js)

## Run on a client

Use a suitable client workstation for resource measurements and large maps. The runner needs the checkout’s Node dependencies, Chromium, Linux `ps`, Python 3 with system libzstd, the Khronos KTX CLI, and Foundry 14.371 with its libktx assets. Chromium needs WebGL2 and S3TC. The runner checks the bundled Zstandard binding digest before serving it.

```bash
export FOUNDRY_INSTALL=/path/to/foundry
export KTX_CLI=/path/to/ktx
export KTX2_EVIDENCE_DIR=/path/to/private/evidence
export KTX2_ART_WEBP=/path/to/detailed-12800-square.webp
export KTX2_CONTROL_WEBP=/path/to/synthetic-12800-square.webp

KTX2_REPEATS=1 node tests/qualification/compact.mjs grid
node tests/qualification/compact.mjs limit-off limit-on long-off long-on odd-off
node tests/qualification/compact.mjs art-off art-on grid alpha control-off control-on
```

Set `CHROMIUM_PATH` for a host Chromium executable. Optional `crop-off` and `crop-on` cases accept a 5,743 × 2,191 detailed WebP via `KTX2_CROP_WEBP`. The control cases expect the project’s synthetic map and its landmarks. The runner generates the odd landscape grid/text and portrait alpha fixtures. The base levels of both end in a partial strip. The limit and long-rectangle cases also encode ETC1S and render every mip, with color and alpha checks at the base-level landmarks. Each invocation gets a fresh evidence directory. Keep source images, output textures, evidence and third-party binaries outside the package. Run one command at a time for resource comparisons. The default of two repetitions alternates which worker runs first.

## Read the evidence

- `host.json` identifies the machine, Foundry release, checkout and served file hashes. Per-mode records identify the Chromium version, GPU, GL implementation and texture limit. Each `*-pair.json` includes the source hash, exact byte counts, compact/raw and compact/WebP ratios. A ratio above one means the compact file is larger than that comparator.
- The encoder records inspection and encode wall time, progress events and the worst gap on a 50 ms page timer. The runner samples total RSS in KiB for the browser PID and every descendant about every 250 ms, including renderers and GPU processes. The peak covers encoding through receipt of the transferred result. Baseline precedes the action. Settled readings follow worker teardown, releasing the result and collecting garbage, then closing the page. Process RSS includes shared pages counted by multiple processes and can miss peaks between samples. Encode and transcode runs use separate fresh browsers.
- At the single-pass limit and on the long rectangle, the Compact writer reports the raw container and retained compressed chunk lengths when the final frame closes. At allocation it reports the compressed chunks and final output length. These are simultaneous logical byte counts. Browser RSS also includes WASM heaps, decoded pixels and memory awaiting collection.
- The CLI strictly validates the worker’s original bytes. Python independently checks the level index and declared uncompressed lengths, finds exactly one complete frame per compact mip, and inflates it to hash the UASTC blocks. The runner requires matching descriptors and block hashes for every mip.
- The installed Foundry transcoder loads the unmodified file and returns BC3 RGBA for every level. WebGL renders and reads every texel in up to 512 × 512 tiles. The level digest is SHA-256 over the binary per-tile RGBA digests in row-major tile order. Both the BC3 and rendered digests must match at each mip. Source samples at seams, corners and the final row preserve the comparison with the independent WebP decode. The synthetic control also checks source tolerances and independently encoded tiny mips.
- Compare the source, raw and compact PNGs at native scale and in the overview for fine text, orientation, transparency and strip boundaries. Tiled readback can run on a GPU with an 8,192 texture limit. For public release, load both 12,800-square mip variants in separate GM and player sessions on GPUs with a sufficient texture limit. Record actual full-size GPU uploads and visible landmarks. Reload an existing raw tile and confirm its original path and appearance.
- The grid case also closes real picker jobs during band encoding, before final container allocation and before transfer. Each trial requires an abort, zero returned bytes, zero writes and worker teardown. Failed runs retain available evidence and the current output for diagnosis. Completed individual verifications remove their working KTX2 to limit disk use.

## Bundled dependency

The runner serves the shipping binding and checks its SHA-256 against the pinned release. The wrapper and Zstandard revisions, digests and notices are in the [vendor record](../../../vendor/zstd-codec/README.md).
