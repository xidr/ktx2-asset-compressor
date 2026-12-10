// Runs in a separate renderer before measuring the encoder. Read original rows
// directly. For each smaller mip, render the whole image once, independently
// of the worker's clipped strip draws, and retrieve only the sampled scanlines.
export async function sampleWebP({width, height, mipmaps}) {
  const bitmap = await createImageBitmap(await (await fetch("/source.webp")).blob());
  const levels = [];
  try {
    if (bitmap.width !== width || bitmap.height !== height) throw Error("Unexpected fixture dimensions");
    for (let w = width, h = height;; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
      const base = !levels.length;
      const canvas = new OffscreenCanvas(w, base ? 1 : h);
      const ctx = canvas.getContext("2d", {willReadFrequently: true, colorSpace: "srgb"});
      ctx.imageSmoothingQuality = "high";
      ctx.globalCompositeOperation = "copy";
      if (!base) ctx.drawImage(bitmap, 0, 0, w, h);
      const rows = new Set([0, h >> 1, h - 1]);
      for (let y = 256; y < h; y += 256) {
        for (const delta of [-5, -1, 0, 3, 5]) rows.add(Math.min(h - 1, y + delta));
      }
      const samples = [];
      for (const y of rows) {
        if (base) ctx.drawImage(bitmap, 0, y, w, 1, 0, 0, w, 1);
        const {data} = ctx.getImageData(0, base ? 0 : y, w, 1);
        for (const x of new Set([0, w >> 3, w >> 1, w - 1])) {
          samples.push({x, y, rgba: Array.from(data.subarray(x * 4, x * 4 + 4))});
        }
      }
      const level = {width: w, height: h, samples};
      // A tiny mip can mix several landmarks in one lossy block. Supply the entire
      // independent, unclipped level so its codec loss can be measured directly.
      if (!base && h <= 256 && w * h <= 4096) level.pixels = Array.from(ctx.getImageData(0, 0, w, h).data);
      levels.push(level);
      canvas.width = canvas.height = 1;
      if (!mipmaps || (w === 1 && h === 1)) break;
    }
  } finally { bitmap.close(); }
  return levels;
}
