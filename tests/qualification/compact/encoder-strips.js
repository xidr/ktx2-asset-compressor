// Only the qualification worker resolves the strip script to this URL.
importScripts("/scripts/encoder-strips.js");

function encodeCompactStrips(basis, bitmap, mipmaps, onProgress) {
  const levels = stripLevels(bitmap.width, bitmap.height, mipmaps);
  let headerBytes, dfd, stream;
  try {
    visitUastcBands(basis, bitmap, levels, onProgress, (level, y, band, descriptor, blocks) => {
      headerBytes ??= new Uint8Array(band, 0, ktxHeaderSize).slice();
      if (!dfd || (dfd[31] !== 3 && descriptor[31] === 3)) dfd = descriptor.slice();
      if (y === 0) {
        level.chunks = [];
        level.compressedLength = 0;
        stream = new self.qualificationZstd.ZstdCompressStreamBinding();
        if (!stream.begin(3)) throw Error("Could not begin the Zstandard frame.");
      }
      const append = chunk => {
        if (chunk.length) {
          level.chunks.push(new Uint8Array(chunk)); // Own the bytes after the WASM callback.
          level.compressedLength += chunk.length;
        }
      };
      if (!stream.transform(blocks, append)) throw Error("Could not compress the UASTC band.");
      if (y + bandHeight >= level.height) {
        if (!stream.end(append)) throw Error("Could not finish the mip frame.");
        stream.delete();
        stream = undefined;
      }
    });
  } finally { stream?.delete(); }

  const dfdOffset = ktxHeaderSize + levels.length * levelEntrySize;
  let size = dfdOffset + dfd.length;
  // Supercompressed levels have byte alignment 1, smallest mip first.
  for (let i = levels.length - 1; i >= 0; --i) {
    levels[i].offset = size;
    size += levels[i].compressedLength;
  }
  self.qualificationPause?.("assembly");
  const bytes = new Uint8Array(size);
  bytes.set(headerBytes);
  bytes.set(dfd, dfdOffset);
  const header = new DataView(bytes.buffer);
  header.setUint32(20, bitmap.width, true);
  header.setUint32(24, bitmap.height, true);
  header.setUint32(40, levels.length, true);
  header.setUint32(44, 2, true);
  header.setUint32(48, dfdOffset, true);
  bytes.fill(0, 56, 80); // No per-band key/value data or supercompression global data.
  for (const [i, level] of levels.entries()) {
    const entry = ktxHeaderSize + i * levelEntrySize;
    header.setBigUint64(entry, BigInt(level.offset), true);
    header.setBigUint64(entry + 8, BigInt(level.compressedLength), true);
    header.setBigUint64(entry + 16, BigInt(level.length), true);
    let offset = level.offset;
    for (const chunk of level.chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    level.chunks = undefined;
  }
  self.qualificationPause?.("transfer");
  return bytes.buffer;
}

encodeUastcStrips = encodeCompactStrips;
