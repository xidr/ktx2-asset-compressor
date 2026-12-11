---
title: Compact by default and a qualified file-size estimate
date: 2026-12-11
status: accepted
tags: [architecture, encoder, conversion, preferences]
---

# Compact by default and a qualified file-size estimate

## Context

The maintainer requested two presets in the native File Picker, Compact by default on every supported size, and a pre-conversion size range. At `b292cda` the local pilot offers Compact only on the strip route. The single-pass worker enables UASTC only for the literal `uastc`. Existing measurements cover particular images and encoder configurations. [Prior preset decision](2026-12-09-conversion-options.md) · [Local pilot and release criteria](../architecture/large-map-supercompression.md#qualification-and-release)

## Decision

Offer **Compact KTX2 (UASTC + Zstandard)** and, on the active single-pass route, **Smaller file (ETC1S)**. Compact is the new and restored default. Read a saved raw UASTC choice as Compact. A saved ETC1S choice still governs eligible files. Only the effective choice changes when a file requires strips. The worker must deliver verifiable Zstandard-packed UASTC on both routes before returning a Compact result. Preserve the existing size policy, device advisory, mipmaps, original assets and tile references. [Routing and output contract](../architecture/compact-presets-and-size-estimates.md#routing-and-selection)

Ship the estimator separately. After inspection the dialog displays a calibrated range for the selected preset and mipmaps in decimal MB, or an explicit unavailable state. Conversion begins only on submission. A matching save acknowledgement still reports the actual encoded byte length. [Estimator design and qualification](../architecture/compact-presets-and-size-estimates.md#estimating-the-saved-file)

## Alternatives

Renaming the raw choice cannot prove its file format. Relying on an implicit Basis default makes the output dependent on the bundled build. Explicit raw blocks and the bundled Zstandard writer let both routes share one output contract. Retaining a raw writer as a qualification control also permits exact per-mip comparisons.

Dimensions determine the UASTC block count. WebP size, alpha and artwork affect the relationship to the final file. A fixed multiplier or a preview encode would give misleading precision or duplicate the work the GM has yet to request. The recommended first estimator uses only inspection metadata and offline paired measurements.

## Consequences

The approved preset change supersedes the earlier first-use, restore and strip-menu choices. Existing raw KTX2s remain readable in Foundry. No asset migration or world-wide setting write is needed. The local Compact pilot is evidence for one route. Public promotion still requires qualification of the shipped paths and full-size GM/player rendering. Estimator thresholds in the handoff are recommended validation criteria, not measured accuracy. [Planner batches and checks](../architecture/compact-presets-and-size-estimates.md#implementation-handoff)
