import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {action, fixture} from "./picker-fixture.mjs";
import {chunk, stripBounds, webpContainer} from "./texture-fixtures.mjs";

const sourcePath = "maps/candidate.webp";
const origin = "https://fixture.test";
const convert = '[data-action="convert"]';
const dismiss = '[data-action="dismiss"]';
const scripts = new URL("../scripts/", import.meta.url);
let compressed;

function header(width, height) {
  const frame = Buffer.alloc(5);
  frame[0] = 0x2f;
  frame.writeUInt32LE(width - 1 + (height - 1) * 16384, 1);
  return webpContainer(chunk("VP8L", frame));
}

async function stripSource(page) {
  if (!compressed) compressed = Buffer.from(await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(12800, 1125);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#794733";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.clearRect(83, 171, 271, 409);
    const blob = await canvas.convertToBlob({type: "image/webp"});
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }));
  return compressed;
}

async function prepare(t, {phase, bytes, locale, limits, textureLimit} = {}) {
  const page = await fixture(t, {origin, locale});
  bytes ??= await stripSource(page);
  let reads = 0;
  await page.context().route(origin + "/" + sourcePath, route => {
    reads++;
    return route.fulfill({contentType: "image/webp", body: bytes});
  });
  let reached, file, body;
  if (phase) {
    // Only the HTTP fixture rewrites the response. At the gate the real job has
    // parsed and loaded WASM, copied a complete band, or encoded its very last band.
    const probes = {
      inspect: ["if (phase !== \"inspecting\") return;", "true"],
      strips: ["const rows = Math.min(bandHeight, height - y);", "level === levels[0] && y === bandHeight"],
      assembly: ["output.set(blocks, level.offset", "level === levels.at(-1) && y + bandHeight >= level.height"]
    };
    const [anchor, condition] = probes[phase];
    const gate = `if (${condition}) {
      const probe = new XMLHttpRequest();
      probe.open("GET", "/paused/${phase}", false);
      probe.send();
    }\n`;
    file = phase === "inspect" ? "encoder-worker.js" : "encoder-strips.js";
    const script = await readFile(new URL(file, scripts), "utf8");
    assert.equal(script.split(anchor).length, 2);
    body = script.replace(anchor, gate + anchor);
    let arrive;
    reached = new Promise(resolve => { arrive = resolve; });
    await page.context().route(origin + "/paused/" + phase, route => arrive(route));
  } else if (limits) {
    // The alternate profile makes area independently binding inside both axis limits.
    file = "encoder-worker.js";
    const script = await readFile(new URL(file, scripts), "utf8");
    const anchor = "return {basis, profile: wasm32};";
    assert.equal(script.split(anchor).length, 2);
    body = script.replace(anchor, `return {basis, profile: {...wasm32, stripBounds: ${JSON.stringify(limits)}}};`);
  }
  if (file) {
    await page.context().route("**/scripts/" + file, route => route.fulfill({contentType: "text/javascript", body}));
  }
  await page.evaluate(({sourcePath, bytes, textureLimit}) => {
    if (textureLimit) window.canvas = {app: {renderer: {gl: {
      MAX_TEXTURE_SIZE: 0x0d33, isContextLost: () => false,
      getParameter: key => key === 0x0d33 ? textureLimit : null
    }}}};
    window.NativeWorker = Worker;
    window.requests = [];
    window.stops = 0;
    window.Worker = class extends NativeWorker {
      constructor(...args) { super(...args); window.observed = this; }
      postMessage(data, transfer) {
        requests.push({type: data.type, jobId: data.jobId});
        super.postMessage(data, transfer);
      }
      terminate() { window.stops++; super.terminate(); }
    };
    const row = picker.element.querySelector('[data-name="An Inn.WeBp"]');
    row.dataset.name = "candidate.webp";
    row.dataset.path = sourcePath;
    window.files = new Map([[sourcePath, new Blob([Uint8Array.from(bytes)], {type: "image/webp"})]]);
    window.uploads = [];
    window.fieldChanges = [];
    window.persisted = fieldA.value = sourcePath;
    fieldA.form.addEventListener("submit", event => { event.preventDefault(); window.persisted = fieldA.value; });
    picker.callback = (path, app) => {
      if (app !== fieldA.picker) throw Error("Unexpected field owner");
      fieldChanges.push(path);
      fieldA.value = path;
    };
    picker.rendered = true;
    picker.render = () => render();
    picker.constructor = {
      async upload(storage, directory, file) {
        const path = directory + "/" + file.name;
        uploads.push(path);
        if (storage !== "data" || files.has(path)) throw Error("Invalid sibling destination");
        files.set(path, file);
        return {status: "success", path};
      },
      async browse(storage, directory) { return {target: directory, files: [...files.keys()]}; }
    };
    render();
  }, {sourcePath, bytes: Array.from(bytes), textureLimit});
  await page.locator('[data-name="candidate.webp"] ' + action).click();
  return {page, reached, reads: () => reads, source: bytes};
}

async function snapshot(page) {
  return page.evaluate(() => ({
    requests: requests.map(r => r.type), stops, uploads, fieldChanges, files: [...files.keys()],
    field: fieldA.value, persisted
  }));
}

for (const phase of ["inspect", "strips", "assembly"]) {
  test("close the real strip worker during " + phase, {timeout: 75000}, async t => {
    const {page, reached, reads} = await prepare(t, {phase});
    if (phase !== "inspect") await page.locator(convert).click();
    const route = await reached;
    const worker = page.workers().at(0);
    assert.ok(worker);
    const closed = new Promise(resolve => worker.once("close", resolve));
    try { await page.locator(dismiss).click(); }
    finally { await route.fulfill({body: ""}).catch(() => {}); }
    await closed;
    await page.evaluate(() => {
      const {type, jobId} = requests.at(-1);
      observed.dispatchEvent(new MessageEvent("message", {data: {type, jobId,
        inspection: {path: "uastc-strips"}, bytes: new ArrayBuffer(16)}}));
    });
    assert.equal(reads(), 1);
    assert.equal(page.workers().length, 0);
    assert.equal(await page.locator("dialog").count(), 0);
    assert.deepEqual(await snapshot(page), {
      requests: phase === "inspect" ? ["inspect"] : ["inspect", "encode"], stops: 1,
      uploads: [], fieldChanges: [], files: [sourcePath], field: sourcePath, persisted: sourcePath
    });
  });
}

for (const locale of ["en", "ru"]) {
  test(`${locale} strip conversion writes only its previewed UUID and applies the field before tile form save`, async t => {
    const {page, reads, source} = await prepare(t, {locale, textureLimit: 4096});
    const preview = await page.locator('[data-path="sibling"]').textContent();
    assert.match(preview, /^maps\/candidate-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.ktx2$/);
    await page.locator(convert).click({trial: true});
    assert.equal(await page.locator('[name="preset"]').inputValue(), "uastc");
    assert.equal(await page.locator('[name="preset"] option:checked').textContent(),
      locale === "en" ? "Higher detail (UASTC)" : "Больше деталей (UASTC)");
    assert.ok(await page.locator('option[value="etc1s"]').isDisabled());
    assert.equal(await page.locator('[data-setting="preset"] [data-reason]').textContent(),
      await page.evaluate(() => game.i18n.localize("ktx2-asset-compressor.dialog.stripWarning")));
    assert.equal(await page.locator('dialog [role="status"]').textContent(), await page.evaluate(() =>
      game.i18n.format("ktx2-asset-compressor.dialog.rendererLimitWarning", {width: 12800, height: 1125, limit: 4096})));
    await page.evaluate(() => {
      const status = document.querySelector('dialog [role="status"]');
      const bar = document.querySelector("dialog progress");
      window.stages = [];
      new MutationObserver(() => stages.push({text: status.textContent, value: bar.position}))
        .observe(status, {childList: true});
    });
    await page.locator(convert).click();
    await page.waitForFunction(() => fieldChanges.length === 1);
    const stages = await page.evaluate(() => stages);
    const encoding = locale === "en" ? "Encoding KTX2" : "Кодирование KTX2";
    const firstStrip = locale === "en" ? "Encoding the first strip" : "Кодирование первой полосы";
    assert.deepEqual(stages.find(s => s.text === firstStrip), {text: firstStrip, value: -1});
    const updates = stages.filter(s => s.text.startsWith(encoding + " — "));
    assert.ok(updates[0].value > 0);
    assert.ok(updates.some(s => s.value > 0 && s.value < 0.99));
    assert.ok(updates.some(s => s.value > 0.995 && s.value < 1));
    assert.equal(updates.at(-1).value, 1);
    for (const {text, value} of updates) {
      assert.equal(text, encoding + " — " + Math.floor(100 * value) + "%");
    }
    const uploading = locale === "en" ? "Uploading KTX2" : "Загрузка KTX2";
    assert.deepEqual(stages.find(s => s.text === uploading), {text: uploading, value: -1});
    assert.deepEqual(await snapshot(page), {requests: ["inspect", "encode"], stops: 1, uploads: [preview],
      fieldChanges: [preview], files: [sourcePath, preview], field: preview, persisted: sourcePath});
    const result = await page.evaluate(async ({preview, sourcePath}) => {
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await files.get(sourcePath).arrayBuffer()));
      const head = new DataView(await files.get(preview).slice(0, 48).arrayBuffer());
      fieldA.form.requestSubmit();
      return {hash: Array.from(hash), size: [20, 24, 40].map(offset => head.getUint32(offset, true)), persisted};
    }, {preview, sourcePath});
    assert.deepEqual(result.size, [12800, 1125, 14]);
    assert.equal(result.persisted, preview);
    assert.equal(Buffer.from(result.hash).toString("hex"), createHash("sha256").update(source).digest("hex"));
    assert.equal(reads(), 1);
  });
}

for (const [width, height, locale, limits] of [
  [12801, 1125, "en"], [1125, 12801, "ru"], [12801, 12800, "en"],
  [12800, 12800, "ru", {...stripBounds, maxPixels: stripBounds.maxPixels - 1}]
]) {
  test(`reject ${width} × ${height} in ${locale} through the picker and a conflicting worker request`, async t => {
    const bytes = header(width, height);
    const {page, reads} = await prepare(t, {bytes, locale, limits});
    const message = await page.evaluate(data => game.i18n.format("ktx2-asset-compressor.dialog.outsideStripBounds",
      data), {width, height, ...(limits ?? stripBounds)});
    await page.getByText(message, {exact: true}).waitFor();
    const preset = page.locator('dialog [name="preset"]');
    assert.ok(await preset.isDisabled());
    assert.equal(await preset.inputValue(), "");
    assert.equal(await preset.locator("option:checked").textContent(),
      locale === "en" ? "No preset available for this size" : "Для этого размера нет доступных предустановок");
    assert.ok(await page.locator(convert).isDisabled());
    await page.locator(convert).evaluate(button => button.click());
    await page.locator("dialog form").press("Enter");
    await page.locator("dialog form").evaluate(form => form.requestSubmit());
    assert.deepEqual(await snapshot(page), {requests: ["inspect"], stops: 1, uploads: [], fieldChanges: [],
      files: [sourcePath], field: sourcePath, persisted: sourcePath});
    assert.equal(reads(), 1);
    const {inspection, error, hasBytes} = await page.evaluate(async bytes => {
      const worker = new NativeWorker("/scripts/encoder-worker.js");
      const send = data => new Promise((resolve, reject) => {
        worker.onmessage = event => {
          if (event.data.type === data.type && event.data.jobId === data.jobId) resolve(event.data);
        };
        worker.onerror = event => reject(Error(event.message));
        worker.postMessage(data);
      });
      try {
        const {inspection} = await send({type: "inspect", source: Uint8Array.from(bytes).buffer, jobId: 31});
        const reply = await send({type: "encode", jobId: 31, buildId: inspection.buildId, path: "uastc-strips",
          preset: "uastc", mipmaps: false});
        return {inspection, error: reply.error, hasBytes: "bytes" in reply};
      } finally { worker.terminate(); }
    }, Array.from(bytes));
    assert.deepEqual([inspection.width, inspection.height, inspection.path, inspection.reason],
      [width, height, "unsupported", "outside-strip-bounds"]);
    assert.equal(error.stage, "validate");
    assert.match(error.message, /disagrees with inspection/);
    assert.equal(hasBytes, false);
  });
}
