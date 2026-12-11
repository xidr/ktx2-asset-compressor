// Run the public bridge and classic worker with real codecs and deterministic canvas samples.
// Chromium tests exercise the WebP decoder, EXIF transforms and browser filtering separately.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import {test} from "node:test";
import vm from "node:vm";
import {zstdDecompressSync} from "node:zlib";
import {encodeWebP, inspectWebP} from "../scripts/encoder.mjs";
import {readPreferences} from "../scripts/preferences.mjs";
import {chunk, webpContainer} from "./texture-fixtures.mjs";

const root = new URL("../", import.meta.url);
const read = file => readFileSync(new URL(file, root));
const require = createRequire(import.meta.url);
const basis = await require("../vendor/basis-universal/basis_encoder.js")({
  wasmBinary: read("vendor/basis-universal/basis_encoder.wasm"), print() {}
});
basis.initializeBasis();
const makeZstd = require("../vendor/zstd-codec/zstd-codec-binding-wasm.js");
const width = 33, height = 269;
function source() {
  const frame = Buffer.alloc(5);
  frame[0] = 0x2f;
  frame.writeUInt32LE(width - 1 + (height - 1) * 16384, 1);
  return Uint8Array.from(webpContainer(chunk("VP8L", frame))).buffer;
}

class Canvas {
  getContext() { return this; }
  setTransform(a, b, c, d, x, y) { this.startRow = -y; }
  drawImage(bitmap, x, y, w, h) { this.scaledHeight = h; }
  getImageData(x, y, w, h) {
    const data = new Uint8Array(4 * w * h);
    for (let row = 0; row < h; row++) {
      const color = (this.startRow + row) * height / this.scaledHeight < 256 ? [220, 32, 16, 255] : [16, 32, 220, 128];
      for (let col = 0; col < w; col++) data.set(color, 4 * (row * w + col));
    }
    return {width: w, height: h, data};
  }
}

function installWorker(t, {strips, raw, fail} = {}) {
  const encodes = [];
  class Worker {
    constructor() {
      const self = {
        location: {href: "https://fixture.test/scripts/encoder-worker.js"},
        addEventListener: (_, listener) => { this.receive = listener; },
        postMessage: data => this.onmessage({data: structuredClone(data)}),
        close() {}
      };
      const run = name => vm.runInContext(read(name).toString(), context, {filename: name});
      const context = vm.createContext({ArrayBuffer, Uint8Array, DataView, Blob, URL, self, basis, encodes,
        OffscreenCanvas: Canvas, createImageBitmap: async () => ({width, height, close() {}}),
        Module: fail === "startup" ? b => b.onAbort("injected abort") : makeZstd,
        importScripts(name) {
          if (name.includes("zstd-codec")) return;
          run(raw && name === "encoder-strips.js" ? "tests/qualification/compact/" + name : "scripts/" + name);
          if (name === "encoder-strips.js" && fail === "output") {
            vm.runInContext(`const allocate = allocateTexture;
              allocateTexture = (...args) => {
                const out = allocate(...args), view = new DataView(out.buffer);
                view.setBigUint64(88, view.getBigUint64(88, true) - 1n, true);
                return out;
              };`, context);
          }
        }
      });
      run("scripts/encoder-worker.js");
      vm.runInContext(`loadEncoder = async () => ({basis, profile: {...wasm32, singlePassPixelLimit: ${strips ? 1 : 12582912}}});
        const encode = encodePixels;
        encodePixels = (...args) => {
          encodes.push(args[2]);
          const bytes = encode(...args);
          ${fail === "raw" ? "new DataView(bytes).setBigUint64(96, 7n, true);" : ""}
          ${fail === "scheme" ? "new DataView(bytes).setUint32(44, 2, true);" : ""}
          ${fail === "global" ? "const view = new DataView(bytes); view.setUint32(Number(view.getBigUint64(64, true)) + 28, 0, true);" : ""}
          return bytes;
        };`, context);
      if (raw) vm.runInContext("loadZstd = async () => ({})", context);
    }
    postMessage(data, transfer) { queueMicrotask(() => this.receive({data: structuredClone(data, {transfer})})); }
    terminate() {}
  }
  globalThis.Worker = Worker;
  t.after(() => { delete globalThis.Worker; });
  return encodes;
}

function readLevels(bytes, mipmaps, scheme) {
  const data = Buffer.from(bytes);
  const levels = mipmaps ? 9 : 1;
  assert.equal(data.readUInt32LE(40), levels);
  assert.equal(data.readUInt32LE(44), scheme);
  if (process.env.KTX_CLI) {
    const dir = mkdtempSync(join(tmpdir(), "verified-preset-"));
    try {
      const file = join(dir, "worker.ktx2");
      writeFileSync(file, data);
      execFileSync(process.env.KTX_CLI, ["validate", "--warnings-as-errors", file], {stdio: "inherit"});
      if (scheme !== 1) execFileSync("python3", [new URL("tests/qualification/compact/check-levels.py", root).pathname,
        file, scheme === 2 ? "compact" : "raw", width, height, levels], {stdio: ["ignore", "ignore", "inherit"]});
    } finally { rmSync(dir, {recursive: true, force: true}); }
  }
  const file = new basis.KTX2File(data);
  const decoded = [], blocks = [];
  try {
    assert.ok(file.isValid() && file.startTranscoding() && file.isSRGB() && file.getHasAlpha());
    assert.equal(Boolean(file.isETC1S()), scheme === 1);
    for (let i = 0; i < levels; ++i) {
      const entry = 80 + 24 * i;
      const start = Number(data.readBigUInt64LE(entry)), length = Number(data.readBigUInt64LE(entry + 8));
      const stored = data.subarray(start, start + length);
      if (scheme !== 1) blocks.push(scheme === 2 ? zstdDecompressSync(stored) : stored);
      const w = Math.max(1, width >> i), h = Math.max(1, height >> i);
      const {origWidth, origHeight} = file.getImageLevelInfo(i, 0, 0);
      assert.deepEqual([origWidth, origHeight], [w, h]);
      const pixels = Buffer.alloc(w * h * 4);
      assert.ok(file.transcodeImage(pixels, i, 0, 0, basis.transcoder_texture_format.cTFRGBA32.value, 0, -1, -1));
      decoded.push(pixels);
    }
    const first = decoded[0].subarray(0, 4), last = decoded[0].subarray(-4);
    assert.ok(first[0] > 170 && first[2] < 60 && first[3] === 255, String(first));
    assert.ok(last[2] > 170 && last[0] < 60 && Math.abs(last[3] - 128) < 10, String(last));
  } finally { file.close(); file.delete(); }
  const pos = data.readUInt32LE(48);
  return {blocks, decoded, dfd: data.subarray(pos, pos + data.readUInt32LE(52))};
}

for (const strips of [false, true]) for (const mipmaps of [false, true]) {
  test(`Compact matches independent raw blocks, descriptor and all decoded mips (strips=${strips}, mipmaps=${mipmaps})`, async t => {
    installWorker(t, {strips, raw: true});
    const options = {preset: "uastc-zstd", mipmaps};
    const control = await encodeWebP(source(), options);
    const encodes = installWorker(t, {strips});
    const job = await inspectWebP(source());
    assert.equal(job.inspection.path, strips ? "uastc-strips" : "single-pass");
    const result = await job.encode(options);
    assert.deepEqual(readLevels(result, mipmaps, 2), readLevels(control, mipmaps, 0));
    assert.deepEqual(encodes, Array(strips ? (mipmaps ? 10 : 2) : 1).fill("uastc"));
  });
}
for (const mipmaps of [false, true]) test(`ETC1S transcodes all levels (mipmaps=${mipmaps})`, async t => {
  const encodes = installWorker(t);
  readLevels(await encodeWebP(source(), {preset: "etc1s", mipmaps}), mipmaps, 1);
  assert.deepEqual(encodes, ["etc1s"]);
});
for (const fail of ["startup", "raw", "scheme", "output"]) test(`Compact rejects ${fail} failure before transfer`, async t => {
  const encodes = installWorker(t, {fail});
  await assert.rejects(encodeWebP(source(), {preset: "uastc-zstd", mipmaps: true}),
    {stage: fail === "startup" ? "compactStartup" : "compactInvalid"});
  assert.deepEqual(encodes, fail === "startup" ? [] : ["uastc"]);
});
test("ETC1S rejects a missing global RGB slice before transfer", async t => {
  const encodes = installWorker(t, {fail: "global"});
  await assert.rejects(encodeWebP(source(), {preset: "etc1s", mipmaps: true}), {stage: "encode"});
  assert.deepEqual(encodes, ["etc1s"]);
});
test("reading missing, obsolete and unknown preset values keeps saved booleans without writes", () => {
  for (const preset of [undefined, "uastc", "unknown", "etc1s", "uastc-zstd"]) {
    globalThis.game = {settings: {get: () => ({preset, mipmaps: false, useField: false})}};
    assert.deepEqual(readPreferences(), {preset: preset === "etc1s" ? preset : "uastc-zstd", mipmaps: false, useField: false});
  }
  delete globalThis.game;
});

// Supply full-size block payloads to the shipping writer without allocating map-sized RGBA or running
// a heavyweight Basis/GPU qualification. The small paired tests above exercise real Basis on both paths.
test("fixed-heap Zstd consumes a 4096×3072 mip and 12800-wide strip bands in bounded block-aligned feeds", async () => {
  const calls = [];
  class BlockCanvas {
    getContext() { return this; }
    getImageData(x, y, width, height) { return {width, height}; }
  }
  const context = vm.createContext({ArrayBuffer, Uint8Array, DataView, URL, OffscreenCanvas: BlockCanvas,
    self: {location: {href: "https://fixture.test/scripts/encoder-worker.js"}, addEventListener() {}}});
  for (const name of ["encoder-worker", "encoder-ktx2", "encoder-strips"]) {
    vm.runInContext(read("scripts/" + name + ".js").toString(), context);
  }
  const seed = Buffer.from(context.encodePixels(basis, {data: new Uint8Array(64), width: 4, height: 4}, "uastc", false));
  const start = Number(seed.readBigUInt64LE(80));
  context.encodePixels = (_, image) => {
    calls.push([image.width, image.height]);
    const length = 16 * Math.ceil(image.width / 4) * Math.ceil(image.height / 4);
    const raw = Buffer.alloc(start + length);
    seed.copy(raw, 0, 0, start);
    raw.fill(seed.subarray(start), start);
    raw.writeUInt32LE(image.width, 20);
    raw.writeUInt32LE(image.height, 24);
    raw.writeBigUInt64LE(BigInt(length), 88);
    raw.writeBigUInt64LE(BigInt(length), 96);
    return raw.buffer;
  };
  const binding = {};
  await new Promise(resolve => { binding.onRuntimeInitialized = resolve; makeZstd(binding); });
  let maxFeed = 0;
  class Stream {
    stream = new binding.ZstdCompressStreamBinding();
    begin(level) { return this.stream.begin(level); }
    transform(bytes, emit) {
      assert.equal(bytes.length % 16, 0);
      maxFeed = Math.max(bytes.length, maxFeed);
      return this.stream.transform(bytes, emit);
    }
    end(emit) { return this.stream.end(emit); }
    delete() { this.stream.delete(); }
  }
  for (const [width, height, path] of [[4096, 3072, "single-pass"], [12800, 1024, "uastc-strips"]]) {
    calls.length = 0;
    maxFeed = 0;
    const output = context.encodeCompact(null, {width, height, draw() {}}, false, path,
      () => {}, {ZstdCompressStreamBinding: Stream});
    const {blocks} = context.verifyTexture(output, {width, height}, false, 2);
    assert.deepEqual(zstdDecompressSync(blocks[0]), Buffer.alloc(width * height, seed.subarray(start)));
    assert.ok(maxFeed > 0 && maxFeed <= 128 * 1024);
    assert.deepEqual(calls, path === "single-pass" ? [[width, height]] : Array(4).fill([width, 256]));
  }
});
