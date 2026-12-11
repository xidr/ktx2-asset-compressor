---
title: A smaller full-resolution KTX2 for large maps
created: 2026-12-10
updated: 2026-12-11
status: local pilot
tags: [architecture, encoder, conversion, qualification]
---

# A smaller full-resolution KTX2 for large maps

## Recommendation

Qualify **UASTC strips with lossless Zstandard supercompression** as an additional large-map option. It uses the same pixels, filtering, alpha and UASTC blocks as Higher detail and can reduce stored and transferred bytes. It adds compression work, decoder work and memory pressure. It does not reduce dimensions or the GPU’s texture allocation. Keep the existing raw UASTC strip path selectable. Smaller files depend on the map’s content. Proposed copy after qualification:

- EN — **Compact KTX2 (UASTC + Zstandard)**. “Usually smaller than Higher detail at the same image quality. Takes longer to encode and may still be larger than the source WebP.”
- RU — **Компактный KTX2 (UASTC + Zstandard)**. «Обычно занимает меньше места, чем режим „Больше деталей“, при том же качестве изображения. Кодирование дольше, а файл может оказаться больше исходного WebP».

The shipped WASM32 worker offers ETC1S and UASTC in one pass through 12,582,912 pixels inclusive. Above that limit, it draws 256-row bands from one decoded bitmap, encodes raw UASTC for each band and assembles one texture with complete mip levels. The upper bounds are 12,800 per axis and 163,840,000 total pixels, inclusive. Keep these routes, the per-file fallback and device warning. Local inspection offers Compact on the supported strip route. On Convert the same worker revalidates the frozen choice, dimensions and requested mipmaps. Compact is an explicit per-conversion choice. Opening a large file or enabling compact for it must preserve the GM’s saved ETC1S/UASTC preference for the next eligible file. [Worker](../../scripts/encoder-worker.js) · [Strip assembly](../../scripts/encoder-strips.js) · [Current size agreement](../decisions/2026-12-10-expanded-strip-bounds.md)

## Why ETC1S strips cannot be joined

BasisLZ stores a single set of endpoint and selector codebooks and entropy tables for the texture. Encoded blocks reference that shared state. Its image descriptors address RGB and optional alpha slices for images within the levels. Each independently encoded ETC1S strip has its own indices, tables and independently coded bitstream. Concatenating strip payloads or copying one strip’s global data produces no valid mapping for the other strips. Using a common palette alone would still require encoding valid slice streams, tables, descriptors and level indices for the assembled image. [KTX 2.0, BasisLZ global data and bitstream](https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html) · [Basis Universal format overview](https://github.com/BinomialLLC/basis_universal/wiki/.basis-file-format-overview)

At 12,800 square one RGBA base alone requires 625 MiB. A full unpacked mip chain would approach 833 MiB before encoder working data, codebook training, bitmap copies or output. The pinned encoder rejects the whole image long before this size. The isolated 64-bit experiment reached 16,777,216 pixels with cross-origin isolation. It establishes neither module-only availability nor full-size feasibility. A bounded, multipass global ETC1S encoder is a separate research project. There is no verified stock browser ETC1S path for this range. [Pinned build and cap](../../vendor/basis-universal/README.md) · [Recorded encoder trials](architecture-delivery-plan.md#original-resolution-strip-qualification)

## Container and memory contract

In the worker, feed consecutive raw UASTC block rows in their texture order into **one independent Zstd frame per complete logical mip**. Close the frame at the mip boundary. A separately compressed KTX2 per strip cannot serve as the level payload. Emit one 2D sRGB UASTC KTX2 with the original extent, the correct RGB/RGBA descriptor across all bands, scheme 2, no BasisLZ global data, and a level index containing each frame’s offset, compressed length and original block length. Retain the required mip order, layout and orientation. Mipmaps off produces just the base. [KTX 2.0 supercompression and level index](https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html)

Use a pinned, redistributable, module-bundled worker-compatible Zstd compressor. No external service, system executable, special headers or host installation may be required. Bound the compression workspace, release each input band after consumption and assemble indexed output from the compressed levels. Avoid simultaneously retaining a complete raw KTX2, a second full decoded pyramid and the final packed file. Account for the original bitmap, WASM heaps, chunks, output copies, transfer and transcode in measurements. Progress may count blocks consumed, then describe frame/container finalization before transfer. Closing at any of these stages must terminate the worker and send zero requests.

Lossless packing alone preserves the encoded blocks. If representative art gains too little, evaluate UASTC rate-distortion optimization plus Zstd as a **separate lossy experiment**. It may improve compressibility at the cost of quality, time and band-boundary artifacts. It would need new quality thresholds and wording. Keep raw UASTC available if neither candidate qualifies. [Upstream UASTC compression options](https://github.com/BinomialLLC/basis_universal/wiki/Pure-C-API-Compression)

## Full-size feasibility check on 2026-12-10

Offline comparison using the retained synthetic 12,800-square qualification WebP (352,022 bytes) and the two shipping-worker output hashes in the [raw UASTC matrix](architecture-delivery-plan.md#original-resolution-strip-qualification). Ran Khronos KTX Tools 4.4.2 `ktx deflate --zstd 3` on each raw KTX2, then `ktx validate --warnings-as-errors` on each result. Both passed with zero diagnostics. Ran the installed Foundry 14.371 `public/scripts/workers/ktx2-transcoder.js` with its shipped `libktx.wasm` offline under Node, selecting BC7 RGBA. For each raw/packed pair the concatenated mip payloads returned by Foundry’s worker had the same SHA-256.

| Mipmaps | Levels | Raw KTX2 bytes | Zstd KTX2 bytes | SHA-256 of transcoded levels, raw and Zstd |
|---|---:|---:|---:|---|
| Off | 1 | 163,840,160 | 104,181 | `5eda3b34f3639bda1f14f7a47a1d42424f9d64decbf3b9da8f6b3b1e94ef19dd` |
| On | 14 | 218,454,192 | 142,289 | `d23bd8371976e54541595f7328b88f4277fb7c7d53a2204b9a33e524ac758e6d` |

This highly repetitive fixture establishes container and installed transcoder feasibility. A different synthetic 11,200-square WebP occupied 1,601,594 bytes. Its raw and Zstd textures occupied 167,255,840 and 14,486,781 bytes respectively. In that case the smaller KTX2 was still nine times the size of the WebP. Browser-side Zstd resource use, representative artwork and full-size GPU rendering remain to be qualified.

## Browser worker pilot on a smaller battlemap

The qualification-only worker streamed the shipped encoder’s 256-row UASTC bands into one Zstandard level-3 frame per mip. A lossless 5,743 × 2,191 crop of the Ruined Square WebP occupied 7,719,436 bytes and exceeded the single-pass cutoff by one pixel. Its base level used nine bands, ending with 143 rows. Raw and compact used the same WASM build and source. These measurements came from headless Chromium on the development host during concurrent checks.

| Mipmaps | Levels | Raw KTX2 bytes | Compact KTX2 bytes | Saved vs. raw | Raw / compact encode time |
|---|---:|---:|---:|---:|---:|
| Off | 1 | 12,591,008 | 5,644,984 | 55.2% | 73.4 / 71.9 s |
| On | 13 | 16,790,352 | 7,762,548 | 53.8% | 101.0 / 101.7 s |

Khronos validation with warnings treated as errors passed for all four original outputs. Independent inflation found exactly one frame per compact level, with matching descriptors, alpha and raw UASTC block hashes at every mip. The installed Foundry 14.371 transcoder returned identical BC7 RGBA blocks across the entire chain. With mipmaps the compact file was 43,112 bytes larger than this WebP. This pilot covers the experimental encoder and transcoder. Full-size live GM and player rendering remains a release gate.

The picker fixture also rendered every BC3 level through the installed Foundry worker and WebGL readback. The raw and compact hashes matched for every rendered level, including partial bands and transparent pixels. In the native-scale artwork crop, grout lines and cracks continued across the center strip boundary. The grid fixture also checked cancellation during band encoding, final assembly and transfer. All three returned zero output bytes, issued zero writes and released the worker.

| Input and mipmaps | WebP bytes | Raw / compact KTX2 bytes | Raw / compact encode s | Raw / compact peak RSS MiB | Raw / compact BC3 transcode ms |
|---|---:|---:|---:|---:|---:|
| Artwork, off | 7,719,436 | 12,591,008 / 5,644,984 | 80.8 / 73.8 | 641 / 659 | 594 / 558 |
| Artwork, on | 7,719,436 | 16,790,352 / 7,762,548 | 106.3 / 100.9 | 639 / 660 | 560 / 634 |
| Grid and labels, on | 551,548 | 16,790,352 / 1,813,994 | 95.3 / 96.2 | 622 / 634 | 734 / 687 |
| Portrait alpha overlay, on | 400,200 | 16,790,352 / 668,177 | 24.9 / 23.8 | 611 / 624 | 318 / 344 |

Each row is one paired run on the four-logical-CPU Xeon E5-2699 v4 development host with Chromium 159 and SwiftShader. Peak RSS sums the browser process tree at 250 ms intervals. It includes the renderer and worker and can count shared pages more than once. The development GPU reported an 8,192 texture limit. The portrait uses 2,191 × 5,743 pixels. The other cases use 5,743 × 2,191.

## Qualification and release

The repeatable picker harness records the source, raw and compact hashes, per-level block and rendered comparisons, seam crops, timings, browser process-tree RSS and cancellation outcomes. The experimental comparison requests `uastc` in both arms and substitutes a Compact worker with a host-supplied codec. A separate [bundled-worker smoke test](../../tests/encoder.test.mjs) exercises the actual Compact preset at 4,097 × 3,072 with mipmaps on. The locally deployed picker offers Compact on the strip route through 12,800 × 12,800 and loads its bundled Zstandard codec when the GM selects that preset and submits. Each large file opens with raw UASTC selected. This rollout preserves the GM’s saved single-pass preset. [Run the compact qualification](../../tests/qualification/compact/README.md)

The local pilot at `063989e` stalled during Compact startup. The bundled Emscripten module implements `then` by passing itself to the callback. Returning that module from the asynchronous loader kept the worker waiting before its first strip. The corrected loader returns a plain object containing the stream constructor. A Chromium worker check reproduced the stall and verified the correction with prebuilt blocks across nine mip levels. The block counts advanced and each Zstandard frame inflated to the supplied bytes. [Loader regression](../../tests/zstd-loader.test.mjs)

Public-release qualification remains open.

1. **Paired runs.** Exercise both shipped presets, `uastc` and `uastc-zstd`, through the GM picker and conversion dialog with the bundled codec. Use identical input art, dimensions, mipmap choice, build, browser/device and transcode target. Include a detailed painted or photographic battlemap, a grid/text/line-art map, and an alpha-heavy overlay with transparent and semitransparent landmarks crossing row 255/256 and the final partial band. Run a representative 12,800 × 12,800 map with mipmaps **off and on** (one and 14 levels), plus landscape, portrait and odd dimensions. Keep the synthetic control for reproducibility. Record source and output hashes and exact bytes, raw-to-packed and WebP-to-packed ratios per file, including regressions.
2. **Resources and appearance.** Record repeated wall-clock encode and Foundry load/transcode times, browser and worker peak memory including WASM and output assembly, baseline/peak/settled process RSS, device, sampling method, responsiveness and cleanup on cancel. Agree on representative hardware, tolerable added time and peak memory before selecting a production setting. Require completion there without OOM or forced downscaling. Strictly validate the worker’s unmodified output, check offsets, dimensions and every mip, decompress and compare UASTC blocks to the raw control, and transcode and render every level. Require identical rendered pixels at each mip and preserved alpha. Inspect the same crops at native scale and zoomed out for fine text, orientation, fringes and seams.
3. **Boundary and workflow.** At 4,096 × 3,072 both current single-pass options work. Just above the cutoff (4,097 × 3,072) use strip choices only where qualified. Reject dimensions outside the accepted strip bounds before encoding. Verify the per-world GM preference, renderer advisory, one original-size output, chosen mipmaps, unchanged source hash, cancellation with zero uploads, and one matching acknowledgement before optional field use. Double submission must not start another encode or upload.
4. **Foundry pilot.** Install through the module manager on 14.371. In a designated world, save both full-size variants from the real GM picker on disposable tiles. Reload in independent GM and player sessions on GPUs reporting `MAX_TEXTURE_SIZE >= 12800`. Confirm actual GPU upload and visible landmarks, alpha and seams at native scale and zoomed out, correct level count, saved path and no texture/GL error. Record revision, hardware/driver, limits, HTTP outcome and console. On a smaller GPU verify the advisory, with conversion still available. The prior 8,192-limit pilot could fetch a texture it could not render. [Live evidence](architecture-delivery-plan.md#batch-5-live-full-size-tile-2026-12-10)
5. **Promotion.** Publish the paired results and proposed operating budget to the maintainer. Publish compact in a GitHub release only after repeatable material savings over raw UASTC on intended maps, within agreed budgets, and the correctness and live checks above. If savings are content-dependent, show that evidence and qualify the wording or narrow the supported profile. Raw UASTC and existing single-pass ETC1S remain usable throughout. [Conversion workflow and planner checks](diagrams/04-component-implementation/conversion-preview-and-upload.md#planner-acceptance-checks)
