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

## Tile Appearance action

**Design for implementation from `0076a51`.** In the installed 14.371 client, ApplicationV2 dispatches the render hook for the sheet class. TileConfig’s Appearance part renders the named form-associated `<file-picker>`. Its native Browse button constructs `FilePicker.implementation` with the field’s current value, type and upload option. Selecting a file assigns the custom element’s public `value`, whose setter emits bubbling input and change and refreshes the control. PlaceableConfig handles preview. TileConfig’s normal submit handles persistence. These are source observations. The new shortcut still needs its own live trial. [TileConfig API](https://foundryvtt.com/api/v14/classes/foundry.applications.sheets.TileConfig.html) · [Existing tile workflow and pilot](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) · [Decision](../decisions/2026-12-11-tile-appearance-conversion.md)

| Entry | Source and origin captured at activation | After matching confirmation |
|---|---|---|
| File Picker row | Existing `renderFilePicker` action rechecks role, writable data source, original directory and exact row. Capture the clicked row's path/name and the live original picker/form/field binding, if any. Record the **field's value at click**, which can differ from the row path. | Through `finishInPicker`, guarded native selection for the original element/callback or `fromButton` binding. Independently refresh only the original relevant listing. Standalone pickers have listing-only completion. |
| Tile Appearance | On `renderTileConfig`, scope to this sheet's form and `[data-tab="appearance"] file-picker[name="texture.src"]`. Attach a sibling button outside the custom element, using its owner document. Capture the sheet, Tile document object, form, field, raw current value and edit revision. Read the field even when the stored tile path differs. | Guarded assignment of the returned path to that exact element’s `value` once. The native setter supplies the form events and preview. No listing work, synthetic change, picker callback, document update or submit. |

**Presentation.** Show the control only to a ready GM on an editable native tile sheet. Use an ordinary localized `type="button"` with native Enter/Space activation (EN “Convert to KTX2”, RU «Преобразовать в KTX2»). Keep native Browse, editing and Tile Save accessible. Disable or omit the action for an empty or ineligible field. Update it on native input/change and partial rerender. Bind once per live field and dispose old listeners. Rendering and typing do only cheap local checks. A click starts one preflight, with duplicate clicks ignored while it is pending. Recheck current user, sheet and field on activation and again after the asynchronous check. Discard stale replies on edit, replacement, close or superseding activation. A denied or failed check gives the GM a localized reason and starts zero source reads, encodes or uploads.

**Proving writable local User Data.** The direct adapter performs the following read-only check before opening the dialog.

1. Require the current GM’s browse and upload permissions, an editable origin and a field allowing uploads. Accept a concrete Foundry-relative path with a final case-insensitive WebP extension. Exclude external or absolute URLs, protocol-relative and S3 paths, public/core assets, patterns, query/fragment, malformed escaping and ambiguous path segments. Compare encoded paths by segments, decoding valid escapes once, preserving case, and rejecting decoded separators, dot segments or empty interior segments. Preserve the literal field value independently for the edit guard. The worker still validates that the source is a static WebP.
2. Construct an **unrendered instance of the configured FilePicker implementation**, using the same current path, type and `allowUpload` as the native field. Keep it private to the storage adapter. Leave `field.picker` and any open picker alone. Require `activeSource === "data"` and the inferred target to match the field’s parent. Use the configured class’s static `browse("data", directory, {wildcard: false})` and require that exact returned directory and exactly one matching member of `files`. Use that listed client path, its decoded basename and the verified directory as the source. Never fall back to root or search by basename. The native instance `browse` may retry root and change the last browsed directory. Static browse avoids those side effects. Keep URL routing consistent with the normal picker on prefixed Foundry installations. [FilePicker API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html)
3. Membership proves the file is in that listing. For permission, require `canUpload === true` on the exact destination and a supported writer. Expose a side-effect-free permission check from the same owner as `nativeUploader` and use its captured provider, GM, options and folder rules. Preserve the stock root, world, system and package restrictions. A custom provider must establish both local User Data membership and a positive destination grant under its supported adapter contract. Unknown storage semantics, ambiguous results, unavailable writer or permission exceptions fail closed. No upload probe. Capture the provider identity across browse and preparation. Recheck the same GM, writer and destination at actual handoff after encoding or any async provider preparation. Foundry remains the final authority and may reject the write. [Upload adapter](../../scripts/native-upload.mjs) · [Custom FilePicker contract](#upload-permission-for-a-custom-filepicker)

**Dialog boundary.** Replace the dialog’s assumptions about `context.picker.element.ownerDocument`, `context.binding` and unconditional `finishInPicker` with explicit origin services. Both entry adapters supply a verified `{path, name, source, directory}`, the launch document/window, field availability, the existing writer, and a completion operation bound to the origin. The dialog owns preferences, inspection, encoding, cancellation, upload, the exact receipt check and the saved path/size report. The picker adapter supplies its present field and listing operations. The Tile adapter has only the field operation, with no “listing unavailable” warning. Keep the dialog independent of the sheet lifecycle once open. [Dialog](../../scripts/conversion-dialog.mjs) · [Picker bindings](../../scripts/file-picker.mjs)

**Field lifetime.** At click, start an edit guard for the bound element. Observe value-changing input/change events on that element, including native picker selection, so an edit away and back invalidates the old request. Compare the literal current value again just before applying to catch silent assignments. Compare to the original **field value** even for a row selected elsewhere. Consume the apply operation once. In the same synchronous turn, verify the acting GM is still the original user and the exact field and form still belong together, are connected in a live window and editable, and that this job still holds the original binding. For the Tile action additionally require the original open sheet, document, form and named control still match. For the row action retain native element-to-picker identity or the current direct-field claim. Never resolve a replacement by name, tile ID or focus. Guard the native mutation at invocation. Two dialogs targeting one field cannot let the later receipt undo the first applied change. Dispose observers on dismissal, failed preflight, failure or completion.

If “Use in current field” is off, skip field work. If the bound value changed, append “The original field changed and was left as edited.” / «Исходное поле изменилось. В нём сохранено ваше значение». For a closed or replaced field, reuse the localized unavailable message. A successful upload keeps its path and size in all cases. Pre-dispatch cancellation sends zero uploads. Missing, mismatched or lost acknowledgement yields zero retries and zero field updates. A late matching acknowledgement while the dialog is still observing can apply only after the same field checks. Tile Save writes the current form data. Dismissing the tile discards its pending reference edit.

### Planner acceptance checks

| Exercise | Required result |
|---|---|
| Tile UI and live source | Native Appearance tab of two tile sheets, repeated/partial renders and detached window. Exactly one localized, keyboard-operable action beside the intended field for an eligible GM. No player action. Type or browse a new unsaved WebP, then click. Preview and read that exact listed file. No form submit or picker window opens. Editing during delayed browse or closing the sheet opens no stale dialog. |
| Storage proof | Exercise a writable map with spaces, percent escapes and mixed-case extension at root and prefixed server routes. Include a same-basename file in another folder, missing file, failed/wrong-directory browse, read-only package, stock Data root, public/S3/remote/ambiguous path, disabled uploads, denied role and unsupported custom picker. A verified supported provider succeeds once. Every unverifiable case starts zero source reads and zero uploads. Revoke destination permission or replace the writer during encoding/preparation and expect zero final dispatches. Native browse history and open pickers stay intact. |
| Applying the result | Field use on, matching receipt, unchanged binding gives one assignment and native preview. Off gives zero assignments. Edit while encoding or waiting for the reply, edit away and back, replace the field during rerender, close tile A while B remains open, reopen A, and resolve two dialogs out of order. Report the saved path/size and preserve every newer edit. No write to B or the reopened form. Test cancel, rejection, ambiguous reply, late matching reply while open and after dismissal. |
| Existing row regression | Convert a row whose WebP differs from the original field value. It still applies when the binding and original value match. Exercise native callback, direct-field caller and standalone picker. A changed field can skip selection while the relevant listing refreshes. A failed or irrelevant listing cannot suppress an eligible field update. A navigated picker retains the captured writable destination. |
| Foundry 14.371 trial | Use disposable tiles and isolated GM/player sessions on the identified installed revision. From each entry confirm one UUID sibling, unchanged source and one field preview. Before Save the stored document path is unchanged. Dismiss and reload to see the old texture; repeat, Save and reload to see the KTX2 as both GM and player. Record success and stale-field outcomes separately. |
