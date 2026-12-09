function conversionUUID() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // randomUUID needs HTTPS. getRandomValues is also available on local HTTP Foundry hosts.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function prepareDestination({name, source, directory}) {
  const filename = name.replace(/\.webp$/i, `-${conversionUUID()}.ktx2`);
  const folder = directory.replace(/\/$/, "");
  // A leading slash keeps encodeURL from treating a colon in the filename as a URI scheme.
  const basename = foundry.utils.encodeURL("/" + filename).slice(1);
  const path = [folder, basename].filter(Boolean).join("/");
  return Object.freeze({directory, source, filename, path});
}

// Browser multipart escapes quotes and line breaks. Foundry's multipart parser
// also discards path components when extracting the multipart basename.
export function supportsUploadFilename(filename) {
  return !/["/\\\r\n]/.test(filename);
}

export function nativeUploader(picker) {
  const FilePicker = picker.constructor;
  if (typeof FilePicker.upload !== "function") return undefined;
  return async ({directory, source, filename}, bytes) => {
    if (!game.user?.isGM) return {status: "rejected"};
    const file = new File([bytes], filename, {type: "image/ktx2"});
    const reply = await FilePicker.upload(source, directory, file, {}, {notify: false});
    // 14.371 shows the server's rejection reason and returns false. Lost replies can return {}.
    if (reply === false || reply?.error) return {status: "rejected", reason: reply?.error};
    if (reply?.status === "success") return {status: "created", path: reply.path};
    return {status: "unconfirmed"};
  };
}
