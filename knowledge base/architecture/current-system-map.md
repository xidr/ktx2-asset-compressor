---
title: "KTX2 Asset Compressor package map"
created: 2026-12-08
updated: 2026-12-09
status: active
tags: [architecture, module]
---

# KTX2 Asset Compressor package map

| Package fact | Current baseline |
|---|---|
| Identity | `ktx2-asset-compressor`, version 0.1.0. [Package manifest](../../module.json) |
| Host | Standalone module with a Foundry v14 minimum. First live target is 14.371. No game-system dependency. |
| Task branch | The manifest loads `scripts/main.mjs`, the picker stylesheet and English/Russian catalogs. The native picker row opens the conversion dialog. The browser worker uses the bundled Basis encoder. |
| Installed baseline | The designated Foundry 14.371 GURPS world passed its GM/player pilot with the module runtime deployed at `59dd000`. A GM reload fetched the module entry point after the operator relaunched the world. [Live pilot results](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) |
| Agreed conversion boundary | The GM acts through the native File Picker. The module encodes the WebP. The module previews a fresh UUID filename and submits it through native FilePicker upload in local User Data. Foundry owns permissions, persistence on parent-form save and rendering on each client. |
| Dependency plan | The module bundles the pinned Basis Universal WebAssembly encoder with its notices. Dynamic Token Mask supplies a picker design precedent and can be installed independently. |

[Level 1 conversion boundary](diagrams/01-system/webp-conversion.md) · [Component owners](component-boundaries.md) · [First conversion](diagrams/03-workflows/convert-one-webp.md) · [Architecture index](_overview.md)
