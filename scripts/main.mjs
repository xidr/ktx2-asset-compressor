import {openConversionDialog} from "./conversion-dialog.mjs";
import {renderPicker} from "./file-picker.mjs";
import {nativeUploader} from "./native-upload.mjs";
import {registerPreferences} from "./preferences.mjs";
import {closeTileAction, renderTileAction} from "./tile-appearance.mjs";

Hooks.once("init", registerPreferences);
Hooks.on("renderFilePicker", (picker, element) => renderPicker(picker, element, context =>
  openConversionDialog(context, {createSibling: nativeUploader(picker)})));
Hooks.on("renderTileConfig", renderTileAction);
Hooks.on("closeTileConfig", closeTileAction);
