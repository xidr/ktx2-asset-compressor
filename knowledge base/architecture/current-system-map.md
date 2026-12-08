---
title: "KTX2 Asset Compressor package map"
created: 2026-12-08
updated: 2026-12-08
status: active
tags: [architecture, module]
---

# KTX2 Asset Compressor package map

| Package fact | Current baseline |
|---|---|
| Identity | `ktx2-asset-compressor`, version 0.1.0. [Package manifest](../../module.json) |
| Host | Standalone module with a Foundry v14 minimum. First live target is 14.371. No game-system dependency. |
| Installed content | Project documentation and English and Russian language catalogs. The manifest declares no runtime entry point. |
| Proposed boundary | The GM acts through the native File Picker. The module coordinates decoding, encoding and saving a separate asset. Foundry owns file storage, asset selection and tile rendering on each client. |
| Dependency plan | Bundle a pinned Basis Universal WebAssembly encoder with its notices. Dynamic Token Mask supplies a picker design precedent and can be installed independently. |

[Proposed component owners](component-boundaries.md) · [First conversion](diagrams/03-workflows/convert-one-webp.md) · [Architecture index](_overview.md)
