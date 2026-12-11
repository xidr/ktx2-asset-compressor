const MODULE_ID = "ktx2-asset-compressor";
const KEY = "conversionOptions";
export const DEFAULT_OPTIONS = Object.freeze({preset: "uastc-zstd", mipmaps: true, useField: true});

// A Foundry client session belongs to one user in one world. Share its pending edits across dialogs.
let pending;

export function registerPreferences() {
  game.settings.register(MODULE_ID, KEY, {
    scope: "user", config: false, type: Object, default: {...DEFAULT_OPTIONS}
  });
}

export function readPreferences() {
  const values = {...DEFAULT_OPTIONS, ...(pending?.values ?? game.settings.get(MODULE_ID, KEY))};
  if (values.preset !== "etc1s") values.preset = DEFAULT_OPTIONS.preset;
  return values;
}

export function savePreferences(changes) {
  const values = {...readPreferences(), ...changes};
  const previous = pending?.done ?? Promise.resolve();
  const done = previous.then(() => game.settings.set(MODULE_ID, KEY, values)).catch(() => {
    ui.notifications.error(game.i18n.localize(MODULE_ID + ".dialog.preferenceError"));
  }).finally(() => {
    if (pending?.done === done) pending = undefined;
  });
  pending = {values, done};
}
