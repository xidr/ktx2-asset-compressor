---
title: A smaller full-resolution KTX2 for large maps
created: 2026-12-10
updated: 2026-12-11
status: development host verified, client qualification pending
tags: [architecture, encoder, conversion, qualification]
---

# A smaller full-resolution KTX2 for large maps

## Qualification and release

**Batch 1, 2026-12-11.** Independent review at `5bc4e15` verified all four accepted fixes with no findings. Production runtime matches `8a3cdd2`. The paired runs below used matching on-disk encoder, packer and validator hashes. The ETC1S landmark replay used the final checker at `5bc4e15`. Installed Foundry 14.371 remained on module revision `08a9583`. Batch 1 ran in isolated picker fixtures on Linux with four logical CPUs (Xeon E5-2699 v4), headless Chromium 153.0.8010.0, WebGL2 SwiftShader and `MAX_TEXTURE_SIZE = 8192`. [Accepted preset design](compact-presets-and-size-estimates.md#routing-and-selection) · [292-test suite and picker outcomes](../features/convert-a-webp-from-the-file-picker.md#compact-preset-verification-on-2026-12-11) · [Qualification commands](../../tests/qualification/compact/README.md)

Khronos KTX Tools 4.4.2 validated the original outputs with `ktx validate --warnings-as-errors`. Independent system libzstd consumed each complete indexed Compact frame and reproduced the raw UASTC blocks from the same route and mip filter. Foundry’s installed libktx transcoded every level to BC3 RGBA. WebGL2 read every texel in tiles up to 512 × 512. The raw and Compact block, transcode and rendered-pixel digests matched at every level, including both full-size maps with mipmaps off and on. Full-texture GPU upload remains a separate release check.

| Input | Mipmaps | Levels | Raw control KTX2 bytes | Compact KTX2 bytes |
|---|---|---:|---:|---:|
| 4,096 × 3,072 cutoff | Off / on | 1 / 13 | 12,583,104 / 16,777,744 | 362,360 / 548,760 |
| 13,000 × 512 single pass | Off / on | 1 / 14 | 6,656,192 / 8,875,936 | 126,660 / 251,273 |
| 5,743 × 2,191 odd rectangle | Off | 1 | 12,591,008 | 506,422 |
| 5,743 × 2,191 grid | On | 13 | 16,790,352 | 1,814,278 |
| 12,800 × 12,800 Ruined Square | Off / on | 1 / 14 | 163,840,160 / 218,454,192 | 13,706,055 / 18,595,634 |
| 12,800 × 12,800 synthetic control | Off / on | 1 / 14 | 163,840,160 / 218,454,192 | 131,159 / 186,694 |

Each pair issued zero writes. Ruined Square’s 5,203,964-byte WebP was smaller than either Compact output. The 352,022-byte synthetic WebP was larger than both. The 5,743 × 2,191 cases exceeded the cutoff by one pixel and exercised a partial final band. The 13,000-pixel axis stayed eligible on the single-pass route. At 12,801 × 1,024 the picker and direct worker rejected the request before encoding or upload.

**Review regressions.** The worker rejected a complete but empty Zstandard frame for a 4 × 4 mip requiring 16 inflated bytes. ETC1S rejected a same-length corruption in its global tables during transcoder initialization and released the file. On all four single-pass Compact runs the verbatim shipping worker and packer produced the same complete-file SHA-256 as the separate buffer-instrumented run. The served worker SHA-256 was `31adbc18f465a9bc9147a06408c51e9648271b588da3d20b40e814e214576e40` and the packer was `2d380753c5c915ca44a4466249481451eb401dbbc4d74de64a7ba7ab3c72224e`. Independent replay passed all 29 healthy ETC1S levels across the cutoff and long rectangle with mipmaps off and on. Color, orientation and alpha were checked against distinguishable landmarks with lossy tolerances. The checker rejected lower-level vertical flips at mips 10 and 8 respectively, and red/blue swaps at mips 8 and 7. The long rectangle’s mip 7 retained a distinguishable center sample at (50, 1) in a 101 × 4 image. [Format checks](../../scripts/encoder-ktx2.js) · [Landmark checks](../../tests/qualification/compact/landmarks.mjs)

### Development-host resource observations

| Compact input | Mipmaps | Encode seconds | Browser process-tree RSS, before / peak / settled (KiB) |
|---|---|---:|---:|
| 4,096 × 3,072 cutoff | Off | 6.8 | 349,400 / 825,108 / 388,672 |
| 4,096 × 3,072 cutoff | On | 14.4 | 350,908 / 860,044 / 392,128 |
| 12,800-square Ruined Square | Off | 149.9 | 356,276 / 1,388,936 / 339,808 |
| 12,800-square Ruined Square | On | 234.9 | 342,016 / 1,377,496 / 383,208 |

Each row is one observation. Sampling process-tree RSS every 250 ms includes browser, renderer, worker and GPU processes. It can count shared pages more than once and miss peaks between samples. Settled readings follow worker teardown and release of the result.

The separate cutoff instrumentation measured simultaneous logical buffers in bytes. At final-frame close, raw container plus compressed chunks were **12,583,104 + 362,212** with mipmaps off and **16,777,744 + 548,324** with mipmaps on. At assembly the packer held zero raw-container bytes and the same chunks plus the final output of **362,360** or **548,760** bytes. On Ruined Square the strip path consumed **163,840,000 / 218,453,728** raw block bytes cumulatively (off / on) and produced **13,705,907 / 18,595,174** bytes of indexed compressed frames. Those strip totals span successive bands. Process RSS also includes the decoded image, WASM heaps and memory awaiting collection.

### Deferred client and live-world release checks

Client-side release testing was deferred. Repeat paired runs on representative client hardware with painted maps, grid/text and transparent overlays, both mipmap settings, odd bands and the full-size artwork. Record savings against raw and source, encode/load/transcode time, peak and settled memory, responsiveness and cancellation cleanup. Agree on acceptable time and memory budgets and verify repeatable savings and completion at original resolution without exhausting memory.

In the Foundry 14.371 `gurps-4e-x-test` world, use separate GM and player sessions on GPUs reporting `MAX_TEXTURE_SIZE >= 12800`. The GM must convert and save disposable full-size tiles with mipmaps off and on. After reload, each role must verify the saved path, actual full-texture GPU upload for the one- and 14-level files, and visible orientation, alpha, seam and fine-detail landmarks at native scale and zoomed out. Record the deployed revision, hardware/driver, texture limit, HTTP and GL outcomes. Batch 1 awaits this client evidence before publication. [Prior device-limited pilot](architecture-delivery-plan.md#batch-5-live-full-size-tile-2026-12-10) · [Live check procedure](../how-to/run-live-foundry-checks/run-live-foundry-checks.md)

## Recommendation

**Historical proposal, 2026-12-10.** The sections below preserve the original recommendation, feasibility results and local strip pilot. Batch 1 superseded the proposed raw/Compact menu.

The pilot proposed **UASTC strips with lossless Zstandard supercompression** alongside raw Higher detail. It retained the same pixels, filtering, alpha, UASTC blocks and GPU allocation. Potential savings in storage and transfer depended on map content and came at a cost in compression work, decoding and memory. The proposed labels were

- EN — **Compact KTX2 (UASTC + Zstandard)**. “Usually smaller than Higher detail at the same image quality. Takes longer to encode and may still be larger than the source WebP.”
- RU — **Компактный KTX2 (UASTC + Zstandard)**. «Обычно занимает меньше места, чем режим „Больше деталей“, при том же качестве изображения. Кодирование дольше, а файл может оказаться больше исходного WebP».

The pilot’s WASM32 worker offered ETC1S and UASTC in one pass through 12,582,912 pixels inclusive. Above that limit, it drew 256-row bands from one bitmap and assembled one texture through 12,800 per axis and 163,840,000 pixels. Compact was a per-conversion option on the strip route. The worker revalidated the chosen preset, dimensions and mipmaps on Convert. The next eligible file recovered the GM’s preferred single-pass preset. [Strip bounds decision](../decisions/2026-12-10-expanded-strip-bounds.md)

## Why ETC1S strips cannot be joined

BasisLZ stores a single set of endpoint and selector codebooks and entropy tables for the texture. Encoded blocks reference that shared state. Its image descriptors address RGB and optional alpha slices for images within the levels. Each independently encoded ETC1S strip has its own indices, tables and independently coded bitstream. Concatenating strip payloads or copying one strip’s global data produces no valid mapping for the other strips. Using a common palette alone would still require encoding valid slice streams, tables, descriptors and level indices for the assembled image. [KTX 2.0, BasisLZ global data and bitstream](https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html) · [Basis Universal format overview](https://github.com/BinomialLLC/basis_universal/wiki/.basis-file-format-overview)

At 12,800 square one RGBA base alone requires 625 MiB. A full unpacked mip chain would approach 833 MiB before encoder working data, codebook training, bitmap copies or output. The pinned encoder rejects the whole image long before this size. The isolated 64-bit experiment reached 16,777,216 pixels with cross-origin isolation. It establishes neither module-only availability nor full-size feasibility. A bounded, multipass global ETC1S encoder is a separate research project. There is no verified stock browser ETC1S path for this range. [Pinned build and cap](../../vendor/basis-universal/README.md) · [Recorded encoder trials](architecture-delivery-plan.md#original-resolution-strip-qualification)

## Container and memory contract

In the worker, feed consecutive raw UASTC block rows in their texture order into **one independent Zstd frame per complete logical mip**. Close the frame at the mip boundary. A separately compressed KTX2 per strip cannot serve as the level payload. Emit one 2D sRGB UASTC KTX2 with the original extent, the correct RGB/RGBA descriptor across all bands, scheme 2, no BasisLZ global data, and a level index containing each frame’s offset, compressed length and original block length. Retain the required mip order, layout and orientation. Mipmaps off produces just the base. [KTX 2.0 supercompression and level index](https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html)

Use a pinned, redistributable, module-bundled worker-compatible Zstd compressor. No external service, system executable, special headers or host installation may be required. Bound the compression workspace, release each input band after consumption and assemble indexed output from the compressed levels. Avoid simultaneously retaining a complete raw KTX2, a second full decoded pyramid and the final packed file. Account for the original bitmap, WASM heaps, chunks, output copies, transfer and transcode in measurements. Progress may count blocks consumed, then describe frame/container finalization before transfer. Closing at any of these stages must terminate the worker and send zero requests.

Lossless packing alone preserves the encoded blocks. If representative art gains too little, evaluate UASTC rate-distortion optimization plus Zstd as a **separate lossy experiment**. It may improve compressibility at the cost of quality, time and band-boundary artifacts. It would need new quality thresholds and wording. The pilot kept raw UASTC selectable while the candidates were being evaluated. [Upstream UASTC compression options](https://github.com/BinomialLLC/basis_universal/wiki/Pure-C-API-Compression)

## Full-size feasibility check on 2026-12-10

Offline comparison using the retained synthetic 12,800-square qualification WebP (352,022 bytes) and the two shipping-worker output hashes in the [raw UASTC matrix](architecture-delivery-plan.md#original-resolution-strip-qualification). Ran Khronos KTX Tools 4.4.2 `ktx deflate --zstd 3` on each raw KTX2, then `ktx validate --warnings-as-errors` on each result. Both passed with zero diagnostics. Ran the installed Foundry 14.371 `public/scripts/workers/ktx2-transcoder.js` with its shipped `libktx.wasm` offline under Node, selecting BC7 RGBA. For each raw/packed pair the concatenated mip payloads returned by Foundry’s worker had the same SHA-256.

| Mipmaps | Levels | Raw KTX2 bytes | Zstd KTX2 bytes | SHA-256 of transcoded levels, raw and Zstd |
|---|---:|---:|---:|---|
| Off | 1 | 163,840,160 | 104,181 | `5eda3b34f3639bda1f14f7a47a1d42424f9d64decbf3b9da8f6b3b1e94ef19dd` |
| On | 14 | 218,454,192 | 142,289 | `d23bd8371976e54541595f7328b88f4277fb7c7d53a2204b9a33e524ac758e6d` |

This highly repetitive fixture establishes container and installed transcoder feasibility. A different synthetic 11,200-square WebP occupied 1,601,594 bytes. Its raw and Zstd textures occupied 167,255,840 and 14,486,781 bytes respectively. In that case the smaller KTX2 was still nine times the size of the WebP. That offline experiment left browser-side Zstd resource use, representative artwork and full-size GPU rendering unmeasured.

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

The pilot harness requested `uastc` in both arms and substituted an experimental worker with a host-supplied codec for Compact. A separate bundled-worker smoke test exercised Compact at 4,097 × 3,072 with mipmaps on. The locally deployed pilot opened strip files with raw UASTC selected and allowed Compact per conversion. [Encoder checks](../../tests/encoder.test.mjs)

The local pilot at `063989e` stalled during Compact startup. The bundled Emscripten module implements `then` by passing itself to the callback. Returning that module from the asynchronous loader kept the worker waiting before its first strip. The corrected loader returns a plain object containing the stream constructor. A Chromium worker check reproduced the stall and verified the correction with prebuilt blocks across nine mip levels. The block counts advanced and each Zstandard frame inflated to the supplied bytes. [Loader regression](../../tests/zstd-loader.test.mjs)
