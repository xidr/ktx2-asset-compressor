import {nativeUploader, supportsUploadFilename} from "./native-upload.mjs";
import {PICKER_REPLY_MS, untilAborted} from "./wait-for-reply.mjs";

// Compare complete, decoded segments. Reject anything the browser or native
// storage could interpret as a separator, URL, pattern or different directory.
function localPath(raw) {
  if (typeof raw !== "string" || !raw || raw !== raw.trim()) return;
  let parts;
  try {
    parts = raw.split("/").map(decodeURIComponent);
  } catch {
    return;
  }
  if (parts.some(part => !part || part === "." || part === ".."
    || /[/\\?#*\[\]{}\x00-\x1f\x7f]|[!+@]\(/.test(part))) return;
  if (/^[a-z][a-z\d.+-]*:/i.test(parts[0]) || CONST.FILE_PICKER_PUBLIC_DIRS.includes(parts[0])) return;
  return parts.join("/");
}

export function tileWebP(raw) {
  const path = localPath(raw);
  if (!path || !/\.webp$/i.test(path)) return;
  const split = path.lastIndexOf("/");
  const name = path.slice(split + 1);
  if (supportsUploadFilename(name)) return {path, name, parent: split < 0 ? "" : path.slice(0, split)};
}

export async function resolveTileSource(current, type, allowUpload, signal) {
  const file = tileWebP(current);
  if (!file) return {error: "sourceUnavailable"};
  if (!allowUpload || !game.ready || !game.user?.isGM || !game.user.can("FILES_BROWSE")
    || !game.user.can("FILES_UPLOAD")) return {error: "writeUnavailable"};

  const Stock = foundry.applications.apps.FilePicker;
  const Picker = CONFIG.ux.FilePicker;
  if (!Stock || (Picker !== Stock && !(Picker?.prototype instanceof Stock))
    || Stock.implementation !== Picker) return {error: "writeUnavailable"};

  const picker = new Picker({current, type, allowUpload});
  const parentOf = target => target === "" ? "" : localPath(target);
  if (picker.activeSource !== "data" || parentOf(picker.target) !== file.parent) return {error: "sourceUnavailable"};
  // Use Foundry's directory spelling for both package grants and the eventual upload.
  const directory = foundry.utils.encodeURL("/" + file.parent).slice(1);
  picker.source.target = directory;
  const createSibling = nativeUploader(picker, {localData: true});
  if (!createSibling?.canWrite("data", directory)) return {error: "writeUnavailable"};

  let listing;
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), PICKER_REPLY_MS);
  try {
    const observation = AbortSignal.any([signal, deadline.signal]);
    listing = await untilAborted(Picker.browse("data", directory, {wildcard: false}), observation);
  } catch {
    return {error: "sourceUnavailable"};
  } finally {
    clearTimeout(timer);
  }
  signal.throwIfAborted();
  if (deadline.signal.aborted) return {error: "browseTimeout"};
  if (parentOf(listing?.target) !== file.parent || !Array.isArray(listing?.files)) return {error: "sourceUnavailable"};
  const root = foundry.utils.getRoute("");
  const matches = listing.files.filter(member => {
    if (typeof member !== "string") return false;
    const relative = member.startsWith(root) ? member.slice(root.length) : member;
    return localPath(relative) === file.path;
  });
  if (matches.length !== 1) return {error: "sourceUnavailable"};
  if (!createSibling.canWrite("data", directory)) return {error: "writeUnavailable"};
  return {path: matches[0], name: file.name, source: "data", directory, createSibling};
}
