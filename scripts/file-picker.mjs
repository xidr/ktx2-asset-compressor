import {editableField, guardField} from "./field-guard.mjs";
import {PICKER_REPLY_MS, waitForReply} from "./wait-for-reply.mjs";

const FILE_ROW = 'section[data-files] .files-list > li[data-file][data-action="pickFile"][data-path][data-name]';
const ACTION = "ktx2-picker-action";
const originalBindings = new WeakMap();
const currentDirectBindings = new WeakMap();
const latestListingRefresh = new WeakMap();

function canConvert(picker) {
  return game.ready && game.user?.isGM === true && picker.activeSource === "data" && picker.canUpload;
}

function captureBinding(picker, document) {
  // Native <file-picker> retains its picker. FilePicker.fromButton supplies the field directly.
  const direct = Boolean(picker.field);
  const field = picker.field ?? Array.from(document.querySelectorAll("file-picker"))
    .find(element => element.picker === picker);
  const form = field?.form;
  const binding = field?.isConnected && form?.isConnected ? {field, form, direct} : null;
  // fromButton creates a picker per invocation. Only its first render claims the field.
  if (direct) currentDirectBindings.set(field, binding);
  return binding;
}

function liveBinding(picker) {
  const binding = originalBindings.get(picker);
  if (!binding) return null;
  const {field, form, direct} = binding;
  if (!editableField(field, form)) return null;

  const samePicker = direct
    ? picker.field === field && currentDirectBindings.get(field) === binding
    : !picker.field && field.picker === picker;
  return samePicker ? binding : null;
}

export function renderPicker(picker, element, openDialog) {
  // A tile sheet can move to another window while its picker stays in this one.
  if (!originalBindings.has(picker)) originalBindings.set(picker, captureBinding(picker, element.ownerDocument));
  for (const previous of element.querySelectorAll(`button.${ACTION}`)) previous.remove();
  if (!canConvert(picker)) return;

  const source = picker.activeSource;
  const directory = picker.target;
  const document = element.ownerDocument;
  for (const row of element.querySelectorAll(FILE_ROW)) {
    const {path, name} = row.dataset;
    if (!/\.webp$/i.test(name)) continue;

    const button = document.createElement("button");
    button.type = "button";
    button.className = `${ACTION} icon fa-solid fa-file-export`;
    button.title = game.i18n.format("ktx2-asset-compressor.picker.convertFile", {name});
    button.setAttribute("aria-label", button.title);
    button.draggable = true;
    button.addEventListener("dragstart", event => {
      event.preventDefault();
      event.stopPropagation();
    });
    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      if (!canConvert(picker) || picker.target !== directory || !button.isConnected
        || !element.contains(row) || row.dataset.path !== path || row.dataset.name !== name) return;

      button.focus({preventScroll: true});
      const binding = liveBinding(picker);
      const callback = picker.callback;
      const guard = binding && guardField(binding.field, binding.form, () => liveBinding(picker) === binding
        && picker.callback === callback && (binding.direct || typeof callback === "function"));
      try {
        await openDialog({
          path, name, source, directory, document, hasField: Boolean(binding), dispose: () => guard?.dispose(),
          finish: (path, useField, report) => finishInPicker({picker, source, directory}, useField, report,
            () => guard ? guard.apply(() => selectFile(picker, path, callback)) : {status: "unavailable"})
        });
      } catch (error) {
        guard?.dispose();
        throw error;
      }
    });
    row.prepend(button);
  }
}

async function refreshListing({picker, source, directory}, isPending) {
  const relevant = () => {
    const open = picker.rendered || (picker.element?.isConnected
      && picker.state === foundry.applications.api.ApplicationV2.RENDER_STATES.RENDERING);
    return open && picker.activeSource === source && picker.target === directory;
  };
  if (!relevant()) return {status: "unavailable"};
  const refresh = Symbol();
  latestListingRefresh.set(picker, refresh);
  const current = () => isPending() && latestListingRefresh.get(picker) === refresh && relevant();
  // Instance browse navigates (and can reopen the picker). Only replace the listing if
  // this picker still shows the captured directory when the native browse reply arrives.
  const result = await picker.constructor.browse(source, directory, {
    type: picker.type, extensions: picker.extensions, wildcard: false
  });
  if (!current() || result.target !== directory) return {status: "unavailable"};
  if (!picker.rendered) {
    // ApplicationV2 queues this unforced render behind the active transition and any
    // already queued close. A closed application skips it. Recheck before installation.
    await picker.render();
    if (!current()) return {status: "unavailable"};
  }
  picker.result = result;
  await picker.render();
  return {status: current() && picker.result === result ? "refreshed" : "unavailable"};
}

function selectFile(picker, path, callback) {
  // Mirror the native FilePicker submit operation for fromButton and <file-picker>.
  const field = picker.field;
  if (field) {
    field.value = path;
    field.dispatchEvent(new field.ownerDocument.defaultView.Event("change", {bubbles: true, cancelable: true}));
  }
  return callback?.call(picker, path, picker);
}

async function finishInPicker(context, useField, report, apply) {
  async function followUp(operation, request) {
    const outcome = await waitForReply(PICKER_REPLY_MS, request)
      .catch(error => ({status: "failed", reason: error?.message || String(error)}));
    report(operation, outcome);
    return outcome;
  }
  const [listing, field] = await Promise.all([
    followUp("listing", isPending => refreshListing(context, isPending)),
    followUp("field", () => useField ? apply() : {status: "skipped"})
  ]);
  return {listing, field};
}
