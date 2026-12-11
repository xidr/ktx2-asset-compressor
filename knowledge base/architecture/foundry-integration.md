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

In Foundry 14.371, `client/applications/apps/file-picker.mjs` defines `FilePicker.upload`. When called on the configured class, it starts a POST to that class’s `uploadURL`. On another class it resolves `FilePicker.implementation.upload` at the time of the call. A displayed override can wait before calling `super.upload`. During the wait the configured class, its method or permission for the original folder can change. [Upload adapter](../../scripts/native-upload.mjs)

The row action captures the displayed and configured classes, their upload methods and the static prototype chains when it opens the dialog. With a single provider, the adapter calls that provider’s own upload method. With a verified stock forwarding entry it calls the captured configured writer directly. With a custom entry on a separate displayed class, Convert requires the forwarding extension described below.

**Destination permission.** A provider can expose its folder rule as a static `ktx2CanUploadTo(source, directory)` method. The adapter calls it synchronously with the provider class as `this` and the previewed destination (`"data"` and a directory string, including `""` for User Data root). A supplied method must return literal `true`. The current GM, `FILES_UPLOAD`, the picker’s upload option and an in-place picker denial also apply. The live `canUpload` getter supplies evidence for the displayed picker while it shows the original destination. For a stock receiver the adapter can project the verified 14.371 getters onto that destination, including package and root restrictions. A separate custom receiver, or a custom picker authorizing a folder after navigation, must provide its own destination-specific decision.

**Deferred forwarding.** A displayed provider can opt in by setting an own function-valued property `ktx2PrepareForwardV1` on its exact static `upload` function before the row opens. This designates the captured configured receiver’s `upload` as the terminal writer for conversion. The provider supplies all its pre-write behavior through this function. The adapter calls it once with the displayed class as `this` and only the two destination strings. The adapter holds the encoded bytes while the dialog displays “Preparing upload.” Ordinary Close cancels this wait, releases the bytes and leaves the field untouched even if the provider stays pending. A later provider reply has no effect. The function can wait and must resolve or return literal `true` to proceed. A refusal or exception rejects the upload. A missing integration disables Convert.

After preparation the adapter rechecks the GM and both providers’ grants for the original source and directory, checks the captured methods, preparation function and configured receiver again, then passes the file to the captured receiver in the same JavaScript turn. The dialog holds Close from entry into the receiver’s upload method, including a Close requested by the receiver itself. The two-minute inactivity window starts with that transfer. A change of writer or method, withdrawal of permission or dismissal during preparation prevents dispatch. A matching receipt can fill the original live field once. The receiver owns the storage operation. If it queues another handoff internally, it must bind the writer and destination and enforce its own authorization at that later write. An independent provider can install its class as the configured picker and use its ordinary upload implementation.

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

A displayed picker that already waits for a provider decision before forwarding can share that preparation with the conversion adapter. Here `folderAccess` is the displaying provider’s permission service. The configured receiver supplies its own destination permission independently.

```js
class ForwardingPicker extends foundry.applications.apps.FilePicker {
  static ktx2CanUploadTo(source, directory) {
    return folderAccess.allows(source, directory);
  }

  static async prepare(source, directory) {
    await folderAccess.refresh();
    return this.ktx2CanUploadTo(source, directory);
  }

  static async upload(source, directory, ...args) {
    if (!await this.prepare(source, directory)) return false;
    return super.upload(source, directory, ...args);
  }
}
ForwardingPicker.upload.ktx2PrepareForwardV1 = ForwardingPicker.prepare;
```

The adapter tests load the installed FilePicker and pause a forwarding override at its provider decision. They exercise revocation, method and receiver replacement, and an authorized upload to the original root after navigation. The row/dialog cases exercise footer Close, frame Close and Escape, check collection of the encoded buffer with a pending provider, and verify one field selection after a confirmed handoff. The stock cases pause encoding and change the module’s `flags.canUpload` in place and after navigation to a writable User Data folder. [Adapter checks](../../tests/native-upload.test.mjs) · [Row and dialog checks](../../tests/conversion-job.test.mjs)
