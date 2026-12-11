import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";

const install = process.env.FOUNDRY_INSTALL;
const fixture = install && (await import("./picker-fixture.mjs")).fixture;
const src = "maps/Old%20Hall-5322e0cc-eda5-425d-a772-f891a6dad7cb.ktx2";
const legacyOptions = {preset: "uastc", mipmaps: false, useField: false};

// Generated once with encodePixels from `git show 08a9583:scripts/encoder-worker.js`
// and that revision's vendor/basis-universal v2_50. Single-pass arguments were
// (basis, {width: 8, height: 4, data}, "uastc", false). Each RGBA8 row has
// four opaque red pixels followed by four opaque green pixels.
const legacyFile = Buffer.from(
  "q0tUWCAyMLsNChoKAAAAAAEAAAAIAAAABAAAAAAAAAAAAAAAAQAAAAEAAAAAAAAAaAAAACwAAACUAAAAJAAAAAAAAAAAAAAA"
  + "AAAAAAAAAADAAAAAAAAAACAAAAAAAAAAIAAAAAAAAAAsAAAAAAAAAAIAKACmAQIAAwMAABAAAAAAAAAAAAB/AAAAAAAAAAAA"
  + "/////x8AAABLVFh3cml0ZXIAQmFzaXMgVW5pdmVyc2FsIDIuNTAAAAAAAAAAAAAA9x8A4B96AAAAAAAAAAAAABfgH+AfAg8AAAAAAAAAAAA=",
  "base64"
);
const legacyHash = "7a34a8b242f648ef783b30f0d8bcaeac8852b6f58bf0b0d43266707176bf76fc";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

test("08a9583 tile fixture is the original scheme-0 UASTC file", () => {
  assert.equal(sha256(legacyFile), legacyHash);
  assert.equal(legacyFile.subarray(0, 12).toString("hex"), "ab4b5458203230bb0d0a1a0a");
  assert.equal(legacyFile.readUInt32LE(44), 0); // No supercompression.
  assert.equal(legacyFile[legacyFile.readUInt32LE(48) + 12], 166); // KHR_DF_MODEL_UASTC.
});

// This disposable scene and user settings store survive document reloads in localStorage.
// Each load gets fresh hooks, ES modules, PIXI caches, WebGL context and Foundry worker.
async function openSavedTile({entries, settingKey}) {
  const tile = JSON.parse(localStorage.getItem("tile"));
  window.canvas = {scene: {tiles: [tile]}};
  const hooks = new Map();
  window.Hooks = {
    once: (name, handler) => hooks.set(name, handler),
    on: (name, handler) => hooks.set(name, handler)
  };
  const writes = [];
  let registered;
  window.game = {
    ready: true, world: {id: "fixture"}, user: {id: "gm", isGM: true},
    i18n: {format: key => key},
    settings: {
      register(namespace, key, options) { registered = {id: namespace + "." + key, scope: options.scope}; },
      get(namespace, key) {
        const id = namespace + "." + key;
        if (id !== registered?.id) throw Error("Read of unregistered setting " + id);
        return JSON.parse(localStorage.getItem(id));
      },
      set(namespace, key, value) {
        writes.push(key);
        localStorage.setItem(namespace + "." + key, JSON.stringify(value));
      }
    }
  };
  window.foundry = {utils: {getRoute: path => path}, applications: {api: {DialogV2: class {}}}};
  for (const entry of entries) await import("/" + entry);
  await hooks.get("init")();
  const element = document.createElement("form");
  element.innerHTML = '<section data-files><ul class="files-list">'
    + '<li data-file data-action="pickFile" data-name="old.webp" data-path="maps/old.webp"></li>'
    + '<li data-file data-action="pickFile"></li></ul></section>';
  const rawRow = element.querySelector("li:last-child");
  rawRow.dataset.path = tile.texture.src;
  rawRow.dataset.name = decodeURIComponent(tile.texture.src.split("/").pop());
  document.body.append(element);
  await hooks.get("renderFilePicker")({element, activeSource: "data", canUpload: true, target: "maps"}, element);
  const {readPreferences} = await import("/scripts/preferences.mjs");
  const effective = readPreferences();

  const renderer = new PIXI.Renderer({width: 8, height: 4, resolution: 1});
  document.body.append(renderer.view);
  window.canvas.app = {renderer};
  await import("/client/canvas/ktx2-parser.mjs"); // Registers Foundry's PIXI loader.
  await PIXI.Assets.init();
  const texture = await PIXI.Assets.load(tile.texture.src);
  renderer.render(new PIXI.Sprite(texture));
  const gl = renderer.gl;
  const pixels = new Uint8Array(8 * 4);
  gl.readPixels(0, 2, 8, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error("Tile WebGL draw failed");

  return {
    src: JSON.parse(localStorage.getItem("tile")).texture.src,
    registered, effective, saved: JSON.parse(localStorage.getItem(settingKey)), writes,
    actions: [...element.querySelectorAll("button.ktx2-picker-action")].map(b => b.parentElement.dataset.path),
    compressed: texture.baseTexture.resource instanceof PIXI.CompressedTextureResource,
    dimensions: [texture.width, texture.height],
    landmarks: [Array.from(pixels.slice(4, 8)), Array.from(pixels.slice(24, 28))]
  };
}

test("14.371 fixture reload renders the saved raw tile and reads the legacy GM preset", {
  skip: !install && "set FOUNDRY_INSTALL to the 14.371 application directory",
  timeout: 60_000
}, async t => {
  const {release} = JSON.parse(await readFile(join(install, "package.json")));
  assert.deepEqual([release.generation, release.build], [14, 371]);
  const manifest = JSON.parse(await readFile(new URL("../module.json", import.meta.url)));
  const settingKey = manifest.id + ".conversionOptions";
  const origin = "http://localhost";
  const page = await fixture(t, {origin});
  const files = new Map([
    ["/pixi.js", "node_modules/pixi.js/dist/pixi.min.js"],
    ...["/client/canvas/ktx2-parser.mjs", "/client/helpers/workers.mjs"].map(path => [path, path]),
    ...["/scripts/worker.js", "/scripts/workers/ktx2-transcoder.js", "/scripts/ktx2/libktx.js",
      "/scripts/ktx2/libktx.wasm"].map(path => [path, "public" + path])
  ]);
  await page.context().route(url => files.has(url.pathname), route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({path: join(install, files.get(path)),
      contentType: path.endsWith(".wasm") ? "application/wasm" : "text/javascript"});
  });
  const url = origin + "/" + src;
  const data = await mkdtemp(join(tmpdir(), "legacy-raw-tile-"));
  t.after(() => rm(data, {recursive: true, force: true}));
  const file = join(data, decodeURIComponent(src));
  await mkdir(join(data, "maps"));
  await writeFile(file, legacyFile);
  const writeRequests = [];
  page.context().on("request", request => {
    if (!["GET", "HEAD"].includes(request.method())) writeRequests.push([request.method(), request.url()]);
  });
  await page.route(url, route => route.fulfill({path: file, contentType: "image/ktx2"}));
  await page.evaluate(({src, legacyOptions, settingKey}) => {
    localStorage.setItem("tile", JSON.stringify({texture: {src}}));
    localStorage.setItem(settingKey, JSON.stringify(legacyOptions));
  }, {src, legacyOptions, settingKey});

  // The shared picker fixture supplies the browser and checkout routes. Navigate away
  // from its setup document before starting either load of the persisted records.
  await page.goto(origin + "/");
  for (let load = 0; load < 2; load++) {
    if (load) await page.reload();
    await page.addScriptTag({url: "/pixi.js"});
    await page.addScriptTag({url: "/scripts/ktx2/libktx.js"});
    const [response, tile] = await Promise.all([
      page.waitForResponse(url),
      page.evaluate(openSavedTile, {entries: manifest.esmodules, settingKey})
    ]);
    assert.equal(response.request().method(), "GET");
    assert.equal(sha256(await response.body()), legacyHash);
    assert.deepEqual(writeRequests, []);
    assert.equal(tile.src, src);
    assert.deepEqual(tile.registered, {id: settingKey, scope: "user"});
    assert.deepEqual(tile.effective, {...legacyOptions, preset: "uastc-zstd"});
    assert.deepEqual(tile.saved, legacyOptions);
    assert.deepEqual(tile.writes, []);
    assert.deepEqual(tile.actions, ["maps/old.webp"]);
    assert.equal(tile.compressed, true);
    assert.deepEqual(tile.dimensions, [8, 4]);
    // Foundry selects the GPU compression format supported by this WebGL context.
    for (const [actual, expected] of [[tile.landmarks[0], [255, 0, 0]], [tile.landmarks[1], [0, 255, 0]]]) {
      assert.equal(actual[3], 255);
      assert.ok(expected.every((value, i) => Math.abs(actual[i] - value) <= 4),
        `Expected RGB ${expected} within 4 levels, rendered ${actual}`);
    }
  }
});
