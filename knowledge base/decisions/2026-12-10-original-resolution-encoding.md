---
title: Original-resolution WebP conversion by encoder capability
date: 2026-12-10
status: replaced in part
replaced_by: "2026-12-10-full-resolution-strip-conversion.md"
replaced_part: "Successful live rendering as a condition for publishing encoder strip bounds."
tags: [architecture, encoder, conversion, preferences]
---

# Original-resolution WebP conversion by encoder capability

The [current strip conversion decision](2026-12-10-full-resolution-strip-conversion.md) supersedes the publication condition in Consequences. The worker routing still applies. The [Compact decision](2026-12-11-compact-default-and-size-estimate.md) updates the presets available on each route.

## Context

At `6680b41` the dialog first reads the WebP after Convert. The worker validates the container and enforces the shipped WASM32 cap of 12,582,912 pixels during validation and decode. A GM choosing options cannot see that limit beforehand. The maintainer approved a per-file UASTC override for larger static maps that the module can encode in strips. [Shipped worker](../../scripts/encoder-worker.js) · [Bundled build](../../vendor/basis-universal/README.md)

## Decision

The worker owns the active encoder’s capabilities, input dimensions and routing rule. The dialog obtains that result before enabling Convert. For a valid static WebP let `P = width × height` and `L` be the qualified single-pass limit of the encoder actually loaded in this browser.

| Condition, evaluated in order | What the GM sees and what Convert does |
|---|---|
| `P ≤ L` | Both presets are available. Encode once at the original dimensions with the selected preset and mipmap choice. |
| `P > L` and the dimensions fit the active build’s qualified strip range | Disable Smaller file, select Higher detail for this file and show the localized warning before submission. Encode UASTC strips in the worker and return one original-resolution KTX2 with the chosen mipmap setting. |
| `P > L` and the strip range is absent or exceeded | Show the dimensions and applicable limit with a localized explanation. Keep Convert disabled and refuse submission before decode, encode or upload. |

The override changes the effective preset for this dialog only. Deliberate option edits and Restore defaults retain their existing per-GM, per-world semantics. The worker rechecks its decision against the input at execution. The dialog owns cancellation, upload and reporting. The picker owns selection on the original live form. The GM saves that form normally. [Component contract](../architecture/diagrams/04-component-implementation/conversion-contracts.md#size-preflight-and-encoding) · [Preference decision](2026-12-09-conversion-options.md)

## Alternatives

Downscaling changes the map dimensions. Multiple output textures change what the tile must reference. Forcing UASTC below the active limit discards a valid GM choice. The experimental 64-bit build handled 4,096 × 4,096 (16,777,216 pixels) with both presets under cross-origin isolation. That observation alone supplies neither a higher limit for the installed WASM32 module nor a requirement for an operator to reconfigure Foundry.

## Consequences

The dialog reads compressed source bytes before submission so it can give the GM an accurate choice. Pixel decoding, encoding and storage still wait for Convert. Existing settings, assets and tile references need no migration. The 11,200 × 11,200 prototype is a qualification target. Publishing a supported strip range requires evidence from the production worker and the live renderer. [Evidence, release gate and acceptance checks](../architecture/architecture-delivery-plan.md#original-resolution-strip-qualification)
