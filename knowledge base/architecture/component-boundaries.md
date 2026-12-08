---
title: "Proposed conversion components"
created: 2026-12-08
updated: 2026-12-08
status: draft
tags: [architecture, module]
---

# Proposed conversion components

| Owner | Input | Responsibility and output |
|---|---|---|
| Picker adapter on the GM client | Native picker row and its exact asset path | Offer the conversion on eligible User Data rows, preserve selection and dragging, report the result and refresh the listing. |
| Encoder worker | Static WebP bytes | Decode and encode a KTX2 texture off the UI thread, preserving dimensions, orientation and transparency. Return bytes or a failure to the caller. |
| Upload adapter | Encoded bytes and the source directory | Write a new sibling asset using Foundry upload permissions. Report the actual saved path and byte count. |
| Foundry | The asset the GM chooses for a tile | Persist the tile reference and load the texture on GM and player canvases. |

The Dynamic Token Mask picker uses a render hook and the exact row path. From the Foundry modules directory, see `dynamic-token-mask/knowledge/reference/file-picker-integration.md` for the established row control behavior.

[Package context](current-system-map.md) · [Follow one conversion](diagrams/03-workflows/convert-one-webp.md)
