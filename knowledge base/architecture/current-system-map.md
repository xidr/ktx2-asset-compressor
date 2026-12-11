---
title: "KTX2 Asset Compressor package map"
created: 2026-12-08
updated: 2026-12-11
status: active
tags: [architecture, module]
---

# KTX2 Asset Compressor package map

| Package fact | Current baseline |
|---|---|
| Identity | `ktx2-asset-compressor`, version 0.1.0. [Package manifest](../../module.json) |
| Host | Standalone module with a Foundry v14 minimum. First live target is 14.371. No game-system dependency. |
| Task branch | `scripts/main.mjs` registers the native File Picker row and direct Tile Appearance actions. Both use the same conversion dialog, bundled browser encoder and upload adapter. The manifest loads the entry point, picker stylesheet and English/Russian catalogs. [Entry contracts](foundry-integration.md#tile-appearance-action) |
| Installed baseline and candidate | At the Tile trial, installed main `b74831a` was workflow-only beyond `0076a51`. The two-entry GM/player trial loaded candidate `7d23d99` in isolated sessions. [Tile trial](../features/convert-a-webp-from-the-file-picker.md#tile-appearance-verification-on-2026-12-11) · [Earlier installed pilot at `59dd000`](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) |
| Agreed conversion boundary | The GM acts from Tile Appearance or a native File Picker row. The module encodes the WebP, previews a fresh UUID filename and submits it through Foundry upload in local User Data. Foundry owns permissions, persistence on parent-form save and rendering on each client. |
| Dependency plan | The module bundles the pinned Basis Universal WebAssembly encoder with its notices. Dynamic Token Mask supplies a picker design precedent and can be installed independently. |

[Level 1 conversion boundary](diagrams/01-system/webp-conversion.md) · [Component owners](component-boundaries.md) · [First conversion](diagrams/03-workflows/convert-one-webp.md) · [Architecture index](_overview.md)
