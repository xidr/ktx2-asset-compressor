import assert from "node:assert/strict";
import {mkdir, readdir, readFile, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {once} from "node:events";
import {join} from "node:path";
import {test} from "node:test";
import {fixture} from "./picker-fixture.mjs";
import {foundryWorld} from "./foundry-world-fixture.mjs";
import {webp, etc1s} from "./texture-fixtures.mjs";

const folder = "GM Assets";
const directory = encodeURIComponent(folder);
const sourceName = "Café 50%!.WeBp";
const source = `${directory}/${encodeURIComponent(sourceName)}`;
const plain = "Café 50%!.ktx2";

// The picker UI is the project's Chromium tile fixture. Load the installed FilePicker
// class for its actual upload, FormData, fetch, reply handling and browse methods.
async function openPicker(t, {origin, data, root, signIn}, {role, permissions, id, diskName = sourceName, target = folder}) {
  const directory = encodeURIComponent(target);
  const filePath = join(data, target, diskName);
  const source = config.files.storages.data.toClientPath(filePath, data);
  // FilePicker derives the row name by decoding the last segment of the listing URL.
  const name = decodeURIComponent(source.split("/").pop());
  const page = await fixture(t, {origin});
  const cookie = await signIn(role, permissions);
  await page.context().addCookies([{url: origin, name: "session", value: cookie.slice("session=".length)}]);
  const uploads = [];
  await page.route("**/foundry/upload", async route => {
    const request = route.request();
    const body = request.postDataBuffer();
    const headers = await request.allHeaders();
    const form = await new Response(body, {headers: {"content-type": headers["content-type"]}}).formData();
    const file = form.get("upload");
    const reply = request.response().then(async response => ({code: response.status(), data: await response.json()}));
    uploads.push({bytes: Buffer.from(await file.arrayBuffer()), filename: file.name, reply});
    await route.continue();
  });
  const reads = [];
  await page.route(url => url.pathname === "/" + source, async route => {
    reads.push(route.request().url());
    await route.fulfill({contentType: "image/webp", body: await readFile(filePath)});
  });
  await page.route("**/client/applications/apps/file-picker.mjs", route => route.fulfill({
    contentType: "text/javascript", path: join(root, "client/applications/apps/file-picker.mjs")
  }));
  // The UI shell and socket transport are fixtures. The listing comes from the same
  // local backend that processed the upload, with Foundry's own encoded client paths.
  await page.exposeFunction("listAssets", (target, options) => config.files.storages.data.getFiles({target, ...options}));
  await page.evaluate(async ({directory, source, id, name}) => {
    const imports = {
      "/client/applications/api/application.mjs": "data:text/javascript,export default class {}",
      "/client/applications/api/handlebars-application.mjs": "data:text/javascript,export default base=>base",
      "/client/applications/ux/search-filter.mjs": "data:text/javascript,export default class {}",
      "@common/constants.mjs": "data:text/javascript,export const FILE_PICKER_PUBLIC_DIRS=[]"
    };
    const map = document.createElement("script");
    map.type = "importmap";
    map.textContent = JSON.stringify({imports});
    document.head.append(map);
    const {default: FilePicker} = await import("/client/applications/apps/file-picker.mjs");
    window.CONFIG = {ux: {FilePicker}};
    window._loc = key => key;
    foundry.utils.getRoute = path => `/foundry/${path}`;
    foundry.utils.HttpError = class extends Error {};
    game.user.id = id;
    game.socket = {emit(event, {target}, options, callback) {
      if (event !== "manageFiles") throw Error("Unexpected socket event");
      listAssets(target, options).then(callback);
    }};
    picker.constructor = FilePicker;
    picker.target = directory;
    picker.rendered = true;
    picker.render = window.render;
    picker.callback = (path, app) => {
      if (app !== fieldA.picker) throw Error("Unexpected picker");
      fieldA.value = path;
    };
    fieldA.value = source;
    const row = picker.element.querySelector('[data-name="An Inn.WeBp"]');
    row.dataset.name = name;
    row.textContent = name;
    row.dataset.path = source;
    row.dataset.testSource = "";
    render();
  }, {directory, source, id, name});
  return {page, uploads, reads, name, target, source};
}

async function preview({page, name, target}) {
  await page.locator("#picker [data-test-source] button").click();
  const display = await page.locator('dd[data-path="sibling"]').textContent();
  const prefix = target + "/" + name.slice(0, -5) + "-";
  // The dialog template parses HTML, which normalizes carriage returns in text.
  assert.equal(display.slice(0, -41), prefix.replace(/\r\n?/g, "\n"));
  assert.match(display.slice(-41), /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.ktx2$/i);
  return display.slice(target.length + 1);
}

const submit = ({page}) => page.getByRole("button", {name: "Convert", exact: true}).click();
const result = ({page}) => page.locator('[role="status"]');
async function waitForResult(job, pattern) {
  await job.page.waitForFunction(() => document.querySelector("dialog progress")?.hidden
    && document.querySelector('[role="status"]')?.textContent);
  assert.match(await result(job).textContent(), pattern);
}

test("14.371 tile conversions upload once through native FilePicker to isolated local User Data", {
  skip: !process.env.FOUNDRY_INSTALL && "set FOUNDRY_INSTALL to the 14.371 application directory"
}, async t => {
  const world = await foundryWorld(t, "uuid-upload-test");
  const {default: Files} = await world.load("dist/files/files.mjs");
  config.files = new Files({});
  const server = createServer(world.app).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  world.origin = `http://127.0.0.1:${server.address().port}`;
  const location = join(world.data, folder);
  await mkdir(location);
  await writeFile(join(location, sourceName), webp);
  await writeFile(join(location, plain), etc1s);
  async function checkSources() {
    assert.deepEqual(await readFile(join(location, sourceName)), webp);
    assert.deepEqual(await readFile(join(location, plain)), etc1s);
  }
  const role = CONST.USER_ROLES.GAMEMASTER;
  const [a, b] = await Promise.all(["gmA", "gmB"].map(id => openPicker(t, world, {role, id})));
  const jobs = [a, b];
  const names = await Promise.all(jobs.map(preview));
  assert.notEqual(names[0], names[1]);
  await b.page.getByLabel("Preset").selectOption("uastc");
  await Promise.all(jobs.map(submit));
  for (const [i, job] of jobs.entries()) {
    await waitForResult(job, /^Saved /);
    assert.equal(job.uploads.length, 1);
    const [{bytes, filename}] = job.uploads;
    const reply = await job.uploads[0].reply;
    const path = `${directory}/${encodeURIComponent(names[i])}`;
    assert.equal(filename, names[i]);
    assert.equal(reply.data.status, "success");
    assert.equal(reply.data.path, path);
    assert.equal(await result(job).textContent(), `Saved ${path} (${bytes.length} bytes).`);
    assert.equal(await job.page.evaluate(() => fieldA.value), path);
    assert.ok((await job.page.evaluate(() => picker.result.files)).includes(path));
    assert.deepEqual(await readFile(join(location, filename)), bytes);
  }
  assert.notDeepEqual(a.uploads[0].bytes, b.uploads[0].bytes);
  await checkSources();

  await a.page.getByRole("button", {name: "Close", exact: true}).click();
  const occupied = await preview(a);
  await writeFile(join(location, occupied), b.uploads[0].bytes);
  const before = (await readdir(location)).sort();
  await submit(a);
  await waitForResult(a, /reject/i);
  assert.equal(a.uploads.length, 2);
  assert.match((await a.uploads[1].reply).data.error, /overwrite/i);
  assert.deepEqual(await readFile(join(location, occupied)), b.uploads[0].bytes);
  assert.equal(await a.page.evaluate(() => fieldA.value), (await a.uploads[0].reply).data.path);
  assert.deepEqual((await readdir(location)).sort(), before);
  await checkSources();

  // A stale eligible UI can still be open when the server denies upload permission.
  const denied = await openPicker(t, world, {role: CONST.USER_ROLES.ASSISTANT, permissions: {FILES_UPLOAD: false}, id: "assistant"});
  await preview(denied);
  await submit(denied);
  await waitForResult(denied, /reject/i);
  assert.equal(denied.uploads.length, 1);
  assert.equal((await denied.uploads[0].reply).code, 403);
  assert.equal(await denied.page.evaluate(() => fieldA.value), source);
  assert.deepEqual((await readdir(location)).sort(), before);
  await checkSources();

  const target = "maps";
  const assets = join(world.data, target);
  await mkdir(assets);
  for (const diskName of ['An"Inn.WeBp', "An\rInn.WeBp", "An\nInn.WeBp", "An\\Inn.WeBp", "An%2FInn.WeBp"]) {
    await writeFile(join(assets, diskName), webp);
    const filesBefore = (await readdir(assets)).sort();
    const job = await openPicker(t, world, {role, id: "gmUnsupported", diskName, target});
    await preview(job);
    assert.ok(await job.page.getByRole("button", {name: "Convert", exact: true}).isDisabled());
    assert.match(await job.page.locator("[data-upload-warning]").textContent(), /rename the WebP/i);
    await job.page.locator("dialog form").evaluate(form => form.requestSubmit());
    assert.equal(await result(job).textContent(), "");
    assert.ok(await job.page.locator("dialog progress").isHidden());
    await job.page.getByRole("button", {name: "Close", exact: true}).click();
    assert.equal(await job.page.evaluate(() => fieldA.value), job.source);
    assert.deepEqual(job.reads, []);
    assert.deepEqual(job.uploads, []);
    assert.deepEqual(await readFile(join(assets, diskName)), webp);
    assert.deepEqual((await readdir(assets)).sort(), filesBefore);
  }
});
