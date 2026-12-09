import {openConversionDialog} from "./conversion-dialog.mjs";
import {renderPicker} from "./file-picker.mjs";
import {nativeUploader} from "./native-upload.mjs";
import {registerPreferences} from "./preferences.mjs";

Hooks.once("init", registerPreferences);
Hooks.on("renderFilePicker", (picker, element) => renderPicker(picker, element, context =>
  openConversionDialog(context, {createSibling: nativeUploader(picker)})));
