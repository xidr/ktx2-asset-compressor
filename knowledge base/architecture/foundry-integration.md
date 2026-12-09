---
title: "Foundry integration"
created: 2026-12-07
updated: 2026-12-09
status: active
tags: [architecture, foundry, file-picker]
---

# Foundry integration

The first caller is an existing tile’s Appearance tab on Foundry 14.371. The [live module pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) exercised this caller at `59dd000`.

| Boundary | Caller and owner |
|---|---|
| Tile form opens its native picker | The `texture.src` file input in `templates/scene/tile/appearance.hbs` opens a picker. The element retains the picker instance and supplies the selection callback that assigns the returned path to that element’s value. [Native source trace](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) |
| Native picker renders file rows | The adapter handles `renderFilePicker` and binds one action per eligible GM WebP row. Dynamic Token Mask at `8bbcc17` is the installed precedent for taking the clicked row’s path and preserving native selection and dragging. [Component ownership and installed precedent](component-boundaries.md) |
| Dialog returns a confirmed path to the picker | For the native tile element, the adapter rechecks the captured field, form and picker before invoking native selection. It returns separate field and listing outcomes. [Shipped picker trace](diagrams/04-component-implementation/conversion-contracts.md#applying-a-confirmed-path-in-the-picker) |
| GM submits the parent form | Foundry’s normal sheet submit reaches `DocumentSheetV2._processSubmitData` and updates the existing tile. The module pilot exercised automatic field selection followed by save or dismissal. [Native tile entry point](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) · [Module pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) |
| GM requests a sibling in User Data | Foundry owns permission and storage. The native local upload checks existence before placing the file. The module submits the previewed UUID filename through FilePicker upload as the GM. Foundry enforces upload authority. An overlap at placement can replace bytes. [Storage trace](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition) · [Native upload integration](architecture-delivery-plan.md#native-upload-integration) |
