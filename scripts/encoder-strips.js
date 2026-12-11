// Loaded by the classic worker for UASTC 4x4 strip encoding.
const bandHeight = 256;
const ktxHeaderSize = 80;
const levelEntrySize = 24;
const blockBytes = (width, height) => 16 * Math.ceil(width / 4) * Math.ceil(height / 4);
// The pinned Zstd binding copies each transform input into its fixed WASM heap.
const zstdFeedBytes = 128 * 1024;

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
  let end = dfdOffset + descriptor.length;
  // KTX2 stores the smallest mip first.
  for (let i = levels.length - 1; i >= 0; i--) {
    levels[i].offset = end;
    end += levels[i].compressedLength;
  }
  const output = new Uint8Array(end);
  output.set(headerBytes);
  const header = new DataView(output.buffer);
  header.setUint32(20, levels[0].width, true);
  header.setUint32(24, levels[0].height, true);
  header.setUint32(40, levels.length, true);
  header.setUint32(44, 2, true);
  header.setUint32(48, dfdOffset, true);
  // Omit the encoder's band-specific key/value data. Default 2D orientation is rd.
  header.setUint32(56, 0, true);
  header.setUint32(60, 0, true);
  output.set(descriptor, dfdOffset);
  for (const [i, level] of levels.entries()) {
    const entry = ktxHeaderSize + i * levelEntrySize;
    header.setBigUint64(entry, BigInt(level.offset), true);
    header.setBigUint64(entry + 8, BigInt(level.compressedLength), true);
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
      const {descriptor, blocks} = verifyTexture(band, pixels, false, 0);
      consume(level, y === 0, y + rows === height, band, descriptor, blocks[0]);
      completed += blocks[0].length;
      onProgress(completed, total);
    }
  }
}

function visitWholeImage(basis, image, mipmaps, levels, consume) {
  const raw = encodePixels(basis, image, "uastc", mipmaps);
  const {descriptor, blocks} = verifyTexture(raw, image, mipmaps, 0);
  for (const [i, level] of levels.entries()) consume(level, true, true, raw, descriptor, blocks[i]);
}

function encodeCompact(basis, image, mipmaps, path, onProgress, zstd, onAssemble) {
  const levels = stripLevels(image.width, image.height, mipmaps);
  let headerBytes, dfd, stream;
  try {
    const consume = (level, first, last, band, descriptor, blocks) => {
      headerBytes ??= new Uint8Array(band, 0, ktxHeaderSize).slice();
      if (!dfd || (dfd[31] !== 3 && descriptor[31] === 3)) dfd = descriptor.slice();
      if (first) {
        level.chunks = [];
        level.compressedLength = 0;
        stream = new zstd.ZstdCompressStreamBinding();
        if (!stream.begin(3)) throw new Error("Could not begin the Zstandard frame.");
      }
      const append = chunk => {
        if (chunk.length) {
          level.chunks.push(new Uint8Array(chunk)); // The binding reuses its output buffer.
          level.compressedLength += chunk.length;
        }
      };
      for (let offset = 0; offset < blocks.length; offset += zstdFeedBytes) {
        const input = blocks.subarray(offset, offset + zstdFeedBytes);
        if (!stream.transform(input, append)) throw new Error("Could not compress the UASTC blocks.");
      }
      if (last) {
        if (!stream.end(append)) throw new Error("Could not finish the mip frame.");
        stream.delete();
        stream = undefined;
      }
    };
    if (path === "single-pass") visitWholeImage(basis, image, mipmaps, levels, consume);
    else visitUastcBands(basis, image, levels, onProgress, consume);
  } finally { stream?.delete(); }

  onAssemble?.();
  const output = allocateTexture(levels, headerBytes, dfd);
  for (const level of levels) {
    let offset = level.offset;
    for (const chunk of level.chunks) {
      output.set(chunk, offset);
      offset += chunk.length;
    }
    level.chunks = undefined;
  }
  verifyTexture(output.buffer, image, mipmaps, 2, zstd);
  return output.buffer;
}
