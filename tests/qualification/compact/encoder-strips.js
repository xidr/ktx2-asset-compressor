// Independent raw strip control retained from the qualified scheme-0 writer.
const bandHeight = 256;
const ktxHeaderSize = 80;
const levelEntrySize = 24;
const blockBytes = (width, height) => 16 * Math.ceil(width / 4) * Math.ceil(height / 4);

function stripLevels(width, height, mipmaps) {
  const levels = [];
  for (;;) {
    levels.push({width, height, length: blockBytes(width, height)});
    if (!mipmaps || (width === 1 && height === 1)) return levels;
    width = Math.max(1, Math.floor(width / 2));
    height = Math.max(1, Math.floor(height / 2));
  }
}

function allocateTexture(levels, headerBytes, descriptor) {
  const dfdOffset = ktxHeaderSize + levels.length * levelEntrySize;
  const alignment = 16;
  let end = Math.ceil((dfdOffset + descriptor.length) / alignment) * alignment;
  // KTX2 stores the smallest mip first. Raw levels occupy whole 16-byte blocks.
  for (let i = levels.length - 1; i >= 0; i--) {
    levels[i].offset = end;
    end += levels[i].length;
  }
  const output = new Uint8Array(end);
  output.set(headerBytes);
  const header = new DataView(output.buffer);
  header.setUint32(20, levels[0].width, true);
  header.setUint32(24, levels[0].height, true);
  header.setUint32(40, levels.length, true);
  header.setUint32(44, 0, true);
  header.setUint32(48, dfdOffset, true);
  // Omit the encoder's band-specific key/value data. Default 2D orientation is rd.
  header.setUint32(56, 0, true);
  header.setUint32(60, 0, true);
  output.set(descriptor, dfdOffset);
  for (const [i, level] of levels.entries()) {
    const entry = ktxHeaderSize + i * levelEntrySize;
    header.setBigUint64(entry, BigInt(level.offset), true);
    header.setBigUint64(entry + 8, BigInt(level.length), true);
    header.setBigUint64(entry + 16, BigInt(level.length), true);
  }
  return output;
}

// A consumer must finish with this band's borrowed views before returning.
function visitUastcBands(basis, image, levels, onProgress, consume) {
  const total = levels.reduce((sum, level) => sum + level.length, 0);
  let completed = 0;
  onProgress(completed, total);
  for (const level of levels) {
    const {width, height} = level;
    const canvas = new OffscreenCanvas(width, Math.min(bandHeight, height));
    const ctx = canvas.getContext("2d", {colorSpace: "srgb", willReadFrequently: true});
    ctx.globalCompositeOperation = "copy"; // Transparent source pixels replace the previous band.
    ctx.imageSmoothingQuality = "high";
    for (let y = 0; y < height; y += bandHeight) {
      const rows = Math.min(bandHeight, height - y);
      // Translate the same full-image filter for every band, including the partial last one.
      image.draw(ctx, width, height, y);
      const pixels = ctx.getImageData(0, 0, width, rows);
      const band = encodePixels(basis, pixels, "uastc", false);
      const header = new DataView(band);
      const offset = Number(header.getBigUint64(ktxHeaderSize, true));
      const length = blockBytes(width, rows);
      const descriptor = new Uint8Array(band, header.getUint32(48, true), header.getUint32(52, true));
      // The pinned encoder emits one uncompressed sRGB UASTC level (KHR_DF_MODEL_UASTC).
      if (header.getUint32(40, true) !== 1 || header.getUint32(44, true) !== 0 ||
          header.getBigUint64(ktxHeaderSize + 8, true) !== BigInt(length) ||
          descriptor[12] !== 166 || descriptor[14] !== 2) {
        throw new Error("Unexpected UASTC band format.");
      }
      consume(level, y, band, descriptor, new Uint8Array(band, offset, length));
      completed += length;
      onProgress(completed, total);
    }
  }
}

function encodeUastcStrips(basis, image, mipmaps, onProgress) {
  const levels = stripLevels(image.width, image.height, mipmaps);
  let output;
  visitUastcBands(basis, image, levels, onProgress, (level, y, band, descriptor, blocks) => {
    if (!output) output = allocateTexture(levels, new Uint8Array(band, 0, ktxHeaderSize), descriptor);
    // Any RGBA band makes the whole texture RGBA, even if the first band was opaque.
    if (descriptor[31] === 3) output.set(descriptor, ktxHeaderSize + levels.length * levelEntrySize);
    output.set(blocks, level.offset + (y / 4) * Math.ceil(level.width / 4) * 16);
  });
  return output.buffer;
}

function encodeCompact(basis, image, mipmaps, path, progress) {
  if (path === "single-pass") {
    const bytes = encodePixels(basis, image, "uastc", mipmaps);
    // Keep the original raw writer's fix for Basis v2_50's trailing alignment key.
    // The eight record bytes become mip padding. Every block and index stays in place.
    const header = new DataView(bytes);
    const start = header.getUint32(56, true);
    const end = start + header.getUint32(60, true);
    for (let entry = start; entry < end;) {
      const length = header.getUint32(entry, true);
      if (entry + 8 === end && length === 4 && header.getUint32(entry + 4, true) === 0x7f7f) {
        header.setUint32(60, entry - start, true);
        new Uint8Array(bytes, entry, 8).fill(0);
        break;
      }
      entry += 4 + Math.ceil(length / 4) * 4;
    }
    return bytes;
  }
  return encodeUastcStrips(basis, image, mipmaps, progress);
}
