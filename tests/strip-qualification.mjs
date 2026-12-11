import assert from "node:assert/strict";

// Runs in the browser. The first 256 rows are opaque. Both later alpha regions
// cross strip boundaries, including the boundary into the last partial band.
export async function prepareStripMap(mipmaps) {
  const width = 5743, height = 2191;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#184e93");
  gradient.addColorStop(1, "#d7987b");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.clearRect(3100, 400, width - 3100, height - 400);
  ctx.fillStyle = "rgba(35, 156, 80, 0.5)";
  ctx.fillRect(3100, 400, 1800, height - 400);
  // Distinct row landmarks expose missing, repeated and reordered block rows.
  for (let y = 256; y < height; y += 256) {
    ctx.fillStyle = y % 512 ? "#a6958e" : "#6e91b4";
    ctx.fillRect(0, y - 4, 2500, 8);
  }
  ctx.fillStyle = "#975080";
  ctx.fillRect(0, height - 7, 2500, 7);
  const blob = await canvas.convertToBlob({type: "image/webp", quality: 1});
  const source = await createImageBitmap(blob);
  const reference = [];
  try {
    for (let w = width, h = height;; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
      // Independent, unclipped rendering of the entire mip from the decoded WebP.
      const full = new OffscreenCanvas(w, h).getContext("2d", {colorSpace: "srgb", willReadFrequently: true});
      full.imageSmoothingQuality = "high";
      full.drawImage(source, 0, 0, w, h);
      const {data} = full.getImageData(0, 0, w, h);
      const rows = new Set([0, h >> 1, h - 1]);
      for (let y = 256; y < h; y += 256) {
        for (const delta of [-5, -1, 0, 4]) rows.add(Math.min(h - 1, y + delta));
      }
      const samples = [];
      for (const y of rows) {
        for (const x of new Set([0, w >> 2, Math.floor(w * 0.7), w - 1])) {
          const offset = (y * w + x) * 4;
          samples.push({x, y, rgba: Array.from(data.subarray(offset, offset + 4))});
        }
      }
      reference.push({width: w, height: h, samples});
      if (!mipmaps || (w === 1 && h === 1)) break;
    }
  } finally { source.close(); }
  const job = await window.inspectWebP(await blob.arrayBuffer());
  const progress = [];
  const bytes = await job.encode({preset: "uastc-zstd", mipmaps}, (completed, total) => progress.push([completed, total]));
  const url = URL.createObjectURL(new Blob([bytes]));
  return {inspection: job.inspection, url, reference, progress};
}

export function checkStripTexture(basis, bytes, reference) {
  const file = new basis.KTX2File(bytes);
  let worst = 0;
  try {
    assert.ok(file.isValid() && file.startTranscoding());
    assert.ok(file.isUASTC() && file.isSRGB() && file.getHasAlpha());
    assert.equal(file.getKeyValueSize("KTXorientation"), 0); // Default 2D orientation, rd.
    assert.equal(file.getLevels(), reference.length);
    for (const [level, {width, height, samples}] of reference.entries()) {
      const {origWidth, origHeight} = file.getImageLevelInfo(level, 0, 0);
      assert.deepEqual([origWidth, origHeight], [width, height]);
      const format = basis.transcoder_texture_format.cTFRGBA32.value;
      const rgba = new Uint8Array(file.getImageTranscodedSizeInBytes(level, 0, 0, format));
      assert.ok(file.transcodeImage(rgba, level, 0, 0, format, 0, -1, -1), `transcode mip ${level}`);
      for (const {x, y, rgba: expected} of samples) {
        const offset = 4 * (y * width + x);
        const actual = rgba.subarray(offset, offset + 4);
        // Compare visible RGB (premultiplied) and alpha independently.
        const difference = Math.max(Math.abs(actual[3] - expected[3]), ...[0, 1, 2].map(channel =>
          Math.abs(actual[channel] * actual[3] - expected[channel] * expected[3]) / 255));
        worst = Math.max(worst, difference);
        assert.ok(difference <= 24, `mip ${level} at ${x},${y}: ${actual} vs ${expected}`);
      }
    }
  } finally {
    file.close();
    file.delete();
  }
  return worst;
}
