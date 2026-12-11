---
title: "Foundry integration"
created: 2026-12-07
updated: 2026-12-11
status: active
tags: [architecture, foundry, file-picker]
---

# Foundry integration

On Foundry 14.371, the GM can convert the current Tile Appearance texture or a WebP row in the native File Picker. Both entries were exercised on candidate `7d23d99`. [Live Tile and row results](../features/convert-a-webp-from-the-file-picker.md#tile-appearance-verification-on-2026-12-11)

| Boundary | Caller and owner |
|---|---|
| Tile form opens its native picker | The `texture.src` file input in `templates/scene/tile/appearance.hbs` opens a picker. The element retains the picker instance and supplies the selection callback that assigns the returned path to that element’s value. [Native source trace](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) |
| Native picker renders file rows | The adapter handles `renderFilePicker` and binds one action per eligible GM WebP row. Dynamic Token Mask at `8bbcc17` is the installed precedent for taking the clicked row’s path and preserving native selection and dragging. [Component ownership and installed precedent](component-boundaries.md) |
| Tile Appearance renders the texture field | The Tile adapter handles `renderTileConfig` and binds one action beside the editable texture field. It removes the binding on `closeTileConfig`. [Tile adapter](../../scripts/tile-appearance.mjs) |
| Dialog returns a confirmed path to the origin | The Tile adapter uses the native field setter. The picker adapter uses native selection and independently refreshes the relevant listing. Both guard the original field binding and value. [Field lifetime](#tile-appearance-action) |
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

## Tile Appearance action

In Foundry 14.371, TileConfig’s Appearance part renders a form-associated `<file-picker>` named `texture.src`. Its native Browse button opens `FilePicker.implementation` using the current field value, type and upload option. The element’s public `value` setter emits input and change and refreshes the control. PlaceableConfig handles preview and TileConfig’s normal **Save** persists the reference. [Native tile trace](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) · [Decision](../decisions/2026-12-11-tile-appearance-conversion.md)

| Entry | Source and origin captured at activation | After matching confirmation |
|---|---|---|
| File Picker row | The `renderFilePicker` action rechecks GM eligibility, writable data source, original directory and exact row. It captures the clicked row’s path and the original picker/form/field binding when available. The edit guard records the field’s value at click, even when it differs from the row path. | Use guarded native selection on the original element/callback or `fromButton` binding. Independently refresh the relevant listing. A standalone picker refreshes the listing only. |
| Tile Appearance | The `renderTileConfig` action binds beside `[data-tab="appearance"] file-picker[name="texture.src"]` in the sheet’s form. It captures the sheet, Tile document, form, element, window document and current field value, including any unsaved edit. | Apply the returned path once through that element’s native `value` setter. The setter supplies the form events and preview. |

The Tile adapter adds one localized **Convert to KTX2** button for a ready GM on an editable native sheet. Native Enter and Space activate it. Input, change and rerender update eligibility using local checks. While preflight is pending, the adapter ignores duplicate activations and discards stale replies after an edit, replacement, closure or superseding request. Denied or failed preflight reports a localized reason before any source read, encode or upload.

The directory browse wait expires after 15 seconds. The adapter reports the timeout in the GM’s language, releases the observer and restores the eligible button for manual retry. A late reply cannot open a dialog or affect a newer attempt. A dialog construction or render failure reports **Could not open the KTX2 conversion dialog.** in the GM’s language while that activation still owns a live, unchanged origin. Failure callbacks from superseded, edited or closed origins are ignored. The GM can activate the button again. [Tile action](../../scripts/tile-appearance.mjs) · [Source preflight](../../scripts/tile-source.mjs)

**Proving writable local User Data.** The direct adapter performs the following read-only check before opening the dialog.

1. Require the current GM’s browse and upload permissions, an editable origin and a field allowing uploads. Accept a concrete Foundry-relative path with a final case-insensitive WebP extension. Exclude external or absolute URLs, protocol-relative and S3 paths, public/core assets, patterns, query/fragment, malformed escaping and ambiguous path segments. Compare encoded paths by segments, decoding valid escapes once, preserving case, and rejecting decoded separators, dot segments or empty interior segments. Preserve the literal field value independently for the edit guard. The worker still validates that the source is a static WebP.
2. Construct an **unrendered instance of the configured FilePicker implementation**, using the same current path, type and `allowUpload` as the native field. Keep it private to the storage adapter. Leave `field.picker` and any open picker alone. Require `activeSource === "data"` and the inferred target to match the field’s parent. Use the configured class’s static `browse("data", directory, {wildcard: false})` and require that exact returned directory and exactly one matching member of `files`. Use that listed client path, its decoded basename and the verified directory as the source. Never fall back to root or search by basename. The native instance `browse` may retry root and change the last browsed directory. Static browse avoids those side effects. Keep URL routing consistent with the normal picker on prefixed Foundry installations. [FilePicker API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html)
3. Use the upload adapter’s authorization for the exact `data` directory. The configured picker and verified stock getters must both allow uploads there. Stock rules reject the User Data root and the `worlds`, `systems` and `modules` package roots. World folders must belong to the current world. System folders must belong to the current system and have `flags.canUpload`. Module folders also require `flags.canUpload` on that module. A custom configured picker must use the verified stock static browse and grant literal `true` from `ktx2CanUploadTo("data", directory)`. The adapter rechecks the captured GM, writer and exact destination after browse and again at upload dispatch. Foundry enforces the final write. The row action keeps its displayed-picker authorization path and reads static browse only when refreshing its listing. [Upload adapter](../../scripts/native-upload.mjs) · [Custom FilePicker contract](#upload-permission-for-a-custom-filepicker)

Both adapters supply the source path, basename, source and directory, launch window, field availability, writer and origin-bound completion. The dialog owns inspection, preferences, encoding, cancellation, UUID preview, upload and confirmation. The dialog can finish a valid sibling upload after its origin closes. [Dialog](../../scripts/conversion-dialog.mjs) · [Picker bindings](../../scripts/file-picker.mjs)

At activation the shared field guard observes value-changing input and change events, including native picker selection. An edit away and back invalidates the request. Before application the guard also compares the literal value, catching a silent assignment that leaves a different value. It checks the original GM and binding, the connected editable field and form, and the live window in the same turn as the one allowed mutation. The Tile action also checks the sheet, document and named element. The row checks the original picker binding and callback or direct-field claim. The first applied change protects the field from a later receipt for the old value. Observers are released on dismissal, failure or completion, including a failed picker writer setup. [Field guard](../../scripts/field-guard.mjs)

After a matching acknowledgement the dialog reports the saved path and actual payload size in localized decimal MB. With **Use it in the current field** checked, it also reports a changed or unavailable origin when field use is skipped. A missing or mismatched acknowledgement triggers zero retries and zero field updates. A late matching acknowledgement can apply only while the dialog is observing and the same field checks pass. The GM must use **Save** to persist the Tile reference. Dismissing the tile discards the pending reference edit.

### Planner acceptance checks

| Exercise | Required result |
|---|---|
| Tile UI and live source | Native Appearance tab of two tile sheets, repeated/partial renders and detached window. Exactly one localized, keyboard-operable action beside the intended field for an eligible GM. No player action. Type or browse a new unsaved WebP, then click. Preview and read that exact listed file. No form submit or picker window opens. Editing during delayed browse or closing the sheet opens no stale dialog. |
| Storage proof | Exercise a writable map with spaces, percent escapes and mixed-case extension at root and prefixed server routes. Include a same-basename file in another folder, missing file, failed/wrong-directory browse, read-only package, stock Data root, public/S3/remote/ambiguous path, disabled uploads, denied role and unsupported custom picker. A verified supported provider succeeds once. Every unverifiable case starts zero source reads and zero uploads. Revoke destination permission or replace the writer during encoding/preparation and expect zero final dispatches. Native browse history and open pickers stay intact. |
| Preflight and launch recovery | Hold the listing past 15 seconds, retry and release the old reply. Only the retry can open a dialog. Fail construction and render for the active Tile origin in both locales, then retry. Superseded, edited and closed origins stay quiet. A throwing static browse getter on a displayed picker still permits row conversion. |
| Applying the result | Field use on, matching receipt, unchanged binding gives one assignment and native preview. Off gives zero assignments. Edit while encoding or waiting for the reply, edit away and back, replace the field during rerender, close tile A while B remains open, reopen A, and resolve two dialogs out of order. Report the saved path/size and preserve every newer edit. No write to B or the reopened form. Test cancel, rejection, ambiguous reply, late matching reply while open and after dismissal. |
| Existing row regression | Convert a row whose WebP differs from the original field value. It still applies when the binding and original value match. Exercise native callback, direct-field caller and standalone picker. A changed field can skip selection while the relevant listing refreshes. A failed or irrelevant listing cannot suppress an eligible field update. A navigated picker retains the captured writable destination. |
| Foundry 14.371 trial | Use disposable tiles and isolated GM/player sessions on the identified installed revision. From each entry confirm one UUID sibling, unchanged source and one field preview. Before Save the stored document path is unchanged. Dismiss and reload to see the old texture; repeat, Save and reload to see the KTX2 as both GM and player. Record success and stale-field outcomes separately. |

[Recorded test and live results](../features/convert-a-webp-from-the-file-picker.md#tile-appearance-verification-on-2026-12-11)
