import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {join} from "node:path";
import {fixture, loadInstalledFilePicker} from "./picker-fixture.mjs";
import {chunk, webp, webpContainer} from "./texture-fixtures.mjs";

const directory = "maps/GM%20Assets/%2520";
const uuid = "5b771946-9c60-49ef-8098-e8f481244d3b";
const filename = `tile:50% Keep.webp-${uuid}.ktx2`;
const output = `${directory}/tile%3A50%25%20Keep.webp-${uuid}.ktx2`;
const plain = `${directory}/tile%3A50%25%20Keep.webp.ktx2`;
const hash = bytes => createHash("sha256").update(Buffer.from(bytes)).digest("hex");
const source = "/foundry/" + directory + "/tile%3A50%25%20Keep.webp.WeBp";
const open = page => page.locator('#picker [data-name="tile:50% Keep.webp.WeBp"] button').click();
const convert = page => page.locator('dialog [data-action="convert"]').click();
const status = page => page.getByRole("status");
const waitForStage = (page, message) => page.waitForFunction(text =>
  document.querySelector('[role="status"]')?.textContent.includes(text), message);
const ready = page => page.waitForFunction(() => document.querySelector('dialog [data-action="convert"]')?.disabled === false);

async function attemptBlockedSubmit(page) {
  const form = page.locator("dialog form");
  assert.ok(await form.locator('[data-action="convert"]').isDisabled());
  await form.evaluate(form => {
    form.querySelector('[data-action="convert"]').click();
    form.tabIndex = -1;
  });
  await form.press("Enter");
  await form.evaluate(form => form.requestSubmit());
}

async function jobFixture(t, {realWorker = false, bound = true, locale = "en", bytes, httpStatus = 200, jobUUID = uuid, measuredProgress = false} = {}) {
  let input;
  const page = await fixture(t, {locale, beforeClose: async page => {
    const [webp, existing] = await page.evaluate(([s, p]) => [files.get(s), files.get(p)], [source, plain]);
    assert.equal(hash(webp), hash(input));
    assert.equal(hash(existing), hash([41, 42]));
  }});
  input = bytes ?? (!realWorker ? Array.from(webp) : await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 8;
    const context = canvas.getContext("2d");
    context.fillStyle = "red";
    context.fillRect(0, 0, 8, 8);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp"));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }));
  const reads = [];
  await page.context().route("**/maps/other.webp", route => {
    reads.push(route.request().url());
    return route.fulfill({contentType: "image/webp", body: webp});
  });
  await page.context().route("**/foundry/maps/**", async route => {
    reads.push(route.request().url());
    await route.fulfill({status: httpStatus, contentType: "image/webp", body: Buffer.from(input),
      headers: {"content-length": String(input.length)}});
  });
  await page.evaluate(async ({realWorker, bound, input, directory, source, plain, jobUUID, measuredProgress}) => {
    window.uuidCalls = 0;
    crypto.randomUUID = () => { window.uuidCalls++; return jobUUID; };
    const {openConversionDialog} = await import("/scripts/conversion-dialog.mjs");
    const {renderPicker} = await import("/scripts/file-picker.mjs");
    const row = picker.element.querySelector('[data-name="An Inn.WeBp"]');
    row.dataset.name = "tile:50% Keep.webp.WeBp";
    row.dataset.path = source;
    picker.target = directory;
    picker.rendered = true;
    window.files = new Map([[source, input], [plain, [41, 42]]]);
    window.uploads = [];
    window.browses = [];
    window.selections = [];
    window.renders = 0;
    window.terminated = 0;
    window.workerRequests = [];
    fieldA.value = source;
    fieldB.value = "other.webp";
    window.persisted = source;
    window.tileSaves = 0;
    fieldA.form.addEventListener("submit", event => {
      event.preventDefault();
      window.tileSaves++;
      window.persisted = fieldA.value;
    });
    if (!bound) fieldA.picker = undefined;
    picker.callback = (path, app) => {
      if (app !== fieldA.picker) throw Error("Wrong picker");
      selections.push(path);
      if (window.selectionError) throw Error("Field refused selection");
      fieldA.value = path;
    };
    picker.constructor = {async browse(source, target, options) {
      browses.push({source, target, options});
      await window.listingGate;
      if (window.listingError) throw Error("Listing failed");
      return {target, files: [...files.keys()]};
    }};
    picker.render = async () => { window.renders++; render(); };
    if (!realWorker) {
      window.Worker = class {
        postMessage({type, jobId, path, preset, mipmaps, source}) {
          workerRequests.push({type, jobId, path, hasSource: source instanceof ArrayBuffer});
          if (type === "inspect") {
            window.inspectReply = (inspection = {path: "single-pass"}) =>
              this.onmessage({data: {type, jobId, inspection: {jobId, buildId: "fixture",
                allowedPresets: inspection.path === "single-pass" ? ["uastc-zstd", "etc1s"]
                  : inspection.path === "uastc-strips" ? ["uastc-zstd"] : [], ...inspection}}});
            if (!window.holdInspection) inspectReply(window.inspectionResult);
            return;
          }
          window.workerOptions = {preset, mipmaps};
          window.workerUpdate = data => this.onmessage({data: {jobId, ...data}});
          // Even after terminate(), a deliberately late test reply can reach the old handler.
          window.workerReply = (bytes = [11, 22, 33]) => {
            const buffer = Uint8Array.from(bytes).buffer;
            window.encodedBuffer = new WeakRef(buffer);
            this.onmessage({data: {type, jobId, bytes: buffer}});
          };
          window.workerError = () => this.onmessage({data: {type, jobId, error: {stage: "encode", message: "Encoder failed"}}});
        }
        terminate() { window.terminated++; }
      };
    }
    picker.constructor.upload = async (storage, target, file, body, options) => {
      const path = (target ? target + "/" : "") + foundry.utils.encodeURL("/" + file.name).slice(1);
      const destination = {directory: target, source: storage, filename: file.name, path};
      const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
      uploads.push({destination, bytes, type: file.type, body, options});
      if (window.sharedUpload) return sharedUpload(path, bytes);
      return new Promise((resolve, reject) => {
        window.answer = kind => {
          if (kind === "denied") return resolve({error: "Permission denied"});
          if (files.has(destination.path)) {
            ui.notifications.error("File exists");
            return resolve(false);
          }
          files.set(destination.path, bytes);
          if (kind === "stored then false") return resolve(false);
          if (kind === "silent") {
            window.confirmLate = () => resolve({status: "success", path: destination.path});
            window.rejectLate = () => reject(Error("Connection lost"));
            return;
          }
          if (kind === "lost") return reject(Error("Connection lost"));
          if (kind === "mismatch") return resolve({status: "success", path: "other/" + destination.filename});
          if (kind === "missing") return resolve();
          if (kind === "empty") return resolve({});
          if (kind === "ambiguous") return resolve({path: destination.path});
          resolve({status: "success", path: destination.path});
        };
      });
    };
    if (measuredProgress) {
      // Exercise an explicitly integrated progress-capable custom picker.
      const {nativeUploader} = await import("/scripts/native-upload.mjs");
      const services = {createSibling(destination, buffer, progress, observation) {
        const {bodySent, signal} = observation;
        window.uploadProgress = progress;
        window.bodySent = bodySent;
        window.uploadSignal = signal;
        return nativeUploader(picker)(destination, buffer, progress, observation);
      }};
      services.createSibling.measured = true;
      window.render = () => renderPicker(picker, picker.element, context => openConversionDialog(context, services));
    }
    render();
  }, {realWorker, bound, input, directory, source, plain, jobUUID, measuredProgress});
  return {page, reads, input};
}

async function startDelayedUpload(page) {
  await open(page);
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  await page.evaluate(() => workerReply());
  await page.waitForFunction(() => uploads.length === 1);
}

async function directPickerJob(t) {
  const {page} = await jobFixture(t);
  await loadInstalledFilePicker(page, process.env.FOUNDRY_INSTALL);
  await page.evaluate(source => {
    const FilePicker = CONFIG.ux.FilePicker;
    foundry.utils.isElementInstanceOf = (element, tag) => element.localName === tag;
    foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
    game.data = {files: {storages: ["data"]}};
    game.user.can = permission => permission === "FILES_UPLOAD";
    window.CONST = {IMAGE_FILE_EXTENSIONS: {webp: "image/webp"}};
    Object.assign(FilePicker, picker.constructor);

    const form = fieldA.form;
    const input = document.createElement("input");
    input.name = "texture";
    input.value = source;
    input.addEventListener("change", () => selections.push(input.value));
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.target = input.name;
    button.dataset.type = "image";
    form.append(input, button);

    const template = picker.element;
    template.remove();
    template.removeAttribute("id");
    const file = document.createElement("input");
    file.name = "file";
    template.append(file);
    window.openDirectPicker = () => {
      const app = FilePicker.fromButton(button);
      app.element = template.cloneNode(true);
      document.body.append(app.element);
      app.rendered = true;
      app.render = () => render(app);
      app.close = () => { app.rendered = false; app.element.remove(); };
      app.render();
      return app;
    };
    picker = openDirectPicker();
    picker.element.id = "picker";
  }, source.slice("/foundry/".length));
  await startDelayedUpload(page);
  return page;
}

const installedPicker = {skip: !process.env.FOUNDRY_INSTALL && "set FOUNDRY_INSTALL to the 14.371 application directory"};

for (const [locale, expected] of [["en", `Saved ${output} (0.20 MB).`], ["ru", `Сохранён файл ${output} (0,20 МБ).`]]) {
  test(`confirmed size uses the encoded payload and decimal MB in ${locale}`, async t => {
    const {page} = await jobFixture(t, {locale, measuredProgress: true});
    await open(page);
    await convert(page);
    await page.waitForFunction(() => window.workerReply);
    await page.evaluate(() => workerReply(new Uint8Array(196_000)));
    await page.waitForFunction(() => uploads.length === 1);
    await page.evaluate(() => uploadProgress(210_000, 210_000));
    assert.equal(await status(page).textContent(), await page.evaluate(() =>
      game.i18n.localize("ktx2-asset-compressor.dialog.confirming")));
    await page.evaluate(async () => { answer("created"); await dialog.submission; });
    assert.equal(await status(page).textContent(), expected);
  });
}

test("the custom root preview fills only its original field after the matching reply", async t => {
  const {page, input} = await jobFixture(t);
  const sourceName = source.split("/").pop();
  const expected = output.split("/").pop();
  await page.route("**/" + sourceName, route => route.fulfill({contentType: "image/webp", body: Buffer.from(input)}));
  await page.evaluate(sourceName => {
    picker.target = "";
    Object.defineProperty(picker, "canUpload", {get: () => true});
    picker.element.querySelector('[data-name="tile:50% Keep.webp.WeBp"]').dataset.path = sourceName;
    fieldA.value = sourceName;
    render();
  }, sourceName);
  await open(page);
  assert.equal(await page.locator('dd[data-path="sibling"]').textContent(), filename);
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  await page.evaluate(() => workerReply());
  await page.waitForFunction(() => uploads.length === 1 || document.querySelector("dialog progress").hidden);
  assert.deepEqual(await page.evaluate(() => [uploads.map(u => u.destination), selections, fieldA.value]), [
    [{directory: "", source: "data", filename, path: expected}], [], sourceName
  ]);
  await page.evaluate(() => answer("created"));
  await waitForStage(page, "Saved ");
  assert.deepEqual(await page.evaluate(() => [uploads.length, selections, fieldA.value, fieldB.value]),
    [1, [expected], expected, "other.webp"]);
});

test("fromButton replacement keeps B's native selection when A rerenders and its upload confirms", installedPicker, async t => {
  const page = await directPickerJob(t);
  const selected = await page.evaluate(async () => {
    const b = openDirectPicker();
    const {actions, form} = CONFIG.ux.FilePicker.DEFAULT_OPTIONS;
    const row = b.element.querySelector('[data-path="maps/other.webp"]');
    await actions.pickFile.call(b, null, row);
    await form.handler.call(b, {target: b.element});
    return b.field.value;
  });
  assert.equal(selected, "maps/other.webp");
  await page.evaluate(() => { picker.render(); answer("created"); });
  await waitForStage(page, "The original field is unavailable.");
  assert.deepEqual(await page.evaluate(() => [picker.field.value, selections, uploads.length]),
    [selected, [selected], 1]);
  assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB). The original field is unavailable.`);
});

test("fromButton dismissal preserves the owned field and applies the confirmed path exactly once", installedPicker, async t => {
  const page = await directPickerJob(t);
  await page.evaluate(() => { picker.close(); answer("created"); });
  await waitForStage(page, "The original listing is unavailable.");
  await page.waitForFunction(path => picker.field.value === path, output);
  assert.deepEqual(await page.evaluate(() => [picker.field.value, selections, uploads.length]),
    [output, [output], 1]);
  assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB). The original listing is unavailable.`);
});

test("a dialog without native upload explains the unavailable action and cannot dispatch from the button or form", async t => {
  const page = await fixture(t);
  const requests = [];
  page.on("request", req => requests.push(req.url()));
  await page.locator('#picker [data-name="An Inn.WeBp"] button').click();
  assert.ok(await page.getByRole("button", {name: "Convert", exact: true}).isDisabled());
  assert.ok(await page.getByText("File upload is unavailable", {exact: false}).isVisible());
  await attemptBlockedSubmit(page);
  assert.equal(await status(page).textContent(), "");
  assert.deepEqual(requests, []);
});

test("the picker inspects the captured URL once and Convert sends real KTX2 bytes to the previewed destination", async t => {
  const {page, reads, input} = await jobFixture(t, {realWorker: true});
  await open(page);
  await ready(page);
  assert.deepEqual(reads, ["http://fixture.test" + source]);
  assert.deepEqual(await page.evaluate(() => [uploads, selections]), [[], []]);
  assert.equal(await page.locator('dd[data-path="sibling"]').textContent(), "maps/GM Assets/%20/" + filename);
  await page.getByLabel("Preset").selectOption("etc1s");
  await page.getByLabel("Mipmaps").uncheck();
  await convert(page);
  await page.evaluate(() => dialog.element.querySelector("form").requestSubmit());
  await page.waitForFunction(() => uploads.length === 1);
  await page.evaluate(() => answer("created"));
  await waitForStage(page, "Saved ");
  await page.waitForFunction(path => picker.result?.files.includes(path) && renders && fieldA.value === path, output);
  const result = await page.evaluate(source => ({uploads, selections, browses, renders, persisted,
    field: fieldA.value, source: files.get(source), output: files.get(uploads[0].destination.path), listing: picker.result.files}), source);
  assert.equal(result.uploads.length, 1);
  const [{destination, bytes, type, body, options}] = result.uploads;
  assert.deepEqual([type, body, options], ["image/ktx2", {}, {notify: false}]);
  assert.deepEqual(destination, {directory, source: "data", filename, path: output});
  assert.equal(Buffer.from(bytes).subarray(1, 7).toString(), "KTX 20");
  assert.equal(Buffer.from(bytes).readUInt32LE(40), 1); // levelCount
  assert.deepEqual(result.output, bytes);
  assert.deepEqual(result.source, input);
  assert.deepEqual(result.listing, [source, plain, output]);
  assert.equal(result.field, output);
  assert.deepEqual(result.selections, [output]);
  assert.equal(result.persisted, source);
  assert.equal(result.browses.length, 1);
  assert.equal(result.renders, 1);
  assert.deepEqual(reads, ["http://fixture.test" + source]);
  assert.equal(await status(page).textContent(), `Saved ${output} (${bytes.length / 1_000_000} MB).`);
  assert.equal(await page.getByLabel("Preset").inputValue(), "etc1s");
  await page.evaluate(() => fieldA.form.requestSubmit());
  assert.deepEqual(await page.evaluate(() => [persisted, tileSaves]), [output, 1]);
});

for (const [locale, width, height] of [["en", 12801, 960], ["ru", 960, 12801]]) {
  test(`${locale} single-pass conversion can proceed when one axis exceeds the renderer limit`, async t => {
    const {page} = await jobFixture(t, {locale});
    const message = await page.evaluate(({width, height}) => {
      window.inspectionResult = {width, height, path: "single-pass"};
      window.canvas = {app: {renderer: {gl: {
        MAX_TEXTURE_SIZE: 0x0d33, isContextLost: () => false,
        getParameter: key => key === 0x0d33 ? 8192 : null
      }}}};
      return game.i18n.format("ktx2-asset-compressor.dialog.rendererLimitWarning", {width, height, limit: 8192});
    }, {width, height});
    await open(page);
    await ready(page);
    assert.equal(await status(page).textContent(), message);
    const preset = page.locator('dialog [name="preset"]');
    assert.equal(await preset.inputValue(), "uastc-zstd");
    assert.ok(await preset.locator('option[value="etc1s"]').isEnabled());
    assert.deepEqual(await page.evaluate(() => writes), []);
    await convert(page);
    await page.waitForFunction(() => window.workerReply);
    assert.deepEqual(await page.evaluate(() => workerOptions), {preset: "uastc-zstd", mipmaps: true});
  });
}

test("single-pass preflight stays ready at the renderer limit and when the limit is unavailable", async t => {
  const {page} = await jobFixture(t);
  for (const mode of ["equal", "below", "absent", "lost", "throws", "invalid"]) {
    await page.evaluate(mode => {
      const width = mode === "equal" ? 8192 : mode === "below" ? 8191 : 11201;
      window.inspectionResult = {width, height: 1024, path: "single-pass"};
      window.canvas = mode === "absent" ? undefined : {app: {renderer: {gl: {
        MAX_TEXTURE_SIZE: 0x0d33, isContextLost: () => mode === "lost",
        getParameter() {
          if (mode === "throws") throw Error("Renderer unavailable");
          return mode === "invalid" ? 0 : 8192;
        }
      }}}};
    }, mode);
    await open(page);
    await ready(page);
    assert.equal(await status(page).textContent(), "", mode);
    await page.locator('dialog [data-action="dismiss"]').click();
  }
});

const stripInspection = {
  path: "uastc-strips", reason: "within-strip-bounds", width: 5743, height: 2191,
  singlePassPixelLimit: 12582912, stripBounds: {maxWidth: 6000, maxHeight: 2200, maxPixels: 13000000}
};

for (const locale of ["en", "ru"]) {
  test(`${locale} strip preflight keeps the forced preset local and encodes the inspected job with the current mipmaps`, async t => {
    const {page, reads} = await jobFixture(t, {locale});
    const preset = page.locator('dialog [name="preset"]');
    const mipmaps = page.locator('dialog [name="mipmaps"]');
    const etc1s = preset.locator('[value="etc1s"]');
    const close = () => page.locator('dialog [data-action="dismiss"]').click();
    const small = () => page.locator('#picker [data-path="maps/other.webp"] button').click();
    const warning = await page.evaluate(() => game.i18n.localize("ktx2-asset-compressor.dialog.stripWarning"));
    const presetReason = page.locator('[data-setting="preset"] [data-reason]');
    if (locale === "ru") {
      await small();
      await ready(page);
      await preset.selectOption("etc1s");
      await close();
    }

    await page.evaluate(() => { window.holdInspection = true; });
    await open(page);
    await waitForStage(page, locale === "en" ? "Checking WebP and encoder" : "Проверка WebP и кодировщика");
    await page.waitForFunction(() => workerRequests.at(-1)?.type === "inspect");
    await page.evaluate(() => dialog.render());
    await attemptBlockedSubmit(page);
    assert.ok(await page.locator("progress").isVisible());
    assert.equal(await preset.locator('[value="uastc-zstd"]').count(), 0);
    await page.evaluate(inspection => inspectReply(inspection), stripInspection);
    await ready(page);
    assert.equal(await presetReason.textContent(), warning);
    assert.equal(await preset.inputValue(), "uastc-zstd");
    assert.ok(await etc1s.isDisabled());
    assert.equal(await preset.locator('[value="uastc"]').count(), 0);
    assert.equal(await page.locator('[data-label="presetHint"]').textContent(),
      await page.evaluate(() => game.i18n.localize("ktx2-asset-compressor.dialog.presetHint")));
    assert.equal(await page.evaluate(() => writes.length), locale === "en" ? 0 : 1);
    if (locale === "ru") {
      await page.locator('dialog [name="restore"]').click();
      assert.equal(await preset.inputValue(), "uastc-zstd");
      assert.ok(await etc1s.isDisabled());
      assert.equal(await page.evaluate(() => writes.at(-1).preset), "uastc-zstd");
    }
    await mipmaps.uncheck();
    assert.deepEqual(await page.evaluate(() => writes.at(-1)), {preset: "uastc-zstd", mipmaps: false, useField: true});
    await page.evaluate(() => dialog.render());
    assert.equal(await presetReason.textContent(), warning);
    await page.locator("dialog form").evaluate(form => form.requestSubmit());
    await page.waitForFunction(() => window.workerReply);
    const [inspect, encode] = await page.evaluate(() => workerRequests.slice(-2));
    assert.equal(await status(page).textContent(), locale === "en" ? "Preparing strip encoding" : "Подготовка к кодированию полосами");
    assert.equal(await page.locator("progress").getAttribute("value"), null);
    assert.deepEqual(inspect, {type: "inspect", jobId: encode.jobId, path: undefined, hasSource: true});
    assert.deepEqual(encode, {type: "encode", jobId: inspect.jobId, path: "uastc-strips", hasSource: false});
    assert.deepEqual(await page.evaluate(() => workerOptions), {preset: "uastc-zstd", mipmaps: false});
    assert.equal(reads.filter(url => url.endsWith(source)).length, 1);
    await close();
    await page.evaluate(() => { workerReply(); window.holdInspection = false; });

    await small();
    await ready(page);
    assert.equal(await status(page).textContent(), "");
    assert.ok(await etc1s.isEnabled());
    assert.ok(await preset.locator('[value="uastc-zstd"]').isEnabled());
    assert.equal(await preset.inputValue(), "uastc-zstd");
    assert.equal(await mipmaps.isChecked(), false);
    await close();
    assert.deepEqual(await page.evaluate(() => [terminated, workerRequests.filter(r => r.type === "inspect").length,
      uploads, selections, fieldA.value]), [locale === "en" ? 2 : 3, locale === "en" ? 2 : 3, [], [], source]);
  });
}

for (const locale of ["en", "ru"]) {
  test(`${locale} Compact strip progress follows worker phases and completed bands`, async t => {
    const {page} = await jobFixture(t, {locale});
    await page.evaluate(inspection => { window.inspectionResult = inspection; }, stripInspection);
    await open(page);
    await ready(page);
    await page.locator('dialog [name="preset"]').selectOption("uastc-zstd");
    await convert(page);
    const labels = locale === "en"
      ? ["Preparing strip encoding", "Decoding WebP", "Initializing Zstandard", "Encoding the first strip", "Assembling compact KTX2"]
      : ["Подготовка к кодированию полосами", "Декодирование WebP", "Инициализация Zstandard", "Кодирование первой полосы", "Сборка компактного KTX2"];
    const check = async (label, value) => {
      const bar = page.locator("dialog progress");
      assert.ok(await bar.isVisible());
      assert.equal(await status(page).textContent(), label);
      assert.equal(await bar.getAttribute("aria-label"), label);
      assert.equal(await bar.getAttribute("value"), value);
    };
    const phase = phase => page.evaluate(phase => workerUpdate({type: "encode-phase", phase}), phase);
    const progress = completed => page.evaluate(completed => workerUpdate({type: "encode-progress", completed, total: 32}), completed);
    await check(labels[0], null);
    await phase("decode");
    await check(labels[1], null);
    await phase("startingZstd");
    await check(labels[2], null);
    await phase("firstStrip");
    await progress(0);
    await check(labels[3], null);
    const encoding = locale === "en" ? "Encoding KTX2" : "Кодирование KTX2";
    await progress(16);
    await check(encoding + " — 50%", "0.5");
    await progress(32);
    await check(encoding + " — 100%", "1");
    await phase("assemblingCompact");
    await check(labels[4], null);
    await page.evaluate(() => workerReply());
    await page.waitForFunction(() => uploads.length === 1);
    await check(locale === "en" ? "Uploading KTX2" : "Загрузка KTX2", null);
  });
}

for (const locale of ["en", "ru"]) {
  test(`${locale} compact-capable strip dialog dispatches Compact for this file only`, async t => {
    const {page} = await jobFixture(t, {locale});
    const restoreDefaults = locale === "ru";
    const preset = page.locator('dialog [name="preset"]');
    const compact = preset.locator('option[value="uastc-zstd"]');
    const close = () => page.locator('dialog [data-action="dismiss"]').click();
    const small = () => page.locator('#picker [data-path="maps/other.webp"] button').click();

    await small();
    await ready(page);
    await preset.selectOption("etc1s");
    await close();
    await page.evaluate(inspection => { window.inspectionResult = inspection; }, stripInspection);
    await open(page);
    await ready(page);
    assert.equal(await preset.inputValue(), "uastc-zstd");
    assert.equal(await compact.textContent(), locale === "en" ? "Compact KTX2 (UASTC + Zstandard)" : "Компактный KTX2 (UASTC + Zstandard)");
    await page.locator('dialog [name="mipmaps"]').uncheck();
    await page.evaluate(() => dialog.render());
    assert.equal(await preset.inputValue(), "uastc-zstd");
    assert.equal(await compact.count(), 1);
    assert.ok(await preset.locator('[value="etc1s"]').isDisabled());
    assert.deepEqual(await page.evaluate(() => writes), [
      {preset: "etc1s", mipmaps: true, useField: true},
      {preset: "etc1s", mipmaps: false, useField: true}
    ]);

    if (restoreDefaults) {
      await page.locator('dialog [name="restore"]').click();
      assert.equal(await preset.inputValue(), "uastc-zstd");
      assert.ok(await preset.locator('[value="etc1s"]').isDisabled());
      }
    await convert(page);
    await page.waitForFunction(() => window.workerReply);
    assert.deepEqual(await page.evaluate(() => workerOptions), {preset: "uastc-zstd", mipmaps: restoreDefaults});
    await close();
    await open(page);
    await ready(page);
    assert.equal(await preset.inputValue(), "uastc-zstd");
    await close();
    await page.evaluate(() => { window.inspectionResult = {path: "single-pass"}; });
    await small();
    await ready(page);
    assert.equal(await preset.inputValue(), restoreDefaults ? "uastc-zstd" : "etc1s");
    assert.equal(await compact.count(), 1);
    assert.equal(await page.evaluate(() => writes.length), restoreDefaults ? 3 : 2);
  });
}

test("closing during inspection releases the job and its late reply cannot change a reopened dialog", async t => {
  const {page, reads} = await jobFixture(t);
  await page.evaluate(() => { window.holdInspection = true; });
  await open(page);
  await page.waitForFunction(() => window.inspectReply);
  await page.evaluate(() => { window.lateReply = inspectReply; });
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.getByRole("alert").allTextContents(), ["Conversion canceled before upload."]);
  await page.evaluate(() => { window.holdInspection = false; });
  await open(page);
  await ready(page);
  await page.evaluate(inspection => lateReply(inspection), stripInspection);
  assert.equal(await page.getByLabel("Preset").inputValue(), "uastc-zstd");
  assert.equal(await status(page).textContent(), "");
  await page.evaluate(() => dialog.close());
  assert.equal(reads.length, 2);
  assert.deepEqual(await page.evaluate(() => [terminated, workerRequests.map(r => r.type), uploads, selections]),
    [2, ["inspect", "inspect"], [], []]);
});

for (const locale of ["en", "ru"]) {
  test(`${locale} dialog reports worker bounds and releases the unsupported input before submission`, async t => {
    const {page, reads} = await jobFixture(t, {locale});
    const saved = {preset: locale === "en" ? "etc1s" : "uastc", mipmaps: false, useField: true};
    await page.evaluate(options => game.settings.set("ktx2-asset-compressor", "conversionOptions", options), saved);
    const preset = page.locator('dialog [name="preset"]');
    for (const bounds of [null, stripInspection.stripBounds]) {
      await page.evaluate(inspection => { window.inspectionResult = inspection; }, {
        ...stripInspection, width: 6971, height: 3091, path: "unsupported", stripBounds: bounds,
        reason: bounds ? "outside-strip-bounds" : "above-single-pass-limit"
      });
      await open(page);
      const reason = page.locator('[data-setting="preset"] [data-reason]');
      await reason.waitFor();
      const message = await reason.textContent();
      assert.ok(message.includes("6971 × 3091"));
      assert.ok(message.includes(locale === "en" ? "exceeds" : "превышает"));
      for (const limit of bounds ? Object.values(bounds) : [stripInspection.singlePassPixelLimit]) {
        assert.ok(message.includes(String(limit)));
      }
      assert.equal(await page.evaluate(() => terminated), reads.length);
      await page.evaluate(() => { dialog.render(); });
      assert.equal(await preset.inputValue(), "");
      assert.ok(await preset.isDisabled());
      await attemptBlockedSubmit(page);
      await page.evaluate(() => dialog.close());
    }
    assert.deepEqual(await page.evaluate(() => [workerRequests.map(r => r.type), terminated, uploads, selections, fieldA.value]),
      [["inspect", "inspect"], 2, [], [], source]);
    await page.evaluate(() => { window.inspectionResult = undefined; });
    await page.locator('#picker [data-path="maps/other.webp"] button').click();
    await ready(page);
    assert.equal(await preset.inputValue(), locale === "en" ? "etc1s" : "uastc-zstd");
    assert.ok(await preset.locator('[value="etc1s"]').isEnabled());
    assert.ok(await preset.locator('[value="uastc-zstd"]').isEnabled());
    assert.equal(await page.locator('dialog [name="mipmaps"]').isChecked(), saved.mipmaps);
    assert.deepEqual(await page.evaluate(() => writes), [saved]);
  });
}

test("closing during encoding cancels once and a late worker reply cannot upload or select", async t => {
  const {page, input} = await jobFixture(t);
  await open(page);
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  assert.equal(await status(page).textContent(), "Encoding KTX2");
  assert.equal(await page.locator("progress").getAttribute("value"), null);
  await page.keyboard.press("Escape");
  await page.evaluate(async () => { workerReply(); await dialog.close(); });
  assert.equal(await page.locator("dialog").count(), 0);
  assert.deepEqual(await page.getByRole("alert").allTextContents(), ["Conversion canceled before upload."]);
  assert.deepEqual(await page.evaluate(source => [terminated, uploads, selections, [...files], fieldA.value], source),
    [1, [], [], [[source, input], [plain, [41, 42]]], source]);
});

for (const held of ["render", "callback"]) {
  test(`stalled picker ${held} allows independent completion and Close after confirmation`, async t => {
    const {page} = await jobFixture(t);
    await page.evaluate(held => {
      const original = picker[held];
      picker[held] = async function (...args) {
        await original.apply(this, args);
        await new Promise(resolve => { window.releasePicker = resolve; });
        throw Error("Late " + held + " failure");
      };
      window.listingError = held === "callback";
    }, held);
    await startDelayedUpload(page);
    const close = page.getByRole("button", {name: "Close", exact: true});
    await close.click();
    assert.equal(await status(page).textContent(), "Uploading KTX2");
    assert.deepEqual(await page.evaluate(() => [browses.length, selections.length]), [0, 0]);

    await page.evaluate(() => { window.originalDialog = dialog; });
    const deadline = performance.now() + 1000;
    const remaining = () => Math.max(1, deadline - performance.now());
    await page.evaluate(() => answer("created"));
    const saved = `Saved ${output} (0.000003 MB).`;
    const report = held === "render" ? saved : saved + " Could not refresh the listing. Listing failed";
    await page.waitForFunction(({report, output}) => window.releasePicker && fieldA.value === output
      && document.querySelector('[role="status"]').textContent === report, {report, output}, {timeout: remaining()});
    assert.ok(await page.locator("progress").isHidden());
    await close.click({timeout: remaining()});
    await page.locator("dialog").waitFor({state: "detached", timeout: remaining()});
    assert.ok(performance.now() <= deadline, "confirmed report and dismissal within one second");

    await page.locator('#picker [data-path="maps/other.webp"] button').click();
    await page.evaluate(() => releasePicker());
    await ready(page);
    assert.equal(await status(page).textContent(), "");
    assert.deepEqual(await page.evaluate(path => [
      originalDialog.element.isConnected, originalDialog.element.querySelector('[role="status"]').textContent,
      dialog.element.isConnected, document.querySelectorAll("dialog").length, previews.length,
      uploads.length, browses.length, selections, fieldA.value, fieldB.value, files.get(path)
    ], output), [false, report, true, 1, 2, 1, 1, [output], output, "other.webp", [11, 22, 33]]);
  });
}

test("upload wins the close race until confirmation, then Close dismisses during browse", async t => {
  const {page} = await jobFixture(t, {measuredProgress: true});
  await startDelayedUpload(page);
  assert.equal(await status(page).textContent(), "Uploading KTX2");
  await page.evaluate(() => { uploadProgress(2, 4); dialog.render(); });
  assert.equal(await page.locator("progress").getAttribute("value"), "0.5");
  await page.getByRole("button", {name: "Close window"}).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name: "Close", exact: true}).click();
  assert.equal(await status(page).textContent(), "Uploading KTX2 — 50%");
  await page.evaluate(() => {
    window.listingGate = new Promise(resolve => { window.releaseListing = resolve; });
    answer("created");
  });
  await page.waitForFunction(() => browses.length === 1);
  await waitForStage(page, "Saved ");
  assert.equal(await page.locator("progress").isHidden(), true);
  assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB).`);
  await page.getByRole("button", {name: "Close", exact: true}).click();
  assert.equal(await page.locator("dialog").count(), 0);
  await page.evaluate(() => releaseListing());
  await page.waitForFunction(path => renders && fieldA.value === path, output);
  assert.deepEqual(await page.evaluate(() => [terminated, uploads.length, selections, files.size]), [1, 1, [output], 3]);
});

test("browsing during encoding preserves the request and original field while leaving the new directory open", async t => {
  const {page} = await jobFixture(t);
  await page.evaluate(folder => {
    picker.constructor.ktx2CanUploadTo = (source, directory) => source === "data" && directory === folder;
  }, directory);
  await open(page);
  await page.getByLabel("Preset").selectOption("etc1s");
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  await page.evaluate(() => {
    picker.target = "tokens";
    render();
    dialog.element.querySelector("form").requestSubmit();
    workerReply();
  });
  await page.waitForFunction(() => uploads.length === 1);
  assert.deepEqual(await page.evaluate(() => [selections, fieldA.value]), [[], source]);
  await page.evaluate(() => answer("created"));
  await waitForStage(page, "The original listing is unavailable.");
  await page.waitForFunction(path => fieldA.value === path, output);
  assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB). The original listing is unavailable.`);
  assert.deepEqual(await page.evaluate(() => [workerOptions, uploads.map(u => u.destination), browses, selections,
    fieldA.value, fieldB.value, picker.activeSource, picker.target]), [
    {preset: "etc1s", mipmaps: true}, [{source: "data", directory, filename, path: output}], [], [output],
    output, "other.webp", "data", "tokens"
  ]);
});

for (const [kind, navigate, decision] of [
  ["custom", false, "revoked"], ["custom", true, "revoked"], ["custom", true, "live only"],
  ["stock", false, "revoked"], ["stock", true, "revoked"], ["stock", true, "allowed"]
]) {
  test(`${kind} dispatch permission ${decision} ${navigate ? "after navigation" : "in place"} during encoding`,
    kind === "stock" ? installedPicker : {}, async t => {
      const {page, input} = await jobFixture(t);
      const target = kind === "stock" ? "modules/art/maps" : directory;
      const original = kind === "stock" ? target + "/" + source.split("/").pop() : source;
      const expected = target + "/" + output.split("/").pop();
      const posts = [];
      await page.route("**/upload", async route => {
        const request = route.request();
        const form = await new Response(request.postDataBuffer(), {headers: request.headers()}).formData();
        posts.push([request.resourceType(), form.get("source"), form.get("target"), form.get("upload").name]);
        await route.fulfill({json: {status: "success", path: expected}});
      });
      if (kind === "stock") {
        await loadInstalledFilePicker(page, process.env.FOUNDRY_INSTALL);
        await page.route("**/" + original, route => route.fulfill({contentType: "image/webp", body: Buffer.from(input)}));
      }
      await page.evaluate(({kind, directory, original, decision}) => {
        if (kind === "stock") {
          foundry.utils.getRoute = path => "/" + path;
          game.data = {files: {storages: ["data", "public"]}};
          game.modules = new Map([["art", {flags: {canUpload: true}}]]);
          window.CONST = {IMAGE_FILE_EXTENSIONS: {webp: "image/webp"}};
          const app = new CONFIG.ux.FilePicker({type: "image", allowUpload: true, callback: picker.callback});
          app.element = picker.element;
          app.sources.data.target = directory;
          app.element.querySelector('[data-name="tile:50% Keep.webp.WeBp"]').dataset.path = original;
          app.rendered = true;
          fieldA.value = original;
          fieldA.picker = window.picker = app;
        } else {
          window.folderAllowed = true;
          const permits = (source, target) => source !== "data" || target !== directory || window.folderAllowed;
          Object.defineProperty(picker, "canUpload", {get: () => permits(picker.activeSource, picker.target)});
          if (decision !== "live only") picker.constructor.ktx2CanUploadTo = permits;
          window.sharedUpload = async path => ({status: "success", path});
        }
        render();
      }, {kind, directory: target, original, decision});
      assert.equal(await page.evaluate(() => picker.canUpload), true);
      await open(page);
      await convert(page);
      await page.waitForFunction(() => window.workerReply);
      const allowed = decision === "allowed";
      const grants = await page.evaluate(async ({kind, navigate, allowed}) => {
        if (kind === "stock") game.modules.get("art").flags.canUpload = allowed;
        else window.folderAllowed = false;
        const originalGrant = picker.canUpload;
        if (navigate) {
          if (kind === "stock") picker.sources.data.target = "tokens";
          else {
            picker.activeSource = "public";
            picker.target = "tokens";
          }
          render();
        }
        const visibleGrant = picker.canUpload;
        workerReply();
        await dialog.submission;
        return [originalGrant, visibleGrant];
      }, {kind, navigate, allowed});
      assert.deepEqual(grants, [allowed, navigate || allowed]);
      assert.deepEqual(posts, allowed ? [["xhr", "data", target, filename]] : []);
      assert.deepEqual(await page.evaluate(() => ({
        uploads: uploads.map(u => u.destination), browses, selections, field: fieldA.value,
        other: fieldB.value, source: picker.activeSource, target: picker.target
      })), {
        uploads: [], browses: [], selections: allowed ? [expected] : [], field: allowed ? expected : original,
        other: "other.webp", source: navigate && kind === "custom" ? "public" : "data", target: navigate ? "tokens" : target
      });
      assert.match(await status(page).textContent(), allowed ? /^Saved / : /^Upload rejected\./);
    });
}

for (const [directory, navigate, decision, forwarding = false] of [
  ["maps", false, "denied"], ["maps", false, "unknown"],
  ["", false, "allowed"], ["", true, "denied"], ["", true, "allowed"], ["", true, "changed writer"],
  ["", false, "changed receiver during check"], ["maps", false, "denied", true], ["", true, "allowed", true],
  ["", true, "revoked while forwarding", true], ["", true, "changed method while forwarding", true],
  ["", true, "changed class while forwarding", true], ["", false, "opaque", true]
]) {
  test(`installed FilePicker row checks the configured writer for ${directory || "root"} ${navigate ? "after navigation" : "in place"}: ${decision}${forwarding ? " through a delayed override" : ""}`,
    installedPicker, async t => {
      const {page, input} = await jobFixture(t);
      const basename = source.split("/").pop();
      const original = [directory, basename].filter(Boolean).join("/");
      const expected = [directory, output.split("/").pop()].filter(Boolean).join("/");
      const posts = [];
      await page.route("**/upload", route => {
        posts.push(route.request().method());
        return route.fulfill({json: {error: "Unexpected stock upload"}});
      });
      await page.route("**/" + basename, route => route.fulfill({contentType: "image/webp", body: Buffer.from(input)}));
      await loadInstalledFilePicker(page, process.env.FOUNDRY_INSTALL);
      await page.evaluate(({directory, original, decision, forwarding}) => {
        const FilePicker = CONFIG.ux.FilePicker;
        foundry.utils.getRoute = path => "/" + path;
        foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
        game.data = {files: {storages: ["data", "public"]}};
        window.CONST = {IMAGE_FILE_EXTENSIONS: {webp: "image/webp"}};
        window.grants = new Set([directory]);
        window.checks = [];
        class ReceivingPicker extends FilePicker {
          static ktx2CanUploadTo(source, target) {
            checks.push([this === ReceivingPicker, source, target]);
            if (decision === "changed receiver during check") CONFIG.ux.FilePicker = DisplayedPicker;
            return source === "data" && grants.has(target);
          }
          get canUpload() { return this.constructor.ktx2CanUploadTo(this.activeSource, this.target); }
          static upload(source, target, file) {
            uploads.push([this === ReceivingPicker, source, target, file.name]);
            const path = [target, foundry.utils.encodeURL("/" + file.name).slice(1)].filter(Boolean).join("/");
            return {status: "success", path};
          }
        }
        // This live picker deliberately allows root. Its inherited upload delegates.
        class DisplayedPicker extends FilePicker {
          get canUpload() { return this.canCreateFolder; }
          static browse = picker.constructor.browse;
        }
        class ForwardingPicker extends DisplayedPicker {
          static ktx2CanUploadTo(source, target) { return source === "data" && target === directory; }
          static async prepare() {
            window.forwardingStarted = true;
            return new Promise(resolve => { window.releaseForward = resolve; });
          }
          static async upload(source, directory, ...rest) {
            if (!await this.prepare(source, directory)) return false;
            return super.upload(source, directory, ...rest);
          }
        }
        if (decision !== "opaque") ForwardingPicker.upload.ktx2PrepareForwardV1 = ForwardingPicker.prepare;
        if (decision === "unknown") delete ReceivingPicker.ktx2CanUploadTo;
        CONFIG.ux.FilePicker = ReceivingPicker;
        const Display = forwarding ? ForwardingPicker : DisplayedPicker;
        const app = new Display({type: "image", allowUpload: true, callback: picker.callback});
        app.element = picker.element;
        app.sources.data.target = directory;
        app.element.querySelector('[data-name="tile:50% Keep.webp.WeBp"]').dataset.path = original;
        app.rendered = true;
        app.render = () => render(app);
        fieldA.value = original;
        fieldA.picker = window.picker = app;
        render();
      }, {directory, original, decision, forwarding});
      await open(page);
      if (decision === "opaque") {
        assert.ok(await page.getByText("File upload is unavailable in this picker.", {exact: true}).isVisible());
        await attemptBlockedSubmit(page);
        assert.deepEqual(await page.evaluate(() => [uploads, workerRequests, selections, fieldA.value, fieldB.value]),
          [[], [], [], original, "other.webp"]);
        assert.deepEqual(posts, []);
        return;
      }
      await convert(page);
      await page.waitForFunction(() => window.workerReply);
      const paused = forwarding && decision !== "denied";
      if (paused) {
        await page.evaluate(() => workerReply());
        await page.waitForFunction(() => window.forwardingStarted);
        assert.deepEqual(await page.evaluate(() => [uploads, selections, fieldA.value]), [[], [], original]);
      }
      await page.evaluate(async ({decision, navigate, paused}) => {
        if (decision === "denied" || decision === "revoked while forwarding") grants.clear();
        if (decision === "changed writer" || decision === "changed method while forwarding") {
          CONFIG.ux.FilePicker.upload = () => uploads.push("replacement");
        }
        if (decision === "changed class while forwarding") {
          CONFIG.ux.FilePicker = class Replacement extends CONFIG.ux.FilePicker {
            static upload() { uploads.push("replacement"); }
          };
        }
        if (navigate) {
          picker.activeSource = "public";
          picker.sources.public.target = "tokens";
          render();
        }
        if (paused) releaseForward(true);
        else workerReply();
        await dialog.submission;
      }, {decision, navigate, paused});
      const allowed = decision === "allowed";
      const check = [true, "data", directory];
      const expectedChecks = [];
      if (paused || ["allowed", "denied", "changed receiver during check"].includes(decision)) expectedChecks.push(check);
      if (paused && (allowed || decision === "revoked while forwarding")) expectedChecks.push(check);
      assert.deepEqual(posts, []);
      assert.deepEqual(await page.evaluate(() => ({
        uploads, checks, selections, field: fieldA.value, other: fieldB.value,
        source: picker.activeSource, target: picker.target
      })), {
        uploads: allowed ? [[true, "data", directory, filename]] : [],
        checks: expectedChecks,
        selections: allowed ? [expected] : [], field: allowed ? expected : original, other: "other.webp",
        source: navigate ? "public" : "data", target: navigate ? "tokens" : directory
      });
      assert.match(await status(page).textContent(), allowed ? /^Saved / : /^Upload rejected\./);
    });
}

async function preparingUpload(t) {
  const {page} = await jobFixture(t);
  await loadInstalledFilePicker(page, process.env.FOUNDRY_INSTALL);
  await page.evaluate(directory => {
    const Stock = CONFIG.ux.FilePicker;
    foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
    game.data = {files: {storages: ["data"]}};
    window.CONST = {IMAGE_FILE_EXTENSIONS: {webp: "image/webp"}};
    const store = picker.constructor.upload;
    const provider = window.provider = Promise.withResolvers();
    class Display extends Stock {
      static browse = picker.constructor.browse;
      static upload(...args) { return super.upload(...args); }
    }
    Display.upload.ktx2PrepareForwardV1 = () => {
      window.preparing = true;
      return provider.promise;
    };
    class Receiver extends Stock {
      static ktx2CanUploadTo(source, target) {
        if (window.closeAtFinalCheck) queueMicrotask(() => {
          window.queuedCloseRan = true;
          dialog.close();
        });
        return source === "data" && target === directory;
      }
      static upload(...args) {
        // The receiving provider can synchronously re-enter the application's Close route.
        window.writerBeatQueuedClose = !window.queuedCloseRan;
        dialog.close();
        return store(...args);
      }
    }
    CONFIG.ux.FilePicker = Receiver;
    const app = new Display({type: "image", allowUpload: true, callback: picker.callback});
    app.sources.data.target = directory;
    app.element = picker.element;
    app.rendered = true;
    app.render = () => render(app);
    fieldA.picker = window.picker = app;
    render();
  }, directory);
  await open(page);
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  await page.evaluate(() => {
    // A later click on the footer also has its own submission in the fixture.
    dialog.submission.then(() => { window.conversionFinished = true; });
    workerReply();
  });
  await page.waitForFunction(() => window.preparing);
  return page;
}

for (const [action, lateReply] of [["Close", "success"], ["Close window", "failure"], ["Escape", "pending"]]) {
  test(`${action} cancels forwarding preparation before a ${lateReply} provider reply`, installedPicker, async t => {
    const page = await preparingUpload(t);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("HeapProfiler.collectGarbage");
    assert.ok(await page.evaluate(() => encodedBuffer.deref() instanceof ArrayBuffer));
    if (action === "Escape") await page.getByRole("button", {name: "Close", exact: true}).press("Escape");
    else await page.getByRole("button", {name: action, exact: true}).click();
    await page.locator("dialog").waitFor({state: "detached", timeout: 1000});
    await page.waitForFunction(() => window.conversionFinished, undefined, {timeout: 1000});
    await cdp.send("HeapProfiler.collectGarbage");
    assert.ok(await page.evaluate(() => encodedBuffer.deref() === undefined));
    assert.deepEqual(await page.getByRole("alert").allTextContents(), ["Conversion canceled before upload."]);
    await page.evaluate(late => {
      if (late === "success") provider.resolve(true);
      if (late === "failure") provider.reject(Error("Late refusal"));
    }, lateReply);
    assert.deepEqual(await page.evaluate(() => [terminated, uploads, files.size, selections, browses, fieldA.value]),
      [1, [], 2, [], [], source]);
  });
}

test("the actual writer holds Close from invocation and confirms the prepared file once", installedPicker, async t => {
  const page = await preparingUpload(t);
  await page.clock.install();
  await page.clock.fastForward(120_001);
  assert.equal(await status(page).textContent(), "Preparing upload");
  await page.evaluate(() => { window.closeAtFinalCheck = true; provider.resolve(true); });
  await page.waitForFunction(() => uploads.length === 1);
  assert.ok(await page.evaluate(() => writerBeatQueuedClose && queuedCloseRan));
  await page.getByRole("button", {name: "Close", exact: true}).click();
  assert.equal(await status(page).textContent(), "Uploading KTX2");
  await page.evaluate(() => answer("created"));
  await waitForStage(page, "Saved ");
  assert.deepEqual(await page.evaluate(() => [uploads.length, selections, fieldA.value]), [1, [output], output]);
});

test("dismissing the tile picker before upload confirmation preserves the original field", async t => {
  const {page} = await jobFixture(t);
  await startDelayedUpload(page);
  await page.evaluate(() => {
    picker.rendered = false;
    picker.element.remove();
  });
  assert.equal(await page.locator("#picker").count(), 0);
  assert.ok(await page.evaluate(() => fieldA.isConnected && fieldA.form.isConnected && fieldA.picker === picker));
  assert.deepEqual(await page.evaluate(() => [fieldA.value, selections]), [source, []]);

  await page.evaluate(() => answer("created"));
  await waitForStage(page, "The original listing is unavailable.");
  await page.waitForFunction(path => fieldA.value === path, output);

  assert.deepEqual(await page.evaluate(path => [
    uploads.map(upload => upload.destination.path), selections, browses, renders,
    fieldA.value, fieldB.value, files.get(path)
  ], output), [[output], [output], [], 0, output, "other.webp", [11, 22, 33]]);
  assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB). The original listing is unavailable.`);
});

for (const scenario of ["unchecked", "standalone", "closed tile", "replaced picker", "listing failure", "selection failure", "dismissed picker"]) {
  test(`confirmed creation reports the picker outcome for ${scenario}`, async t => {
    const {page} = await jobFixture(t, {bound: scenario !== "standalone"});
    await open(page);
    if (scenario === "unchecked") await page.getByLabel("Use it in the current field").uncheck();
    if (scenario === "standalone") assert.equal(await page.getByRole("checkbox", {name: "Use it in the current field"}).isDisabled(), true);
    await convert(page);
    await page.waitForFunction(() => window.workerReply);
    await page.evaluate(scenario => {
      window.listingError = scenario === "listing failure";
      window.selectionError = scenario === "selection failure";
      window.listingGate = new Promise(resolve => { window.releaseListing = resolve; });
      workerReply();
    }, scenario);
    await page.waitForFunction(() => uploads.length === 1);
    // The binding was captured when the row opened. Invalidate it before confirmation
    // so the independent field operation must recheck the original form and picker.
    await page.evaluate(scenario => {
      if (scenario === "closed tile") fieldA.form.remove();
      if (scenario === "replaced picker") fieldA.picker = {};
      answer("created");
    }, scenario);
    await page.waitForFunction(() => browses.length === 1);
    await page.evaluate(scenario => {
      if (scenario === "dismissed picker") { picker.rendered = false; picker.element.remove(); }
      releaseListing();
    }, scenario);
    const expectedMessage = {
      "closed tile": " The original field is unavailable.", "replaced picker": " The original field is unavailable.",
      "listing failure": " Could not refresh the listing. Listing failed",
      "selection failure": " Could not fill the original field. Field refused selection",
      "dismissed picker": " The original listing is unavailable."
    };
    const report = `Saved ${output} (0.000003 MB).${expectedMessage[scenario] ?? ""}`;
    await waitForStage(page, report);
    assert.equal(await status(page).textContent(), report);
    const applied = scenario === "listing failure" || scenario === "dismissed picker";
    if (applied) await page.waitForFunction(path => fieldA.value === path, output);
    else await page.waitForFunction(() => renders > 0);
    assert.deepEqual(await page.evaluate(() => [uploads.length, fieldA.value, fieldB.value, persisted, tileSaves, files.size, renders]),
      [1, applied ? output : source, "other.webp", source, 0, 3, ["listing failure", "dismissed picker"].includes(scenario) ? 0 : 1]);
    if (scenario === "unchecked") assert.deepEqual(await page.evaluate(() => selections), []);
  });
}

for (const kind of ["denied", "stored then false", "collision", "lost", "missing", "empty", "ambiguous", "mismatch"]) {
  test(`upload result ${kind} retains the field and sends one request`, async t => {
    const {page, input} = await jobFixture(t, {locale: kind === "lost" ? "ru" : "en"});
    if (kind === "collision") await page.evaluate(path => files.set(path, [77]), output);
    await startDelayedUpload(page);
    await page.evaluate(() => dialog.close());
    await page.evaluate(kind => answer(kind), kind);
    await page.waitForFunction(() => document.querySelector("progress").hidden);
    const expected = {denied: "Upload rejected. Permission denied",
      lost: `Создание файла не подтверждено. Проверьте путь ${output} в окне выбора файла. Connection lost`};
    assert.equal(await status(page).textContent(), expected[kind] ?? `Creation unconfirmed. Check ${output} in the File Picker.`);
    assert.deepEqual(await page.locator("dialog dd[data-path]").allTextContents(), [source, decodeURIComponent(output)]);
    if (kind === "collision") assert.equal(await page.getByRole("alert").textContent(), "File exists");
    await attemptBlockedSubmit(page);
    const result = await page.evaluate(([source, output]) => ({
      sourceBytes: files.get(source), outputBytes: files.get(output), fileCount: files.size,
      destinations: uploads.map(upload => upload.destination), uuidCalls, browses, renders, selections,
      fields: [fieldA.value, fieldB.value], persisted, tileSaves
    }), [source, output]);
    const outputBytes = kind === "denied" ? undefined : kind === "collision" ? [77] : [11, 22, 33];
    assert.deepEqual(result, {
      sourceBytes: input, outputBytes, fileCount: outputBytes ? 3 : 2,
      destinations: [{directory, source: "data", filename, path: output}], uuidCalls: 1,
      browses: [], renders: 0, selections: [], fields: [source, "other.webp"], persisted: source, tileSaves: 0
    });
    await page.evaluate(() => dialog.close());
    assert.equal(await page.locator("dialog").count(), 0);
  });
}

test("promise-only picker discloses missing progress and can dismiss its still-pending upload", async t => {
  const {page} = await jobFixture(t);
  await page.clock.install();
  await open(page);
  assert.match(await page.locator("[data-upload-warning]").textContent(), /progress unavailable for this picker/i);
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  await page.evaluate(() => workerReply());
  await page.waitForFunction(() => uploads.length === 1);
  assert.equal(await page.locator("progress").getAttribute("value"), null);
  await page.clock.fastForward(120_001);
  assert.match(await status(page).textContent(), /picker has not reported back.*Closing stops observation/);
  await page.evaluate(() => dialog.close());
  await page.evaluate(() => answer("created"));
  assert.deepEqual(await page.evaluate(() => [uploads.length, fieldA.value, browses, selections]), [1, source, [], []]);
});

test("dismissing a stalled transfer stops observation even when storage later confirms", async t => {
  const {page} = await jobFixture(t, {measuredProgress: true});
  await page.clock.install();
  await startDelayedUpload(page);
  await page.evaluate(() => uploadProgress(17));
  await page.clock.fastForward(120_001);
  assert.match(await status(page).textContent(), /17 bytes.*Still waiting/);
  await page.getByRole("button", {name: "Close", exact: true}).click();
  await page.evaluate(() => { uploadProgress(18); bodySent(); answer("created"); });
  assert.deepEqual(await page.evaluate(p => [uploadSignal.aborted, document.querySelectorAll("dialog").length,
    files.get(p), uploads.length, browses.length, selections, fieldA.value], output), [true, 0, [11, 22, 33], 1, 0, [], source]);
});

for (const outcome of ["confirm", "deny", "dismiss", "lost"]) {
  test(`one upload survives advancing bytes, stall, recovery and delayed confirmation: ${outcome}`, async t => {
    const {page, input} = await jobFixture(t, {measuredProgress: true});
    await page.clock.install();
    await startDelayedUpload(page);
    await page.evaluate(() => uploadProgress(0, 100));
    assert.equal(await page.locator("progress").getAttribute("value"), "0");
    for (const n of [20, 40]) {
      await page.clock.fastForward(85_000);
      await page.evaluate(n => uploadProgress(n, 100), n);
      assert.equal(await status(page).textContent(), `Uploading KTX2 — ${n}%`);
    }
    await page.clock.fastForward(80_000);
    await page.evaluate(() => { uploadProgress(40, 100); uploadProgress(25, 100); });
    await page.clock.fastForward(41_000);
    assert.match(await status(page).textContent(), /40 bytes.*No upload progress for two minutes/);
    await page.evaluate(() => uploadProgress(60, undefined));
    assert.match(await status(page).textContent(), /60 bytes/);
    assert.equal(await page.locator("progress").getAttribute("value"), null);
    if (outcome === "confirm") await page.evaluate(() => bodySent());
    else await page.evaluate(() => uploadProgress(100, 100));
    assert.equal(await status(page).textContent(), "Waiting for Foundry to confirm…");
    if (outcome !== "deny") {
      await page.evaluate(() => answer("silent"));
      assert.deepEqual(await page.evaluate(p => [files.get(p), fieldA.value], output), [[11, 22, 33], source]);
    }
    await page.evaluate(() => dialog.close());
    await page.clock.fastForward(90_000);
    await page.evaluate(() => { bodySent(); uploadProgress(100, 100); });
    await page.clock.fastForward(31_000);
    assert.match(await status(page).textContent(), /Confirmation delayed.*may already be saved/);
    if (outcome === "dismiss") {
      await page.getByRole("button", {name: "Close", exact: true}).click();
      assert.equal(await page.locator("dialog").count(), 0);
    }
    await page.evaluate(outcome => {
      if (outcome === "deny") answer("denied");
      else if (outcome === "lost") rejectLate();
      else confirmLate();
    }, outcome);
    if (outcome !== "dismiss") {
      await page.waitForFunction(() => document.querySelector("progress").hidden);
      const message = await status(page).textContent();
      if (outcome === "confirm") assert.equal(message, `Saved ${output} (0.000003 MB).`);
      else if (outcome === "deny") assert.equal(message, "Upload rejected. Permission denied");
      else assert.ok(message.includes(output) && message.includes("Creation unconfirmed"));
    }
    await page.evaluate(() => { uploadProgress(1, 2); bodySent(); });
    const applied = outcome === "confirm";
    assert.deepEqual(await page.evaluate(([s, p]) => [uploadSignal.aborted, files.get(s), files.get(p), uploads.length,
      browses.length, selections, fieldA.value, fieldB.value, persisted], [source, output]),
      [true, input, outcome === "deny" ? undefined : [11, 22, 33], 1, Number(applied), applied ? [output] : [],
        applied ? output : source, "other.webp", source]);
  });
}

test("confirmed creation reports both stalled picker deadlines and ignores their late settlements", async t => {
  const {page} = await jobFixture(t);
  await page.clock.install();
  await page.evaluate(() => {
    const render = picker.render;
    const select = picker.callback;
    const pending = new Promise(resolve => { window.releasePicker = resolve; });
    picker.render = async () => { await render(); await pending; };
    picker.callback = async (path, app) => { select(path, app); await pending; };
  });
  await startDelayedUpload(page);
  await page.evaluate(() => answer("created"));
  await page.waitForFunction(path => renders && fieldA.value === path, output);
  const saved = `Saved ${output} (0.000003 MB).`;
  assert.equal(await status(page).textContent(), saved);
  await page.clock.fastForward(16_000);
  const report = saved + " Could not refresh the listing. Timed out waiting for a response."
    + " Could not fill the original field. Timed out waiting for a response.";
  assert.equal(await status(page).textContent(), report);
  await page.evaluate(() => releasePicker());
  assert.equal(await status(page).textContent(), report);
  assert.deepEqual(await page.evaluate(() => [uploads.length, browses.length, renders, selections]), [1, 1, 1, [output]]);
});

async function listingFixture(t, {samePicker = true, bound = false} = {}) {
  const {page} = await jobFixture(t, {bound});
  await page.evaluate(({samePicker, source, plain}) => {
    window.jobs = [];
    // 14.371's texture filter includes image and video extensions, Basis and KTX2.
    picker.type = "texture";
    picker.extensions = [".apng", ".avif", ".bmp", ".gif", ".jpeg", ".jpg", ".png", ".svg", ".tiff", ".webp",
      ".m4v", ".mp4", ".ogv", ".webm", ".basis", ".ktx2"];
    files.set(picker.target + "/notes.txt", [88]);
    picker.constructor.browse = (source, target, options) => new Promise(resolve => {
      const listing = [...files.keys()].filter(path => options.extensions.includes(path.slice(path.lastIndexOf(".")).toLowerCase()));
      const result = {target, files: listing};
      browses.push({source, target, options, reply: () => resolve(result)});
    });

    const states = {RENDERING: 1, RENDERED: 2, CLOSING: -2, CLOSED: -1};
    foundry.applications.api.ApplicationV2 = {RENDER_STATES: states};
    function installLifecycle(app) {
      // ApplicationV2 serializes render and close. A render prepares its context
      // before RENDERING, replaces HTML from that snapshot, then emits the render hook.
      let tail = Promise.resolve();
      const enqueue = operation => (tail = tail.then(operation));
      app.whenIdle = () => tail;
      app.state = states.RENDERED;
      Object.defineProperty(app, "rendered", {get() { return this.state === states.RENDERED; }});
      app.result = {target: app.target, files: [source, plain]};
      app.render = ({force = false} = {}) => enqueue(async () => {
        if (app.state === states.CLOSED && !force) return;
        const paths = [...app.result.files];
        app.state = states.RENDERING;
        await app.renderGate;
        const list = app.element.querySelector(".files-list");
        const template = list.firstElementChild;
        list.replaceChildren(...paths.map(path => {
          const row = template.cloneNode(false);
          row.dataset.path = path;
          row.textContent = row.dataset.name = decodeURIComponent(path.split("/").pop());
          return row;
        }));
        if (force && !app.element.isConnected) document.body.append(app.element);
        app.state = states.RENDERED;
        render(app);
      });
      app.close = () => enqueue(async () => {
        app.state = states.CLOSING;
        await app.closeGate;
        app.element.remove();
        app.state = states.CLOSED;
      });
      app.holdRender = () => {
        app.renderGate = new Promise(resolve => { app.releaseRender = resolve; });
        app.heldRender = app.render();
      };
    }

    window.secondPicker = picker;
    if (!samePicker) {
      window.secondPicker = {...picker, element: picker.element.cloneNode(true)};
      secondPicker.element.id = "second-picker";
      document.body.append(secondPicker.element);
      installLifecycle(secondPicker);
    }
    installLifecycle(picker);
    return Promise.all([...new Set([picker, secondPicker])].map(app => app.render()));
  }, {samePicker, source, plain});
  return page;
}

for (const scenario of ["same", "rerender", "independent"]) {
  const names = {
    same: "older browse cannot hide a newer confirmed conversion in the same picker",
    rerender: "newer browse during a held same-directory rerender survives the older reply",
    independent: "out-of-order conversion browses refresh different pickers independently"
  };
  test(names[scenario], async t => {
    const samePicker = scenario !== "independent";
    const page = await listingFixture(t, {samePicker});
    const otherUUID = "09f71ed5-46fa-43b6-84d0-ce15055b21cb";
    const paths = [output, output.replace(uuid, otherUUID)];
    const payloads = [[11, 22, 33], [44, 55, 66, 77]];

    for (const [i, path] of paths.entries()) {
      const id = (i === 0 || samePicker) ? "picker" : "second-picker";
      await page.evaluate(uuid => { crypto.randomUUID = () => uuid; window.workerReply = undefined; }, [uuid, otherUUID][i]);
      await page.locator(`#${id} [data-name="tile:50% Keep.webp.WeBp"] button`).click();
      const dialog = page.locator("dialog").nth(i);
      assert.equal(await dialog.locator('[data-path="sibling"]').textContent(), decodeURIComponent(path));
      await dialog.locator('[data-action="convert"]').click();
      await page.waitForFunction(() => window.workerReply);
      await page.evaluate(bytes => workerReply(bytes), payloads[i]);
      await page.waitForFunction(count => uploads.length === count, i + 1);
      await page.evaluate(() => { jobs.push(dialog); answer("created"); });
      await page.waitForFunction(count => browses.length === count, i + 1);
    }

    async function settleBrowse(i) {
      await page.evaluate(async i => { browses[i].reply(); await jobs[i].submission; }, i);
    }
    async function checkListing(app, expected) {
      const installed = await page.evaluate(app => window[app].result, app);
      const id = await page.evaluate(app => window[app].element.id, app);
      const visible = await page.locator(`#${id} .files-list > [data-file]:visible`).evaluateAll(rows => rows.map(row => row.dataset.path));
      assert.deepEqual({installed, visible}, {installed: {target: directory, files: expected}, visible: expected});
    }

    const both = [source, plain, ...paths];
    if (scenario === "rerender") {
      await page.evaluate(() => picker.holdRender());
      assert.equal(await page.evaluate(() => picker.state), 1);
      await page.evaluate(() => browses[1].reply());
      await page.evaluate(async () => { picker.releaseRender(); await picker.heldRender; await jobs[1].submission; });
    } else await settleBrowse(1);
    await checkListing("secondPicker", both);
    await settleBrowse(0);
    await checkListing("secondPicker", both);
    if (!samePicker) await checkListing("picker", [source, plain, paths[0]]);
    assert.deepEqual(await page.evaluate(() => browses.map(({source, target}) => [source, target])),
      [["data", directory], ["data", directory]]);
    assert.deepEqual(await page.evaluate(() => uploads.map(({destination, bytes}) => [destination.path, bytes])),
      paths.map((path, i) => [path, payloads[i]]));
    const saved = paths.map((path, i) => `Saved ${path} (${payloads[i].length / 1_000_000} MB).`);
    const reports = await page.getByRole("status").allTextContents();
    assert.deepEqual(reports, [saved[0] + (samePicker ? " The original listing is unavailable." : ""), saved[1]]);
    assert.ok(await page.evaluate(() => browses.every(({options}) => options.type === "texture"
      && options.extensions.includes(".webp") && options.extensions.includes(".ktx2") && options.wildcard === false)));
  });
}

for (const transition of ["same directory", "queued close", "closing", "new source", "new directory", "deadline"]) {
  test(`confirmation starts a browse during render and respects ${transition}`, async t => {
    const page = await listingFixture(t, {bound: true});
    if (transition === "deadline") await page.clock.install();
    await startDelayedUpload(page);
    await page.evaluate(() => picker.holdRender());
    assert.equal(await page.evaluate(() => picker.state), 1);
    await page.evaluate(() => answer("created"));
    await page.waitForFunction(() => browses.length === 1 && selections.length === 1, null, {timeout: 1000});

    if (transition === "queued close" || transition === "closing") {
      await page.evaluate(() => {
        picker.closeGate = new Promise(resolve => { picker.releaseClose = resolve; });
        picker.close();
      });
      if (transition === "closing") {
        await page.evaluate(() => picker.releaseRender());
        await page.waitForFunction(() => picker.state === -2 && picker.element.isConnected);
      }
    }

    await page.evaluate(() => browses[0].reply());
    if (transition === "deadline") await page.clock.fastForward(16_000);
    await page.evaluate(async transition => {
      if (transition === "new source") picker.activeSource = "public";
      if (transition === "new directory") picker.target = "tokens";
      picker.releaseRender();
      picker.releaseClose?.();
      await dialog.submission;
      await picker.whenIdle();
    }, transition);

    const refreshed = transition === "same directory";
    const closed = transition === "queued close" || transition === "closing";
    const note = transition === "deadline" ? " Could not refresh the listing. Timed out waiting for a response."
      : refreshed ? "" : " The original listing is unavailable.";
    assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB).${note}`);
    assert.deepEqual(await page.evaluate(() => [picker.result.files, picker.element.isConnected, uploads.length,
      browses.length, selections, fieldA.value, fieldB.value]), [
      refreshed ? [source, plain, output] : [source, plain], !closed, 1, 1, [output], output, "other.webp"
    ]);
  });
}

test("silent listing acknowledgement preserves confirmed creation and ignores its late result", async t => {
  const {page} = await jobFixture(t, {locale: "ru"});
  await page.clock.install();
  await startDelayedUpload(page);
  await page.evaluate(() => {
    window.listingGate = new Promise(resolve => { window.releaseListing = resolve; });
    answer("created");
  });
  await page.waitForFunction(() => browses.length === 1);
  await page.clock.fastForward(16_000);
  const message = `Сохранён файл ${output} (0,000003 МБ). Не удалось обновить список файлов. Время ожидания ответа истекло.`;
  assert.equal(await status(page).textContent(), message);
  assert.ok(await page.locator("progress").isHidden());
  await page.evaluate(() => dialog.close());
  assert.equal(await page.locator("dialog").count(), 0);
  // Return to the same folder with newer listing data before the original callback arrives.
  await page.evaluate(folder => {
    picker.target = "tokens";
    picker.target = folder;
    picker.result = {target: folder, files: ["newer.webp"]};
    releaseListing();
  }, directory);
  assert.deepEqual(await page.evaluate(() => [picker.result.files, renders, browses.length, uploads.length,
    selections, fieldA.value, fieldB.value, persisted]), [["newer.webp"], 0, 1, 1, [output], output, "other.webp", source]);
});

test("incompatible EXIF 6 decoder result stops the picker dialog before upload or field changes", async t => {
  const input = await readFile(new URL("./fixtures/exif6-3072x4096.webp", import.meta.url));
  const {page} = await jobFixture(t, {realWorker: true, bytes: Array.from(input)});
  const worker = await readFile(new URL("../scripts/encoder-worker.js", import.meta.url), "utf8");
  await page.context().route("**/scripts/encoder-worker.js", route => route.fulfill({
    contentType: "text/javascript",
    body: `const nativeDecode = self.createImageBitmap.bind(self);
      self.createImageBitmap = blob => nativeDecode(blob, {resizeWidth: 13, resizeHeight: 9});
      ${worker}`
  }));
  await open(page);
  await ready(page);
  await convert(page);
  await waitForStage(page, "Decoding WebP failed.");
  assert.match(await status(page).textContent(), /dimensions disagree/);
  assert.deepEqual(await page.evaluate(() => [uploads, selections, browses, fieldA.value, fieldB.value,
    persisted, [...files.keys()]]), [[], [], [], source, "other.webp", source, [source, plain]]);
});

for (const locale of ["en", "ru"]) test(`${locale} picker rejects a complete empty 4×4 Compact frame`, async t => {
  const {page} = await jobFixture(t, {realWorker: true, locale, bytes: Array.from(webp)});
  const worker = await readFile(new URL("../scripts/encoder-worker.js", import.meta.url), "utf8");
  const attempts = [];
  page.on("console", message => {
    if (message.text().startsWith("encode-attempt ")) attempts.push(message.text());
  });
  await page.context().route("**/scripts/encoder-worker.js", route => route.fulfill({
    contentType: "text/javascript",
    body: worker + `
      const encode = encodePixels, load = loadZstd;
      encodePixels = (...args) => { console.log("encode-attempt " + args[2]); return encode(...args); };
      loadZstd = async () => ({...await load(), ZstdCompressStreamBinding: class {
        begin() { return true; }
        transform() { return true; }
        end(emit) { emit(Uint8Array.of(0x28, 0xb5, 0x2f, 0xfd, 0x20, 0, 1, 0, 0)); return true; }
        delete() {}
      }});`
  }));
  await open(page);
  await ready(page);
  await convert(page);
  const reason = await page.evaluate(() => game.i18n.localize("ktx2-asset-compressor.dialog.compactInvalid"));
  await waitForStage(page, reason);
  assert.deepEqual(attempts, ["encode-attempt uastc"]);
  assert.deepEqual(await page.evaluate(() => [uploads, selections, browses, fieldA.value, fieldB.value,
    persisted, [...files.keys()]]), [[], [], [], source, "other.webp", source, [source, plain]]);
});

for (const locale of ["en", "ru"]) for (const stage of ["compactStartup", "compactInvalid"]) {
  test(`${locale} Compact ${stage} ends the submission before upload or field changes`, async t => {
    const {page} = await jobFixture(t, {locale});
    await open(page);
    await ready(page);
    await convert(page);
    await page.waitForFunction(() => window.workerUpdate);
    const reason = await page.evaluate(stage => {
      workerUpdate({type: "encode", error: {stage, message: "injected"}});
      return game.i18n.localize("ktx2-asset-compressor.dialog." + stage);
    }, stage);
    await waitForStage(page, reason);
    assert.deepEqual(await page.evaluate(() => [workerRequests.map(r => r.type), uploads, selections, fieldA.value, persisted]),
      [["inspect", "encode"], [], [], source, source]);
  });
}

for (const failure of ["read", "malformed", "animated", "disagreeing", "initialization", "encoder"]) {
  test(`${failure} failure reports the stage with zero uploads`, async t => {
    const bytes = failure === "malformed" ? [1, 2, 3] : failure === "animated"
      ? [...Buffer.from("RIFF\x0c\0\0\0WEBPANIM\0\0\0\0", "binary")] : failure === "disagreeing"
      ? [...webpContainer(chunk("VP8X", Buffer.alloc(10)), webp.subarray(12))] : undefined;
    const {page, input} = await jobFixture(t, {realWorker: failure !== "encoder", bytes, httpStatus: failure === "read" ? 404 : 200});
    await page.evaluate(path => files.set(path, [88]), output);
    if (failure === "initialization") {
      await page.context().route("**/basis_encoder.wasm", route => route.abort());
    }
    await open(page);
    if (failure === "encoder") {
      await convert(page);
      await page.waitForFunction(() => window.workerError);
      await page.evaluate(() => workerError());
    }
    await waitForStage(page, "failed.");
    const reasons = {read: /Reading WebP failed\. HTTP 404/, malformed: /Validating WebP failed\. Invalid WebP/,
      animated: /Validating WebP failed\. Animated WebP/, disagreeing: /Validating WebP failed\..*dimensions disagree/,
      initialization: /Checking WebP and encoder failed\./, encoder: /Encoding KTX2 failed\. Encoder failed/};
    assert.match(await status(page).textContent(), reasons[failure]);
    assert.equal(await page.getByLabel("Preset").inputValue(), failure === "encoder" ? "uastc-zstd" : "");
    await attemptBlockedSubmit(page);
    assert.deepEqual(await page.evaluate(([s, p]) => [files.get(s), files.get(p), uploads, fieldA.value], [source, output]),
      [input, [88], [], source]);
  });
}

test("reading reports measured progress and can close before any worker starts", async t => {
  const {page} = await jobFixture(t);
  await page.evaluate(() => {
    window.fetch = (_path, {signal}) => Promise.resolve(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.of(1, 2));
        signal.addEventListener("abort", () => controller.error(signal.reason), {once: true});
      }
    }), {headers: {"content-length": "8"}}));
  });
  await open(page);
  await page.waitForFunction(() => document.querySelector("progress").value === 0.25);
  await attemptBlockedSubmit(page);
  assert.equal(await status(page).textContent(), "Reading WebP");
  await page.getByRole("button", {name: "Close", exact: true}).click();
  assert.deepEqual(await page.getByRole("alert").allTextContents(), ["Conversion canceled before upload."]);
  assert.deepEqual(await page.evaluate(() => [typeof window.workerReply, uploads, files.size, selections]), ["undefined", [], 2, []]);
});

test("fromButton binding sends a native change only to the same connected input and form", async t => {
  const {page} = await jobFixture(t);
  await page.evaluate(async () => {
    const {openConversionDialog} = await import("/scripts/conversion-dialog.mjs");
    const {renderPicker} = await import("/scripts/file-picker.mjs");
    const input = document.createElement("input");
    input.value = fieldA.value;
    fieldA.form.append(input);
    window.changes = [];
    fieldA.form.addEventListener("change", event => changes.push([event.target === input, input.value]));
    const direct = {...picker, field: input, callback: null};
    renderPicker(direct, direct.element, context => openConversionDialog(context, {
      createSibling: (destination, bytes, progress, {dispatch}) => dispatch(() => ({status: "created", path: destination.path}))
    }));
  });
  await open(page);
  await convert(page);
  await page.waitForFunction(() => window.workerReply);
  await page.evaluate(() => workerReply());
  await waitForStage(page, "Saved ");
  await page.waitForFunction(() => changes.length > 0);
  assert.deepEqual(await page.evaluate(() => [changes, fieldA.value, fieldB.value, persisted]),
    [[[true, output]], source, "other.webp", source]);
});

for (const identical of [false, true]) {
  test(`two GMs submit distinct encodings with ${identical ? "identical" : "distinct"} UUIDs`, async t => {
    const otherUUID = identical ? uuid : "09f71ed5-46fa-43b6-84d0-ce15055b21cb";
    const first = await jobFixture(t, {realWorker: true});
    const second = await jobFixture(t, {realWorker: true, bytes: first.input, jobUUID: otherUUID});
    const pages = [first.page, second.page];
    const paths = [output, output.replace(uuid, otherUUID)];
    const files = new Map([[source, first.input], [plain, [41, 42]]]);
    const writes = [];
    const bothChecked = Promise.withResolvers();
    for (const [index, page] of pages.entries()) {
      await page.evaluate(id => { game.user.id = id; }, `gm${index}`);
      await page.exposeFunction("sharedUpload", async (path, bytes) => {
        // Both fixture callers observe the absent name before either stores its bytes.
        assert.equal(files.has(path), false);
        writes.push({index, path, bytes});
        if (writes.length === 2) bothChecked.resolve();
        await bothChecked.promise;
        files.set(path, bytes);
        return {status: "success", path};
      });
      await open(page);
      assert.equal(await page.locator('dd[data-path="sibling"]').textContent(), decodeURIComponent(paths[index]));
    }
    await second.page.getByLabel("Preset").selectOption("etc1s");
    await Promise.all(pages.map(convert));
    await Promise.all(pages.map(page => waitForStage(page, "Saved ")));
    assert.equal(writes.length, 2);
    assert.notEqual(hash(writes[0].bytes), hash(writes[1].bytes));
    for (const {index, path, bytes} of writes) {
      assert.equal(path, paths[index]);
      assert.equal(await status(pages[index]).textContent(), `Saved ${path} (${bytes.length / 1_000_000} MB).`);
      await pages[index].waitForFunction(expected => fieldA.value === expected, path);
      assert.deepEqual(await pages[index].evaluate(() => [uploads.length, selections, fieldA.value, persisted]),
        [1, [path], path, source]);
      if (!identical) assert.deepEqual(files.get(path), bytes);
    }
    if (identical) assert.ok(writes.some(({bytes}) => hash(bytes) === hash(files.get(output))));
    assert.equal(hash(files.get(source)), hash(first.input));
    assert.equal(hash(files.get(plain)), hash([41, 42]));
    assert.equal(files.size, identical ? 3 : 4);
  });
}

async function tileJob(t, options) {
  const job = await jobFixture(t, options);
  const {page} = job;
  await loadInstalledFilePicker(page, process.env.FOUNDRY_INSTALL);
  await page.context().route("**/client/applications/elements/*.mjs", route => route.fulfill({
    contentType: "text/javascript", path: join(process.env.FOUNDRY_INSTALL, new URL(route.request().url()).pathname)
  }));
  await page.evaluate(async ({source, directory}) => {
    const Stock = foundry.applications.apps.FilePicker;
    foundry.utils.isSubclass = (type, base) => type === base || type.prototype instanceof base;
    foundry.utils.getRoute = path => "/foundry/" + path;
    game.data = {files: {storages: ["data", "public"]}};
    game.user.can = permission => ["FILES_BROWSE", "FILES_UPLOAD"].includes(permission);
    game.modules = new Map();
    window.CONST = {TEXTURE_FILE_EXTENSIONS: {webp: "image/webp"}, FILE_PICKER_PUBLIC_DIRS: ["icons"]};
    window.tileListings = [];
    game.socket = {emit(event, data, options, reply) {
      tileListings.push([event, data, options]);
      const respond = () => reply(window.listingReply ?? {target: directory, files: [source]});
      if (window.holdTileBrowse) window.releaseBrowse = respond;
      else respond();
    }};
    const upload = picker.constructor.upload;
    class Provider extends Stock {
      static ktx2CanUploadTo(source, target) { return !window.denyTile && source === "data" && target === directory; }
      static upload(...args) { return upload(...args); }
      // Exercise the real native Browse button and its callback without opening a second fixture app.
      async browse() { window.nativeBrowses++; }
      render() { window.nativePicker = this; }
    }
    CONFIG.ux.FilePicker = Provider;
    window.nativeBrowses = 0;
    window.tileChanges = [];
    window.storedTexture = "maps/previous.webp";
    for (const field of [fieldA, fieldB]) {
      const form = field.form;
      delete field.form;
      delete field.value;
      field.setAttribute("type", "texture");
      field.setAttribute("value", field === fieldA ? storedTexture : "maps/B.webp");
      const appearance = document.createElement("section");
      appearance.dataset.tab = "appearance";
      form.append(appearance);
      appearance.append(field);
    }
    const {default: Field} = await import("/client/applications/elements/file-picker.mjs");
    customElements.define(Field.tagName, Field);
    window.persisted = storedTexture;
    fieldA.value = source.slice("/foundry/".length);
    fieldA.picker = picker;
    fieldA.form.addEventListener("change", e => {
      if (e.target === fieldA) tileChanges.push(fieldA.value);
    });
    window.sheetA = {form: fieldA.form, document: {texture: {src: storedTexture}}, isEditable: true, rendered: true};
    window.sheetB = {form: fieldB.form, document: {texture: {src: fieldB.value}}, isEditable: true, rendered: true};
    renderTile(sheetA);
    renderTile(sheetB);
  }, {source, directory});
  return job;
}

const tileButton = page => page.locator("#tileA .ktx2-tile-action");

// Installed after render, so these signals belong to the per-activation field observers.
async function observeActivationGuards(page) {
  await page.evaluate(() => {
    window.guardSignals = [];
    const add = fieldA.addEventListener;
    fieldA.addEventListener = function(type, listener, options) {
      if (type === "input") guardSignals.push(options.signal);
      return add.call(this, type, listener, options);
    };
  });
}

test("Row writer setup releases the guard on failure and retries with the displayed row", async t => {
  const {page, reads} = await jobFixture(t);
  await observeActivationGuards(page);
  await page.evaluate(() => {
    const provider = picker.constructor;
    window.CONFIG = {ux: {FilePicker: provider}};
    const upload = provider.upload;
    Object.defineProperty(provider, "upload", {configurable: true, get() { throw Error("Writer unavailable"); }});
    window.restoreWriter = () => Object.defineProperty(provider, "upload", {configurable: true, value: upload});
    Object.defineProperty(provider, "browse", {get() { throw Error("Listing unavailable"); }});
  });
  await open(page);
  assert.deepEqual(await page.evaluate(() => [guardSignals.map(s => s.aborted), previews.length, uploads.length,
    workerRequests.length, selections]), [[true], 0, 0, 0, []]);
  assert.deepEqual(reads, []);
  await page.evaluate(() => restoreWriter());
  await open(page);
  await ready(page);
  assert.deepEqual(reads, ["http://fixture.test" + source]);
  assert.equal(await page.locator('dialog [data-path="source"]').textContent(), source);
  await page.evaluate(() => dialog.close());
  assert.deepEqual(await page.evaluate(() => [guardSignals.map(s => s.aborted), uploads.length, selections]),
    [[true, true], 0, []]);
});

test("Tile browse deadline restores the action and ignores the expired reply during a retry", installedPicker, async t => {
  const {page, reads} = await tileJob(t);
  await observeActivationGuards(page);
  await page.clock.install();
  await page.evaluate(() => { window.holdTileBrowse = true; });
  const button = tileButton(page);
  await button.click();
  await page.evaluate(() => { window.expiredReply = releaseBrowse; renderTile(sheetA); });
  assert.ok(await button.isDisabled());
  await page.clock.fastForward(15_001);
  assert.ok(await button.isEnabled());
  assert.deepEqual(await page.getByRole("alert").allTextContents(), ["Timed out waiting for the User Data folder listing."]);
  assert.deepEqual(await page.evaluate(() => guardSignals.map(s => s.aborted)), [true]);

  await button.click();
  await page.evaluate(() => expiredReply());
  assert.ok(await button.isDisabled());
  assert.deepEqual(await page.evaluate(() => [tileListings.length, previews.length, workerRequests.length,
    uploads.length, tileChanges, guardSignals.map(s => s.aborted)]), [2, 0, 0, 0, [], [true, false]]);
  assert.deepEqual(reads, []);
  await page.evaluate(() => releaseBrowse());
  await ready(page);
  assert.equal(await page.getByRole("alert").count(), 1);
  assert.equal(await page.getByRole("dialog").count(), 1);
  assert.deepEqual(reads, ["http://fixture.test" + source]);
});

for (const [stage, locale, expected] of [
  ["construction", "en", "Could not open the KTX2 conversion dialog."],
  ["render", "ru", "Не удалось открыть окно преобразования в KTX2."]
]) {
  test(`Tile dialog launch reports active ${stage} failure in ${locale} and permits retry`, installedPicker, async t => {
    const {page, reads} = await tileJob(t, {locale});
    await observeActivationGuards(page);
    await page.evaluate(stage => {
      const owner = stage === "construction" ? crypto : foundry.applications.api.DialogV2.prototype;
      const key = stage === "construction" ? "randomUUID" : "render";
      const original = owner[key];
      owner[key] = () => { throw Error("launch failed"); };
      window.restoreLaunch = () => { owner[key] = original; };
    }, stage);
    const button = tileButton(page);
    await button.click();
    assert.deepEqual(await page.getByRole("alert").allTextContents(), [expected]);
    assert.deepEqual(await page.evaluate(() => [guardSignals.map(s => s.aborted), workerRequests.length, uploads.length, tileChanges]),
      [[true], 0, 0, []]);
    assert.deepEqual(reads, []);
    assert.ok(await button.isEnabled());
    await page.evaluate(() => restoreLaunch());
    await button.click();
    await ready(page);
    assert.deepEqual(reads, ["http://fixture.test" + source]);
    assert.equal(await page.getByRole("alert").count(), 1);
  });
}

test("Tile dialog launch ignores delayed failures after supersession, edit or closure", installedPicker, async t => {
  const {page, reads} = await tileJob(t);
  await observeActivationGuards(page);
  await page.evaluate(() => {
    window.rejectLaunch = [];
    foundry.applications.api.DialogV2.prototype.render = () =>
      new Promise((_resolve, reject) => rejectLaunch.push(() => reject(Error("render failed"))));
  });
  const button = tileButton(page);
  await button.click();
  await button.click();
  await page.evaluate(() => rejectLaunch[0]());
  assert.equal(await page.getByRole("alert").count(), 0);
  await page.evaluate(() => {
    const original = fieldA.value;
    fieldA.value = "maps/edited.webp";
    fieldA.value = original;
    rejectLaunch[1]();
  });
  const edits = await page.evaluate(() => [...tileChanges]);
  await button.click();
  await page.evaluate(() => { closeTile(sheetA); renderTile(sheetA); rejectLaunch[2](); });
  assert.ok(await button.isEnabled());
  assert.equal(await page.getByRole("alert").count(), 0);
  assert.deepEqual(await page.evaluate(() => [guardSignals.slice(0, 3).map(s => s.aborted),
    workerRequests.length, uploads.length, tileChanges]), [[true, true, true], 0, 0, edits]);
  assert.deepEqual(reads, []);
});

for (const [locale, label, saved, changed] of [
  ["en", "Convert to KTX2", `Saved ${output} (0.000003 MB).`, "The original field changed and was left as edited."],
  ["ru", "Преобразовать в KTX2", `Сохранён файл ${output} (0,000003 МБ).`, "Исходное поле изменилось. В нём сохранено ваше значение."]
]) {
  test(`Tile Appearance uses the native ${locale} field, keyboard and receipt before Save`, installedPicker, async t => {
    const {page, reads} = await tileJob(t, {locale});
    const button = tileButton(page);
    const input = page.locator("#tileA file-picker input");
    await input.fill("maps/thumb.png");
    assert.ok(await button.isDisabled());
    await page.locator("#tileA file-picker button").click();
    await page.evaluate(path => nativePicker.callback(path), source.slice("/foundry/".length));
    await page.evaluate(() => { renderTile(sheetA); renderTile(sheetA); tileChanges.length = 0; });
    assert.equal(await button.count(), 1);
    assert.deepEqual(await button.evaluate(b => [b.type, b.textContent, b.previousElementSibling === fieldA]), ["button", label, true]);
    assert.deepEqual(await page.evaluate(() => [tileListings.length, previews.length, tileSaves, nativeBrowses]), [0, 0, 0, 1]);
    await button.press(locale === "en" ? "Enter" : "Space");
    await ready(page);
    assert.equal(await page.locator('dialog [data-path="source"]').textContent(), source);
    assert.deepEqual(reads, ["http://fixture.test" + source]);
    await convert(page);
    await page.waitForFunction(() => window.workerReply);
    await page.evaluate(() => workerReply());
    await page.waitForFunction(() => uploads.length === 1);
    if (locale === "ru") {
      const raw = await input.inputValue();
      await input.fill("maps/edit.webp");
      await input.fill(raw);
    }
    const userChanges = await page.evaluate(() => [...tileChanges]);
    await page.evaluate(async () => { answer("created"); await dialog.submission; });
    assert.equal(await status(page).textContent(), locale === "ru" ? saved + " " + changed : saved);
    assert.deepEqual(await page.evaluate(() => [tileChanges, fieldA.value, tileSaves, persisted, fieldB.value, nativeBrowses,
      tileListings.length, browses.length, fieldA.picker === nativePicker, uploads.length]), [
      locale === "en" ? [output] : userChanges, locale === "en" ? output : source.slice("/foundry/".length),
      0, "maps/previous.webp", "maps/B.webp", 1, 1, 0, true, 1
    ]);
    if (locale === "en") {
      await page.evaluate(() => fieldA.form.requestSubmit());
      assert.deepEqual(await page.evaluate(() => [persisted, tileSaves]), [output, 1]);
    }
  });
}

test("Tile preflight ignores duplicate keyboard clicks, edits, close, replacement and older browse replies", installedPicker, async t => {
  const {page, reads} = await tileJob(t);
  await page.evaluate(() => { window.holdTileBrowse = true; });
  const button = tileButton(page);
  const fire = () => button.evaluate(b => { b.click(); b.dispatchEvent(new Event("click")); });
  await fire();
  assert.equal(await page.evaluate(() => tileListings.length), 1);
  await page.evaluate(() => {
    const original = fieldA.value;
    window.firstReply = releaseBrowse;
    fieldA.value = "maps/edit.webp";
    fieldA.value = original;
  });
  await fire();
  await page.evaluate(() => { firstReply(); closeTile(sheetA); releaseBrowse(); renderTile(sheetA); });
  await fire();
  await page.evaluate(() => {
    const replacement = fieldA.cloneNode(false);
    replacement.setAttribute("value", fieldA.value);
    fieldA.replaceWith(replacement);
    renderTile(sheetA);
    releaseBrowse();
  });
  assert.deepEqual(await page.evaluate(() => [previews.length, workerRequests.length, uploads.length, tileListings.length]), [0, 0, 0, 3]);
  assert.deepEqual(reads, []);
  assert.equal(await button.count(), 1);
  await page.evaluate(() => { game.user.isGM = false; renderTile(sheetA); renderTile(sheetB); });
  assert.equal(await page.locator(".ktx2-tile-action").count(), 0);
});

test("a detached Tile opens its dialog in its own document and keeps the original picker", installedPicker, async t => {
  const {page} = await tileJob(t);
  const popupPromise = page.waitForEvent("popup");
  await page.evaluate(() => {
    const popup = window.open("about:blank");
    popup.document.body.append(sheetA.form);
    renderTile(sheetA);
  });
  const popup = await popupPromise;
  const button = popup.getByRole("button", {name: "Convert to KTX2", exact: true});
  await button.press("Space");
  await popup.locator("dialog").waitFor();
  assert.equal(await page.locator("dialog").count(), 0);
  assert.deepEqual(await page.evaluate(() => [fieldA.picker === picker, nativeBrowses, tileListings.length]), [true, 0, 1]);
  await popup.close();
});

test("Tile preflight reports denied permission, browse failures and exceptions before inspection", installedPicker, async t => {
  const {page, reads} = await tileJob(t);
  for (const cause of ["browse", "grant", "throw"]) {
    await page.evaluate(cause => {
      window.listingReply = cause === "browse" ? {error: "Denied"} : undefined;
      window.denyTile = cause === "grant";
      if (cause === "throw") game.user.can = () => { throw Error("unavailable"); };
    }, cause);
    await tileButton(page).click();
    const reason = cause === "browse" ? "sourceUnavailable" : "writeUnavailable";
    assert.equal(await page.getByRole("alert").last().textContent(), await page.evaluate(key =>
      game.i18n.localize("ktx2-asset-compressor.tile." + key), reason));
  }
  assert.deepEqual(await page.evaluate(() => [uploads.length, previews.length, workerRequests.length]), [0, 0, 0]);
  assert.deepEqual(reads, []);
});

for (const change of ["off", "replacement", "closed", "changed silently", "edit during encoding", "away and back", "denied", "mismatch", "missing", "lost",
  "cancel", "permission revoked", "writer replaced", "late while open", "late after dismissal"]) {
  test(`Tile completion preserves the origin and exact saved report for ${change}`, installedPicker, async t => {
    const {page} = await tileJob(t);
    if (change.startsWith("late")) await page.clock.install();
    const saved = `Saved ${output} (0.000003 MB).`;
    await tileButton(page).click();
    await ready(page);
    if (change === "away and back") await page.evaluate(() => {
      const original = fieldA.value;
      fieldA.value = "maps/edited.webp";
      fieldA.value = original;
    });
    if (change === "off") await page.locator('dialog input[name="useField"]').uncheck();
    await convert(page);
    await page.waitForFunction(() => window.workerReply);
    if (change === "cancel") {
      await page.locator('dialog [data-action="dismiss"]').click();
      await page.evaluate(() => workerReply());
    } else {
      await page.evaluate(change => {
        if (change === "permission revoked") window.denyTile = true;
        if (change === "writer replaced") CONFIG.ux.FilePicker = foundry.applications.apps.FilePicker;
        if (change === "edit during encoding") fieldA.value = "maps/edited.webp";
        workerReply();
      }, change);
      if (["permission revoked", "writer replaced"].includes(change)) await waitForStage(page, "Upload rejected.");
      else {
        await page.waitForFunction(() => uploads.length === 1);
        await page.evaluate(change => {
          if (change === "replacement") {
            const replacement = fieldA.cloneNode(false);
            replacement.setAttribute("value", "maps/replacement.webp");
            fieldA.replaceWith(replacement);
            renderTile(sheetA);
          }
          if (change === "closed") {
            closeTile(sheetA);
            sheetA.form.remove();
            const reopened = sheetA.form.cloneNode(true);
            reopened.querySelector("file-picker").setAttribute("value", storedTexture);
            document.body.append(reopened);
            renderTile({...sheetA, form: reopened});
          }
          if (change === "changed silently") fieldA._setValue("maps/edited.webp");
          if (change.startsWith("late")) return answer("silent");
          answer(["denied", "mismatch", "missing", "lost"].includes(change) ? change : "created");
        }, change);
        if (change.startsWith("late")) {
          await page.clock.fastForward(121_000);
          if (change === "late after dismissal") {
            await page.locator('dialog [data-action="dismiss"]').click();
          }
          await page.evaluate(() => confirmLate());
        }
        await page.evaluate(() => dialog.submission);
        if (["off", "replacement", "closed", "changed silently", "edit during encoding", "away and back", "late while open"].includes(change)) {
          const note = ["replacement", "closed"].includes(change) ? " The original field is unavailable."
            : ["changed silently", "edit during encoding", "away and back"].includes(change) ? " The original field changed and was left as edited." : "";
          assert.equal(await status(page).textContent(), saved + note);
        } else if (["missing", "mismatch", "lost"].includes(change)) assert.match(await status(page).textContent(), /Creation unconfirmed/);
        else if (change === "denied") assert.match(await status(page).textContent(), /Upload rejected/);
      }
    }
    const dispatched = !["cancel", "permission revoked", "writer replaced"].includes(change);
    const expectedChanges = change === "late while open" ? [output] : change === "edit during encoding" ? ["maps/edited.webp"] : [];
    if (change === "away and back") {
      const original = source.slice("/foundry/".length);
      expectedChanges.push("maps/edited.webp", original);
      assert.equal(await page.evaluate(() => fieldA.value), original);
    }
    if (["closed", "replacement"].includes(change)) {
      assert.equal(await page.locator("#tileA file-picker").evaluate(field => field.value),
        change === "closed" ? "maps/previous.webp" : "maps/replacement.webp");
    }
    assert.deepEqual(await page.evaluate(() => [uploads.length, tileChanges, fieldB.value, tileSaves, persisted]),
      [Number(dispatched), expectedChanges, "maps/B.webp", 0, "maps/previous.webp"]);
  });
}

for (const entry of ["Tile", "row"]) {
  test(`two ${entry} dialogs confirming in reverse order preserve the first applied edit`, entry === "Tile" ? installedPicker : {}, async t => {
    const {page} = entry === "Tile" ? await tileJob(t) : await jobFixture(t);
    const ids = [uuid, "09f71ed5-46fa-43b6-84d0-ce15055b21cb"];
    const applied = output.replace(uuid, ids[1]);
    for (const [i, id] of ids.entries()) {
      await page.evaluate(id => { crypto.randomUUID = () => id; window.workerReply = undefined; }, id);
      if (entry === "Tile") await tileButton(page).click();
      else await open(page);
      await page.locator('dialog [data-action="convert"]').nth(i).click();
      await page.waitForFunction(() => window.workerReply);
      await page.evaluate(() => workerReply());
      await page.waitForFunction(count => uploads.length === count, i + 1);
      if (i === 0) await page.evaluate(() => { window.firstAnswer = answer; window.firstDialog = dialog; });
    }
    assert.deepEqual(await page.evaluate(() => uploads.map(u => u.destination.path)), [output, applied]);
    await page.evaluate(async () => { answer("created"); await dialog.submission; });
    assert.equal(await page.evaluate(() => fieldA.value), applied);
    if (entry === "row") assert.deepEqual(await page.evaluate(() => picker.result.files), [source, plain, applied]);
    await page.evaluate(async () => { firstAnswer("created"); await firstDialog.submission; });
    assert.deepEqual(await status(page).allTextContents(), [
      `Saved ${output} (0.000003 MB). The original field changed and was left as edited.`,
      `Saved ${applied} (0.000003 MB).`
    ]);
    assert.deepEqual(await page.evaluate(() => [fieldA.value, window.tileChanges ?? selections, uploads.length, tileSaves]),
      [applied, [applied], 2, 0]);
    if (entry === "row") {
      assert.deepEqual(await page.evaluate(() => [browses.map(b => [b.source, b.target]), renders, picker.result.files]),
        [[["data", directory], ["data", directory]], 2, [source, plain, applied, output]]);
    }
  });
}

for (const change of ["unchanged", "away and back", "silent edit"]) {
  test(`row selection compares the original field value independently of the clicked WebP for ${change}`, async t => {
    const {page} = await jobFixture(t);
    await page.evaluate(() => { fieldA.value = "maps/other.webp"; });
    await startDelayedUpload(page);
    await page.evaluate(async change => {
      if (change === "away and back") {
        for (const value of ["maps/edit.webp", "maps/other.webp"]) {
          fieldA.value = value;
          fieldA.dispatchEvent(new Event("input", {bubbles: true}));
        }
      }
      if (change === "silent edit") fieldA.value = "maps/new.webp";
      answer("created");
      await dialog.submission;
    }, change);
    assert.deepEqual(await page.evaluate(() => [selections, fieldA.value, browses.length, renders, uploads.length]), [
      change === "unchanged" ? [output] : [], change === "unchanged" ? output : change === "silent edit" ? "maps/new.webp" : "maps/other.webp",
      1, 1, 1
    ]);
    assert.equal(await status(page).textContent(), `Saved ${output} (0.000003 MB).`
      + (change === "unchanged" ? "" : " The original field changed and was left as edited."));
  });
}
