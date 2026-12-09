const FILE_ROW = 'section[data-files] .files-list > li[data-file][data-action="pickFile"][data-path][data-name]';
const ACTION = "ktx2-picker-action";

function canConvert(picker) {
  return game.ready && game.user?.isGM === true && picker.activeSource === "data" && picker.canUpload;
}

function originalBinding(picker, document) {
  // Native <file-picker> supplies a callback and retains the picker on the element.
  const field = picker.field ?? Array.from(document.querySelectorAll("file-picker"))
    .find(element => element.picker === picker);
  return field?.isConnected && field.form?.isConnected ? {field, form: field.form} : null;
}

export function renderPicker(picker, element, openDialog) {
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
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (!canConvert(picker) || picker.target !== directory || !button.isConnected
        || !element.contains(row) || row.dataset.path !== path || row.dataset.name !== name) return;

      button.focus({preventScroll: true});
      openDialog({path, name, source, directory, picker, binding: originalBinding(picker, document)});
    });
    row.prepend(button);
  }
}
