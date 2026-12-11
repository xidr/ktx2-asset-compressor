---
title: From a WebP row to a confirmed tile field
created: 2026-12-10
updated: 2026-12-11
status: proposed
tags: [architecture, conversion, upload, file-picker, accessibility]
---

# From a WebP row to a confirmed tile field

**Original planner design against main at `8801ee0`, Foundry 14.371.** The current picker retains UUID names. The [feature record](../../../features/convert-a-webp-from-the-file-picker.md) covers the implemented transfer, acknowledgement handling and localized hints. Compact has a public-release qualification gate. Readable names have a separate storage gate. [Naming decision](../../../decisions/2026-12-10-readable-names-require-exclusive-creation.md) · [Encoder assessment](../../large-map-supercompression.md) · [Parent tile workflow](../03-workflows/convert-one-webp.md)

## Proposed workflow

```text
Ruin Square.webp in the tile's native picker
  renderFilePicker → renderPicker → openConversionDialog(context, services)
    Dialog displays same-folder destination and localized settings hints.
    inspectWebP → worker returns dimensions, route and available encoding choices.
    Convert → freeze destination, preset, mipmaps, field-use and original binding.
      Worker encodes one KTX2 → dialog owns bytes. Close before send → zero uploads.
      Upload adapter sends once → body bytes sent → waiting for Foundry.
        No progress or delayed reply → report uncertainty → continue observing this send.
        Definitive rejection or lost/mismatched reply → report → field untouched.
        Matching success, even late while open → show saved path and KTX2 size in decimal MB once.
          finishInPicker(context, returnedPath, useField)
            Listing → refresh only while original picker still shows original directory.
            Field → checked + same live picker/form/field → native selection/change.
          Dialog reports each outcome independently. GM saves or dismisses the tile.
```

The browser reads the original. Foundry authorizes and writes the KTX2 to User Data. The tile sheet alone persists its reference. The picker may outlive the sheet or move directories. A standalone picker may save and refresh with no field. A closed original tile with another tile open produces a saved file and an unavailable field. A failed refresh does not suppress a valid field selection. [Picker identity and outcomes](conversion-contracts.md#applying-a-confirmed-path-in-the-picker)

| Owner | Existing entry point and proposed responsibility |
|---|---|
| Picker hook and adapter | [main.mjs](../../../../scripts/main.mjs) supplies the upload capability for the actual picker. [file-picker.mjs](../../../../scripts/file-picker.mjs) checks the eligible GM row, captures source, directory, picker and optional live binding. Keep native element/callback and direct-field callers. Only this adapter applies a confirmed path. |
| Dialog | [conversion-dialog.mjs](../../../../scripts/conversion-dialog.mjs) owns preview, settings and hints, cancellation, submission identity, transfer state and result. Keep the approved per-GM/per-world preferences. Show source reading, encoding and uploading as different stages. |
| Worker and strip encoder | [encoder.mjs](../../../../scripts/encoder.mjs) binds inspection and encode to one job/build. [encoder-worker.js](../../../../scripts/encoder-worker.js) rechecks dimensions and permitted option before decode. [encoder-strips.js](../../../../scripts/encoder-strips.js) assembles the single original-resolution texture and supplies measured encoding work. |
| Destination and transport | [native-upload.mjs](../../../../scripts/native-upload.mjs) keeps the UUID destination frozen, preserves filename round-trip guards, chooses one compatible transport and normalizes its evidence. Foundry owns permission, file placement and the acknowledgement. |
| Reply lifetime | The dialog observes one upload until a reply, loss or dismissal. Its two-minute timers report inactivity and delayed confirmation. [wait-for-reply.mjs](../../../../scripts/wait-for-reply.mjs) bounds the independent picker follow-ups to 15 seconds each. |

## Readable names after exclusive creation

This design is conditional. With the current release the preview remains `Ruin Square-<uuid>.ktx2`. To enable readable names, demonstrate a supported, permission-checked create-if-absent operation on the exact local User Data path at the final write. It must leave an occupied destination byte-identical and publish only a complete file. Record the operation and its backend semantics as well as controlled two-GM tests. Ordinary XHR to the current endpoint has the same race as native fetch. [Maintainer decision](../../../decisions/2026-12-10-readable-names-require-exclusive-creation.md)

1. Browse the captured source/directory through the configured picker with no view, search, extension or wildcard filter hiding occupants. Check that the reply identifies that directory. Work from actual basenames including directory entries. Strip only the final WebP extension (case-insensitive), retain case, spaces and internal dots. Compare paths using the backend's name semantics, apply Foundry URL encoding once, and retain the existing multipart filename guard. Fail closed if the listing or name cannot be trusted.
2. Show the full path before Convert. Try the plain basename first, then the least free positive decimal suffix. If the plain name, (1) and (3) exist, preview `Ruin Square (2).ktx2`. Freeze this selection through encoding. A disappearing lower suffix does not invalidate the preview.
3. If the preview is known to have become occupied before dispatch, hold the encoded bytes and show “That name was taken. Save as Ruin Square (2).ktx2?” with the newly browsed path. The GM can confirm that exact path or cancel. Repeat the check when necessary. Only an authoritative occupied rejection **guaranteeing no write** permits the same choice after dispatch. Never change names or send again on the GM’s behalf. Closing releases the retained bytes.
4. With exclusive publication, two GMs may preview the same name. Exactly one create can succeed there. The other GM sees the occupied result and can explicitly choose the newly previewed suffix. Verify with two signed-in sessions, distinct payload hashes, an existing sibling, an old UUID tile and unchanged WebP. Preserve the winner and both prior references. Under 14.371 stock placement, simultaneous successes can overwrite one another. Keep the readable path disabled there.

## Measured upload and confirmation

The reported 208.3 MiB incident is consistent with the dispatch timer expiring during a successful transfer. The presence of a file after a timeout cannot identify which request wrote it. Increasing the total timeout would leave both progress and acknowledgement identity unresolved.

In an isolated Foundry 14.371 endpoint test, the stock picker uploaded 218,454,192 bytes from the real encoder. Measured progress advanced for 155 seconds. The browser displayed “Waiting for Foundry to confirm…” with the original field intact, then applied the acknowledged UUID path once. The stored SHA-256 matched the worker output, the source hash stayed the same, and the directory contained one new sibling. [Slow native transfer test](../../../../tests/native-foundry-upload.test.mjs)


**Stock transport.** The installed `client/applications/apps/file-picker.mjs` delegates to `CONFIG.ux.FilePicker` and uses `this.uploadURL` (the route-prefixed Foundry upload URL). For the verified stock implementation and same-origin local User Data, send one asynchronous XHR POST there under the existing session. Match the native FormData keys `source`, `target` (directory) and `upload` (File with the previewed basename and `image/ktx2`). Let the browser set the multipart boundary. Install upload and response listeners before sending. At dispatch verify the GM and upload capability for the captured source and directory. After navigation, permission must still be verifiable for the original folder. A denied or unverifiable grant sends zero requests. A closed tile affects later field use. Server `FILES_UPLOAD` and storage restrictions remain authoritative. Qualify against the installed endpoint, including a non-root route prefix and a denied role. This is a versioned transport adapter. [Foundry FilePicker API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html) · [Installed server trace](conversion-contracts.md#storage-evidence-and-shipping-condition)

**Custom picker.** Choose the transport before conversion. Detect the configured and captured implementation, including overridden upload, URL or storage behavior. Limit direct XHR to the tested stock contract. A configured replacement owns its upload API. A separate displayed override must explicitly prepare forwarding to the captured configured writer. Recheck both providers after preparation before passing the file to that writer. A provider can also supply an explicitly integrated progress-capable adapter. If it only returns a promise, disclose “Upload progress unavailable for this picker” before submission and show indeterminate transfer until its reply. A custom writer must identify the acknowledged path and authorize the previewed destination under the [receiving picker’s permission contract](../../foundry-integration.md#upload-permission-for-a-custom-filepicker). An unavailable writer disables Convert. A silent or undocumented reply, including a bare `false` after storage, leaves creation unconfirmed. After two minutes without an observable outcome, explain that the picker has not reported back and offer the same dismiss-or-keep-waiting choice. Never bypass an override or switch transports after dispatch.

| Event on this submission | Dialog, timers and side effects |
|---|---|
| Before send | Closing during inspection, encoding, forwarding preparation or an outstanding name recheck cancels the job. Release the encoded bytes even when the provider never settles. Recheck authority and cancellation before invoking the writer in the same turn. Zero upload requests. Double-click, Enter and stale worker messages cannot start a second request. |
| Measurable transfer | Use monotonic `xhr.upload` progress. Display “Uploading KTX2 — 37%” from the floor of loaded/total when length is computable. Counts cover the multipart request body. Report the KTX2’s own byte length separately on success. With unknown total, show sent bytes or indeterminate progress. Encoding has its own label and measured bands, or an indeterminate indicator for single-pass. [XHR upload event semantics](https://xhr.spec.whatwg.org/#the-send()-method) |
| Slow or stalled transfer | Each strictly increasing byte count restarts the 120-second inactivity window regardless of total elapsed time. Duplicate events do not. At inactivity show last measured bytes and “No upload progress for two minutes. Still waiting.” Keep the transport alive. New bytes resume progress. For promise-only upload, silence means progress is unavailable. It cannot establish a stall. |
| Body complete | At measured 100% or `xhr.upload.load`, change to “Waiting for Foundry to confirm…” immediately. Keep the request alive. Start an acknowledgement clock here. After two minutes of silence say “Confirmation delayed. The file may already be saved.” The GM may keep observing or dismiss the unconfirmed result. An inactivity warning also allows dismissal to avoid trapping the GM indefinitely. Explain that dismissing observation cannot undo a dispatched upload. Keep ordinary Close held during active transfer and ordinary confirmation wait. |
| Response | Require a successful HTTP response from the intended endpoint, a JSON object with `status === "success"`, no error, and a returned path matching the frozen canonical path exactly. Use the actual returned path for the report and picker. A definitive Foundry denial or occupied/error response reports rejection with its reason. A disconnect, timeout at an intermediary, empty/malformed or mismatched response, or other unknown disposition reports “Creation unconfirmed — check [previewed path] in the File Picker.” No automatic retry, suffix, second POST or field change. A gateway error without an authoritative Foundry result is also ambiguous. Directory appearance, HTTP 200 alone and transfer completion cannot confirm creation. |
| Stock promise fallback | Foundry returns bare `false` for both a 403 denial and a gateway 504 after placement. Show the frozen UUID for the GM to check, even after navigation. Leave the listing and field untouched. The measured transport retains an authoritative Foundry 403 and reports its reason. |
| Late response or dismissal | A soft timer only changes the message. Keep the original listeners and submission identity while open. A late matching success replaces the warning, reports saved once, then calls the picker once with the captured field-use choice. A late explicit denial updates the open report. Never reinterpret a different request as a late reply. On terminal outcome/dismissal clear timers, detach callbacks and release buffers. A dismissed dialog cannot fill a field or reopen a picker. |

### Running the upload checks

From the checkout root with the browser test dependencies installed and `FOUNDRY_INSTALL` pointing to 14.371, run the ordinary suite and the opt-in slow integration separately.

```sh
export FOUNDRY_INSTALL=/opt/foundry-dev/foundryvtt
node --test tests/native-upload.test.mjs
npm test
KTX2_SLOW_UPLOAD=1 node --test --test-name-pattern='slow native upload' tests/native-foundry-upload.test.mjs
```

The slow check requires Chromium, Python 3 and libwebp (`WEBP_LIBRARY` can specify its path). It generates a 12,800-square WebP and uses the qualification raw UASTC writer in the test worker to reproduce the original 208.3 MiB mipmapped KTX2. A local proxy throttles the multipart body to about 1.3 MiB/s on Foundry’s authenticated, prefixed route. It checks advancing percentages over more than 120 seconds, the confirmation status, one POST, the reported size, the SHA-256 digest on disk and one original field application. It uses isolated temporary User Data and reports the measured duration and digest on success. [Native integration test](../../../../tests/native-foundry-upload.test.mjs)

The browser-independent transport test submits the adapter’s multipart body to the installed Foundry route under both URL configurations. It checks a signed-in GM’s matching acknowledgement and stored bytes, and a restricted assistant’s 403 with an empty destination directory. [Transport tests](../../../../tests/native-upload.test.mjs)

## One-second settings hints

The installed `client/helpers/interaction/tooltip-manager.mjs` listens for pointer entry/exit, normally activates after 500 ms and can switch active targets immediately. Use dialog-local hover/focus timing (1,000 ms) and Foundry’s tooltip presentation and `game.i18n`. Give the control a persistent localized accessible description. For example, use a separate visual anchor for `game.tooltip.activate(anchor, {text})` because native activation and deactivation replace/remove the anchor’s `aria-describedby`. Keep the control’s description intact. Use the control’s owner document for detached windows. Avoid duplicate native automatic tooltips and global delay changes.

| Setting | English hint | Russian hint |
|---|---|---|
| Preset | Smaller file usually produces a smaller KTX2. Higher detail retains more fine detail and usually takes more space. | «Меньший размер» обычно даёт меньший KTX2. «Больше деталей» лучше сохраняет мелкие детали, но обычно занимает больше места. |
| Mipmaps | Adds smaller texture levels for zoomed-out views. They reduce shimmer and increase file size. | Добавляет уменьшенные уровни текстуры. При отдалении изображение меньше мерцает, а файл занимает больше места. |
| Use in current field | On confirmed save, fills the field that opened this picker. Save the tile to keep the change. | После подтверждения записи подставляет путь в поле, из которого открыли окно выбора файла. Сохраните тайл, чтобы применить изменение. |
| ETC1S unavailable | This map exceeds the Smaller file (ETC1S) limit. Higher detail keeps the original resolution. | Карта превышает предел режима «Меньший размер (ETC1S)». Режим «Больше деталей» сохранит исходное разрешение. |

Use the worker’s actual availability reason before submission. Keep it visible beside the select, link it to the select’s accessible description, and expose its hint on a focusable control even when the option/select is disabled. Outside the entire range, give the dimensions and supported limits using the existing translated size message. In a standalone picker the disabled field choice explains the missing field. If the compact profile qualifies, describe its different trade-off using the [compact preset copy](../../large-map-supercompression.md#recommendation).

Start one timer per active target on pointer entry or focus. Cancel on loss of both hover and focus, change of target, Escape, rerender or close. Display the hint as a floating overlay even in a short or scrolled window. Keep the form and controls stationary while the hint opens, stays visible or closes. Keep the hint visible while its target or hint is hovered or the control has focus. Escape dismisses it without changing settings or moving focus. A hint must not consume the first click or require focus on a disabled option. Route local Escape before dialog dismissal when a hint is active.

## Planner acceptance checks

| Batch | Entry point and evidence required |
|---|---|
| 1 · Measured upload with current UUID naming | From a tile row, throttle a native authenticated upload of about 208.3 MiB so bytes advance over more than two minutes. Observe distinct encoding and upload labels, monotone measured percentages, 100% waiting, matching returned path, correct size/hash on disk and exactly one POST. Check root and prefixed routes, ordinary GM, denied upload and player visibility. Simulate unknown totals, duplicate counts, a stalled transfer and resumed progress. Exercise a custom upload override, indeterminate disclosure, explicit progress adapter and unsupported picker. |
| 1 · Reply and field lifetime | Delay the matching reply beyond the warning, then resolve while open. Expect one saved report and at most one original field change. Repeat with explicit rejection, transport loss after successful placement, mismatch, malformed response, late after dismissal, stale and duplicate events. For ambiguity count **one dispatch, zero retries, zero numbered siblings and zero field writes**. Close before dispatch for zero uploads. Repeat with field use off, standalone, replaced form, another tile and failed listing refresh. Test normal tile save, dismiss and reload. |
| 2 · Hints (independent of batch 1) | In EN and RU test each setting by pointer and Tab/Shift+Tab. Check no hint after a short pass (500 ms), one visible around one second, no duplicate on combined focus/hover, cancellation on early departure and Escape, correct accessible name/description before and after dismissal, and no preference writes. Check disabled ETC1S, all presets unavailable, standalone picker and detached window. Verify locale key parity and a screen-reader description for the unavailable choice. |
| 3 · Encoder experiment, then conditional integration | Use the [paired full-size qualification and release gates](../../large-map-supercompression.md#qualification-and-release). Preserve both single-pass choices at the cutoff and raw UASTC strips above it. The local strip route offers Compact per conversion. Public release requires the paired checks and a capable-device GM and player pilot. |
| Deferred · Readable naming | Check plain name, first hole, occupied during encoding, occupied at final publication, simultaneous GMs with distinct bytes, encoded/non-ASCII filenames, browse failure and explicit re-preview/cancel. Until storage qualifies, assert one UUID preview per conversion and verify legacy tiles, older outputs, existing plain sibling and source WebP remain intact. |
