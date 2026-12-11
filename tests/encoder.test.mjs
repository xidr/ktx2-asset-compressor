import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile, mkdir, readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join} from "node:path";
import {after, before, test} from "node:test";
import {chromium} from "playwright";
import {chunk, exifOrientation, stripBounds, webpContainer as webp} from "./texture-fixtures.mjs";
import {checkStripTexture, prepareStripMap} from "./strip-qualification.mjs";

const root = new URL("../", import.meta.url);
const bundle = "vendor/basis-universal/";
const zstdBinding = "vendor/zstd-codec/zstd-codec-binding-wasm.js";
const prefix = "/foundry/modules/ktx2-asset-compressor/";
const origin = "http://encoder.test";
let browser;
let basis;

before(async () => {
  const factory = createRequire(import.meta.url)("../" + bundle + "basis_encoder.js");
  basis = await factory({wasmBinary: await readFile(new URL(bundle + "basis_encoder.wasm", root))});
  basis.initializeBasis();
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
});
after(async () => { await browser?.close(); });

// These probes run inside the worker. Both controls use Chromium's WebP decoder.
function probeOrientationDecoder(mode, maxCanvasHeight) {
  const decode = self.createImageBitmap.bind(self);
  const NativeCanvas = self.OffscreenCanvas;
  if (maxCanvasHeight) {
    self.OffscreenCanvas = class extends NativeCanvas {
      constructor(width, height) {
        if (height > maxCanvasHeight) throw new Error(`Strip canvas exceeds ${maxCanvasHeight} rows.`);
        super(width, height);
      }
    };
  }
  self.createImageBitmap = async blob => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const exif = bytes.length - 40; // Final chunk contains Exif\0\0 and a 26-byte little-endian TIFF.
    const tag = new DataView(bytes.buffer, exif + 8 + 6 + 18, 2);
    if (new TextDecoder().decode(bytes.subarray(exif, exif + 4)) !== "EXIF" || tag.getUint16(0, true) !== 6) {
      throw new Error("Expected an EXIF 6 decoder input.");
    }
    if (mode === "ignored") {
      tag.setUint16(0, 1, true);
      blob = new Blob([bytes], {type: "image/webp"});
    }
    let bitmap = await decode(blob);
    // Supply the applied bitmap explicitly on engines that ignore WebP EXIF.
    const rawWidth = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
    if (mode === "applied" && bitmap.width === rawWidth) {
      const canvas = new NativeCanvas(bitmap.height, bitmap.width);
      const ctx = canvas.getContext("2d");
      ctx.translate(bitmap.height, 0);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      bitmap = canvas.transferToImageBitmap();
    }
    const {width, height} = bitmap;
    const ctx = new NativeCanvas(2, 2).getContext("2d");
    for (const y of [0, 1]) for (const x of [0, 1]) {
      ctx.drawImage(bitmap, x * (width - 1), y * (height - 1), 1, 1, x, y, 1, 1);
    }
    const pixels = Array.from(ctx.getImageData(0, 0, 2, 2).data);
    await fetch("/decoder-observation", {method: "POST",
      body: JSON.stringify({tag: tag.getUint16(0, true), width, height, pixels})});
    return bitmap;
  };
}

async function fixture(t, {wasmBytes, decodeMode, maxCanvasHeight = null, square = false} = {}) {
  const page = await browser.newPage();
  t.after(() => page.close());
  const files = [];
  const decoderInputs = [];
  await page.context().route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/") return route.fulfill({contentType: "text/html", body: "<title>Encoder fixture</title>"});
    if (url.pathname === "/decoder-observation") {
      decoderInputs.push(route.request().postDataJSON());
      return route.fulfill({body: ""});
    }
    assert.ok(url.pathname.startsWith(prefix), url.href);
    const path = url.pathname.slice(prefix.length);
    files.push(path);
    const wasm = path.endsWith(".wasm");
    let body = wasm && wasmBytes ? wasmBytes : await readFile(new URL(path, root));
    if (decodeMode && path === "scripts/encoder-worker.js") {
      body = `(${probeOrientationDecoder})(${JSON.stringify(decodeMode)}, ${maxCanvasHeight});\n${body}`;
    }
    return route.fulfill({contentType: wasm ? "application/wasm" : "text/javascript", body});
  });
  await page.goto(origin);
  await page.evaluate(async ({prefix, square}) => {
    const {inspectWebP, encodeWebP} = await import(prefix + "scripts/encoder.mjs");
    window.inspectWebP = inspectWebP;
    window.runEncoder = encodeWebP;
    const canvas = document.createElement("canvas");
    canvas.width = square ? 32 : 64;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, canvas.width / 2, 16);
    ctx.fillStyle = "rgba(0,255,0,0.5)";
    ctx.fillRect(canvas.width / 2, 0, canvas.width / 2, 16);
    ctx.fillStyle = "blue";
    ctx.fillRect(0, 16, canvas.width / 2, 16);
    const webp = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 1));
    window.sourceWebP = await webp.arrayBuffer();
  }, {prefix, square});
  return {page, files, decoderInputs};
}

function inspectKtx2(bytes, {strip = false, corners = false} = {}) {
  const file = new basis.KTX2File(bytes);
  try {
    assert.ok(file.isValid());
    assert.ok(file.startTranscoding());
    assert.equal(file.getKeyValueSize("KTXwriter") > 0, Boolean(file.isETC1S()));
    assert.equal(file.getKeyValueSize("\x7f\x7f"), 0, "alignment padding must be outside the metadata");
    const levels = [];
    for (let level = 0; level < file.getLevels(); level++) {
      const {origWidth, origHeight} = file.getImageLevelInfo(level, 0, 0);
      levels.push([origWidth, origHeight]);
    }
    const format = basis.transcoder_texture_format.cTFRGBA32.value;
    const rgba = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, format));
    assert.ok(file.transcodeImage(rgba, 0, 0, 0, format, 0, -1, -1));
    const coordinates = corners ? [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) =>
      [x * (file.getWidth() - 1), y * (file.getHeight() - 1)]) :
      [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([x, y]) =>
        [Math.floor(x * file.getWidth()), Math.floor(y * file.getHeight())]);
    const pixels = coordinates.map(([x, y]) => {
      const offset = (y * file.getWidth() + x) * 4;
      return Array.from(rgba.subarray(offset, offset + 4));
    });
    let orientation = "rd"; // KTX2 default for 2D textures without the key.
    const size = file.getKeyValueSize("KTXorientation");
    if (size) {
      const value = new Uint8Array(size);
      assert.ok(file.getKeyValue("KTXorientation", value));
      orientation = new TextDecoder().decode(value).replace(/\0$/, "");
    }
    return {levels, pixels, orientation, etc1s: !!file.isETC1S(), uastc: !!file.isUASTC(), srgb: !!file.isSRGB(), alpha: !!file.getHasAlpha()};
  } finally {
    file.close();
    file.delete();
  }
}

async function downloadTexture(page, url) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.evaluate(url => {
    const link = document.createElement("a");
    link.href = url;
    link.download = "worker.ktx2";
    link.click();
  }, url)]);
  return download.path();
}

for (const preset of ["etc1s", "uastc-zstd"]) {
  for (const mipmaps of [false, true]) {
    test(`worker encodes ${preset} with mipmaps ${mipmaps ? "on" : "off"}`, {timeout: 30000}, async t => {
      const {page, files} = await fixture(t);
      const encoded = await page.evaluate(async options => {
        const input = sourceWebP.slice(0);
        const bytes = await runEncoder(input, options);
        return {bytes: Array.from(new Uint8Array(bytes)), detached: input.byteLength === 0, mainFactory: typeof window.BASIS};
      }, {preset, mipmaps});
      assert.ok(encoded.detached);
      assert.equal(encoded.mainFactory, "undefined");
      assert.ok(files.includes(bundle + "basis_encoder.wasm"));
      assert.equal(files.includes(zstdBinding), preset === "uastc-zstd");
      const bytes = Uint8Array.from(encoded.bytes);
      if (process.env.KTX_CLI) execFileSync(process.env.KTX_CLI, ["validate", "--warnings-as-errors", "-"], {input: bytes});
      const output = inspectKtx2(bytes);
      assert.equal(output.etc1s, preset === "etc1s");
      assert.equal(output.uastc, preset === "uastc-zstd");
      assert.ok(output.srgb && output.alpha);
      assert.equal(output.orientation, "rd");
      assert.deepEqual(output.levels, mipmaps ? [[64,32],[32,16],[16,8],[8,4],[4,2],[2,1],[1,1]] : [[64,32]]);
      const expected = [[255,0,0,255],[0,255,0,128],[0,0,255,255],[0,0,0,0]];
      for (const [i, pixel] of output.pixels.entries()) {
        for (const channel of [0,1,2,3]) {
          if (i === 3 && channel !== 3) continue; // RGB beneath full transparency is unspecified.
          assert.ok(Math.abs(pixel[channel] - expected[i][channel]) <= 16, `sample ${i}: ${pixel}`);
        }
      }
    });
  }
}

for (const mipmaps of [false, true]) {
  const mode = mipmaps ? "on" : "off";
  test(`shipped strips encode 5743 × 2191 with mipmaps ${mode}`, {timeout: 180000}, async t => {
    const {page, files} = await fixture(t);
    const {inspection, reference, url, progress} = await page.evaluate(prepareStripMap, mipmaps);
    assert.deepEqual([inspection.width, inspection.height, inspection.path, inspection.buildId],
      [5743, 2191, "uastc-strips", "basis-v2_50-wasm32-48d4e39c"]);
    assert.equal(files.filter(path => path === bundle + "basis_encoder.wasm").length, 1);
    assert.ok(files.includes(zstdBinding));
    assert.equal(reference.length, mipmaps ? 13 : 1);
    const path = await downloadTexture(page, url);
    const bytes = await readFile(path);
    const completed = [0];
    let total = 0;
    for (const [level, {width, height}] of reference.entries()) {
      total += Number(bytes.readBigUInt64LE(80 + 24 * level + 16)); // Uncompressed UASTC block bytes.
      for (let y = 0; y < height; y += 256) {
        const blockRows = Math.ceil(Math.min(256, height - y) / 4);
        completed.push(completed.at(-1) + 16 * Math.ceil(width / 4) * blockRows);
      }
    }
    assert.equal(completed.at(-1), total);
    assert.deepEqual(progress, completed.map(count => [count, total]));
    const worst = checkStripTexture(basis, bytes, reference);
    t.diagnostic(`${bytes.length} bytes, ${reference.length} levels, worst sampled channel error ${worst.toFixed(1)}/255`);
    if (process.env.KTX2_EVIDENCE_DIR) {
      const directory = join(process.env.KTX2_EVIDENCE_DIR, "suite");
      await mkdir(directory, {recursive: true});
      await copyFile(path, join(directory, `5743x2191-mips-${mode}.ktx2`));
    }
    if (process.env.KTX_CLI) execFileSync(process.env.KTX_CLI, ["validate", "--warnings-as-errors", path]);
  });
}

test("shipped compact strips encode a Zstandard frame for each mip", {timeout: 180000}, async t => {
  const {page, files} = await fixture(t);
  const inspection = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(4097, 3072); // Just above the single-pass ceiling.
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, canvas.width, canvas.height / 2);
    ctx.fillStyle = "rgba(0,255,0,0.5)";
    ctx.fillRect(0, canvas.height / 2, canvas.width, canvas.height / 2);
    const source = await canvas.convertToBlob({type: "image/webp", quality: 1});
    window.stripJob = await inspectWebP(await source.arrayBuffer());
    return stripJob.inspection;
  });
  assert.deepEqual(inspection.allowedPresets, ["uastc-zstd"]);
  assert.ok(!files.includes(zstdBinding));
  const bytes = Buffer.from(await page.evaluate(async () =>
    Array.from(new Uint8Array(await stripJob.encode({preset: "uastc-zstd", mipmaps: true})))));
  assert.equal(files.filter(path => path === zstdBinding).length, 1);
  assert.equal(bytes.readUInt32LE(44), 2);
  const levels = bytes.readUInt32LE(40);
  assert.equal(levels, 13);
  const reference = [];
  let end = bytes.length;
  for (let i = 0; i < levels; i++) {
    const width = Math.max(1, inspection.width >> i), height = Math.max(1, inspection.height >> i);
    const entry = 80 + 24 * i;
    const offset = Number(bytes.readBigUInt64LE(entry));
    const length = Number(bytes.readBigUInt64LE(entry + 8));
    assert.equal(bytes.readBigUInt64LE(entry + 16), BigInt(16 * Math.ceil(width / 4) * Math.ceil(height / 4)));
    assert.equal(offset + length, end);
    assert.equal(bytes.readUInt32LE(offset), 0xfd2fb528);
    end = offset;
    const samples = height < 8 ? [] : [
      {x: 0, y: height >> 2, rgba: [255, 0, 0, 255]},
      {x: 0, y: (3 * height) >> 2, rgba: [0, 255, 0, 128]}
    ];
    reference.push({width, height, samples});
  }
  assert.equal(end, bytes.readUInt32LE(48) + bytes.readUInt32LE(52));
  if (process.env.KTX_CLI) execFileSync(process.env.KTX_CLI, ["validate", "--warnings-as-errors", "-"], {input: bytes});
  checkStripTexture(basis, bytes, reference);
});

test("worker rejects animation and malformed WebP and reports decode failures", async t => {
  const {page, files} = await fixture(t);
  const extended = Buffer.alloc(10);
  extended[0] = 2;
  const still = Buffer.from(await page.evaluate(() => Array.from(new Uint8Array(sourceWebP))));
  assert.equal(still.toString("ascii", 12, 16), "VP8X");
  const payloads = [];
  for (let offset = 30; offset < still.length;) {
    const length = still.readUInt32LE(offset + 4);
    const end = offset + 8 + length + length % 2;
    if (["ALPH", "VP8 ", "VP8L"].includes(still.toString("ascii", offset, offset + 4))) {
      payloads.push(still.subarray(offset, end));
    }
    offset = end;
  }
  const frame = Buffer.alloc(16);
  frame.writeUIntLE(63, 6, 3);
  frame.writeUIntLE(31, 9, 3);
  frame.writeUIntLE(100, 12, 3);
  const extendedAnimation = Buffer.from(still.subarray(20, 30));
  extendedAnimation[0] = 18;
  const frameChunk = chunk("ANMF", Buffer.concat([frame, ...payloads]));
  const animation = webp(chunk("VP8X", extendedAnimation), chunk("ANIM", Buffer.alloc(6)), frameChunk, frameChunk);
  assert.deepEqual(await page.evaluate(async data => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)], {type: "image/webp"}));
    const dimensions = [bitmap.width, bitmap.height];
    bitmap.close();
    return dimensions;
  }, Array.from(animation)), [64, 32]);

  // The incomplete image payloads would fail decoding if header validation were skipped.
  const largeCanvas = Buffer.alloc(10);
  largeCanvas.writeUIntLE(4095, 4, 3);
  largeCanvas.writeUIntLE(4095, 7, 3);
  const largeLossless = Buffer.from([0x2f, 0, 0, 0, 0]);
  largeLossless.writeUInt32LE(12800 + 4095 * 16384, 1);
  const largeLossy = Buffer.from([0x10, 0, 0, 0x9d, 1, 0x2a, 0, 16, 0, 16]);
  largeLossy.writeUInt16LE(12801, 6);
  const cases = [
    [animation, "validate", /animated/i],
    [webp(chunk("VP8X", largeCanvas)), "validate", /missing/],
    [webp(chunk("VP8L", largeLossless)), "validate", /12,800 pixels wide, 12,800 pixels high and 163,840,000 pixels total/],
    [webp(chunk("VP8 ", largeLossy)), "validate", /12,800 pixels wide, 12,800 pixels high and 163,840,000 pixels total/],
    [webp(chunk("VP8X", extended)), "validate", /animated/i],
    [webp(chunk("ANIM", Buffer.alloc(6))), "validate", /animated/i],
    [webp(chunk("ANMF", Buffer.alloc(16))), "validate", /animated/i],
    [webp(chunk("VP8L", Buffer.from([0x2f, 0, 0, 0, 0x20]))), "validate", /version/],
    [Buffer.from("not a WebP"), "validate", /RIFF/],
    [webp(Buffer.from("VP8L\x06\0\0\0xx", "binary")), "validate", /chunk length/],
    [webp(chunk("VP8X", Buffer.alloc(10)), chunk("VP8L", Buffer.from([0x2f, 1, 0, 0, 0]))), "validate", /dimensions/],
    [webp(chunk("VP8L", Buffer.from([0x2f, 0, 0, 0, 0]))), "decode", /./]
  ];
  for (const [source, stage, message] of cases) {
    const result = await page.evaluate(async data => {
      try { await runEncoder(Uint8Array.from(data).buffer, {preset: "etc1s", mipmaps: true}); }
      catch (error) { return {stage: error.stage, message: error.message}; }
    }, Array.from(source));
    assert.equal(result?.stage, stage);
    assert.match(result.message, message);
  }
  assert.ok(files.includes(bundle + "basis_encoder.wasm"));
});

test("worker reports an encoder initialization failure", {timeout: 30000}, async t => {
  const {page} = await fixture(t, {wasmBytes: Buffer.from("invalid wasm")});
  const result = await page.evaluate(async () => {
    try { await inspectWebP(sourceWebP); }
    catch (error) { return {stage: error.stage, message: error.message}; }
  });
  assert.equal(result?.stage, "encode");
  assert.match(result.message, /./);
});

test("inspection rejects a working encoder with a different WASM digest", async t => {
  const shipped = await readFile(new URL(bundle + "basis_encoder.wasm", root));
  // Custom section (id 0), six payload bytes: the five-byte name "probe" and no data.
  const customSection = Buffer.concat([Buffer.from([0, 6, 5]), Buffer.from("probe")]);
  const {page, files} = await fixture(t, {wasmBytes: Buffer.concat([shipped, customSection])});
  const wasmPath = bundle + "basis_encoder.wasm";
  await page.addScriptTag({url: prefix + bundle + "basis_encoder.js"});
  await page.evaluate(async url => {
    const response = await fetch(url);
    const basis = await BASIS({wasmBinary: await response.arrayBuffer()});
    basis.initializeBasis();
    new basis.BasisEncoder().delete();
  }, prefix + wasmPath);
  assert.equal(files.filter(path => path === wasmPath).length, 1);
  const failure = await page.evaluate(async () => {
    try { (await inspectWebP(sourceWebP)).close(); }
    catch (error) { return {stage: error.stage, message: error.message}; }
  });
  assert.equal(files.filter(path => path === wasmPath).length, 2);
  assert.equal(failure?.stage, "encode");
  assert.match(failure.message, /fetch|integrity/i);
});

async function browserDisplay(page, source) {
  return page.evaluate(async data => {
    const url = URL.createObjectURL(new Blob([Uint8Array.from(data)], {type: "image/webp"}));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const samples = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([x, y]) =>
        Array.from(ctx.getImageData(x * canvas.width, y * canvas.height, 1, 1).data));
      return {dimensions: [canvas.width, canvas.height], samples};
    } finally { URL.revokeObjectURL(url); }
  }, Array.from(source));
}

for (const {orientation, order, duplicate, square} of [
  {orientation: 6, order: [2, 0, 3, 1]}, {orientation: 6, order: [2, 0, 3, 1], duplicate: true},
  {orientation: 6, order: [2, 0, 3, 1], square: true}, {orientation: 2, order: [1, 0, 3, 2]},
  {orientation: 3, order: [3, 2, 1, 0]}, {orientation: 4, order: [2, 3, 0, 1]},
  {orientation: 5, order: [0, 2, 1, 3]}, {orientation: 7, order: [3, 1, 2, 0]},
  {orientation: 8, order: [1, 3, 0, 2]}
]) {
  const shape = square ? "square" : "rectangular";
  test(`worker preserves displayed corners for ${shape} EXIF ${orientation}${duplicate ? " with conflicting EXIF chunks" : ""}`, async t => {
    const {page} = await fixture(t, {square});
    const still = Buffer.from(await page.evaluate(() => Array.from(new Uint8Array(sourceWebP))));
    assert.equal(still.toString("ascii", 12, 16), "VP8X");
    const raw = await browserDisplay(page, still);
    const dimensions = orientation >= 5 ? [raw.dimensions[1], raw.dimensions[0]] : raw.dimensions;
    const expected = order.map(index => raw.samples[index]);
    still[20] |= 8;
    const first = exifOrientation(orientation, {prefixed: !duplicate});
    const single = webp(still.subarray(12), first);
    const source = duplicate ? webp(still.subarray(12), first, exifOrientation(1)) : single;
    const {inspection, bytes} = await page.evaluate(async data => {
      const job = await inspectWebP(Uint8Array.from(data).buffer);
      const encoded = await job.encode({preset: "uastc-zstd", mipmaps: false});
      return {inspection: job.inspection, bytes: Array.from(new Uint8Array(encoded))};
    }, Array.from(source));
    assert.deepEqual([inspection.width, inspection.height, inspection.path], [...dimensions, "single-pass"]);
    const output = inspectKtx2(Uint8Array.from(bytes));
    assert.deepEqual(output.levels, [dimensions]);
    assert.equal(output.orientation, "rd");
    for (const [i, pixel] of output.pixels.entries()) {
      for (const channel of [0, 1, 2, 3]) {
        if (expected[i][3] || channel === 3) assert.ok(Math.abs(pixel[channel] - expected[i][channel]) <= 16);
      }
    }
  });
}

test("aborting the worker rejects the in-flight encode", async t => {
  const {page, files} = await fixture(t);
  const result = await page.evaluate(async () => {
    const controller = new AbortController();
    const job = runEncoder(sourceWebP, {preset: "etc1s", mipmaps: true}, controller.signal);
    controller.abort();
    try { await job; }
    catch (error) { return error.name; }
  });
  assert.equal(result, "AbortError");
  assert.ok(!files.includes(bundle + "basis_encoder.js"));
});

test("a one-pixel source can produce a KTX2 larger than its raw pixels", async t => {
  const {page} = await fixture(t);
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1, 1);
    canvas.getContext("2d").fillRect(0, 0, 1, 1);
    const webp = await canvas.convertToBlob({type: "image/webp"});
    const encoded = await runEncoder(await webp.arrayBuffer(), {preset: "etc1s", mipmaps: true});
    return Array.from(new Uint8Array(encoded));
  });
  assert.ok(bytes.length > 4);
  assert.deepEqual(inspectKtx2(Uint8Array.from(bytes)).levels, [[1, 1]]);
});

const rawCorners = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255]];
const displayedCorners = [rawCorners[2], rawCorners[0], rawCorners[3], rawCorners[1]];

for (const [rawWidth, preset] of [[3072, "etc1s"], [3072, "uastc-zstd"], [3073, "uastc-zstd"]]) {
  const strip = rawWidth === 3073; // A single row in the final displayed band.
  for (const decodeMode of ["native", "ignored", "applied"]) {
    test(`EXIF 6 ${rawWidth} × 4096 with ${decodeMode} decoder encodes displayed ${preset} corners`, {timeout: 180000}, async t => {
      const {page, files, decoderInputs} = await fixture(t, {decodeMode, maxCanvasHeight: strip ? 256 : null});
      const source = await readFile(new URL(`./fixtures/exif6-${rawWidth}x4096.webp`, import.meta.url));
      const {inspection, url} = await page.evaluate(async ({data, preset}) => {
        const job = await inspectWebP(Uint8Array.from(data).buffer);
        const bytes = await job.encode({preset, mipmaps: false});
        return {inspection: job.inspection, url: URL.createObjectURL(new Blob([bytes]))};
      }, {data: Array.from(source), preset});
      assert.deepEqual(inspection, {
        jobId: 1, width: 4096, height: rawWidth, buildId: "basis-v2_50-wasm32-48d4e39c",
        singlePassPixelLimit: 12582912, stripBounds, path: strip ? "uastc-strips" : "single-pass",
        reason: strip ? "within-strip-bounds" : "within-limit", allowedPresets: strip ? ["uastc-zstd"] : ["uastc-zstd", "etc1s"]
      });
      assert.equal(decoderInputs.length, 1);
      const [input] = decoderInputs;
      const raw = decodeMode === "native" ? input.width === rawWidth : decodeMode === "ignored";
      assert.equal(input.tag, decodeMode === "ignored" ? 1 : 6);
      assert.deepEqual([input.width, input.height], raw ? [rawWidth, 4096] : [4096, rawWidth]);
      assert.deepEqual(input.pixels, (raw ? rawCorners : displayedCorners).flat());

      const bytes = await readFile(await downloadTexture(page, url));
      assert.deepEqual([bytes.readUInt32LE(20), bytes.readUInt32LE(24)], [4096, rawWidth]);
      assert.equal(bytes[bytes.readUInt32LE(48) + 12], preset === "etc1s" ? 163 : 166);
      assert.equal(bytes.readUInt32LE(44), preset === "etc1s" ? 1 : 2);
      const output = inspectKtx2(bytes, {strip, corners: true});
      assert.deepEqual(output.levels, [[4096, rawWidth]]);
      assert.equal(output.orientation, "rd");
      for (const [i, pixel] of output.pixels.entries()) {
        assert.ok(pixel.every((v, c) => Math.abs(v - displayedCorners[i][c]) <= 16),
          `transcoded corner ${i}: ${pixel}, expected ${displayedCorners[i]}`);
      }
      assert.equal(files.filter(path => path === bundle + "basis_encoder.wasm").length, 1);
      assert.equal(files.includes(zstdBinding), preset === "uastc-zstd");
    });
  }
}
