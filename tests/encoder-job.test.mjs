import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import vm from "node:vm";
import {inspectWebP} from "../scripts/encoder.mjs";
import {chunk, exifOrientation, stripBounds, webp, webpContainer} from "./texture-fixtures.mjs";

const workerScript = await readFile(new URL("../scripts/encoder-worker.js", import.meta.url), "utf8");

// A static VP8L header without a decodable payload makes any early pixel decode observable.
function frame(width, height) {
  const bytes = Buffer.alloc(26);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WEBPVP8L", 8);
  bytes.writeUInt32LE(5, 16);
  bytes[20] = 0x2f;
  bytes.writeUInt32LE(width - 1 + (height - 1) * 16384, 21);
  return Uint8Array.from(bytes).buffer;
}

function orientedFrame(width, height, ...orientations) {
  const canvas = Buffer.alloc(10);
  canvas[0] = 8; // VP8X EXIF flag.
  canvas.writeUIntLE(width - 1, 4, 3);
  canvas.writeUIntLE(height - 1, 7, 3);
  const image = Buffer.from(frame(width, height)).subarray(12);
  return Uint8Array.from(webpContainer(chunk("VP8X", canvas), image,
    ...orientations.map(value => exifOrientation(value)))).buffer;
}

function workerFixture({failInit = false, bitmapSize = [7, 5]} = {}) {
  let receive, reply;
  const calls = {init: 0, decode: 0, bitmapClose: 0, close: 0};
  const context = vm.createContext({
    self: {
      location: {href: "https://encoder.test/scripts/encoder-worker.js"},
      addEventListener(type, handler) { receive = handler; },
      postMessage(data) { reply = structuredClone(data); },
      close() { calls.close++; }
    },
    ArrayBuffer, URL, Blob,
    importScripts() {},
    fetch: async () => new Response(new Uint8Array()),
    BASIS: async () => ({initializeBasis() {
      calls.init++;
      if (failInit) throw new Error("Cannot initialize this encoder.");
    }}),
    async createImageBitmap() {
      calls.decode++;
      return {width: bitmapSize[0], height: bitmapSize[1], close() { calls.bitmapClose++; }};
    }
  });
  vm.runInContext(workerScript, context);
  return {
    calls, context,
    async send(data) {
      reply = undefined;
      await receive({data});
      return reply;
    }
  };
}

const inspect = (worker, width, height) => worker.send({type: "inspect", jobId: 1, source: frame(width, height)});
const encode = (worker, {jobId, buildId, path}, options) => worker.send({
  type: "encode", jobId, buildId, path, preset: "etc1s", mipmaps: true, ...options
});

function stripWorker(bitmapSize) {
  const worker = workerFixture({bitmapSize});
  vm.runInContext(`const loadShipped = loadEncoder;
    loadEncoder = async () => {
      const {basis, profile} = await loadShipped();
      return {basis, profile: {...profile, stripBounds: {maxWidth: 6000, maxHeight: 2200, maxPixels: 13000000}}};
    }`, worker.context);
  return worker;
}

function assertStripLimits(error, stage) {
  assert.equal(error?.stage, stage);
  assert.match(error.message, /6,000/);
  assert.match(error.message, /2,200/);
  assert.match(error.message, /13,000,000 pixels/);
}

test("malformed, animated and disagreeing headers fail inspection before initialization", async () => {
  const still = Buffer.from(frame(64, 32));
  const animation = Buffer.from(still);
  animation.write("ANMF", 12);
  const badPadding = Buffer.from(still);
  badPadding[badPadding.length - 1] = 1;
  const canvas = Buffer.alloc(18);
  canvas.write("VP8X");
  canvas.writeUInt32LE(10, 4);
  const disagreeing = Buffer.concat([still.subarray(0, 12), canvas, still.subarray(12)]);
  disagreeing.writeUInt32LE(disagreeing.length - 8, 4);
  for (const [bytes, reason] of [[still.subarray(0, 18), /length/], [badPadding, /padding/],
    [animation, /Animated/], [disagreeing, /dimensions disagree/]]) {
    const worker = workerFixture();
    const {error} = await worker.send({type: "inspect", jobId: 1, source: Uint8Array.from(bytes).buffer});
    assert.equal(error.stage, "validate");
    assert.match(error.message, reason);
    assert.deepEqual(worker.calls, {init: 0, decode: 0, bitmapClose: 0, close: 1});
  }
});

test("lossy VP8 frame tags are checked before encoder initialization", async t => {
  const tagOffset = 20; // Simple RIFF/WEBP followed by the VP8 chunk header.
  const tag = webp.readUIntLE(tagOffset, 3);
  const payloadLength = webp.readUInt32LE(16) - 10;
  for (const [name, invalidTag] of [
    ["hidden keyframe", tag & ~0x10],
    ["reserved profile", (tag & ~0x0e) | (4 << 1)],
    ["first partition one byte past the payload", ((payloadLength + 1) << 5) | (tag & 0x1f)]
  ]) {
    await t.test(name, async () => {
      const source = Uint8Array.from(webp);
      Buffer.from(source.buffer).writeUIntLE(invalidTag, tagOffset, 3);
      const worker = workerFixture();
      const {error} = await worker.send({type: "inspect", jobId: 1, source: source.buffer});
      assert.equal(error?.stage, "validate");
      assert.deepEqual(worker.calls, {init: 0, decode: 0, bitmapClose: 0, close: 1});
    });
  }
  const worker = workerFixture();
  const {inspection} = await worker.send({type: "inspect", jobId: 1, source: Uint8Array.from(webp).buffer});
  assert.deepEqual([inspection.width, inspection.height, inspection.path], [4, 4, "single-pass"]);
  assert.deepEqual(worker.calls, {init: 1, decode: 0, bitmapClose: 0, close: 0});
});

test("only the first EXIF chunk can authorize swapped bitmap dimensions", () => {
  const canvas = Buffer.from([8, 0, 0, 0, 4, 0, 0, 6, 0, 0]); // EXIF flag, 5 × 7.
  const image = Buffer.from(frame(5, 7)).subarray(12);
  const inspectHeader = vm.runInContext("inspectHeader", workerFixture().context);
  for (const [first, second] of [[6, 1], [1, 6]]) {
    const source = webpContainer(chunk("VP8X", canvas), image, exifOrientation(first), exifOrientation(second));
    assert.equal(inspectHeader(Uint8Array.from(source).buffer).quarterTurn, first === 6);
  }
});

test("inspection routes by the initialized profile before decoding any pixels", async () => {
  for (const [width, height, path, reason] of [
    [11201, 1024, "single-pass", "within-limit"], [4096, 3072, "single-pass", "within-limit"],
    [5743, 2191, "uastc-strips", "within-strip-bounds"], [11200, 11200, "uastc-strips", "within-strip-bounds"],
    [11201, 1125, "unsupported", "outside-strip-bounds"], [1125, 11201, "unsupported", "outside-strip-bounds"]
  ]) {
    const worker = workerFixture();
    const {inspection} = await inspect(worker, width, height);
    assert.deepEqual(inspection, {
      jobId: 1, width, height, buildId: "basis-v2_50-wasm32-48d4e39c", stripBounds, singlePassPixelLimit: 12582912,
      path, reason
    });
    if (path === "unsupported") {
      const {error} = await encode(worker, inspection, {preset: "uastc"});
      assert.equal(error.stage, "validate");
      assert.match(error.message, /11,200 pixels wide, 11,200 pixels high and 125,440,000 pixels total/);
      assert.equal(worker.calls.close, 1);
    }
    assert.equal(worker.calls.decode, 0);
    assert.equal(worker.calls.init, 1);
  }
});

test("an alternate initialized profile uses its own single-pass ceiling and no strip fallback", async () => {
  for (const [width, path] of [[4096, "single-pass"], [4097, "unsupported"]]) {
    const worker = workerFixture();
    vm.runInContext(`loadEncoder = async () => ({basis: {}, profile: {
      buildId: "test-profile", singlePassPixelLimit: 16777216, stripBounds: null
    }})`, worker.context);
    const {inspection} = await inspect(worker, width, 4096);
    assert.equal(inspection.buildId, "test-profile");
    assert.equal(inspection.path, path);
    if (path === "unsupported") {
      assert.equal(inspection.reason, "above-single-pass-limit");
      const {error} = await encode(worker, inspection);
      assert.match(error.message, /16,777,216 pixels/);
      assert.equal(worker.calls.decode, 0);
    }
  }
});

test("the worker refuses stale identity, incompatible options and replaced input before decode", async () => {
  for (const options of [{jobId: 2}, {buildId: "other"}, {path: "uastc-strips"},
    {preset: "other"}, {mipmaps: 1}, {source: frame(64, 32)}]) {
    const worker = workerFixture();
    const {inspection} = await inspect(worker, 64, 32);
    const {error} = await encode(worker, inspection, options);
    assert.equal(error.stage, "validate");
    assert.deepEqual(worker.calls, {init: 1, decode: 0, bitmapClose: 0, close: 1});
  }
  // The VM keeps a test reference to the retained bytes, which a transferred browser buffer would hide.
  const worker = workerFixture();
  const source = frame(64, 32);
  const {inspection} = await worker.send({type: "inspect", jobId: 1, source});
  new Uint8Array(source)[21] = 0;
  const {error} = await encode(worker, inspection);
  assert.match(error.message, /disagrees with inspection/);
  assert.deepEqual(worker.calls, {init: 1, decode: 0, bitmapClose: 0, close: 1});
});

test("the strip route enforces its worker profile and rejects ETC1S before decode", async () => {
  for (const [width, height, path] of [
    [11201, 1024, "single-pass"], [4096, 3072, "single-pass"], [5743, 2191, "uastc-strips"],
    [6001, 2100, "unsupported"], [5743, 2201, "unsupported"], [6000, 2200, "unsupported"]
  ]) {
    const worker = stripWorker();
    const {inspection} = await inspect(worker, width, height);
    assert.equal(inspection.path, path);
    if (path === "uastc-strips") {
      const {error} = await encode(worker, inspection);
      assert.equal(error.stage, "validate");
      assert.match(error.message, /requires UASTC/);
    } else if (path === "unsupported") {
      assert.equal(inspection.reason, "outside-strip-bounds");
      assertStripLimits((await encode(worker, inspection, {preset: "uastc"})).error, "validate");
    }
    assert.equal(worker.calls.decode, 0);
  }
  const worker = workerFixture();
  const {inspection} = await inspect(worker, 11201, 11200);
  assert.equal(inspection.path, "unsupported");
  const {error} = await encode(worker, inspection, {path: "uastc-strips", preset: "uastc",
    stripBounds: {maxWidth: 12000, maxHeight: 12000, maxPixels: 144000000}});
  assert.match(error.message, /disagrees with inspection/);
  assert.equal(error.stage, "validate");
  assert.equal(worker.calls.decode, 0);
});

test("a landscape frame rotated outside the strip height limit is rejected before decode", async () => {
  const worker = stripWorker();
  const source = orientedFrame(5743, 2191, 6, 1);
  const {inspection} = await worker.send({type: "inspect", jobId: 1, source});
  assert.deepEqual([inspection.width, inspection.height, inspection.path, inspection.reason],
    [2191, 5743, "unsupported", "outside-strip-bounds"]);
  assertStripLimits((await encode(worker, inspection, {preset: "uastc"})).error, "validate");
  assert.deepEqual(worker.calls, {init: 1, decode: 0, bitmapClose: 0, close: 1});
});

async function submitRotatedPortrait(bitmapSize, preset) {
  const worker = stripWorker(bitmapSize);
  const strips = [];
  worker.context.encodeUastcStrips = (basis, image, mipmaps) => {
    strips.push([image.width, image.height, mipmaps]);
    return new ArrayBuffer(4);
  };
  const source = orientedFrame(2191, 5743, 8, 1);
  const {inspection} = await worker.send({type: "inspect", jobId: 1, source});
  assert.deepEqual([inspection.width, inspection.height, inspection.path, inspection.reason],
    [5743, 2191, "uastc-strips", "within-strip-bounds"]);
  const result = await encode(worker, inspection, {preset});
  return {result, strips, calls: worker.calls};
}

test("a portrait frame rotated into strip bounds encodes when the decoder honors EXIF", async () => {
  const {result, strips, calls} = await submitRotatedPortrait([5743, 2191], "uastc");
  assert.equal(result.bytes?.byteLength, 4);
  assert.deepEqual(strips, [[5743, 2191, true]]);
  assert.deepEqual(calls, {init: 1, decode: 1, bitmapClose: 1, close: 1});
});

test("a decoder ignoring EXIF cannot pass its out-of-bounds bitmap to strips", async () => {
  const {result, strips, calls} = await submitRotatedPortrait([2191, 5743], "uastc");
  assertStripLimits(result.error, "decode");
  assert.deepEqual(strips, []);
  assert.deepEqual(calls, {init: 1, decode: 1, bitmapClose: 1, close: 1});
});

test("a portrait frame rotated into strip bounds rejects ETC1S before decode", async () => {
  const {result, strips, calls} = await submitRotatedPortrait([5743, 2191], "etc1s");
  assert.equal(result.error?.stage, "validate");
  assert.match(result.error.message, /requires UASTC/);
  assert.deepEqual(strips, []);
  assert.deepEqual(calls, {init: 1, decode: 0, bitmapClose: 0, close: 1});
});

test("a decoder ignoring EXIF can still encode ETC1S at the single-pass limit", async () => {
  const worker = stripWorker([3072, 4096]);
  worker.context.OffscreenCanvas = class {
    getContext() {
      return {drawImage() {}, getImageData(x, y, width, height) { return {width, height}; }};
    }
  };
  const singlePass = [];
  worker.context.encodePixels = (basis, image, preset, mipmaps) => {
    singlePass.push([image.width, image.height, preset, mipmaps]);
    return new ArrayBuffer(4);
  };
  const source = orientedFrame(3072, 4096, 6);
  const {inspection} = await worker.send({type: "inspect", jobId: 1, source});
  assert.deepEqual([inspection.width, inspection.height, inspection.path], [4096, 3072, "single-pass"]);
  const result = await encode(worker, inspection, {preset: "etc1s", mipmaps: false});
  assert.equal(result.bytes?.byteLength, 4);
  assert.deepEqual(singlePass, [[3072, 4096, "etc1s", false]]);
  assert.deepEqual(worker.calls, {init: 1, decode: 1, bitmapClose: 1, close: 1});
});

test("submission rechecks the first EXIF orientation even within the same single-pass route", async () => {
  const worker = stripWorker();
  const source = orientedFrame(3072, 4096, 6);
  const {inspection} = await worker.send({type: "inspect", jobId: 1, source});
  assert.deepEqual([inspection.width, inspection.height, inspection.path], [4096, 3072, "single-pass"]);
  new Uint8Array(source).set(new Uint8Array(orientedFrame(3072, 4096, 1)));
  const {error} = await encode(worker, inspection);
  assert.equal(error.stage, "validate");
  assert.match(error.message, /disagrees with inspection/);
  assert.deepEqual(worker.calls, {init: 1, decode: 0, bitmapClose: 0, close: 1});
});

test("failed initialization and mismatched decoded dimensions close the job", async () => {
  const failed = workerFixture({failInit: true});
  assert.equal((await inspect(failed, 5, 7)).error.stage, "encode");
  assert.deepEqual(failed.calls, {init: 1, decode: 0, bitmapClose: 0, close: 1});

  const worker = workerFixture();
  const {inspection} = await inspect(worker, 5, 7);
  const {error} = await encode(worker, inspection);
  assert.equal(error.stage, "decode");
  assert.match(error.message, /dimensions disagree/);
  assert.deepEqual(worker.calls, {init: 1, decode: 1, bitmapClose: 1, close: 1});
});

test("closing during inspection, between phases or during encoding ignores late replies", async t => {
  let worker;
  const original = globalThis.Worker;
  t.after(() => {
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });
  globalThis.Worker = class {
    terminated = 0;
    messages = [];
    constructor() { worker = this; }
    postMessage(data, transfer) { this.messages.push(structuredClone(data, {transfer})); }
    terminate() { this.terminated++; }
    reply(data) { this.onmessage({data}); }
  };
  for (const phase of ["inspect", "ready", "encode"]) {
    const controller = new AbortController();
    const source = frame(64, 32);
    const inspecting = inspectWebP(source, controller.signal);
    assert.equal(source.byteLength, 0);
    const {jobId} = worker.messages[0];
    const inspected = {jobId, type: "inspect", inspection: {jobId, buildId: "fixture", path: "single-pass"}};
    if (phase === "inspect") {
      controller.abort();
      worker.reply(inspected);
      await assert.rejects(inspecting, {name: "AbortError"});
    } else {
      worker.reply(inspected);
      const job = await inspecting;
      if (phase === "ready") {
        job.close();
      } else {
        const encoding = job.encode({preset: "uastc", mipmaps: true});
        await assert.rejects(job.encode({preset: "etc1s", mipmaps: false}), /already running/);
        worker.reply(inspected);
        worker.reply({type: "encode", jobId: jobId + 1, bytes: new ArrayBuffer(4)});
        controller.abort();
        worker.reply({type: "encode", jobId, bytes: new ArrayBuffer(4)});
        await assert.rejects(encoding, {name: "AbortError"});
      }
      await assert.rejects(job.encode({preset: "etc1s", mipmaps: false}), {name: "AbortError"});
      job.close();
    }
    assert.equal(worker.messages.length, phase === "encode" ? 2 : 1);
    assert.equal(worker.terminated, 1);
  }
});
