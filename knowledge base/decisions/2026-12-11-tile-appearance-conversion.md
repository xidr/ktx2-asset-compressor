---
title: Convert the current Tile Appearance texture
date: 2026-12-11
status: accepted
tags: [architecture, tile, conversion, file-picker, permissions]
---

# Convert the current Tile Appearance texture

## Context

The maintainer requested a GM action next to the native Tile Appearance texture field on Foundry 14.371. At `0076a51` the only runtime entry is a File Picker row. A row identifies the browsed storage and directory. A form field contains editable text that can refer to an unsaved selection, another storage provider, or a missing file. The existing dialog also obtains its window and its completion callback from a rendered picker. [Installed module entry](../../scripts/main.mjs) · [Native tile trace](../architecture/diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point)

## Decision

Add one keyboard-accessible **Convert to KTX2** button beside the editable native `texture.src` on Tile Appearance. On activation use its current form value. Verify exact source membership through the configured FilePicker in local User Data and verify upload permission for that directory before opening the existing dialog. Reuse the upload adapter’s authorization again at dispatch. The existing row action keeps taking the clicked row as its source. Both use the same dialog, encoder, UUID destination and writer.

The originating adapter owns optional field application. Capture the original binding and its current value on activation. Apply a matching confirmed path once only if field use was requested and that binding is still live, editable and unmodified. On a stale field report the saved path and actual size and explain why field use was skipped. The direct Tile action assigns the captured native element’s value. The row action uses its existing picker selection route and independently refreshes its relevant listing. The normal parent form Save persists the tile. [Contracts and acceptance checks](../architecture/foundry-integration.md#tile-appearance-action)

## Alternatives

Opening a visible picker and invoking its row would require the GM to select a source already present in the form. Guessing writable storage from a URL or a successful image fetch would admit paths the GM cannot upload beside. Calling a document update on completion would commit an edit the GM can still dismiss.

## Consequences

The direct route adds one read-only directory check per activation. A provider whose source identity or destination permission cannot be established leaves the direct action unavailable. The GM can still use the ordinary picker under its own eligibility rules. An edit or closed sheet after the dialog opens may prevent field application while permitting a valid sibling upload. Neither workflow rewrites existing references. [Field lifetime](2026-12-09-conversion-field-lifetime.md) · [Upload authorization](../architecture/foundry-integration.md#upload-permission-for-a-custom-filepicker)
