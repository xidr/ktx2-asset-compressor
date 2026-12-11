import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {mkdir, readFile, readdir} from "node:fs/promises";
import {join} from "node:path";
import {test} from "node:test";
import {setImmediate as nextTurn} from "node:timers/promises";
import {queryObjects} from "node:v8";
import {resolveTileSource} from "../scripts/tile-source.mjs";
import {nativeUploader} from "../scripts/native-upload.mjs";
import {foundryWorld, postToFoundry} from "./foundry-world-fixture.mjs";

const destination = {source: "data", directory: "maps", filename: "tile-uuid.ktx2", path: "maps/tile-uuid.ktx2"};
const bytes = Uint8Array.of(12, 34, 56).buffer;

function environment(Stock) {
  const calls = [];
  const requests = [];
  class Picker {
    static upload(...args) {
      if (this !== CONFIG.ux.FilePicker) return CONFIG.ux.FilePicker.upload(...args);
      calls.push({writer: this, args});
      return {status: "success", path: [args[1], args[2].name].filter(Boolean).join("/")};
    }
    static get implementation() { return CONFIG.ux.FilePicker; }
    static browse() { return {}; }
    async browse() { return this.constructor.browse(); }
    static get uploadURL() { return foundry.utils.getRoute("upload"); }
    get source() { return this.sources[this.activeSource]; }
    get target() { return this.source.target; }
    get canCreateFolder() { return this.options.allowUpload && game.user.can("FILES_UPLOAD"); }
    get canUpload() { return this.canCreateFolder && Boolean(this.target); }
  }
  Stock ??= Picker;
  globalThis.document = {baseURI: "https://table.example/foundry/game"};
  globalThis.location = new URL(document.baseURI);
  globalThis.game = {release: {generation: 14, build: 371}, user: {isGM: true, id: "gm", can: () => true}};
  globalThis.foundry = {applications: {apps: {FilePicker: Stock}}, utils: {getRoute: p => "/foundry/" + p}};
  globalThis.CONFIG = {ux: {FilePicker: Stock}};
  globalThis.XMLHttpRequest = class {
    upload = {};
    open(method, url, async) { Object.assign(this, {method, url, async}); }
    send(body) { this.body = body; requests.push(this); }
  };
  const picker = Object.assign(Object.create(Stock.prototype), {
    sources: {data: {target: "maps"}}, activeSource: "data", options: {allowUpload: true}, type: "image"
  });
  return {Stock, picker, calls, requests};
}

test("stock sends one native multipart POST, reports measured and unknown bytes, then detaches", async () => {
  for (const prefix of ["", "/foundry"]) {
    const {picker, calls, requests} = environment();
    foundry.utils.getRoute = path => prefix + "/" + path;
    const create = nativeUploader(picker);
    assert.equal(create.measured, true);
    const progress = [];
    let completed = 0;
    const controller = new AbortController();
    const pending = create(destination, bytes, (...args) => progress.push(args),
      {bodySent: () => ++completed, signal: controller.signal});
    const [xhr] = requests;
    assert.equal(requests.length, 1);
    assert.equal(calls.length, 0);
    assert.deepEqual([xhr.method, xhr.url, xhr.async, xhr.responseType],
      ["POST", location.origin + prefix + "/upload", true, "json"]);
    const file = xhr.body.get("upload");
    assert.deepEqual([...xhr.body.keys()], ["source", "target", "upload"]);
    assert.deepEqual([xhr.body.get("source"), xhr.body.get("target"), file.name, file.type],
      ["data", "maps", destination.filename, "image/ktx2"]);
    assert.deepEqual(await file.arrayBuffer(), bytes);
    xhr.upload.onprogress({loaded: 1, total: 0, lengthComputable: false});
    xhr.upload.onprogress({loaded: 5, total: 10, lengthComputable: true});
    xhr.upload.onload();
    assert.deepEqual(progress, [[1, undefined], [5, 10]]);
    assert.equal(completed, 1);
    Object.assign(xhr, {status: 200, responseURL: xhr.url, response: {status: "success", path: destination.path}});
    xhr.onload();
    assert.deepEqual(await pending, {status: "created", path: destination.path});
    assert.equal(xhr.upload.onload, null);
    assert.equal(xhr.upload.onprogress, null);
    assert.equal(xhr.onerror, null);
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
  }
});

test("stock distinguishes rejection, malformed replies, gateways, redirects and loss", async () => {
  for (const [status, response, event, expected] of [
    [400, {error: "Occupied"}, "load", {status: "rejected", reason: "Occupied"}],
    [403, {error: "Forbidden"}, "load", {status: "rejected", reason: "Forbidden"}],
    [200, {status: "success", error: "Denied"}, "load", {status: "rejected", reason: "Denied"}],
    [504, {error: "Gateway timeout"}, "load"], [502, {status: "success", path: destination.path}, "load"],
    [200, false, "load"], [200, null, "load"], [200, [], "load"], [200, {path: destination.path}, "load"],
    [200, {status: "success", error: {text: "unknown"}, path: destination.path}, "load"],
    [200, {status: "success", path: destination.path}, "redirect"], [0, null, "error"],
    [0, null, "timeout"], [0, null, "abort"], [0, null, "dismiss"]
  ]) {
    const {picker, requests} = environment();
    const controller = new AbortController();
    const pending = nativeUploader(picker)(destination, bytes, undefined, {signal: controller.signal});
    const [xhr] = requests;
    Object.assign(xhr, {status, response, responseURL: event === "redirect" ? location.origin + "/join" : xhr.url});
    if (event === "dismiss") controller.abort();
    else xhr[event === "redirect" ? "onload" : "on" + event]();
    assert.deepEqual(await pending, expected ?? {status: "unconfirmed"});
    assert.equal(xhr.onload, null);
    assert.equal(xhr.upload.onprogress, null);
    assert.equal(requests.length, 1);
  }
});

test("Row writer setup uses the displayed custom picker without reading its static browse getter", async () => {
  const {Stock, picker, calls, requests} = environment();
  class Custom extends Stock {
    static get browse() { throw Error("Listing unavailable"); }
  }
  CONFIG.ux.FilePicker = Custom;
  Object.setPrototypeOf(picker, Custom.prototype);
  const writer = nativeUploader(picker);
  assert.equal(writer.canWrite(destination.source, destination.directory), true);
  assert.deepEqual(await writer(destination, bytes), {status: "created", path: destination.path});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].writer, Custom);
  assert.deepEqual(requests, []);
});

test("configured, independent and patched pickers retain their own upload authority", async () => {
  for (const change of ["configured", "independent", "upload", "url", "storage", "browse", "instance", "foreign", "build"]) {
    const {picker, Stock, requests, calls} = environment();
    class Custom extends Stock {
      static upload(...args) { calls.push({writer: this, args}); return false; }
    }
    let writer = Stock;
    if (change === "configured") {
      CONFIG.ux.FilePicker = writer = Custom;
      Custom.ktx2CanUploadTo = (source, directory) => source === "data" && directory === "maps";
    }
    if (change === "independent") {
      Object.setPrototypeOf(picker, Custom.prototype);
      CONFIG.ux.FilePicker = writer = Custom;
    }
    if (change === "upload") Stock.upload = Custom.upload;
    if (change === "url") Object.defineProperty(Stock, "uploadURL", {get: () => "/module-endpoint"});
    if (change === "storage") Stock.browse = async () => ({files: []});
    if (change === "browse") picker.browse = async () => ({files: []});
    if (change === "instance") Object.defineProperty(picker, "source", {get: () => ({target: "maps"})});
    if (change === "foreign") foundry.utils.getRoute = () => "https://storage.example/upload";
    if (change === "build") game.release.build++;
    const create = nativeUploader(picker);
    assert.equal(create.measured, false, change);
    const reply = await create(destination, bytes);
    if (writer === Custom || change === "upload") assert.deepEqual(reply, {status: "unconfirmed"}, change);
    assert.equal(requests.length, 0, change);
    assert.equal(calls.length, 1, change);
    assert.equal(calls[0].writer, writer);
    const [source, directory, file, body, options] = calls[0].args;
    assert.deepEqual([source, directory, file.name, file.type, body, options], ["data", "maps", destination.filename, "image/ktx2", {}, {notify: false}]);
  }
  const {Stock, picker} = environment();
  Stock.upload = Stock.browse;
  assert.equal(nativeUploader(picker).measured, false);
});

test("a custom writer's explicit error rejects the upload with its reason", async () => {
  const {Stock, picker, calls, requests} = environment();
  class Custom extends Stock {
    static upload(source, directory, file) {
      calls.push([source, directory, file.name]);
      return {error: "Permission denied"};
    }
  }
  Object.setPrototypeOf(picker, Custom.prototype);
  CONFIG.ux.FilePicker = Custom;
  assert.deepEqual(await nativeUploader(picker)(destination, bytes), {status: "rejected", reason: "Permission denied"});
  assert.deepEqual(calls, [["data", "maps", destination.filename]]);
  assert.deepEqual(requests, []);
});

test("preview freezes the writer and checks GM, permission and directory at dispatch", async () => {
  for (const change of ["gm", "user", "permission", "folder", "writer", "route", "invalid source"]) {
    const {picker, calls, requests} = environment();
    const create = nativeUploader(picker);
    const target = {...destination};
    if (change === "gm") game.user.isGM = false;
    if (change === "user") game.user.id = "different";
    if (change === "permission") game.user.can = () => false;
    if (change === "folder") picker.options.allowUpload = false;
    if (change === "writer") CONFIG.ux.FilePicker.upload = () => assert.fail("changed writer called");
    if (change === "route") foundry.utils.getRoute = () => "/different";
    if (change === "invalid source") target.source = "public";
    assert.deepEqual(await create(target, bytes), {status: "rejected"}, change);
    assert.deepEqual([requests.length, calls.length], [0, 0]);
  }
});

test("a custom picker can authorize one upload at the User Data root", async () => {
  const {Stock, picker, requests, calls} = environment();
  class Custom extends Stock {
    get canUpload() { return this.canCreateFolder; }
    static upload(source, directory, file) {
      calls.push({writer: this, source, directory, file});
      return {status: "success", path: file.name};
    }
  }
  CONFIG.ux.FilePicker = Custom;
  Object.setPrototypeOf(picker, Custom.prototype);
  picker.sources.data.target = "";
  const create = nativeUploader(picker);
  assert.equal(create.measured, false);
  const root = {...destination, directory: "", path: destination.filename};
  assert.deepEqual(await create(root, bytes), {status: "created", path: root.path});
  assert.equal(requests.length, 0);
  assert.equal(calls.length, 1);
  const [{writer, source, directory, file}] = calls;
  assert.equal(writer, Custom);
  assert.deepEqual([source, directory, file.name, await file.arrayBuffer()], ["data", "", root.filename, bytes]);
});

test("a delegating picker uses the stock receiver's folder restrictions", async () => {
  for (const directory of ["", "maps"]) {
    for (const navigate of [false, true]) {
      const {Stock, picker, calls, requests} = environment();
      class Displayed extends Stock {
        get canUpload() { return true; }
        static ktx2CanUploadTo() { return true; }
      }
      Object.setPrototypeOf(picker, Displayed.prototype);
      picker.sources.data.target = directory;
      const create = nativeUploader(picker);
      if (navigate) picker.sources.data.target = "tokens";
      const reply = await create({...destination, directory}, bytes);
      assert.equal(reply.status, directory ? "created" : "rejected");
      assert.deepEqual(calls.map(({writer, args: [source, target]}) => [writer, source, target]),
        directory ? [[Stock, "data", directory]] : []);
      assert.deepEqual(requests, []);
      assert.equal(picker.target, navigate ? "tokens" : directory);
    }
  }
});

for (const directory of ["maps", ""]) {
  test(`custom dispatch permission for ${directory || "the User Data root"} after navigation`, async t => {
    for (const decision of ["allowed", "revoked", "live only", "unknown", "throws"]) {
      await t.test(decision, async () => {
        const {Stock, picker, calls, requests} = environment();
        const checked = [];
        let allowed = true;
        class Custom extends Stock {
          // A provider can bind its getter to the actual live instance.
          get canUpload() { return picker.activeSource === "data" ? allowed : true; }
        }
        Object.setPrototypeOf(picker, Custom.prototype);
        CONFIG.ux.FilePicker = Custom;
        picker.sources.data.target = directory;
        if (decision !== "live only") {
          Custom.ktx2CanUploadTo = function(source, target) {
            assert.equal(this, Custom);
            checked.push([source, target]);
            if (decision === "throws") throw Error("Permission service unavailable");
            if (decision === "unknown") return undefined;
            return allowed && source === "data" && target === directory;
          };
        }
        assert.equal(picker.canUpload, true);
        const create = nativeUploader(picker);
        assert.equal(create.measured, false);
        allowed = decision === "allowed";
        picker.activeSource = "public";
        picker.sources.public = {target: "tokens"};
        assert.equal(picker.canUpload, true);
        const target = {...destination, directory, path: [directory, destination.filename].filter(Boolean).join("/")};
        const reply = await create(target, bytes);
        assert.deepEqual(calls.map(({writer, args: [source, target, file]}) => [writer, source, target, file.name]),
          allowed ? [[Custom, "data", directory, destination.filename]] : []);
        assert.equal(requests.length, 0);
        assert.deepEqual(reply, allowed ? {status: "created", path: target.path} : {status: "rejected"});
        assert.deepEqual(checked, decision === "live only" ? [] : [["data", directory]]);
        assert.deepEqual([picker.activeSource, picker.target, picker.sources.data.target], ["public", "tokens", directory]);
      });
    }
  });
}

test("dispatch rejects an unavailable Foundry upload permission even when the picker allows the folder", async t => {
  for (const decision of ["missing", "unknown", "throws"]) {
    await t.test(decision, async () => {
      const {picker, calls, requests} = environment();
      Object.defineProperty(picker, "canUpload", {value: true});
      const create = nativeUploader(picker);
      if (decision === "missing") delete game.user.can;
      if (decision === "unknown") game.user.can = () => undefined;
      if (decision === "throws") game.user.can = () => { throw Error("Permission service unavailable"); };
      const reply = await create(destination, bytes);
      assert.deepEqual([calls.length, requests.length], [0, 0]);
      assert.equal(reply.status, "rejected");
    });
  }
});

test("custom dispatch rejects revoked and unavailable live folder permissions in place", async () => {
  for (const decision of [false, undefined, "throws"]) {
    const {picker, calls, requests} = environment();
    let permission = true;
    Object.defineProperty(picker, "canUpload", {get() {
      if (permission === "throws") throw Error("Permission service unavailable");
      return permission;
    }});
    assert.equal(picker.canUpload, true);
    const create = nativeUploader(picker);
    permission = decision;
    assert.deepEqual(await create(destination, bytes), {status: "rejected"});
    assert.deepEqual([calls.length, requests.length, picker.activeSource, picker.target], [0, 0, "data", "maps"]);
  }
});

async function installedFilePicker() {
  const source = await readFile(join(process.env.FOUNDRY_INSTALL, "client/applications/apps/file-picker.mjs"), "utf8");
  // Load the installed class body without Foundry's application/DOM imports.
  return new Function("ApplicationV2", "HandlebarsApplicationMixin", "SearchFilter", "FILE_PICKER_PUBLIC_DIRS",
    source.replace(/^import .*?;$/gm, "").replace("export default class", "return class"))(class { constructor(options) { this.options = options; } }, base => base, class {}, ["icons"]);
}

test("installed promise fallback leaves every bare false unconfirmed", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const Stock = await installedFilePicker();
  for (const [display, receiver, outcome] of [
    ["stock", "stock", "stored then 504"], ["stock", "stock", "denied"],
    ["inherited", "inherited", "denied"], ["inherited", "stock", "denied"],
    ["stock", "custom", "stored"], ["custom", "custom", "stored"], ["forwarder", "custom", "stored"],
    ["forwarder", "stock", "denied"], ["stock", "stock", "unverified build"]
  ]) {
    await t.test(`${display} to ${receiver}, ${outcome}`, async t => {
      const {picker, requests} = environment(Stock);
      foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
      class Inherited extends Stock {}
      class Forwarder extends Stock {
        static upload(...args) { return super.upload(...args); }
      }
      Forwarder.upload.ktx2PrepareForwardV1 = () => true;
      class Custom extends Stock {
        static ktx2CanUploadTo(source, target) { return source === "data" && target === "maps"; }
        static async upload(...args) { await super.upload(...args); return false; }
      }
      const providers = {stock: Stock, inherited: Inherited, custom: Custom, forwarder: Forwarder};
      Object.setPrototypeOf(picker, providers[display].prototype);
      CONFIG.ux.FilePicker = providers[receiver];
      picker.browse = () => assert.fail("unexpected browse"); // Force even the stock picker onto its public method.
      if (outcome === "unverified build") game.release.build++;
      const errors = [];
      globalThis.ui = {notifications: {error: reason => errors.push(reason)}};
      globalThis._loc = key => key;
      t.after(() => { delete globalThis._loc; delete globalThis.ui; });
      const posts = [];
      const files = new Map();
      const error = {"stored then 504": "Gateway timeout", denied: "Permission denied",
        "unverified build": "Permission denied"}[outcome];
      t.mock.method(globalThis, "fetch", async (url, {method, body}) => {
        const file = body.get("upload");
        const target = body.get("target");
        posts.push([url, method, body.get("source"), target, file.name]);
        if (outcome === "denied" || outcome === "unverified build") {
          return Response.json({error}, {status: 403});
        }
        const path = target + "/" + file.name;
        files.set(path, await file.arrayBuffer());
        if (outcome === "stored then 504") return Response.json({error}, {status: 504});
        return Response.json({status: "success", path});
      });
      const create = nativeUploader(picker);
      assert.equal(create.measured, false);
      const reply = await create(destination, bytes);
      assert.deepEqual(posts, [[Stock.uploadURL, "POST", "data", "maps", destination.filename]]);
      assert.deepEqual(requests, []);
      assert.deepEqual([...files], outcome.startsWith("stored") ? [[destination.path, bytes]] : []);
      assert.deepEqual(errors, error ? [error] : []);
      assert.deepEqual(reply, {status: "unconfirmed"});
    });
  }
});

test("installed deferred forwarding checks the frozen writer and grants after preparation", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const Stock = await installedFilePicker();
  for (const change of ["authorized", "receiver grant", "display grant", "GM permission", "receiver class",
    "receiver method", "preparation method", "preparation denied", "preparation throws", "dismissed", "abort in final grant"]) {
    await t.test(change, async t => {
      const {picker, calls, requests} = environment(Stock);
      foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
      const posts = [];
      t.mock.method(globalThis, "fetch", async (url, {method, body}) => {
        posts.push([url, method, body.get("source"), body.get("target"), body.get("upload").name]);
        return Response.json({status: "success", path: body.get("upload").name});
      });
      globalThis._loc = key => key;
      t.after(() => { delete globalThis._loc; });
      const entered = Promise.withResolvers();
      const release = Promise.withResolvers();
      const controller = new AbortController();
      let displayAllowed = true;
      let receiverAllowed = true;
      let abortInGrant = false;
      const permitsRoot = (source, directory) => source === "data" && directory === "";
      class Display extends Stock {
        get canUpload() { return displayAllowed; }
        static ktx2CanUploadTo(...args) { return displayAllowed && permitsRoot(...args); }
        static async prepare(...args) {
          entered.resolve([this, ...args]);
          await release.promise;
          if (change === "preparation throws") throw Error("Provider unavailable");
          return change !== "preparation denied";
        }
        static async upload(source, directory, ...rest) {
          if (!await this.prepare(source, directory)) return false;
          return super.upload(source, directory, ...rest);
        }
      }
      Display.upload.ktx2PrepareForwardV1 = Display.prepare;
      class Receiver extends Stock {
        static ktx2CanUploadTo(...args) {
          if (abortInGrant) controller.abort();
          return receiverAllowed && permitsRoot(...args);
        }
        static upload(source, directory, file, body, options) {
          calls.push([this, source, directory, file]);
          return super.upload(source, directory, file, body, options);
        }
      }
      Object.setPrototypeOf(picker, Display.prototype);
      picker.sources.data.target = "";
      CONFIG.ux.FilePicker = Receiver;
      const create = nativeUploader(picker);
      const frozen = {...destination, directory: "", path: destination.filename};
      const pending = create(frozen, bytes, undefined, {signal: controller.signal});
      assert.deepEqual(await entered.promise, [Display, "data", ""]);
      assert.deepEqual(calls, []);
      picker.sources.data.target = "tokens";
      if (change === "receiver grant") receiverAllowed = false;
      if (change === "display grant") displayAllowed = false;
      if (change === "GM permission") game.user.can = () => false;
      if (change === "receiver class") CONFIG.ux.FilePicker = class Replacement extends Receiver {};
      if (change === "receiver method") Receiver.upload = () => calls.push("replacement");
      if (change === "preparation method") Display.upload.ktx2PrepareForwardV1 = () => true;
      if (change === "dismissed") controller.abort();
      abortInGrant = change === "abort in final grant";
      release.resolve();
      const reply = await pending;
      if (change === "authorized") {
        assert.deepEqual(posts, [[Stock.uploadURL, "POST", "data", "", frozen.filename]]);
        assert.equal(calls.length, 1);
        const [[writer, source, directory, file]] = calls;
        assert.deepEqual([writer, source, directory, file.name, await file.arrayBuffer()],
          [Receiver, "data", "", frozen.filename, bytes]);
        assert.deepEqual(reply, {status: "created", path: frozen.path});
      } else {
        assert.deepEqual([calls, posts], [[], []]);
        assert.deepEqual(reply, {status: "rejected"});
      }
      assert.equal(picker.target, "tokens");
      assert.deepEqual(requests, []);
    });
  }
});

function forwardingPicker(prepare) {
  const {Stock, picker, calls, requests} = environment();
  class Display extends Stock {
    static upload(...args) { return super.upload(...args); }
  }
  Display.upload.ktx2PrepareForwardV1 = prepare;
  Object.setPrototypeOf(picker, Display.prototype);
  return {create: nativeUploader(picker), calls, requests};
}

test("aborting releases encoded bytes while the forwarding provider stays pending", async () => {
  class EncodedBuffer extends ArrayBuffer {}
  const provider = Promise.withResolvers();
  let preparations = 0;
  const {create, calls, requests} = forwardingPicker(() => { preparations++; return provider.promise; });
  const controller = new AbortController();
  let outcome;
  create(destination, new EncodedBuffer(1024), undefined, {signal: controller.signal}).then(reply => { outcome = reply; });
  assert.equal(preparations, 1);
  assert.equal(queryObjects(EncodedBuffer), 1);
  controller.abort();
  await nextTurn();
  assert.equal(queryObjects(EncodedBuffer), 0);
  assert.deepEqual(outcome, {status: "rejected"});
  assert.deepEqual(getEventListeners(controller.signal, "abort"), []);
  provider.reject(Error("Late provider failure"));
  await nextTurn();
  assert.deepEqual([requests, calls], [[], []]);
});

test("reentrant abort during preparation settles before a provider reply", async () => {
  const controller = new AbortController();
  const provider = Promise.withResolvers();
  const {create, calls} = forwardingPicker(() => { controller.abort(); return provider.promise; });
  let outcome;
  create(destination, bytes, undefined, {signal: controller.signal}).then(reply => { outcome = reply; });
  await nextTurn();
  assert.deepEqual(outcome, {status: "rejected"});
  assert.deepEqual(getEventListeners(controller.signal, "abort"), []);
  provider.resolve(true);
  await nextTurn();
  assert.deepEqual(calls, []);
});

test("preaborted uploads skip the provider, stock transport and direct writer", async () => {
  let preparations = 0;
  const deferred = forwardingPicker(() => { preparations++; return true; });
  const signal = AbortSignal.abort();
  assert.deepEqual(await deferred.create(destination, bytes, undefined, {signal}), {status: "rejected"});
  assert.deepEqual([preparations, deferred.calls, deferred.requests], [0, [], []]);
  for (const stock of [true, false]) {
    const {picker, calls, requests} = environment();
    if (!stock) picker.browse = () => {};
    const reply = await nativeUploader(picker)(destination, bytes, undefined, {signal});
    assert.deepEqual([calls, requests, reply], [[], [], {status: "rejected"}]);
  }
});

test("opaque split override has no conversion writer", () => {
  const {Stock, picker} = environment();
  class Display extends Stock {
    static upload(...args) { return Promise.resolve().then(() => super.upload(...args)); }
  }
  Object.setPrototypeOf(picker, Display.prototype);
  assert.equal(nativeUploader(picker), undefined);
});

test("installed delegating upload freezes and authorizes its receiving provider", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const FilePicker = await installedFilePicker();
  for (const [display, navigate, decision] of [
    ["stock", false, "denied"], ["stock", false, "unknown"], ["stock", false, "allowed"],
    ["inherited", false, "denied"], ["inherited", true, "unknown"], ["inherited", true, "denied"],
    ["inherited", true, "allowed"], ["inherited", false, "replace method before dispatch"],
    ["inherited", false, "replace receiver before dispatch"], ["inherited", false, "replace method during permission"],
    ["inherited", false, "replace receiver during permission"], ["retained", false, "denied"],
    ["forwarding", false, "denied"], ["forwarding", false, "unknown"], ["forwarding", false, "allowed"],
    ["forwarding", true, "denied"], ["forwarding", true, "allowed"], ["forwarding", true, "displayed live only"],
    ["forwarding", false, "replace method before dispatch"], ["forwarding", false, "replace method during permission"],
    ["forwarding", false, "replace receiver during permission"], ["forwarding", false, "replace base during permission"],
    ["forwarding", false, "replace entry during permission"]
  ]) {
    await t.test(`${display}, ${navigate ? "navigated" : "in place"}, ${decision}`, async t => {
      const {picker, calls, requests} = environment(FilePicker);
      foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
      class RootPicker extends FilePicker {
        get canUpload() { return true; }
      }
      const entries = [];
      class ForwardingPicker extends RootPicker {
        static prepare(source, directory) {
          entries.push([this, source, directory]);
          return true;
        }
        static upload(...args) {
          if (this.prepare(args[0], args[1])) return super.upload(...args);
          return false;
        }
      }
      const directory = display === "stock" ? "maps" : "";
      if (display !== "stock") Object.setPrototypeOf(picker, RootPicker.prototype);
      if (display === "forwarding") {
        ForwardingPicker.upload.ktx2PrepareForwardV1 = ForwardingPicker.prepare;
        Object.setPrototypeOf(picker, ForwardingPicker.prototype);
        if (navigate && decision !== "displayed live only") {
          ForwardingPicker.ktx2CanUploadTo = (source, target) => source === "data" && target === directory;
        }
      }
      if (display === "retained") {
        RootPicker.upload = FilePicker.upload;
        t.mock.method(FilePicker, "upload", () => calls.push("patched base method"));
      }
      const grants = new Set([directory]);
      const checks = [];
      class Provider extends FilePicker {
        static ktx2CanUploadTo(source, target) {
          checks.push([this, source, target]);
          if (decision === "replace method during permission") Receiver.upload = replacement;
          if (decision === "replace receiver during permission") CONFIG.ux.FilePicker = Replacement;
          if (decision === "replace base during permission") t.mock.method(RootPicker, "upload", replacement);
          if (decision === "replace entry during permission") ForwardingPicker.upload = replacement;
          return source === "data" && grants.has(target);
        }
      }
      class Receiver extends Provider {
        static upload(source, target, file) {
          calls.push([this, source, target, file.name]);
          return {status: "success", path: [target, file.name].filter(Boolean).join("/")};
        }
      }
      const replacement = () => calls.push("replacement");
      class Replacement extends Receiver { static upload = replacement; }
      CONFIG.ux.FilePicker = Receiver;
      if (decision === "unknown") delete Provider.ktx2CanUploadTo;
      // The visible provider cannot speak for the class receiving the upload.
      picker.ktx2CanUploadTo = () => true;
      picker.sources.data.target = directory;
      assert.equal(picker.canUpload, true);
      const create = nativeUploader(picker);
      if (display === "retained") {
        assert.equal(create, undefined);
        assert.deepEqual([checks, calls, requests], [[], [], []]);
        return;
      }
      if (navigate) picker.sources.data.target = "tokens";
      if (decision === "denied") grants.clear();
      if (decision === "replace method before dispatch") Receiver.upload = replacement;
      if (decision === "replace receiver before dispatch") CONFIG.ux.FilePicker = Replacement;
      const reply = await create({...destination, directory}, bytes);
      const allowed = decision === "allowed";
      assert.deepEqual(entries, display === "forwarding" && allowed ? [[ForwardingPicker, "data", directory]] : []);
      assert.deepEqual(calls, allowed ? [[Receiver, "data", directory, destination.filename]] : []);
      assert.deepEqual(requests, []);
      assert.equal(reply.status, allowed ? "created" : "rejected");
      if (allowed || decision === "denied" || decision.endsWith("during permission")) {
        const check = [Receiver, "data", directory];
        assert.deepEqual(checks, display === "forwarding" && allowed ? [check, check] : [check]);
      }
      assert.equal(picker.target, navigate ? "tokens" : directory);
    });
  }
});

test("configured maps picker shares its directory rule with the installed inherited upload", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const Stock = await installedFilePicker();
  const {picker, requests} = environment(Stock);
  const posts = [];
  t.mock.method(globalThis, "fetch", async (url, {method, body}) => {
    posts.push([url, method, body.get("source"), body.get("target"), body.get("upload").name]);
    return Response.json({status: "success", path: destination.path});
  });
  globalThis._loc = key => key;
  t.after(() => { delete globalThis._loc; });
  class MapsPicker extends Stock {
    static ktx2CanUploadTo(source, directory) { return source === "data" && directory === "maps"; }
    get canUpload() { return super.canUpload && this.constructor.ktx2CanUploadTo(this.activeSource, this.target); }
  }
  Object.setPrototypeOf(picker, MapsPicker.prototype);
  CONFIG.ux.FilePicker = MapsPicker;
  assert.equal(picker.canUpload, true);
  const create = nativeUploader(picker);
  assert.equal(create.measured, false);
  picker.sources.data.target = "tokens";
  assert.equal(picker.canUpload, false);
  assert.deepEqual(await create(destination, bytes), {status: "created", path: destination.path});
  assert.deepEqual(posts, [[Stock.uploadURL, "POST", "data", "maps", destination.filename]]);
  assert.deepEqual(requests, []);
  assert.equal(picker.target, "tokens");
});

test("installed 14.371 picker uses measured transport and rechecks captured package restrictions after navigation", {
  skip: !process.env.FOUNDRY_INSTALL
}, async () => {
  const Stock = await installedFilePicker();
  const {picker, requests} = environment(Stock);
  game.world = {id: "current"};
  const art = {flags: {canUpload: true}};
  game.modules = new Map([["art", art]]);
  const directory = "modules/art/maps";
  const moduleTarget = {...destination, directory, path: directory + "/" + destination.filename};
  picker.sources.data.target = directory;
  assert.equal(picker.canUpload, true);
  const create = nativeUploader(picker);
  assert.equal(create.measured, true);
  art.flags.canUpload = false;
  assert.deepEqual(await create(moduleTarget, bytes), {status: "rejected"});
  picker.sources.data.target = "tokens";
  assert.equal(picker.canUpload, true);
  assert.deepEqual(await create(moduleTarget, bytes), {status: "rejected"});
  picker.sources.data.target = "";
  const root = {...destination, directory: "", path: destination.filename};
  assert.equal(picker.canUpload, false);
  assert.deepEqual(await create(root, bytes), {status: "rejected"});
  picker.activeSource = "public";
  picker.sources.public = {target: ""};
  assert.deepEqual(await create(root, bytes), {status: "rejected"});
  assert.deepEqual(await create({...destination, directory: "worlds/other/maps"}, bytes), {status: "rejected"});
  assert.equal(requests.length, 0);
  art.flags.canUpload = true;
  const pending = create(moduleTarget, bytes);
  assert.equal(requests.length, 1);
  const form = requests[0].body;
  assert.deepEqual([form.get("source"), form.get("target"), form.get("upload").name], ["data", directory, destination.filename]);
  assert.deepEqual([picker.activeSource, picker.target, picker.sources.data.target], ["public", "", ""]);
  requests[0].onerror();
  await pending;
});

test("installed root and prefixed routes accept the adapter multipart for a signed-in GM and deny a restricted user", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const Stock = await installedFilePicker();
  const submissions = ["foundry", ""].map(prefix => {
    const {picker, requests} = environment(Stock);
    const base = prefix ? "/" + prefix : "";
    foundry.utils.getRoute = path => base + "/" + path;
    const create = nativeUploader(picker);
    assert.equal(create.measured, true);
    const deniedReply = create(destination, bytes);
    const pending = create(destination, bytes);
    return {prefix, base, requests, deniedReply, pending};
  });
  // The installed server imports shared libraries that distinguish a browser by
  // the presence of document. Finish building the client requests first.
  delete globalThis.document;
  delete globalThis.location;
  delete globalThis.foundry;
  for (const {prefix, base, requests, deniedReply, pending} of submissions) {
    const world = await foundryWorld(t, "adapter-route", prefix);
    const {default: Files} = await world.load("dist/files/files.mjs");
    config.files = new Files({});
    const folder = join(world.data, destination.directory);
    await mkdir(folder);
    async function post(xhr, cookie) {
      const url = new URL(xhr.url).pathname;
      assert.equal(url, base + "/upload");
      const multipart = new Response(xhr.body);
      const type = multipart.headers.get("content-type");
      const payload = Buffer.from(await multipart.arrayBuffer());
      const reply = await postToFoundry(world.app, url, type, payload, cookie);
      Object.assign(xhr, {status: reply.code, responseURL: xhr.url, response: reply.data});
      xhr.onload();
      return reply;
    }
    const denied = await world.signIn(CONST.USER_ROLES.ASSISTANT, {FILES_UPLOAD: false});
    const refusal = await post(requests[0], denied);
    assert.equal(refusal.code, 403);
    assert.ok(refusal.data.error);
    assert.deepEqual(await deniedReply, {status: "rejected", reason: refusal.data.error});
    assert.deepEqual(await readdir(folder), []);
    const gm = await world.signIn(CONST.USER_ROLES.GAMEMASTER);
    const reply = await post(requests[1], gm);
    assert.equal(reply.code, 200);
    assert.deepEqual(await pending, {status: "created", path: destination.path});
    assert.deepEqual(await readFile(join(world.data, destination.path)), Buffer.from(bytes));
  }
});

test("Tile preflight proves local membership and the actual destination grant with the installed picker",
  {skip: !process.env.FOUNDRY_INSTALL}, async t => {
    const Stock = await installedFilePicker();
    const directory = "maps/GM%20Assets/%2520";
    const current = "maps/GM Assets/%2520/My%25Map.WeBp";
    const member = directory + "/My%25Map.WeBp";
    const upload = {source: "data", directory, filename: "result.ktx2", path: directory + "/result.ktx2"};
    function setup() {
      const {requests} = environment(Stock);
      globalThis.CONST = {FILE_PICKER_PUBLIC_DIRS: ["icons"], IMAGE_FILE_EXTENSIONS: {webp: "image/webp"}};
      foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
      foundry.utils.encodeURL = path => path.split("/").map(encodeURIComponent).join("/");
      Object.assign(game, {ready: true, data: {files: {storages: ["data", "public"]}},
        world: {id: "current"}, modules: new Map()});
      const listings = [];
      game.socket = {emit(event, data, options, reply) {
        listings.push([event, data, options]);
        reply({target: directory, files: [member]});
      }};
      return {requests, listings};
    }
    const resolve = (path = current, allowUpload = true) =>
      resolveTileSource(path, "image", allowUpload, new AbortController().signal);

    await t.test("relative and route-prefixed listings preserve literal escapes and exact returned URLs", async () => {
      for (const prefix of ["", "/foundry"]) {
        for (const listed of [member, prefix + "/" + member]) {
          const {requests} = setup();
          const calls = [];
          foundry.utils.getRoute = path => prefix + "/" + path;
          game.socket.emit = (event, data, options, reply) => {
            calls.push([event, data, options]);
            reply({target: directory, files: ["elsewhere/My%25Map.WeBp", listed]});
          };
          const result = await resolve();
          assert.deepEqual([result.path, result.name, result.source, result.directory, result.createSibling?.measured],
            [listed, "My%Map.WeBp", "data", directory, true]);
          assert.deepEqual(calls, [["manageFiles", {action: "browseFiles", storage: "data", target: directory}, {wildcard: false}]]);
          assert.deepEqual(requests, []);
        }
      }
    });

    await t.test("absolute, public, pattern, ambiguous and non-writable paths fail before browse", async () => {
      const {requests, listings} = setup();
      for (const path of ["", "map.png", "/maps/a.webp", "//host/a.webp", "https://host/a.webp", "s3://bucket/a.webp",
        "data:text.webp", "https%3Ahost/a.webp", "icons/a.webp", "%69cons/a.webp", "maps/a%2Fb.webp", "maps/%5Cb.webp",
        "maps/%2e%2e/a.webp", "maps/./a.webp", "maps//a.webp", "maps/a%3Fb.webp", "maps/a.webp#x", "maps/a%z.webp",
        "maps/%00x.webp", "maps/*.webp", "maps/{a,b}.webp", "maps/[ab].webp", "maps/@(a).webp", "a.webp",
        "%6dodules/private/a.webp", "systems/a.webp", "worlds/other/a.webp"]) assert.ok((await resolve(path)).error, path);
      assert.ok((await resolve(current, false)).error);
      for (const denied of ["FILES_BROWSE", "FILES_UPLOAD"]) {
        game.user.can = perm => perm !== denied;
        assert.ok((await resolve()).error);
      }
      game.user.isGM = false;
      assert.ok((await resolve()).error);
      assert.deepEqual([requests, listings], [[], []]);
    });

    await t.test("missing, duplicate, wrong directory, remote and failed listings never return a writer", async () => {
      const {requests} = setup();
      for (const listing of [{target: directory, files: []}, {target: directory, files: [member, "/foundry/" + member]},
        {target: "", files: [member]}, {target: "maps/other", files: [member]}, {target: directory, files: {}},
        {target: directory, files: ["other/My%25Map.WeBp", "//cdn/" + member, "https://other/" + member]},
        {error: "permission denied"}]) {
        game.socket.emit = (_event, _data, _options, reply) => reply(listing);
        assert.equal((await resolve()).error, "sourceUnavailable");
      }
      assert.deepEqual(requests, []);
    });

    await t.test("custom writer needs known local browse and explicit grant at preflight and dispatch", async () => {
      for (const change of ["none", "class", "method", "grant", "grant throws", "GM", "browse permission"]) {
        const {requests} = setup();
        const calls = [];
        class Custom extends Stock {
          static ktx2CanUploadTo(source, folder) { return source === "data" && folder === directory; }
          static upload(...args) { calls.push(args); return {status: "success", path: upload.path}; }
        }
        CONFIG.ux.FilePicker = Custom;
        const {createSibling} = await resolve();
        assert.equal(typeof createSibling, "function");
        assert.deepEqual(calls, []);
        if (change === "class") CONFIG.ux.FilePicker = Stock;
        if (change === "method") Custom.upload = () => assert.fail();
        if (change === "grant") Custom.ktx2CanUploadTo = () => false;
        if (change === "grant throws") Custom.ktx2CanUploadTo = () => { throw Error("permission unavailable"); };
        if (change === "GM") game.user = {...game.user};
        if (change === "browse permission") game.user.can = key => key !== "FILES_BROWSE";
        assert.equal((await createSibling(upload, bytes)).status, change === "none" ? "created" : "rejected");
        assert.equal(calls.length, change === "none" ? 1 : 0);
        assert.deepEqual(requests, []);
      }
      const {listings} = setup();
      for (const unsupported of [class extends Stock {}, class extends Stock {
        static browse() { throw Error("unknown storage"); }
        static ktx2CanUploadTo() { return true; }
      }, class {}, class extends Stock { static ktx2CanUploadTo() { return false; } }]) {
        CONFIG.ux.FilePicker = unsupported;
        assert.equal((await resolve()).error, "writeUnavailable");
        assert.equal(CONFIG.ux.FilePicker, unsupported);
      }
      CONFIG.ux.FilePicker = class extends Stock {
        get canUpload() { return true; }
        static ktx2CanUploadTo() { return true; }
      };
      assert.equal((await resolve("modules/private/tile.webp")).error, "writeUnavailable");
      assert.deepEqual(listings, []);
    });
    await t.test("Tile browse deadline releases the abort listener before the late socket reply", async t => {
      const {requests} = setup();
      let reply;
      game.socket.emit = (_event, _data, _options, callback) => { reply = callback; };
      t.mock.timers.enable({apis: ["setTimeout"]});
      const controller = new AbortController();
      let result;
      const pending = resolveTileSource(current, "image", true, controller.signal).then(value => { result = value; });
      try {
        t.mock.timers.tick(15_001);
        await nextTurn();
        assert.deepEqual(result, {error: "browseTimeout"});
        assert.equal(getEventListeners(controller.signal, "abort").length, 0);
        reply({target: directory, files: [member]});
        await pending;
        assert.deepEqual(requests, []);
      } finally {
        controller.abort();
        await pending.catch(() => {});
      }
    });
    await t.test("writer changed while awaiting static browse and abandoned replies cannot open a dialog", async () => {
      setup();
      let reply;
      game.socket.emit = (_event, _data, _options, callback) => { reply = callback; };
      const pending = resolve();
      CONFIG.ux.FilePicker = class extends Stock {};
      reply({target: directory, files: [member]});
      assert.equal((await pending).error, "writeUnavailable");
      CONFIG.ux.FilePicker = Stock;
      const controller = new AbortController();
      const abandoned = resolveTileSource(current, "image", true, controller.signal);
      controller.abort();
      await assert.rejects(abandoned, {name: "AbortError"});
      reply({target: directory, files: [member]});
    });
  });
