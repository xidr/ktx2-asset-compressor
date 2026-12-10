// Run explicitly on a Linux Chromium host, separately from the package suite.
// Each conversion, strict validator and transcoder finishes before the next job.
import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createReadStream, createWriteStream} from "node:fs";
import {mkdir, readFile, stat, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {join, resolve} from "node:path";
import {pipeline} from "node:stream/promises";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {bounds, candidateWorker} from "./candidate.mjs";
import {sampleWebP} from "./reference.mjs";

const evidence = resolve(process.env.KTX2_EVIDENCE_DIR, "qualification");
const ktx = process.env.KTX_CLI || "ktx";
const validator = execFileSync(ktx, ["--version"], {encoding: "utf8"}).trim();
const cases = [[11200, 11200, false], [11200, 11200, true], [11200, 1125, true],
  [1125, 11200, true], [5743, 2191, true], [11201, 1024, false]];
const root = new URL("../../", import.meta.url);
const worker = await candidateWorker();
const digest = data => createHash("sha256").update(data).digest("hex");
const buildSha256 = digest(await readFile(new URL("vendor/basis-universal/basis_encoder.wasm", root)));
const local = name => fileURLToPath(new URL(name, import.meta.url));
await mkdir(evidence, {recursive: true});
let input, output, written;
const assets = new Set(["/scripts/encoder.mjs", "/scripts/encoder-strips.js",
  "/vendor/basis-universal/basis_encoder.js", "/vendor/basis-universal/basis_encoder.wasm"]);

const server = createServer(async (req, res) => {
  try {
    if (req.url === "/result.ktx2" && req.method === "POST") {
      const offset = Number(req.headers["x-file-offset"]);
      assert.equal(offset, written);
      const part = (await new Response(req, {headers: req.headers}).formData()).get("part");
      assert.ok(part.size > 0 && part.size <= 2 * 1024 * 1024);
      await pipeline(part.stream(), createWriteStream(output, {flags: offset ? "a" : "w"}));
      written += part.size;
      res.end("saved");
    } else if (req.url === "/") {
      res.setHeader("Content-Type", "text/html");
      res.end("<title>Strip qualification</title>");
    } else if (req.url === "/source.webp") {
      res.setHeader("Content-Type", "image/webp");
      await pipeline(createReadStream(input), res);
    } else if (req.url === "/scripts/encoder-worker.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(worker);
    } else if (assets.has(req.url)) {
      res.setHeader("Content-Type", req.url.endsWith(".wasm") ? "application/wasm" : "text/javascript");
      await pipeline(createReadStream(new URL(req.url.slice(1), root)), res);
    } else {
      res.writeHead(404).end();
    }
  } catch (error) { res.destroy(error); }
});

async function browserRSS(session) {
  const {processInfo} = await session.send("SystemInfo.getProcessInfo");
  const sizes = await Promise.all(processInfo.map(async ({id}) => {
    try {
      const status = await readFile(`/proc/${id}/status`, "utf8");
      return Number(status.match(/^VmRSS:\s+(\d+)/m)?.[1] || 0);
    } catch (error) { if (error.code === "ENOENT") return 0; throw error; }
  }));
  const total = sizes.reduce((a, b) => a + b, 0);
  assert.ok(total > 0);
  return total;
}

async function encode({mipmaps, discard = false}) {
  const {inspectWebP} = await import("/scripts/encoder.mjs");
  const source = await (await fetch("/source.webp")).arrayBuffer();
  const start = performance.now();
  let last = start, maxGap = 0, ticks = 0;
  function tick() {
    const now = performance.now();
    maxGap = Math.max(maxGap, now - last);
    last = now;
  }
  const timer = setInterval(() => { ticks++; tick(); }, 50);
  try {
    const job = await inspectWebP(source);
    const bytes = await job.encode({preset: "uastc", mipmaps});
    tick();
    const elapsedMs = last - start;
    clearInterval(timer);
    if (!discard) {
      // DevTools omits multipart File contents. Bound each receiver allocation
      // and check the offset at the server before appending the next part.
      const file = new File([bytes], "raw.ktx2");
      const chunkSize = 2 * 1024 * 1024;
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const body = new FormData();
        body.append("part", file.slice(offset, offset + chunkSize), "raw.part");
        const saved = await fetch("/result.ktx2", {method: "POST", headers: {"X-File-Offset": String(offset)}, body});
        if (!saved.ok) throw Error("Saving the unmodified worker result failed");
      }
    }
    return {outputBytes: bytes.byteLength, inspection: job.inspection, ticks,
      maxGapMs: Math.round(maxGap), elapsedMs: Math.round(elapsedMs)};
  } finally { clearInterval(timer); }
}

let browser;
try {
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  const origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  const session = await browser.newBrowserCDPSession();
  const page = await browser.newPage();
  const renderer = await page.context().newCDPSession(page);
  await page.goto(origin);
  const names = process.argv.slice(2);
  if (names.includes("--release")) {
    assert.deepEqual(names, ["--release"]);
    input = join(evidence, "5743x2191.webp");
    execFileSync("python3", [local("make-webp.py"), 5743, 2191, input]);
    const jobs = [];
    async function idle() {
      await renderer.send("HeapProfiler.collectGarbage");
      await delay(1000);
      const heap = await renderer.send("Runtime.getHeapUsage");
      return {rssKiB: await browserRSS(session), arrayBufferBytes: heap.backingStorageSize,
        heapUsed: heap.usedSize, workers: page.workers().length};
    }
    const before = await idle();
    for (let i = 0; i < 3; i++) {
      const result = await page.evaluate(encode, {mipmaps: true, discard: true});
      const after = await idle();
      assert.equal(result.inspection.path, "uastc-strips");
      assert.equal(after.workers, 0);
      assert.ok(after.arrayBufferBytes < before.arrayBufferBytes + result.outputBytes,
        "An entire result buffer still occupies the renderer after collection");
      jobs.push({outputBytes: result.outputBytes, elapsedMs: result.elapsedMs, ...after});
    }
    const report = {chromium: browser.version(), before, jobs};
    await writeFile(join(evidence, "release.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } else {
    const valid = cases.map(([w, h, mips]) => w + "x" + h + "-mips-" + (mips ? "on" : "off"));
    assert.ok(names.every(name => valid.includes(name)), "Unknown qualification case");
  }
  const generated = new Set();
  for (const [width, height, mipmaps] of cases) {
    const size = `${width}x${height}`;
    const name = `${size}-mips-${mipmaps ? "on" : "off"}`;
    if (names.length && !names.includes(name)) continue;
    written = 0;
    input = join(evidence, size + ".webp");
    output = join(evidence, name + ".ktx2");
    console.log("Starting", name);
    if (!generated.has(size)) {
      execFileSync("python3", [local("make-webp.py"), width, height, input]);
      generated.add(size);
    }
    const referencePage = await browser.newPage();
    let reference;
    try {
      await referencePage.goto(origin);
      reference = await referencePage.evaluate(sampleWebP, {width, height, mipmaps});
    } finally { await referencePage.close(); }
    const count = mipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1;
    assert.equal(reference.length, count);
    assert.deepEqual(new Set(reference[0].samples.map(p => Math.round(p.rgba[3] / 32))), new Set([0, 4, 8]));
    const samples = join(evidence, name + "-samples.json");
    await writeFile(samples, JSON.stringify(reference));

    const beforeKiB = await browserRSS(session);
    let peakKiB = beforeKiB, measuring = true;
    const sampler = (async () => {
      while (measuring) {
        peakKiB = Math.max(peakKiB, await browserRSS(session));
        await delay(250);
      }
    })();
    let result;
    try { result = await page.evaluate(encode, {mipmaps}); }
    finally { measuring = false; await sampler; }
    assert.equal((await stat(output)).size, result.outputBytes);
    await renderer.send("HeapProfiler.collectGarbage");
    await delay(1000);
    const idleKiB = await browserRSS(session);
    assert.equal(page.workers().length, 0);
    assert.ok(result.ticks > 0 && result.maxGapMs < 2000, JSON.stringify(result));
    assert.deepEqual([result.inspection.width, result.inspection.height, result.inspection.path,
      result.inspection.buildId, result.inspection.stripBounds], [width, height,
      width * height <= 12582912 ? "single-pass" : "uastc-strips", "basis-v2_50-wasm32-48d4e39c", bounds]);
    const measurements = {name, chromium: browser.version(), buildSha256, bandRows: 256, validator,
      sourceSha256: digest(await readFile(input)), beforeKiB, peakKiB, idleKiB, workersAfter: page.workers().length, ...result};
    console.log(JSON.stringify(measurements));
    await writeFile(join(evidence, name + "-metrics.json"), JSON.stringify(measurements, null, 2));
    const strict = spawnSync(ktx, ["validate", "--warnings-as-errors", "--format", "mini-json", output], {encoding: "utf8"});
    if (strict.error) throw strict.error;
    const validation = JSON.parse(strict.stdout);
    const texture = JSON.parse(execFileSync(process.execPath, [local("verify-texture.mjs"), output, samples]));
    const report = {...measurements, validation, texture};
    await writeFile(join(evidence, name + "-result.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(texture));
    assert.equal(strict.status, 0, JSON.stringify(validation));
    assert.ok(validation.valid);
    assert.deepEqual(validation.messages, []);
  }
} finally {
  await browser?.close();
  server.close();
}
