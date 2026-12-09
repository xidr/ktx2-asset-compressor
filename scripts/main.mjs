import {renderPicker} from "./file-picker.mjs";

function openSourcePreview({path, picker}) {
  const content = picker.element.ownerDocument.createElement("div");
  content.textContent = game.i18n.format("ktx2-asset-compressor.picker.preview", {path});
  return foundry.applications.api.DialogV2.prompt({
    window: {title: "ktx2-asset-compressor.picker.convert"},
    renderOptions: {window: {windowId: picker.element.ownerDocument.defaultView.id}},
    content,
    ok: {label: "APPLICATION.ACTIONS.Close", icon: "fa-solid fa-xmark"}
  });
}

Hooks.on("renderFilePicker", (picker, element) => renderPicker(picker, element, openSourcePreview));
