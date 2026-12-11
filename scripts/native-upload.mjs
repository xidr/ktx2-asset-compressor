import {untilAborted} from "./wait-for-reply.mjs";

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
  if (typeof reply?.error === "string" && reply.error) return {status: "rejected", reason: reply.error};
  if (!reply?.error && reply?.status === "success" && typeof reply.path === "string") {
    return {status: "created", path: reply.path};
  }
  return {status: "unconfirmed"};
}

// The public stock class can itself be patched before this module loads. Its original
// class source still identifies the methods declared in the installed 14.371 build.
function classDeclares(Stock, method, name, isStatic) {
  const prefix = isStatic ? " static " : " ";
  return typeof method === "function" && method.name === name
    && Function.prototype.toString.call(Stock).includes(prefix + Function.prototype.toString.call(method) + "\n");
}

function declared(Stock, owner, name, getter = false) {
  const descriptor = Object.getOwnPropertyDescriptor(owner, name);
  const method = getter ? descriptor?.get : descriptor?.value;
  return classDeclares(Stock, method, getter ? "get " + name : name, owner === Stock);
}

const permissionGetters = ["source", "target", "canUpload", "canCreateFolder"];

function stockEndpoint(picker) {
  const Stock = foundry.applications.apps?.FilePicker;
  if (!Stock || game.release?.generation !== 14 || game.release.build !== 371
    || picker.constructor !== Stock || globalThis.CONFIG?.ux?.FilePicker !== Stock
    || Object.getPrototypeOf(picker) !== Stock.prototype) return;

  if (!declared(Stock, Stock, "upload") || !declared(Stock, Stock, "browse")
    || !declared(Stock, Stock, "uploadURL", true) || Object.hasOwn(picker, "browse")
    || !declared(Stock, Stock.prototype, "browse")) return;
  for (const key of permissionGetters) {
    if (Object.hasOwn(picker, key) || !declared(Stock, Stock.prototype, key, true)) return;
  }
  const url = URL.parse(Stock.uploadURL, document.baseURI);
  if (url?.origin === location.origin && !url.username && !url.password) return url.href;
}

function measuredUpload(url, source, directory, file, progress, {bodySent, signal}, dispatch) {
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
      dispatch(() => xhr.send(body)); // Same-origin XHR carries the Foundry session.
    } catch {
      stopWatching();
    }
  });
}

function stockAllows(Stock, picker, source, directory) {
  const target = Object.create(Stock.prototype);
  Object.assign(target, {activeSource: source, sources: {[source]: {target: directory}}, options: picker.options, type: picker.type});
  return target.canUpload === true;
}

function permitsDestination(picker, receiver, source, directory, liveGrant, endpoint) {
  const check = receiver.ktx2CanUploadTo;
  if (check !== undefined && (typeof check !== "function" || check.call(receiver, source, directory) !== true)) return false;
  if (liveGrant && picker.activeSource === source && picker.target === directory) return true;

  const Stock = foundry.applications.apps?.FilePicker;
  const delegatedToStock = receiver === Stock && receiver !== picker.constructor
    && game.release?.generation === 14 && game.release.build === 371 && declared(Stock, Stock, "upload")
    && permissionGetters.every(key => declared(Stock, Stock.prototype, key, true));
  if (!endpoint && !delegatedToStock) return typeof check === "function";
  // Only the verified stock getters can be evaluated on this destination view.
  return stockAllows(Stock, picker, source, directory);
}

export function nativeUploader(picker, {localData = false} = {}) {
  const captured = picker.constructor;
  const configured = globalThis.CONFIG?.ux?.FilePicker;
  const Stock = foundry.applications.apps?.FilePicker;
  if (configured && captured !== configured && !Stock) return;
  const separate = Stock && captured !== configured;
  // Foundry resets invalid CONFIG entries when reading implementation.
  if (separate && configured !== Stock && !(configured?.prototype instanceof Stock)) return;
  const receiver = separate ? Stock.implementation : captured;
  if (separate && receiver !== configured) return;

  // super.upload resolves its method on the static prototype chain at call time.
  const methods = new Map();
  for (let owner of [captured, receiver]) {
    while (owner && !methods.has(owner)) {
      const method = owner.upload;
      if (typeof method !== "function") break;
      const parent = Object.getPrototypeOf(owner);
      methods.set(owner, {method, parent});
      if (owner === Stock) break;
      owner = parent;
    }
  }
  const entry = methods.get(captured)?.method;
  if (!entry || !methods.has(receiver)) return;
  const stockUpload = Stock && game.release?.generation === 14 && game.release.build === 371
    && declared(Stock, Stock, "upload") ? methods.get(Stock)?.method : undefined;
  const stockDelegation = separate && entry === stockUpload;
  // A split custom entry may resolve super.upload after an arbitrary wait. Only
  // its explicit preparation contract lets us keep the File until final dispatch.
  const needsPreparation = separate && !stockDelegation;
  const preparation = () => Object.getOwnPropertyDescriptor(entry, "ktx2PrepareForwardV1")?.value;
  const prepare = needsPreparation ? preparation() : undefined;
  if (needsPreparation && typeof prepare !== "function") return;
  const upload = methods.get(receiver).method;
  const user = game.user;
  const userId = user?.id;
  const endpoint = stockEndpoint(picker);

  // A direct field has no displayed listing to attest to storage semantics. Only
  // the installed local browse implementation and an explicit custom grant qualify.
  const browse = localData ? captured.browse : undefined;
  function localProvider() {
    return Stock && captured === configured && captured.browse === browse && browse === Stock.browse
      && game.release?.generation === 14 && game.release.build === 371 && declared(Stock, Stock, "browse")
      && permissionGetters.every(key => declared(Stock, Stock.prototype, key, true))
      && (endpoint || typeof captured.ktx2CanUploadTo === "function");
  }

  function canDispatch() {
    if (localData && (!game.ready || !localProvider() || game.user?.can?.("FILES_BROWSE") !== true)) return false;
    if (game.user?.isGM !== true || game.user !== user || game.user.id !== userId || game.user.can?.("FILES_UPLOAD") !== true
      || picker.options?.allowUpload === false || picker.constructor !== captured
      || globalThis.CONFIG?.ux?.FilePicker !== configured || (separate && Stock.implementation !== receiver)) return false;
    for (const [owner, {method, parent}] of methods) {
      if (owner.upload !== method || Object.getPrototypeOf(owner) !== parent) return false;
    }
    return (!prepare || preparation() === prepare) && globalThis.CONFIG?.ux?.FilePicker === configured;
  }

  function canWrite(source, directory) {
    if (!canDispatch()) return false;
    const inPlace = picker.activeSource === source && picker.target === directory;
    if (localData && (source !== "data" || !inPlace || !stockAllows(Stock, picker, source, directory))) return false;
    if (inPlace && picker.canUpload !== true) return false;
    return (!prepare || permitsDestination(picker, captured, source, directory, inPlace, endpoint))
      && permitsDestination(picker, receiver, source, directory, captured === receiver && inPlace, endpoint)
      && (!endpoint || stockEndpoint(picker) === endpoint)
      && canDispatch();
  }

  async function createSibling({directory, source, filename}, bytes, progress, observation = {}) {
    const {signal, dispatch = write => write()} = observation;
    if (source !== "data" || typeof directory !== "string" || signal?.aborted) return {status: "rejected"};
    try {
      if (prepare) {
        if (!canWrite(source, directory) || signal?.aborted) return {status: "rejected"};
        const preparation = Reflect.apply(prepare, captured, [source, directory]);
        const ready = await untilAborted(preparation, signal);
        if (ready !== true || signal?.aborted) return {status: "rejected"};
      }
      if (!canWrite(source, directory) || signal?.aborted) return {status: "rejected"};
    } catch {
      return {status: "rejected"};
    }
    const file = new File([bytes], filename, {type: "image/ktx2"});
    if (endpoint) return measuredUpload(endpoint, source, directory, file, progress, observation, dispatch);
    const reply = dispatch(() => Reflect.apply(upload, receiver, [source, directory, file, {}, {notify: false}]));
    // FilePicker.upload discards the HTTP status when it returns false.
    return normalizeReply(await reply);
  }
  createSibling.canWrite = canWrite;
  createSibling.measured = Boolean(endpoint);
  return createSibling;
}
