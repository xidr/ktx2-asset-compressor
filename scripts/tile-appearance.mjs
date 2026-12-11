import {openConversionDialog} from "./conversion-dialog.mjs";
import {editableField, guardField} from "./field-guard.mjs";
import {resolveTileSource, tileWebP} from "./tile-source.mjs";

const selector = '[data-tab="appearance"] file-picker[name="texture.src"]';
const action = "ktx2-tile-action";
const origins = new WeakMap();

export function closeTileAction(sheet) {
  origins.get(sheet)?.dispose();
  origins.delete(sheet);
}

export function renderTileAction(sheet) {
  const form = sheet.form;
  const field = form?.querySelector(selector);
  const tile = sheet.document;
  const editable = () => game.ready && game.user?.isGM && sheet.rendered && sheet.isEditable
    && sheet.document === tile && sheet.form === form && form?.querySelector(selector) === field
    && editableField(field, form);
  const previous = origins.get(sheet);
  if (previous && previous.field === field && previous.form === form && previous.tile === tile && editable()) {
    if (previous.button.previousElementSibling !== field) field.after(previous.button);
    for (const clone of form.querySelectorAll(`button.${action}`)) {
      if (clone !== previous.button) clone.remove();
    }
    previous.refresh();
    return;
  }
  closeTileAction(sheet);
  for (const clone of form?.querySelectorAll(`button.${action}`) ?? []) clone.remove();
  if (!editable()) return;

  const button = field.ownerDocument.createElement("button");
  button.type = "button";
  button.className = action;
  button.textContent = game.i18n.localize("ktx2-asset-compressor.picker.convert");
  field.after(button);
  const listeners = new AbortController();
  let pending;
  function refresh() {
    if (pending && field.value !== pending.value) {
      pending.controller.abort();
      pending = undefined;
    }
    button.disabled = Boolean(pending && !pending.opening) || !editable() || field.noupload || !tileWebP(field.value);
  }
  async function activate() {
    if ((pending && !pending.opening) || !editable() || field.noupload || !tileWebP(field.value)) return refresh();
    const document = field.ownerDocument;
    const guard = guardField(field, form, () => editable() && origins.get(sheet) === origin
      && field.ownerDocument === document);
    const request = pending = {controller: new AbortController(), value: field.value, opening: false};
    refresh();
    let handedOff = false;
    try {
      const result = await resolveTileSource(request.value, field.type, !field.noupload, request.controller.signal);
      if (request !== pending || guard.status() !== "available") return;
      if (result.error || field.noupload || !result.createSibling.canWrite(result.source, result.directory)) {
        ui.notifications.error(game.i18n.localize("ktx2-asset-compressor.tile." + (result.error || "writeUnavailable")));
        return;
      }
      const {createSibling, ...source} = result;
      request.opening = true;
      refresh();
      await openConversionDialog({
        ...source, document, hasField: true, dispose: guard.dispose,
        async finish(path, useField, report) {
          if (!useField) return;
          try {
            report("field", await guard.apply(() => { field.value = path; }));
          } catch (error) {
            report("field", {status: "failed", reason: error?.message || String(error)});
          }
        }
      }, {createSibling});
      handedOff = true;
    } catch {
      if (request === pending && guard.status() === "available") {
        const reason = request.opening ? "dialogOpenFailed" : "writeUnavailable";
        ui.notifications.error(game.i18n.localize("ktx2-asset-compressor.tile." + reason));
      }
    } finally {
      if (!handedOff) guard.dispose();
      if (pending === request) {
        pending = undefined;
        refresh();
      }
    }
  }
  for (const event of ["input", "change"]) field.addEventListener(event, refresh, {signal: listeners.signal});
  button.addEventListener("click", activate, {signal: listeners.signal});
  const origin = {field, form, tile, button, refresh, dispose() {
    listeners.abort();
    pending?.controller.abort();
    pending = undefined;
    button.remove();
  }};
  origins.set(sheet, origin);
  refresh();
}
