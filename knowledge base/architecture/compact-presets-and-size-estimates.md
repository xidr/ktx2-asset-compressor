---
title: Compact presets and estimated KTX2 file size
created: 2026-12-11
updated: 2026-12-11
status: accepted
tags: [architecture, encoder, file-picker, preferences, qualification]
---

# Compact presets and estimated KTX2 file size

**Accepted at `8dad02f` for Foundry 14.371.** The design was traced at `b292cda`. Batch 1 implements the two presets and reports actual size after a matching save acknowledgement. The estimator is a future, separately authorized batch. [Decision](../decisions/2026-12-11-compact-default-and-size-estimate.md) · [Tile workflow](diagrams/03-workflows/convert-one-webp.md) · [Batch 1 qualification and open release checks](large-map-supercompression.md#qualification-and-release)

## Routing and selection

Evaluate valid static WebPs in this order using inspected display dimensions and the profile of the loaded build. The shipped WASM32 profile has a single-pass limit of 12,582,912 pixels. The strip bounds apply only after the single-pass test. A known GPU texture limit smaller than either axis gives the existing advisory and allows conversion. Missing renderer information leaves eligibility to the worker. [Worker profile and routing](../../scripts/encoder-worker.js) · [Strip bounds](../decisions/2026-12-10-expanded-strip-bounds.md)

| Worker route | Selectable presets | Effective selection | Estimated file size after batch 2 |
|---|---|---|---|
| Width × height ≤ active single-pass limit, including long rectangles | Compact, ETC1S | Saved ETC1S if present, otherwise Compact | Use the single-pass range for that preset and mipmap choice if qualified |
| Above single-pass limit, within active strip bounds (shipped maximum 12,800 each axis and 163,840,000 pixels, inclusive) | Compact only | Compact for this file, regardless of saved preset | Use the Compact strip range for that mipmap choice if qualified |
| Outside both routes, unsupported build/format or failed inspection | None | Explain reason, disable Convert | Estimate unavailable |
| Eligible route, insufficient calibration | As above | As above, Convert stays available | Estimate unavailable |

**Preferences.** The per-GM, per-world setting and pending-write queue retain deliberate edits in order. Fresh and restored values are `{preset: "uastc-zstd", mipmaps: true, useField: true}`. A read maps missing, obsolete raw `uastc` and unknown IDs to Compact without writing. Both current IDs and saved booleans survive. Mipmap or field edits during a forced strip selection retain the preferred preset. Restore explicitly persists all three defaults, including on strip files. A standalone picker disables field use while preserving the saved value. Existing files and tile paths require no rewrite. [Preferences](../../scripts/preferences.mjs) · [Dialog options](../../scripts/conversion-dialog.mjs)

## Component and file-format contracts

The worker owns the ordered preset IDs, routing and output validation for direct and retained jobs. Both Compact routes share the frame writer and final KTX2 assembly. ETC1S retains its own BasisLZ codebooks and mip chain. The dialog owns the effective selection, cancellation and matching-path confirmation. [Worker and container contract](diagrams/04-component-implementation/conversion-contracts.md#size-preflight-and-encoding) · [Upload and field lifetime](diagrams/04-component-implementation/conversion-preview-and-upload.md#measured-upload-and-confirmation)

## Estimating the saved file

**Batch 2 design, pending separate authorization.** After inspection the dialog would use a frozen, versioned lookup fitted to complete KTX2 file lengths. Inputs are encoder/packer profile, route, preset, mipmaps, dimensions, WebP coding, compressed image payload density and reliable alpha information. Exclude unrelated metadata and padding. Fit Compact bytes per raw UASTC block byte and ETC1S bytes per mip-chain texel separately, including container overhead. Neither dimensions alone nor a fixed WebP multiplier predicts the final size. [Measured examples](large-map-supercompression.md#qualification-and-release)

Use empirical 5th–95th percentiles for comparable originals. Round bounds outward in localized decimal MB. Recompute on preset, mipmap and Restore changes. Field use is outside the lookup key. Inspection and option edits require zero trial encodes or uploads. An unknown profile, missing required features or an unqualified interval yields “Estimate unavailable” and leaves eligible conversion available.

**Proposed accuracy gate.** Collect representative complete-file lengths from the shipping writers on client hardware across art types, alpha, size boundaries and both mipmap modes. Split by original artwork family before fitting, keeping crops and variants together. Freeze the profile, rounding and abstention rules before blind evaluation. The design recommends at least 30 independent calibration originals per published interval and 30 independent held-out originals per preset × route × mipmap group. Require ≥90% coverage of displayed ranges, ≥80% availability and an upper bound at most three times the positive lower bound. Report counts, interval widths, coverage, availability and median/90th-percentile midpoint errors by class and size. Withhold failing groups and requalify after codec, quality, filter or packer changes. These thresholds await client measurements.

## Implementation handoff

1. **Verified presets.** Batch 1 implements routing, preference compatibility and both output formats. The qualification record identifies the reviewed revision, reference comparisons, resource observations and deferred client and live-world checks. [Batch 1 results](large-map-supercompression.md#qualification-and-release)
2. **Validated size range.** Batch 2 requires separate authorization and held-out evidence for each profile before displaying estimates. Exercise both locales, rounding and abstention, option changes, stale jobs and close/reopen. Verify zero conversion calls and uploads on open or settings changes. A matching save acknowledgement continues to report actual bytes in decimal MB. [Actual-size owner](../../scripts/conversion-dialog.mjs)
