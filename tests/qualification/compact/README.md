# Qualify the compact UASTC worker

The Linux runner clicks the module’s GM File Picker action in a fixture and uses the installed encoder’s inspection, progress and cancellation lifecycle. The compact test worker opens a level-3 Zstandard stream for each logical mip, consumes each 256-row band, then assembles the indexed KTX2 from compressed chunks. The production worker offers both raw and compact UASTC. This harness compares raw output with the original pilot implementation. [Paired runner](../compact.mjs) · [Worker implementation](encoder-strips.js) · [Architecture and release criteria](../../../knowledge%20base/architecture/large-map-supercompression.md)

## Run on a host

Use the checkout’s Node dependencies and Playwright Chromium, Linux `ps`, `tar`, Python 3 with system libzstd, the Khronos KTX CLI and a Foundry 14.371 installation with its libktx assets. The browser needs WebGL2 and S3TC. Supply the pinned npm tarball externally. Its `lib/zstd-codec-binding-wasm.js` embeds the WASM. The runner checks both SHA-256 digests before serving any worker.

```bash
export FOUNDRY_INSTALL=/path/to/foundry
export KTX_CLI=/path/to/ktx
export ZSTD_TARBALL=/path/to/zstd-codec-0.1.5.tgz
export KTX2_EVIDENCE_DIR=/path/to/private/evidence
export KTX2_ART_WEBP=/path/to/detailed-12800-square.webp
export KTX2_CONTROL_WEBP=/path/to/synthetic-12800-square.webp

KTX2_REPEATS=1 node tests/qualification/compact.mjs grid
node tests/qualification/compact.mjs art-off art-on grid alpha control-off control-on
```

Set `CHROMIUM_PATH` for a host Chromium executable. Optional `crop-off` and `crop-on` cases accept a 5,743 × 2,191 detailed WebP via `KTX2_CROP_WEBP`. The control cases expect the project’s synthetic map and its landmarks. The runner generates the odd landscape grid/text and portrait alpha fixtures. The base levels of both end in a partial strip. Each invocation gets a fresh evidence directory. Keep source images, output textures, evidence and third-party binaries outside the package. Run one command at a time for resource comparisons. The default of two repetitions alternates which worker runs first.

## Read the evidence

- `host.json` identifies the machine, Foundry release, checkout and served file hashes. Per-mode records identify the Chromium version, GPU, GL implementation and texture limit. Each `*-pair.json` includes the source hash, exact byte counts, compact/raw and compact/WebP ratios. A ratio above one means the compact file is larger than that comparator.
- The encoder records inspection and encode wall time, progress events and the worst gap on a 50 ms page timer. The runner samples total RSS in KiB for the browser PID and every descendant about every 250 ms, including renderers and GPU processes. The peak covers encoding through receipt of the transferred result. Baseline precedes the action. Settled readings follow worker teardown, releasing the result and collecting garbage, then closing the page. Process RSS includes shared pages counted by multiple processes and can miss peaks between samples. Encode and transcode runs use separate fresh browsers.
- The CLI strictly validates the worker’s original bytes. Python independently checks the level index and declared uncompressed lengths, finds exactly one complete frame per compact mip, and inflates it to hash the UASTC blocks. The runner requires matching descriptors and block hashes for every mip.
- The installed Foundry transcoder loads the unmodified file and returns BC3 RGBA for every level. WebGL renders and reads every texel in up to 512 × 512 tiles. The level digest is SHA-256 over the binary per-tile RGBA digests in row-major tile order. Both the BC3 and rendered digests must match at each mip. Source samples at seams, corners and the final row preserve the comparison with the independent WebP decode. The synthetic control also checks source tolerances and independently encoded tiny mips.
- Compare the source, raw and compact PNGs at native scale and in the overview for fine text, orientation, transparency and strip boundaries. Tiled readback can run on a GPU with an 8,192 texture limit. A full-size scene upload still requires a separate GM/player pilot on suitable hardware.
- The grid case also closes real picker jobs during band encoding, before final container allocation and before transfer. Each trial requires an abort, zero returned bytes, zero writes and worker teardown. Failed runs retain available evidence and the current output for diagnosis. Completed individual verifications remove their working KTX2 to limit disk use.

## Experimental dependency

The external artifact is `zstd-codec@0.1.5`, tarball SHA-256 `846ead4c1736901a755a6f956820db2687dc84036aae9f9cb5355929e415f540`. Its WASM binding script has SHA-256 `762753d10201fa54cd468924bf761583dc661d0ea11c59f722a051ac52653da9` and matches the upstream `js/lib` binding at commit `5b5849296017bdf365f2f60d6fc4cf4ba7d55b57`. That revision pins `cpp/zstd` at `4fa456d7f12f8b27bd3b2f5dfd4f46898cb31c24`. The npm artifact omits license files. The upstream wrapper notice is at `LICENSE`, and the Zstandard notice is at `cpp/zstd/LICENSE`. The qualification server extracts the script in memory.
