---
title: Full-resolution strip conversion and device texture limits
date: 2026-12-10
status: replaced in part
replaced_by: "2026-12-10-expanded-strip-bounds.md"
replaced_part: "The maximum strip dimensions and pixel count."
tags: [architecture, encoder, conversion, rendering]
---

# Full-resolution strip conversion and device texture limits

## Context

The pinned WASM32 worker encoded an 11,200 × 11,200 WebP in strips. With mipmaps enabled, the GM uploaded the original-resolution KTX2 through the native picker and saved its path on a tile. The stored file passed strict validation. Both pilot clients reported a WebGL texture limit of 8,192 pixels per axis and rejected the full-size texture with `GL_INVALID_VALUE`. The maintainer approved publishing the encoder limits and making the GM’s local display limit advisory. [Worker qualification and live pilot](../architecture/architecture-delivery-plan.md#original-resolution-strip-qualification)

## Decision

The pinned worker first offers both presets in one pass for images through 12,582,912 pixels, including long rectangles. Above that cutoff it uses UASTC strips when width and height are each at most 11,200 and area is at most 125,440,000 pixels. It emits one KTX2 at the original dimensions with the GM’s mipmap choice. Outside those bounds, inspection reports the limits and disables Convert. The UASTC selection applies only to the current file. [Worker contract](../architecture/diagrams/04-component-implementation/conversion-contracts.md#size-preflight-and-encoding)

For either eligible path, the dialog warns before Convert if either inspected dimension exceeds `MAX_TEXTURE_SIZE` on the active GM renderer. Convert stays available. If the context is absent or lost, or the limit cannot be read, the dialog proceeds with the worker’s result. [Dialog](../../scripts/conversion-dialog.mjs)

## Alternatives

Keeping the former live-rendering gate would prevent a GM on the pilot device from producing the validated file for use elsewhere. Resizing the output to the GM’s local limit would discard source resolution.

## Consequences

Each viewer’s renderer determines whether it can display the resulting texture at full resolution. The pilot documents the 8,192-pixel limitation on its GM and player devices. The shipping-worker qualification matrix checks the file dimensions, levels and contents independently of that device-specific outcome. This decision replaces the live-rendering gate in the earlier size policy. [Original size decision](2026-12-10-original-resolution-encoding.md) · [Qualification matrix](../../tests/qualification/size-envelope.mjs)
