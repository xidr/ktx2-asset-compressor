import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {mkdir, readFile, readdir} from "node:fs/promises";
import {join} from "node:path";
import {test} from "node:test";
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
      return {status: "success", path: destination.path};
    }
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
    [200, null, "load"], [200, [], "load"], [200, {path: destination.path}, "load"],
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

test("configured, captured and patched pickers retain their own upload authority", async () => {
  for (const change of ["configured", "captured", "upload", "url", "storage", "browse", "instance", "foreign", "build"]) {
    const {picker, Stock, requests, calls} = environment();
    class Custom extends Stock {
      static upload(...args) { calls.push({writer: this, args}); return false; }
    }
    let writer = Stock;
    if (change === "configured") CONFIG.ux.FilePicker = writer = Custom;
    if (change === "captured") { Object.setPrototypeOf(picker, Custom.prototype); writer = Custom; }
    if (change === "upload") Stock.upload = Custom.upload;
    if (change === "url") Object.defineProperty(Stock, "uploadURL", {get: () => "/module-endpoint"});
    if (change === "storage") Stock.browse = async () => ({files: []});
    if (change === "browse") picker.browse = async () => ({files: []});
    if (change === "instance") Object.defineProperty(picker, "source", {get: () => ({target: "maps"})});
    if (change === "foreign") foundry.utils.getRoute = () => "https://storage.example/upload";
    if (change === "build") game.release.build++;
    const create = nativeUploader(picker);
    assert.equal(create.measured, false, change);
    await create(destination, bytes);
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

test("installed 14.371 picker uses measured transport and rechecks captured package restrictions after navigation", {
  skip: !process.env.FOUNDRY_INSTALL
}, async () => {
  const source = await readFile(join(process.env.FOUNDRY_INSTALL, "client/applications/apps/file-picker.mjs"), "utf8");
  // Load the installed class body without Foundry's application/DOM imports.
  const Stock = new Function("ApplicationV2", "HandlebarsApplicationMixin", "SearchFilter", "FILE_PICKER_PUBLIC_DIRS",
    source.replace(/^import .*?;$/gm, "").replace("export default class", "return class"))(class {}, base => base, class {}, []);
  const {picker, requests} = environment(Stock);
  game.world = {id: "current"};
  const create = nativeUploader(picker);
  assert.equal(create.measured, true);
  picker.sources.data.target = "";
  const root = {...destination, directory: "", path: destination.filename};
  assert.equal(picker.canUpload, false);
  assert.deepEqual(await create(root, bytes), {status: "rejected"});
  picker.activeSource = "public";
  picker.sources.public = {target: ""};
  assert.deepEqual(await create(root, bytes), {status: "rejected"});
  assert.deepEqual(await create({...destination, directory: "worlds/other/maps"}, bytes), {status: "rejected"});
  const pending = create(destination, bytes);
  assert.equal(requests.length, 1);
  requests[0].onerror();
  await pending;
});

test("installed root and prefixed routes accept the adapter multipart for a signed-in GM and deny a restricted user", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const submissions = ["foundry", ""].map(prefix => {
    const {picker, requests} = environment();
    const base = prefix ? "/" + prefix : "";
    foundry.utils.getRoute = path => base + "/" + path;
    const pending = nativeUploader(picker)(destination, bytes);
    const [xhr] = requests;
    return {prefix, base, xhr, pending};
  });
  // The installed server imports shared libraries that distinguish a browser by
  // the presence of document. Finish building both client requests first.
  delete globalThis.document;
  delete globalThis.location;
  delete globalThis.foundry;
  for (const {prefix, base, xhr, pending} of submissions) {
    const url = new URL(xhr.url).pathname;
    assert.equal(url, base + "/upload");
    const multipart = new Response(xhr.body);
    const type = multipart.headers.get("content-type");
    const payload = Buffer.from(await multipart.arrayBuffer());
    const world = await foundryWorld(t, "adapter-route", prefix);
    const {default: Files} = await world.load("dist/files/files.mjs");
    config.files = new Files({});
    const folder = join(world.data, destination.directory);
    await mkdir(folder);
    const denied = await world.signIn(CONST.USER_ROLES.ASSISTANT, {FILES_UPLOAD: false});
    assert.equal((await postToFoundry(world.app, url, type, payload, denied)).code, 403);
    assert.deepEqual(await readdir(folder), []);
    const gm = await world.signIn(CONST.USER_ROLES.GAMEMASTER);
    const reply = await postToFoundry(world.app, url, type, payload, gm);
    assert.equal(reply.code, 200);
    Object.assign(xhr, {status: reply.code, responseURL: xhr.url, response: reply.data});
    xhr.onload();
    assert.deepEqual(await pending, {status: "created", path: destination.path});
    assert.deepEqual(await readFile(join(world.data, destination.path)), Buffer.from(bytes));
  }
});
