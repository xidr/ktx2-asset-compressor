---
title: Strip conversion through 12,800 pixels per axis
date: 2026-12-10
status: accepted
tags: [architecture, encoder, conversion, preferences]
---

# Strip conversion through 12,800 pixels per axis

## Context

The maintainer requested original-resolution conversion of 12,800-square maps. The earlier profile stopped at 11,200 pixels per axis. When the worker rejected a size, the locked preset field still displayed the GM’s saved choice. [Previous strip decision](2026-12-10-full-resolution-strip-conversion.md)

## Decision

Above the 12,582,912-pixel single-pass cutoff, the pinned WASM32 worker accepts UASTC strips through 12,800 pixels per axis and 163,840,000 pixels total, inclusive. On size rejection the dialog locks the preset field, displays “No preset available for this size” in the GM’s language and disables Convert. The next eligible file uses the usual per-file rules and saved preferences. [Worker and dialog contract](../architecture/diagrams/04-component-implementation/conversion-contracts.md#size-preflight-and-encoding)

## Alternatives

The former bounds excluded the requested square. Showing a saved preset on a rejected file implied the worker could use it. Saving an empty preset would also affect the next file.

## Consequences

The existing strip path retains original dimensions and the GM’s mipmap choice. The renderer warning stays advisory. The prior 11,200-square pilot documents its own files and devices. Qualification of the expanded range uses the shipping worker, strict KTX validation and a transcode of every mip level. [Qualification matrix and results](../architecture/architecture-delivery-plan.md#original-resolution-strip-qualification)
