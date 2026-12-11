// Fresh verification process per file so the transcoder's WASM heap is released.
// BC3 holds one byte per pixel, including alpha. Decode only the sampled texels.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";

import {zstdDecompressSync} from "node:zlib";

function sampleBC3(level, width, x, y) {
  const block = 16 * (Math.floor(y / 4) * Math.ceil(width / 4) + Math.floor(x / 4));
  const i = (y % 4) * 4 + x % 4;
  const alpha0 = level[block], alpha1 = level[block + 1];
  const byte = block + 2 + Math.floor(3 * i / 8);
  const a = (level.readUInt16LE(byte) >> ((i * 3) % 8)) & 7;
  const alphas = [alpha0, alpha1];
  const count = alpha0 > alpha1 ? 7 : 5;
  for (let k = 1; k < count; k++) alphas.push(((count - k) * alpha0 + k * alpha1) / count);
  if (count === 5) alphas.push(0, 255);
  const rgb = offset => {
    const n = level.readUInt16LE(block + offset);
    return [(n >> 11) * 255 / 31, ((n >> 5) & 63) * 255 / 63, (n & 31) * 255 / 31];
  };
  const first = rgb(8), second = rgb(10);
  const color = (level.readUInt32LE(block + 12) >>> (2 * i)) & 3;
  const t = [0, 1, 1 / 3, 2 / 3][color];
  return [...first.map((v, k) => (1 - t) * v + t * second[k]), alphas[a]];
}

// Compare the raw UASTC payload against an independently encoded whole mip.
// Exact block equality distinguishes the pinned codec's inherent error on tiny
// color/alpha transitions from a shifted, clipped or wrongly assembled mip.
function checkWholeMip(basis, texture, level, width, height, pixels) {
  const encoder = new basis.BasisEncoder();
  try {
    encoder.setCreateKTX2File(true);
    encoder.setUASTC(true);
    encoder.setKTX2UASTCSupercompression(false);
    encoder.setSRGBOptions(true);
    encoder.setMipGen(false);
    assert.ok(encoder.setSliceSourceImage(0, Uint8Array.from(pixels), width, height, basis.ldr_image_type.cRGBA32.value));
    const single = Buffer.alloc(65536); // At most 4096 source texels + KTX2 header.
    assert.ok(encoder.encode(single));
    const payload = (bytes, entry) => {
      const offset = Number(bytes.readBigUInt64LE(entry));
      const size = Number(bytes.readBigUInt64LE(entry + 8));
      return bytes.subarray(offset, offset + size);
    };
    const stored = payload(texture, 80 + level * 24);
    const blocks = texture.readUInt32LE(44) === 2 ? zstdDecompressSync(stored) : stored;
    assert.deepEqual(blocks, payload(single, 80), `whole-image UASTC mip ${level}`);
  } finally { encoder.delete(); }
}

const [texture, samples] = process.argv.slice(2);
const bytes = await readFile(texture);
const reference = JSON.parse(await readFile(samples));
const directory = "../../vendor/basis-universal/";
const factory = createRequire(import.meta.url)(directory + "basis_encoder.js");
const basis = await factory({
  wasmBinary: await readFile(new URL(directory + "basis_encoder.wasm", import.meta.url)),
  print() {} // Keep routine WASM encoder progress out of the JSON result.
});
basis.initializeBasis();
const file = new basis.KTX2File(bytes);
try {
  assert.ok(file.isValid() && file.startTranscoding() && file.isUASTC() && file.isSRGB() && file.getHasAlpha());
  if (file.getKeyValueSize("KTXorientation")) {
    const value = new Uint8Array(file.getKeyValueSize("KTXorientation"));
    assert.ok(file.getKeyValue("KTXorientation", value));
    assert.equal(new TextDecoder().decode(value).replace(/\0$/, ""), "rd");
  }
  assert.equal(file.getLevels(), reference.length);
  const format = basis.transcoder_texture_format.cTFBC3_RGBA.value;
  let worstAlpha = 0, worstRGB = 0, checked = 0, aboveTolerance = 0;
  const exactWholeMips = [];
  for (const [level, {width, height, samples, pixels}] of reference.entries()) {
    const info = file.getImageLevelInfo(level, 0, 0);
    assert.deepEqual([info.origWidth, info.origHeight], [width, height]);
    const bc3 = Buffer.alloc(file.getImageTranscodedSizeInBytes(level, 0, 0, format));
    assert.ok(file.transcodeImage(bc3, level, 0, 0, format, 0, -1, -1), `transcode mip ${level}`);
    if (pixels) {
      checkWholeMip(basis, bytes, level, width, height, pixels);
      exactWholeMips.push(level);
    }
    for (const {x, y, rgba} of samples) {
      const actual = sampleBC3(bc3, width, x, y);
      const alphaError = Math.abs(actual[3] - rgba[3]);
      const rgbError = Math.max(...[0, 1, 2].map(c => Math.abs(actual[c] * actual[3] - rgba[c] * rgba[3]) / 255));
      if (Math.max(alphaError, rgbError) > 24) {
        assert.ok(pixels, `mip ${level} at ${x},${y}: ${actual} vs ${rgba}`);
        aboveTolerance++;
      }
      worstAlpha = Math.max(worstAlpha, alphaError);
      worstRGB = Math.max(worstRGB, rgbError);
      checked++;
    }
  }
  console.log(JSON.stringify({bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
    levels: reference.length, checked, format: "BC3 RGBA", worstAlpha, worstRGB, exactWholeMips, aboveTolerance}));
} finally {
  file.close();
  file.delete();
}
