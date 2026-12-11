// Explicit Linux host qualification. No module entry point imports this runner or its worker.
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {cpus, release, totalmem} from "node:os";
import {join, resolve} from "node:path";
import {pipeline} from "node:stream/promises";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {chromium} from "playwright";
import {sampleWebP} from "./reference.mjs";
import {makeFixture, runPicker, saveResult, sourceViews} from "./compact/browser.mjs";
import {checkEtcLandmarks} from "./compact/landmarks.mjs";
import {renderLevels} from "./compact/render.mjs";

const run = promisify(execFile);
const root = fileURLToPath(new URL("../../", import.meta.url));
const local = file => join(root, "tests/qualification", file);
const hash = data => createHash("sha256").update(data).digest("hex");
async function fileHash(path) {
  const sha = createHash("sha256");
  for await (const chunk of createReadStream(path)) sha.update(chunk);
  return sha.digest("hex");
}
const cases = {
  "limit-off": [4096, 3072, false], "limit-on": [4096, 3072, true],
  "long-off": [13000, 512, false], "long-on": [13000, 512, true],
  "odd-off": [5743, 2191, false], grid: [5743, 2191, true], alpha: [2191, 5743, true],
  "crop-off": [5743, 2191, false], "crop-on": [5743, 2191, true],
  "art-off": [12800, 12800, false], "art-on": [12800, 12800, true],
  "control-off": [12800, 12800, false], "control-on": [12800, 12800, true]
};
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(cases).filter(name => !name.startsWith("crop") || process.env.KTX2_CROP_WEBP);
assert.ok(names.every(name => Object.hasOwn(cases, name)), "Use case names " + Object.keys(cases).join(", "));
const repeats = Number(process.env.KTX2_REPEATS ?? 2);
assert.ok(Number.isInteger(repeats) && repeats > 0);
const ktx = process.env.KTX_CLI || "ktx";
const foundry = join(process.env.FOUNDRY_INSTALL, "public/scripts");
const binding = await readFile(join(root, "vendor/zstd-codec/zstd-codec-binding-wasm.js"));
assert.equal(hash(binding), "762753d10201fa54cd468924bf761583dc661d0ea11c59f722a051ac52653da9");
const dir = resolve(process.env.KTX2_EVIDENCE_DIR);
await mkdir(dir, {recursive: true});
const evidence = await mkdtemp(join(dir, "compact-"));
console.log("Evidence", evidence);
const record = (name, data) => writeFile(join(evidence, name + ".json"), JSON.stringify(data, null, 2));
let input, origin, checkpoint, activeStep, measureBuffers, servedResources, writeRequests = 0;
const output = join(evidence, "worker-result.ktx2");
const assets = new Map([
  ...["encoder.mjs", "encoder-worker.js", "encoder-strips.js", "encoder-ktx2.js", "file-picker.mjs", "wait-for-reply.mjs"]
    .map(name => ["/scripts/" + name, join(root, "scripts", name)]),
  ...["basis_encoder.wasm", "basis_encoder.js"].map(name => [
    "/vendor/basis-universal/" + name, join(root, "vendor/basis-universal", name)]),
  ["/compact/encoder-ktx2.js", join(root, "scripts/encoder-ktx2.js")],
  ["/compact/encoder.mjs", join(root, "scripts/encoder.mjs")],
  ...["encoder-worker.js", "encoder-strips.js", "transcode-worker.js", "views.mjs"].map(name => [
    "/compact/" + name, local("compact/" + name)]),
  ["/foundry/libktx.js", join(foundry, "ktx2/libktx.js")],
  ["/foundry/libktx.wasm", join(foundry, "ktx2/libktx.wasm")],
  ["/foundry/ktx2-transcoder.js", join(foundry, "workers/ktx2-transcoder.js")]
]);
const builds = {};
const resources = new Map();
for (const [url, path] of assets) resources.set(url, await readFile(path));
resources.set("/vendor/zstd-codec/zstd-codec-binding-wasm.js", binding);
for (const [url, bytes] of resources) builds[url] = hash(bytes);

// The qualification server appends this observer only for single-pass Compact measurements.
function observeBuffers() {
  const snapshot = (phase, rawBytes, levels, outputBytes) => self.postMessage({type: "qualification-buffers",
    sample: {phase, rawBytes, compressedBytes: levels.reduce((n, l) => n + l.compressedLength, 0), outputBytes}});
  const visit = visitWholeImage;
  visitWholeImage = (basis, image, mipmaps, levels, consume) => visit(basis, image, mipmaps, levels, (...args) => {
    consume(...args);
    if (args[0] === levels.at(-1)) snapshot("last-frame", args[3].byteLength, levels, 0);
  });
  const allocate = allocateTexture;
  allocateTexture = (levels, ...rest) => {
    const output = allocate(levels, ...rest);
    snapshot("assembly", 0, levels, output.byteLength);
    return output;
  };
}
const server = createServer(async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET") { writeRequests++; res.writeHead(405).end(); return; }
    if (req.url === "/") { res.writeHead(200, {"Content-Type": "text/html"}).end("<title>Compact qualification</title>"); return; }
    if (checkpoint && req.url === "/checkpoint") { checkpoint.arrive(res); return; }
    if (resources.has(req.url)) {
      let body = resources.get(req.url);
      if (measureBuffers && req.url === "/scripts/encoder-strips.js") {
        body = Buffer.from(body + "\n(" + observeBuffers + ")();");
      }
      if (checkpoint && ["/scripts/encoder-worker.js", "/scripts/encoder-strips.js"].includes(req.url)) {
        // Only cancellation trials block a worker, using a synchronous request at the exact boundary.
        const probe = `self.qualificationPause = phase => {
          if (phase !== ${JSON.stringify(checkpoint.phase)}) return;
          const xhr = new XMLHttpRequest();
          xhr.open("GET", "/checkpoint", false);
          xhr.send();
        };`;
        body = Buffer.from(probe + body.toString()
          .replace("onAssemble?.();", 'self.qualificationPause("assembly"); onAssemble?.();')
          .replace("self.postMessage({type, jobId, bytes}", 'self.qualificationPause("transfer"); self.postMessage({type, jobId, bytes}'));
      }
      if (servedResources) servedResources[req.url] = hash(body);
      res.writeHead(200, {"Content-Type": req.url.endsWith(".wasm") ? "application/wasm" : "text/javascript"}).end(body);
      return;
    }
    const path = req.url === "/source.webp" ? input : req.url === "/result.ktx2" ? output : undefined;
    if (!path) { res.writeHead(404).end(); return; }
    const type = req.url === "/source.webp" ? "image/webp" : "image/ktx2";
    res.writeHead(200, {"Content-Type": type, "Content-Length": (await stat(path)).size});
    await pipeline(createReadStream(path), res);
  } catch (error) { res.destroy(error); }
});

// Sum the Linux browser process and all descendants, including worker renderers and GPU processes.
async function treeRSS(pid) {
  const {stdout} = await run("ps", ["-e", "-o", "pid=,ppid=,rss="]);
  const children = new Map(), sizes = new Map();
  for (const line of stdout.trim().split("\n")) {
    const [id, parent, rss] = line.trim().split(/\s+/).map(Number);
    sizes.set(id, rss);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(id);
  }
  assert.ok(sizes.get(pid) > 0, "Chromium PID must be visible to Linux ps.");
  const queue = [pid];
  let total = 0;
  for (const id of queue) { total += sizes.get(id); queue.push(...children.get(id) || []); }
  return total;
}

async function inBrowser(action, after) {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({acceptDownloads: true});
    await page.goto(origin);
    const session = await browser.newBrowserCDPSession();
    const {processInfo} = await session.send("SystemInfo.getProcessInfo");
    const {gpu} = await session.send("SystemInfo.getInfo");
    const pid = processInfo.find(p => p.type === "browser").id;
    const beforeKiB = await treeRSS(pid);
    let sampling = true, peakKiB = beforeKiB, samples = 0, failure;
    const sampler = (async () => {
      while (sampling) {
        peakKiB = Math.max(peakKiB, await treeRSS(pid));
        samples++;
        await delay(250);
      }
    })().catch(error => { failure = error; });
    let result;
    try {
      result = await action(page);
      peakKiB = Math.max(peakKiB, await treeRSS(pid));
    } catch (error) {
      error.browserMeasurement = {beforeKiB, peakKiB, samples, intervalMs: 250, chromium: browser.version()};
      throw error;
    } finally { sampling = false; await sampler; }
    if (failure) throw failure;
    if (after) await after(page);
    // Keep the measuring page open while checking worker cleanup, then release the renderer.
    // Chromium reports target destruction asynchronously after Worker.terminate().
    const cleanupStarted = performance.now();
    const cleanupDeadline = cleanupStarted + 10_000;
    while (page.workers().length && performance.now() < cleanupDeadline) await delay(100);
    const cleanupMs = performance.now() - cleanupStarted;
    const workersAfter = page.workers().length;
    assert.equal(workersAfter, 0);
    const renderer = await page.context().newCDPSession(page);
    await renderer.send("HeapProfiler.collectGarbage");
    await delay(1000);
    const settledKiB = await treeRSS(pid);
    await page.close();
    await delay(1000);
    return {result, chromium: browser.version(), gpuDevices: gpu.devices, workersAfter, cleanupMs, rss: {
      beforeKiB, peakKiB, settledKiB, pageClosedKiB: await treeRSS(pid), samples, intervalMs: 250
    }};
  } finally { await browser.close(); }
}

async function cancelTrial(page, phase, mipmaps) {
  const options = {mode: "compact", mipmaps, cancel: phase};
  if (phase === "band") return page.evaluate(runPicker, options);
  const reached = new Promise(resolve => { checkpoint = {phase, arrive: resolve}; });
  const task = page.evaluate(runPicker, options);
  let response;
  try {
    response = await Promise.race([reached, task.then(() => { throw Error("Worker missed cancellation checkpoint."); })]);
    await page.evaluate(() => window.cancelQualification());
    return await task;
  } finally { response?.end(); checkpoint = undefined; }
}

async function save(page) {
  const download = page.waitForEvent("download");
  await page.evaluate(saveResult);
  const artifact = await download;
  await artifact.saveAs(output);
  await artifact.delete();
  await page.evaluate(() => { URL.revokeObjectURL(window.resultUrl); delete window.resultUrl; });
}
async function prepare(name, width, height) {
  if (name.startsWith("crop")) return process.env.KTX2_CROP_WEBP;
  if (name.startsWith("art")) return process.env.KTX2_ART_WEBP;
  if (name.startsWith("control")) return process.env.KTX2_CONTROL_WEBP;
  const fixture = await inBrowser(page => page.evaluate(makeFixture, {width, height, kind: name}));
  const path = join(evidence, name + ".webp");
  await writeFile(path, Buffer.from(fixture.result));
  return path;
}
async function saveViews(label, views) {
  const files = {};
  for (const [view, data] of Object.entries(views)) {
    const file = label + "-" + view + ".png";
    await writeFile(join(evidence, file), Buffer.from(data, "base64"));
    files[view] = file;
  }
  return files;
}
async function encodeTrial(label, mode, mipmaps, instrumented = false) {
  activeStep = label + " encode";
  measureBuffers = instrumented;
  servedResources = {};
  let encoder;
  try {
    encoder = await inBrowser(page => page.evaluate(runPicker, {mode, mipmaps}), save);
    encoder.servedResources = servedResources;
  } finally { measureBuffers = false; servedResources = undefined; }
  encoder.pass = instrumented ? "buffer-instrumented" : mode === "raw" ? "raw-control" : "shipping-verbatim";
  encoder.sha256 = await fileHash(output);
  const size = (await stat(output)).size;
  assert.equal(encoder.result.size, size);
  assert.ok(encoder.result.ticks > 0);
  await record(label + "-encode", encoder);
  if (mode !== "raw") {
    const required = ["/scripts/encoder-worker.js", "/scripts/encoder-ktx2.js"];
    if (mode === "compact") required.push("/scripts/encoder-strips.js", "/vendor/zstd-codec/zstd-codec-binding-wasm.js");
    for (const url of required) assert.ok(encoder.servedResources[url], "Missing " + url);
    for (const [url, digest] of Object.entries(encoder.servedResources)) {
      if (instrumented && url === "/scripts/encoder-strips.js") assert.notEqual(digest, builds[url]);
      else assert.equal(digest, builds[url], url);
    }
    if (!instrumented) assert.deepEqual(encoder.result.buffers, []);
  }
  return encoder;
}
async function measure(name, mode, mipmaps, reference, label) {
  const [width, height] = cases[name];
  const encoder = await encodeTrial(label, mode, mipmaps);
  const {sha256, result: {size}} = encoder;
  activeStep = label + " validate";
  const {stdout} = await run(ktx, ["validate", "--warnings-as-errors", "--format", "mini-json", output]);
  const validation = JSON.parse(stdout);
  assert.ok(validation.valid);
  assert.deepEqual(validation.messages, []);
  let blocks;
  if (mode !== "etc1s") {
    const checked = await run("python3", [local("compact/check-levels.py"), output, mode, width, height, reference.length]);
    blocks = JSON.parse(checked.stdout);
  }
  let controlLandmarks;
  if (mode === "raw" && name.startsWith("control")) {
    // Reuse the qualified source tolerances and independently encoded tiny mip comparisons.
    const samples = join(evidence, name + "-reference.json");
    const checkedTexture = await run(process.execPath, [local("verify-texture.mjs"), output, samples]);
    controlLandmarks = JSON.parse(checkedTexture.stdout);
  }
  await record(label + "-validate", {size, sha256, validation, blocks, controlLandmarks});
  activeStep = label + " transcode and render";
  servedResources = {};
  const rendered = await inBrowser(page => page.evaluate(renderLevels, reference));
  rendered.servedResources = servedResources;
  servedResources = undefined;
  rendered.result.views = await saveViews(label, rendered.result.views);
  const result = {size, sha256, encoder, validation, blocks, rendered, controlLandmarks};
  await record(label, result);
  await rm(output);
  return result;
}
async function measureBuffersPass(label, compact, mipmaps) {
  const encoder = await encodeTrial(label + "-buffers", "compact", mipmaps, true);
  assert.equal(encoder.sha256, compact.sha256, label + " instrumented output");
  assert.equal(encoder.result.size, compact.size);
  const [last, assembly] = encoder.result.buffers;
  const levels = compact.blocks.levels;
  const compressedBytes = levels.reduce((sum, level) => sum + level.size, 0);
  assert.ok(last.rawBytes >= levels.reduce((sum, level) => sum + level.raw, 0));
  assert.deepEqual(last, {phase: "last-frame", rawBytes: last.rawBytes, compressedBytes, outputBytes: 0});
  assert.deepEqual(assembly, {phase: "assembly", rawBytes: 0, compressedBytes, outputBytes: compact.size});
  await rm(output);
  return encoder.sha256;
}
function compare(raw, compact) {
  assert.equal(raw.blocks.dfd, compact.blocks.dfd);
  assert.equal(raw.rendered.result.device.renderer, compact.rendered.result.device.renderer);
  assert.deepEqual(raw.blocks.levels.map(l => l.sha256), compact.blocks.levels.map(l => l.sha256));
  assert.deepEqual(raw.rendered.result.levels, compact.rendered.result.levels);
}
try {
  const validator = (await run(ktx, ["--version"])).stdout.trim();
  const {release: foundryRelease} = JSON.parse(await readFile(join(process.env.FOUNDRY_INSTALL, "package.json")));
  const git = async (...args) => (await run("git", args, {cwd: root})).stdout.trim();
  await record("host", {revision: await git("rev-parse", "HEAD"), branch: await git("branch", "--show-current"), foundryRelease,
    cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramBytes: totalmem(), os: release(), arch: process.arch,
    validator, zstd: "zstd-codec@0.1.5", zstdLevel: 3, zstdBindingSha256: hash(binding), builds, repeats});
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  origin = "http://127.0.0.1:" + server.address().port;
  for (const name of names) {
    const [width, height, mipmaps] = cases[name];
    activeStep = name + " source";
    console.log("Starting", name);
    input = await prepare(name, width, height);
    const sourceSha256 = await fileHash(input), sourceBytes = (await stat(input)).size;
    await record(name + "-input", {width, height, mipmaps, sourceSha256, sourceBytes});
    await saveViews(name + "-source", (await inBrowser(page => page.evaluate(sourceViews))).result);
    const {result: reference} = await inBrowser(page => page.evaluate(sampleWebP, {width, height, mipmaps,
      etcLandmarks: name.startsWith("limit") || name.startsWith("long")}));
    assert.equal(reference.length, mipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1);
    if (name.startsWith("control")) await record(name + "-reference", reference);
    // Source samples are sufficient for hash-paired rendering at every level.
    reference.forEach(level => { delete level.pixels; });
    if (name === "grid") {
      for (const cancel of ["band", "assembly", "transfer"]) {
        activeStep = "grid cancel during " + cancel;
        const before = writeRequests;
        servedResources = {};
        const canceled = await inBrowser(page => cancelTrial(page, cancel, mipmaps));
        assert.ok(canceled.result.canceled && canceled.result.size === 0);
        assert.equal(writeRequests, before);
        await record("cancel-" + cancel, {...canceled, pass: "cancellation", servedResources, writeRequests: writeRequests - before});
        servedResources = undefined;
      }
    }
    for (let i = 0; i < repeats; i++) {
      const pair = {};
      for (const mode of (i % 2 ? ["compact", "raw"] : ["raw", "compact"])) {
        const label = name + "-" + (i + 1) + "-" + mode;
        console.log("Starting", label);
        pair[mode] = await measure(name, mode, mipmaps, reference, label);
      }
      const {raw, compact} = pair;
      activeStep = name + " pair " + (i + 1);
      compare(raw, compact);
      let instrumentedSha256;
      if (raw.encoder.result.inspection.path === "single-pass") {
        instrumentedSha256 = await measureBuffersPass(name + "-" + (i + 1) + "-compact", compact, mipmaps);
        const label = name + "-" + (i + 1) + "-etc1s";
        const etc = await measure(name, "etc1s", mipmaps, reference, label);
        activeStep = label + " landmarks";
        await record(label + "-landmarks", checkEtcLandmarks(etc.rendered.result.levels, raw.rendered.result.levels));
      }
      if (name === "alpha" || name === "grid") {
        assert.equal(compact.blocks.alpha, name === "alpha");
        const anchors = compact.rendered.result.levels[0].samples.filter(p => p.x === 0 || p.x === width - 1);
        assert.ok(anchors.every(p => Math.abs(p.source[3] - p.actual[3]) <= 8));
        if (name === "alpha") {
          const samples = compact.rendered.result.levels[0].samples;
          const semi = samples.filter(p => p.x === (width >> 1));
          assert.ok(semi.length && semi.every(p => Math.abs(p.actual[3] - 128) <= 8));
          for (const y of [0, height - 1]) {
            const landmark = samples.find(p => p.x === 0 && p.y === y);
            assert.ok(landmark.actual.every((v, c) => Math.abs(v - landmark.source[c]) <= 24));
          }
        }
      }
      assert.equal(await fileHash(input), sourceSha256);
      assert.equal(writeRequests, 0);
      const summary = {name, width, height, mipmaps, run: i + 1, sourceBytes, sourceSha256,
        compactSha256: compact.sha256, instrumentedSha256, rawBytes: raw.size, compactBytes: compact.size, compactOverRaw: compact.size / raw.size,
        compactOverWebP: compact.size / sourceBytes, pairedLevels: reference.length, writeRequests};
      await record(name + "-" + (i + 1) + "-pair", summary);
      console.log(JSON.stringify(summary));
    }
  }
} catch (error) {
  await record("failure", {step: activeStep, message: String(error), stack: error.stack, browserMeasurement: error.browserMeasurement});
  throw error;
} finally { server.close(); }
