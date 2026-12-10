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

function normalizeReply(reply) {
  if (reply === false) return {status: "rejected"};
  if (typeof reply?.error === "string" && reply.error) return {status: "rejected", reason: reply.error};
  if (!reply?.error && reply?.status === "success" && typeof reply.path === "string") {
    return {status: "created", path: reply.path};
  }
  return {status: "unconfirmed"};
}

// The public stock class can itself be patched before this module loads. Its original
// class source still identifies the methods declared in the installed 14.371 build.
function stockEndpoint(picker) {
  const Stock = foundry.applications.apps?.FilePicker;
  if (!Stock || game.release?.generation !== 14 || game.release.build !== 371
    || picker.constructor !== Stock || globalThis.CONFIG?.ux?.FilePicker !== Stock
    || Object.getPrototypeOf(picker) !== Stock.prototype) return;

  const source = Function.prototype.toString.call(Stock);
  function declared(owner, name, prefix, getter = false) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, name);
    const method = getter ? descriptor?.get : descriptor?.value;
    return typeof method === "function" && method.name === (getter ? "get " + name : name)
      && source.includes(" " + prefix + Function.prototype.toString.call(method) + "\n");
  }
  if (!declared(Stock, "upload", "static ") || !declared(Stock, "browse", "static ")
    || !declared(Stock, "uploadURL", "static ", true) || Object.hasOwn(picker, "browse")
    || !declared(Stock.prototype, "browse", "")) return;
  for (const key of ["source", "target", "canUpload", "canCreateFolder"]) {
    if (Object.hasOwn(picker, key) || !declared(Stock.prototype, key, "", true)) return;
  }
  const url = URL.parse(Stock.uploadURL, document.baseURI);
  if (url?.origin === location.origin && !url.username && !url.password) return url.href;
}

function measuredUpload(url, source, directory, file, progress, {bodySent, signal}) {
  const body = new FormData();
  body.set("source", source);
  body.set("target", directory);
  body.set("upload", file);
  const xhr = new XMLHttpRequest();
  xhr.open("POST", url, true);
  xhr.responseType = "json";
  return new Promise(resolve => {
    function finish(reply) {
      xhr.upload.onprogress = xhr.upload.onload = null;
      xhr.onload = xhr.onerror = xhr.onabort = xhr.ontimeout = null;
      signal?.removeEventListener("abort", stopWatching);
      resolve(reply);
    }
    const stopWatching = () => finish({status: "unconfirmed"});
    xhr.upload.onprogress = event => progress?.(event.loaded, event.lengthComputable ? event.total : undefined);
    xhr.upload.onload = () => bodySent?.();
    xhr.onerror = xhr.onabort = xhr.ontimeout = stopWatching;
    xhr.onload = () => {
      const ok = xhr.status >= 200 && xhr.status < 300;
      const reply = xhr.response;
      // Foundry returns a JSON error on denial, invalid input or occupied target.
      // Gateways and redirected responses cannot attest to placement.
      if (xhr.responseURL === url && reply && typeof reply === "object" && !Array.isArray(reply)) {
        if (ok || ([400, 403].includes(xhr.status) && typeof reply.error === "string" && reply.error)) {
          return finish(normalizeReply(reply));
        }
      }
      stopWatching();
    };
    if (signal?.aborted) return stopWatching();
    signal?.addEventListener("abort", stopWatching, {once: true});
    try {
      xhr.send(body); // Same-origin XHR carries the browser's Foundry session.
    } catch {
      stopWatching();
    }
  });
}

function permitsDestination(picker, source, directory, endpoint) {
  try {
    if (game.user.can?.("FILES_UPLOAD") !== true || picker.options?.allowUpload === false) return false;
    if (endpoint && stockEndpoint(picker) !== endpoint) return false;
    const current = picker.activeSource === source && picker.target === directory;
    if (current && picker.canUpload !== true) return false;
    if (!endpoint) {
      // Only the provider can attest to an off-screen folder. Its live getter
      // may close over the displayed folder or depend on private instance state.
      const check = picker.ktx2CanUploadTo;
      if (typeof check === "function") return check.call(picker, source, directory) === true;
      return current;
    }
    if (current) return true;
    // The verified stock getters only need the captured source and target.
    const target = Object.create(picker, {
      activeSource: {value: source}, source: {value: {target: directory}}
    });
    return target.canUpload === true;
  } catch {
    return false;
  }
}

export function nativeUploader(picker) {
  const captured = picker.constructor;
  const configured = globalThis.CONFIG?.ux?.FilePicker;
  const usesConfiguration = captured === foundry.applications.apps?.FilePicker;
  const configuredUpload = configured?.upload;
  if (typeof captured?.upload !== "function" || (usesConfiguration && typeof configuredUpload !== "function")) return;
  const userId = game.user?.id;
  const endpoint = stockEndpoint(picker);
  const upload = captured.upload;
  function createSibling({directory, source, filename}, bytes, progress, observation = {}) {
    if (!game.user?.isGM || game.user.id !== userId || source !== "data" || typeof directory !== "string"
      || picker.constructor !== captured || globalThis.CONFIG?.ux?.FilePicker !== configured
      || captured.upload !== upload || (usesConfiguration && configured.upload !== configuredUpload)) return {status: "rejected"};
    if (!permitsDestination(picker, source, directory, endpoint)) return {status: "rejected"};
    const file = new File([bytes], filename, {type: "image/ktx2"});
    if (endpoint) return measuredUpload(endpoint, source, directory, file, progress, observation);
    // Let the captured public API perform its normal configured-picker delegation.
    return Promise.resolve(upload.call(captured, source, directory, file, {}, {notify: false})).then(normalizeReply);
  }
  createSibling.measured = Boolean(endpoint);
  return createSibling;
}
