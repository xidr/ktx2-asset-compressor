---
title: "State and authority"
created: 2026-12-07
updated: 2026-12-09
status: active
tags: [architecture, file-picker, permissions]
---

# State and authority

| State | Writer, authority and lifetime |
|---|---|
| Source WebP and encoded bytes | The GM’s browser reads the WebP. The worker produces temporary KTX2 bytes. The conversion always preserves the source. [Component contracts](diagrams/04-component-implementation/conversion-contracts.md) |
| Sibling KTX2 in User Data | The dialog requests creation through the upload adapter as the GM. The operator-installed writer enforces Foundry’s session, GM and upload permissions and publishes the exact sibling exclusively in permitted local User Data. Writer integration is blocked until that operation is verified. [Storage integration and required evidence](architecture-delivery-plan.md#storage-integration-is-blocked) |
| Preset, mipmaps and field-use preference | The dialog requests each deliberate edit through the preferences component. Foundry’s user settings persist the values for that GM in that world. [Options decision](../decisions/2026-12-09-conversion-options.md) |
| Unsaved tile texture field | Only the picker adapter requests native selection, after confirmed creation and a check of the original binding. A different open tile cannot receive that path. [Picker adapter trace](diagrams/04-component-implementation/conversion-contracts.md#applying-a-confirmed-path-in-the-picker) |
| Persisted tile reference | The GM submits the parent tile sheet. Foundry writes the tile’s `texture.src`. Dismissing the sheet leaves its stored value intact. A player opening the scene reads the saved tile. [Tile submit path](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) · [GM and player observations](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) |
