import {DEFAULT_OPTIONS, readPreferences, savePreferences} from "./preferences.mjs";

export function openConversionDialog({path, directory, name, picker, binding}) {
  const document = picker.element.ownerDocument;
  const filename = name.replace(/\.webp$/i, ".ktx2");
  const sibling = directory ? decodeURIComponent(directory).replace(/\/$/, "") + "/" + filename : filename;
  const content = document.createElement("div");
  content.innerHTML = `
    <dl>
      <dt data-label="source"></dt><dd data-path="source"></dd>
      <dt data-label="sibling"></dt><dd data-path="sibling"></dd>
    </dl>
    <label><span data-label="preset"></span>
      <select name="preset">
        <option value="etc1s" data-label="smaller"></option>
        <option value="uastc" data-label="detail"></option>
      </select>
    </label>
    <label><input type="checkbox" name="mipmaps"> <span data-label="mipmaps"></span></label>
    <label><input type="checkbox" name="useField"> <span data-label="useField"></span></label>
    <p data-label="noField"></p>
    <button type="button" name="restore" data-label="restore"></button>`;
  for (const element of content.querySelectorAll("[data-label]")) {
    element.textContent = game.i18n.localize("ktx2-asset-compressor.dialog." + element.dataset.label);
  }
  content.querySelector('[data-path="source"]').textContent = path;
  content.querySelector('[data-path="sibling"]').textContent = sibling;
  if (binding) content.querySelector('[data-label="noField"]').remove();

  let options = readPreferences();
  return foundry.applications.api.DialogV2.prompt({
    window: {title: "ktx2-asset-compressor.picker.convert"},
    renderOptions: {window: {windowId: document.defaultView.id}},
    content,
    ok: {label: "APPLICATION.ACTIONS.Close", icon: "fa-solid fa-xmark"},
    render(_event, dialog) {
      // DialogV2 serializes content and creates fresh controls on each render.
      const {preset, mipmaps, useField, restore} = dialog.element.querySelector("form").elements;
      function display() {
        preset.value = options.preset;
        mipmaps.checked = options.mipmaps;
        useField.disabled = !binding;
        useField.checked = Boolean(binding && options.useField);
      }
      function change(changes) {
        options = {...options, ...changes};
        savePreferences(changes);
      }
      display();
      preset.addEventListener("change", () => change({preset: preset.value}));
      mipmaps.addEventListener("change", () => change({mipmaps: mipmaps.checked}));
      useField.addEventListener("change", () => {
        if (binding) change({useField: useField.checked});
      });
      restore.addEventListener("click", () => {
        change(DEFAULT_OPTIONS);
        display();
      });
    }
  });
}
