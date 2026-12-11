import assert from "node:assert/strict";
import {mkdir, readdir, readFile, stat, writeFile} from "node:fs/promises";
import {createServer, request} from "node:http";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {execFileSync} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
import {once} from "node:events";
import {join} from "node:path";
import {test} from "node:test";
import {fixture, loadInstalledFilePicker} from "./picker-fixture.mjs";
import {foundryWorld} from "./foundry-world-fixture.mjs";
import {webp, etc1s} from "./texture-fixtures.mjs";

const folder = "GM Assets";
const directory = encodeURIComponent(folder);
const sourceName = "Café 50%!.WeBp";
const source = `${directory}/${encodeURIComponent(sourceName)}`;
const plain = "Café 50%!.ktx2";

// Exercise the installed FilePicker and the module transport from the tile UI shell.
async function openPicker(t, {origin, data, root, signIn, basePath}, {role, permissions, id, diskName = sourceName, target = folder, captureBody = true}) {
  const directory = encodeURIComponent(target);
  const filePath = join(data, target, diskName);
  const source = config.files.storages.data.toClientPath(filePath, data);
  // FilePicker derives the row name by decoding the last segment of the listing URL.
  const name = decodeURIComponent(source.split("/").pop());
  const page = await fixture(t, {origin, isGM: role >= CONST.USER_ROLES.ASSISTANT});
  const cookie = await signIn(role, permissions);
  await page.context().addCookies([{url: origin, name: "session", value: cookie.slice("session=".length)}]);
  const uploads = [];
  if (captureBody) await page.route(origin + basePath + "/upload", async route => {
    const request = route.request();
    const body = request.postDataBuffer();
    const headers = request.headers();
    const form = await new Response(body, {headers: {"content-type": headers["content-type"]}}).formData();
    const file = form.get("upload");
    const reply = request.response().then(async response => ({
      code: response.status(), data: await response.json(),
      authenticated: (await request.allHeaders()).cookie?.split("; ").includes(cookie)
    }));
    uploads.push({bytes: Buffer.from(await file.arrayBuffer()), filename: file.name, reply,
      transport: request.resourceType(),
      keys: [...form.keys()], storage: form.get("source"), target: form.get("target"), type: file.type});
    await route.continue();
  });
  const reads = [];
  await page.route(url => url.pathname === "/" + source, async route => {
    reads.push(route.request().url());
    await route.fulfill({contentType: "image/webp", body: await readFile(filePath)});
  });
  await loadInstalledFilePicker(page, root);
  // The UI shell and socket transport are fixtures. The listing comes from the same
  // local backend that processed the upload, with Foundry's own encoded client paths.
  await page.exposeFunction("listAssets", (target, options) => config.files.storages.data.getFiles({target, ...options}));
  await page.evaluate(async ({directory, source, id, name, basePath}) => {
    window._loc = key => key;
    foundry.utils.getRoute = path => basePath + "/" + path;
    foundry.utils.HttpError = class extends Error {};
    game.user.id = id;
    game.socket = {emit(event, {target}, options, callback) {
      if (event !== "manageFiles") throw Error("Unexpected socket event");
      listAssets(target, options).then(callback);
    }};
    game.user.can = permission => permission === "FILES_UPLOAD";
    game.data = {files: {storages: ["data"]}};
    window.CONST = {IMAGE_FILE_EXTENSIONS: {webp: "image/webp", ktx2: "image/ktx2"}};
    const element = picker.element;
    window.picker = new CONFIG.ux.FilePicker({type: "image", allowUpload: true});
    fieldA.picker = picker;
    picker.element = element;
    picker.sources.data.target = directory;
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
  }, {directory, source, id, name, basePath});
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

async function listen(t, handler) {
  const server = createServer(handler).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  return `http://127.0.0.1:${server.address().port}`;
}

async function startWorld(t, routePrefix) {
  const world = await foundryWorld(t, "uuid-upload-test", routePrefix);
  const {default: Files} = await world.load("dist/files/files.mjs");
  config.files = new Files({});
  world.origin = await listen(t, world.app);
  return world;
}

test("14.371 tile conversions upload once through the prefixed native endpoint to isolated local User Data", {
  skip: !process.env.FOUNDRY_INSTALL && "set FOUNDRY_INSTALL to the 14.371 application directory"
}, async t => {
  const world = await startWorld(t, "foundry");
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
  await b.page.getByLabel("Preset").selectOption("etc1s");
  await Promise.all(jobs.map(submit));
  for (const [i, job] of jobs.entries()) {
    await waitForResult(job, /^Saved /);
    assert.equal(job.uploads.length, 1);
    const [{bytes, filename, transport, keys, storage, target, type}] = job.uploads;
    const reply = await job.uploads[0].reply;
    assert.deepEqual([transport, reply.authenticated, keys, storage, target, type],
      ["xhr", true, ["source", "target", "upload"], "data", directory, "image/ktx2"]);
    const path = `${directory}/${encodeURIComponent(names[i])}`;
    assert.equal(filename, names[i]);
    assert.equal(reply.data.status, "success");
    assert.equal(reply.data.path, path);
    assert.equal(await result(job).textContent(), `Saved ${path} (${bytes.length / 1_000_000} MB).`);
    await job.page.waitForFunction(path => fieldA.value === path && picker.result?.files.includes(path), path);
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

  const player = await openPicker(t, world, {role: CONST.USER_ROLES.PLAYER, id: "player"});
  assert.equal(await player.page.locator("#picker [data-test-source] button").count(), 0);
  assert.deepEqual(player.uploads, []);
  assert.equal(await player.page.evaluate(() => fieldA.value), source);

  // A stale eligible UI can still be open when the server denies upload permission.
  const denied = await openPicker(t, world, {role: CONST.USER_ROLES.ASSISTANT, permissions: {FILES_UPLOAD: false}, id: "assistant"});
  await preview(denied);
  await submit(denied);
  await waitForResult(denied, /reject/i);
  assert.equal(denied.uploads.length, 1);
  const [deniedUpload] = denied.uploads;
  const refusal = await deniedUpload.reply;
  assert.deepEqual([deniedUpload.transport, refusal.code], ["xhr", 403]);
  assert.ok(refusal.data.error);
  assert.equal(await result(denied).textContent(), `Upload rejected. ${refusal.data.error}`);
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

test("installed stock promise fallback reports the frozen path after a 504 following storage", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const world = await startWorld(t, "foundry");
  const location = join(world.data, folder);
  await mkdir(location);
  await writeFile(join(location, sourceName), webp);
  const job = await openPicker(t, world, {role: CONST.USER_ROLES.GAMEMASTER, id: "gmFallback", captureBody: false});
  const {page} = job;
  await page.evaluate(() => {
    window.effects = {uuids: 0, refreshes: 0, selections: 0, saves: 0};
    const uuid = crypto.randomUUID.bind(crypto);
    crypto.randomUUID = () => { effects.uuids++; return uuid(); };
    // A customized listing selects the public promise transport with the installed upload method intact.
    const Stock = picker.constructor;
    const browse = Stock.browse;
    Stock.browse = function(...args) { effects.refreshes++; return browse.apply(this, args); };
    const select = picker.callback;
    picker.callback = (...args) => { effects.selections++; return select(...args); };
    fieldB.value = "other.webp";
    fieldA.form.addEventListener("submit", event => { event.preventDefault(); effects.saves++; });
  });
  const name = await preview(job);
  const path = directory + "/" + encodeURIComponent(name);
  assert.match(await page.locator("[data-upload-warning]").textContent(), /progress unavailable/i);
  assert.ok(await page.locator('input[name="useField"]').isChecked());
  const posts = [];
  await page.route(world.origin + world.basePath + "/upload", async route => {
    const req = route.request();
    const form = await new Response(req.postDataBuffer(), {headers: req.headers()}).formData();
    const file = form.get("upload");
    const upstream = await route.fetch();
    posts.push({method: req.method(), transport: req.resourceType(), status: upstream.status(),
      path: (await upstream.json()).path, filename: file.name, bytes: Buffer.from(await file.arrayBuffer())});
    // The local backend has finished writing. Only the gateway reply reaches FilePicker.upload.
    await page.evaluate(() => { picker.sources.data.target = "tokens"; render(); });
    await route.fulfill({status: 504, json: {error: "Gateway timeout"}});
  });
  await submit(job);
  await waitForResult(job, /^Creation unconfirmed\./);
  assert.equal(await result(job).textContent(), `Creation unconfirmed. Check ${path} in the File Picker.`);
  assert.equal(await page.getByRole("alert").textContent(), "Gateway timeout");
  assert.ok(await page.getByRole("button", {name: "Convert", exact: true}).isDisabled());
  await page.locator("dialog form").evaluate(form => form.requestSubmit());
  assert.equal(posts.length, 1);
  const [{bytes, ...dispatch}] = posts;
  assert.deepEqual(dispatch, {method: "POST", transport: "fetch", status: 200, path, filename: name});
  assert.deepEqual(await page.evaluate(() => [effects, picker.target, fieldA.value, fieldB.value]),
    [{uuids: 1, refreshes: 0, selections: 0, saves: 0}, "tokens", source, "other.webp"]);
  assert.deepEqual((await readdir(location)).sort(), [sourceName, name].sort());
  assert.deepEqual(await readFile(join(location, sourceName)), webp);
  assert.deepEqual(bytes.subarray(0, 12), etc1s.subarray(0, 12));
  assert.deepEqual(await readFile(join(location, name)), bytes);
});

test("stock upload uses the authenticated root route when Foundry has no prefix", {
  skip: !process.env.FOUNDRY_INSTALL
}, async t => {
  const world = await startWorld(t, "");
  await mkdir(join(world.data, folder));
  await writeFile(join(world.data, folder, sourceName), webp);
  const job = await openPicker(t, world, {role: CONST.USER_ROLES.GAMEMASTER, id: "gmRoot"});
  const name = await preview(job);
  await submit(job);
  await waitForResult(job, /^Saved /);
  assert.equal(job.uploads.length, 1);
  const [upload] = job.uploads;
  const reply = await upload.reply;
  assert.deepEqual([upload.transport, reply.authenticated], ["xhr", true]);
  assert.deepEqual(await readFile(join(world.data, folder, name)), upload.bytes);
  const path = reply.data.path;
  await job.page.waitForFunction(path => fieldA.value === path, path);
});

async function hashFile(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

test("slow native upload advances for over two minutes and confirms the 208.3 MiB raw qualification output", {
  skip: !process.env.FOUNDRY_INSTALL || process.env.KTX2_SLOW_UPLOAD !== "1", timeout: 900_000
}, async t => {
  const world = await startWorld(t, "foundry");
  const backend = world.origin;
  const posts = [];
  // Backpressure on the incoming socket limits actual browser transmission.
  // Forward the original session, multipart boundary and bytes to Foundry.
  world.origin = await listen(t, async (incoming, response) => {
    // The qualification writer produces the original fixed-size payload even for flat artwork.
    if (incoming.url === "/scripts/encoder-strips.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(new URL("./qualification/compact/encoder-strips.js", import.meta.url)));
    }
    if (["/scripts/encoder-ktx2.js", "/vendor/zstd-codec/zstd-codec-binding-wasm.js"].includes(incoming.url)) {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(new URL(".." + incoming.url, import.meta.url)));
    }
    if (incoming.method !== "POST" || incoming.url !== "/foundry/upload") {
      response.writeHead(404).end();
      return;
    }
    const post = {signedIn: /(?:^|; )session=/.test(incoming.headers.cookie ?? "")};
    posts.push(post);
    const upstream = request(backend + incoming.url, {method: "POST", headers: incoming.headers}, reply => {
      post.status = reply.statusCode;
      const chunks = [];
      reply.on("data", chunk => chunks.push(chunk));
      reply.on("end", () => { post.reply = JSON.parse(Buffer.concat(chunks).toString()); });
      response.writeHead(reply.statusCode, reply.headers);
      reply.pipe(response);
    });
    upstream.on("error", error => response.destroy(error));
    try {
      for await (const chunk of incoming) {
        await delay(chunk.length / (1.3 * 1024 * 1024) * 1000);
        if (!upstream.write(chunk)) await once(upstream, "drain");
      }
      upstream.end();
    } catch (error) {
      upstream.destroy(error);
    }
  });

  const location = join(world.data, folder);
  await mkdir(location);
  const original = join(location, sourceName);
  execFileSync("python3", ["tests/qualification/make-webp.py", "12800", "12800", original]);
  const sourceHash = await hashFile(original);
  const job = await openPicker(t, world, {role: CONST.USER_ROLES.GAMEMASTER, id: "slowGM", captureBody: false});
  const {page} = job;
  await page.evaluate(() => {
    // The row captures the callback identity when preview opens the dialog.
    window.fieldCalls = 0;
    const apply = picker.callback;
    picker.callback = (...args) => { ++window.fieldCalls; return apply(...args); };
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", ({data}) => {
          if (data.type === "inspect") window.dimensions = [data.inspection.width, data.inspection.height];
          if (data.type !== "encode" || !data.bytes) return;
          window.payloadSize = data.bytes.byteLength;
          window.payloadHash = crypto.subtle.digest("SHA-256", data.bytes)
            .then(buffer => Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, "0")).join(""));
        });
      }
    };
  });
  const name = await preview(job);
  await page.waitForFunction(() => !document.querySelector('[data-action="convert"]').disabled, null, {timeout: 60_000});
  assert.equal(await page.locator("[data-upload-warning]").count(), 0);
  assert.equal(await page.getByLabel("Preset").inputValue(), "uastc-zstd");
  assert.ok(await page.getByLabel("Mipmaps").isChecked());
  const path = directory + "/" + encodeURIComponent(name);
  await page.evaluate(() => {
    window.stages = [];
    const status = document.querySelector('[role="status"]');
    new MutationObserver(() => {
      const message = status.textContent;
      if (message !== stages.at(-1)?.message) stages.push({message, time: performance.now(), field: fieldA.value});
    }).observe(status, {childList: true, subtree: true});
  });
  // Release DevTools interception before sending. The proxy also serves the
  // worker's final lazy script import; the encoder and network use real clocks.
  await page.unrouteAll({behavior: "wait"});
  await page.context().unrouteAll({behavior: "wait"});
  const replies = [];
  page.on("response", reply => {
    if (reply.url() === world.origin + "/foundry/upload") replies.push(reply);
  });
  await submit(job);
  await page.waitForFunction(() => document.querySelector("dialog progress").hidden, null, {timeout: 840_000});
  assert.match(await result(job).textContent(), /^Saved /);
  assert.equal(replies.length, 1);
  const [response] = replies;
  assert.equal(response.request().resourceType(), "xhr");
  assert.equal(posts[0].reply.path, path);
  await page.waitForFunction(path => fieldA.value === path && picker.result?.files.includes(path), path);
  const evidence = await page.evaluate(async () => ({
    stages, size: payloadSize, sha256: await payloadHash, fieldCalls
  }));
  assert.equal(posts.length, 1);
  assert.ok(posts[0].signedIn);
  assert.equal(posts[0].status, 200);
  const {stages, size, sha256} = evidence;
  assert.deepEqual(await page.evaluate(() => dimensions), [12800, 12800]);
  assert.equal(size, 218_454_192);
  assert.equal((await stat(join(location, name))).size, size);
  assert.equal(await hashFile(join(location, name)), sha256);
  assert.equal(await hashFile(original), sourceHash);
  assert.deepEqual((await readdir(location)).sort(), [sourceName, name].sort());
  assert.equal(evidence.fieldCalls, 1);
  const transfer = stages.filter(s => /^Uploading KTX2 — \d+%$/.test(s.message));
  const percents = transfer.map(s => Number(s.message.match(/(\d+)%/)[1]));
  assert.ok(transfer.length > 2);
  assert.deepEqual(percents, [...percents].sort((a, b) => a - b));
  assert.ok(transfer.at(-1).time - transfer[0].time > 120_000);
  assert.ok(stages.some(s => s.message.startsWith("Encoding KTX2")));
  assert.ok(stages.some(s => s.message === "Waiting for Foundry to confirm…" && s.field === source));
  assert.ok(stages.every(s => s.message.startsWith("Saved ") || s.field === source));
  assert.equal(await result(job).textContent(), `Saved ${path} (${(size / 1_000_000).toFixed(2)} MB).`);
  t.diagnostic(`${size} bytes, ${Math.round((transfer.at(-1).time - transfer[0].time) / 1000)}s advancing, SHA-256 ${sha256}`);
});
