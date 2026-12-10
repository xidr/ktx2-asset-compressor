---
title: "Foundry integration"
created: 2026-12-07
updated: 2026-12-11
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

## Upload permission for a custom FilePicker

In Foundry 14.371, `client/applications/apps/file-picker.mjs` defines `FilePicker.upload`. When called on the configured class, it posts to that class’s `uploadURL`. On another class it delegates to `FilePicker.implementation.upload` with the configured class as receiver. This also happens when a displayed subclass overrides `upload(...args)` and calls `super.upload(...args)`. The adapter captures the displayed and configured classes and their static upload methods, including inherited methods used by `super`. It rechecks their identities after permission lookup, immediately before dispatch. [Upload adapter](../../scripts/native-upload.mjs)

The installed `canUpload` getter reads the instance’s current source and folder. It supplies permission for that picker while it shows the previewed destination. For the stock receiver the adapter can also evaluate the verified 14.371 getters against the captured destination, including package and root restrictions. A custom receiver needs its own destination-specific decision when another picker is displayed or the user has navigated.

If the displayed and configured classes differ, the verified stock entry delegates directly to the configured class. A custom entry might write directly or forward to the configured class. The adapter requires permission for the frozen folder from both possible writers, then calls the displayed override once with its original receiver. After navigation both classes need evidence for the original destination. A provider with an independent writer can install its class as the configured FilePicker so that the displayed and receiving class coincide. The integration covers providers that preserve the checked source and directory and dispatch through those classes. A provider that chooses another writer or redirects the destination internally must enforce its own routing permissions. The storage service enforces the final write.

A provider that already knows its folder permissions can expose that same lookup as a static `ktx2CanUploadTo(source, directory)` method on its receiving class. The compressor calls it synchronously with the receiver as `this` and the exact previewed arguments (`"data"` and a directory string, including `""` for User Data root). When provided, only literal `true` authorizes the destination. A denial, exception or unavailable decision stops the conversion before upload. The current GM, Foundry’s `FILES_UPLOAD` permission, the picker’s upload option and an in-place picker denial still apply. The adapter leaves the displayed folder alone.

For example, a provider allowing conversions only in the User Data folder `maps` can install this picker at initialization. It uses its folder rule for both the native UI and conversion, and inherits Foundry’s upload method.

```js
Hooks.once("init", () => {
  class MapsPicker extends foundry.applications.apps.FilePicker {
    static ktx2CanUploadTo(source, directory) {
      return source === "data" && directory === "maps";
    }

    get canUpload() {
      return super.canUpload && this.constructor.ktx2CanUploadTo(this.activeSource, this.target);
    }
  }
  CONFIG.ux.FilePicker = MapsPicker;
});
```

The adapter tests exercise this example with the installed FilePicker and a synthetic POST. Writer spies cover an inherited entry and an override forwarding to `super.upload`, including method replacement during permission lookup. The row/dialog cases pause encoding, change the configured provider’s in-memory permission or writer, then check upload calls, the original field and the displayed folder. [Adapter checks](../../tests/native-upload.test.mjs) · [Row and dialog checks](../../tests/conversion-job.test.mjs)
