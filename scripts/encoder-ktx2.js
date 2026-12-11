// Validate the formats emitted by the pinned Basis encoder and Compact packer.
// Raw block views are borrowed only after the whole level index has been checked.
function requireFormat(valid) {
  if (!valid) throw new Error("Unexpected KTX2 format or incomplete level.");
}

function verifyFrame(bytes, expected, zstd) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  requireFormat(view.getUint32(0, true) === 0xfd2fb528);
  const flags = bytes[4], single = Boolean(flags & 32);
  requireFormat(!(flags & 0x18));
  let pos = 5 + (single ? 0 : 1) + [0, 1, 2, 4][flags & 3] + [Number(single), 2, 4, 8][flags >> 6];
  // The decoder accepts concatenated frames. Parse the boundary and feed one block
  // at a time so an overlong frame can advance by at most one 128 KiB block.
  const stream = new zstd.ZstdDecompressStreamBinding();
  let decoded = 0;
  const count = chunk => { decoded += chunk.byteLength; };
  try {
    requireFormat(stream.begin());
    let last, start = 0;
    do {
      requireFormat(pos + 3 <= bytes.length);
      const block = bytes[pos] + 256 * bytes[pos + 1] + 65536 * bytes[pos + 2];
      const type = (block >> 1) & 3;
      requireFormat(type !== 3 && (block >> 3) <= 131072);
      last = block & 1;
      pos += 3 + (type === 1 ? 1 : block >> 3);
      if (last && (flags & 4)) pos += 4;
      requireFormat(pos <= bytes.length && (!last || pos === bytes.length));
      // The binding copies its input into WASM and reuses its output buffer.
      while (start < pos) {
        const end = Math.min(start + zstdFeedBytes, pos);
        requireFormat(stream.transform(bytes.subarray(start, end), count) && decoded <= expected);
        start = end;
      }
    } while (!last);
    requireFormat(stream.end(count) && decoded === expected);
  } finally { stream.delete(); }
}

function verifyTexture(buffer, {width, height}, mipmaps, scheme, codec) {
  const view = new DataView(buffer);
  const u32 = offset => view.getUint32(offset, true);
  const u16 = offset => view.getUint16(offset, true);
  const u64 = offset => {
    const value = Number(view.getBigUint64(offset, true));
    requireFormat(Number.isSafeInteger(value));
    return value;
  };
  const count = mipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1;
  requireFormat(view.getUint32(0) === 0xab4b5458 && view.getUint32(4) === 0x203230bb &&
    view.getUint32(8) === 0x0d0a1a0a && u32(12) === 0 && u32(16) === 1 &&
    u32(20) === width && u32(24) === height && u32(28) === 0 && u32(32) === 0 &&
    u32(36) === 1 && u32(40) === count && u32(44) === scheme);

  const dfd = u32(48), size = u32(52), etc = scheme === 1;
  const alpha = etc && size === 60;
  requireFormat(dfd === 80 + count * 24 && size === (alpha ? 60 : 44));
  const descriptor = new Uint8Array(buffer, dfd, size);
  requireFormat(u32(dfd) === size && u32(dfd + 4) === 0 && u16(dfd + 8) === 2 &&
    u16(dfd + 10) === size - 4 && descriptor[12] === (etc ? 163 : 166) &&
    descriptor[13] === 1 && descriptor[14] === 2 && descriptor[15] === 0 &&
    u32(dfd + 16) === 0x303 && u32(dfd + 20) === (etc ? (alpha ? 0x808 : 8) : 16) &&
    u32(dfd + 24) === 0);
  for (let sample = 28; sample < size; sample += 16) {
    const channel = descriptor[sample + 3];
    requireFormat(u16(dfd + sample) === (sample === 28 ? 0 : 64) &&
      descriptor[sample + 2] === (etc ? 63 : 127) &&
      (etc ? channel === (sample === 28 ? 0 : 15) : channel === 0 || channel === 3) &&
      u32(dfd + sample + 4) === 0 && u32(dfd + sample + 8) === 0 && u32(dfd + sample + 12) === 0xffffffff);
  }
  let end = dfd + size;
  const kvd = u32(56), kvLength = u32(60);
  if (kvLength) {
    requireFormat(kvd === end && kvLength % 4 === 0 && kvLength <= buffer.byteLength - kvd);
    end += kvLength;
    for (let i = kvd; i < end;) {
      const length = u32(i);
      requireFormat(length > 0 && length <= end - i - 4);
      i += 4 + 4 * Math.ceil(length / 4);
    }
  } else requireFormat(kvd === 0);
  const sgd = u64(64), sgLength = u64(72);
  if (etc) {
    requireFormat(sgd === 8 * Math.ceil(end / 8) && sgLength >= 20 + count * 20 && sgLength <= buffer.byteLength - sgd);
    const lengths = [4, 8, 12].map(offset => u32(sgd + offset));
    requireFormat(u16(sgd) > 0 && u16(sgd + 2) > 0 && lengths.every(n => n > 0) && u32(sgd + 16) === 0 &&
      lengths.reduce((sum, n) => sum + n, 20 + 20 * count) === sgLength);
    end = sgd + sgLength;
  } else requireFormat(sgd === 0 && sgLength === 0);

  const blocks = new Array(count);
  if (scheme === 0) end = Math.ceil(end / 16) * 16;
  for (let i = count - 1; i >= 0; i--) {
    const entry = 80 + i * 24;
    const offset = u64(entry), length = u64(entry + 8), raw = u64(entry + 16);
    const expected = 16 * Math.ceil(Math.max(1, width >> i) / 4) * Math.ceil(Math.max(1, height >> i) / 4);
    requireFormat(offset === end && length > 0 && length <= buffer.byteLength - offset && raw === (etc ? 0 : expected));
    blocks[i] = new Uint8Array(buffer, offset, length);
    if (etc) {
      const desc = sgd + 20 + 20 * i, rgb = u32(desc + 8), a = u32(desc + 16);
      requireFormat(u32(desc) === 0 && u32(desc + 4) === 0 && rgb > 0 &&
        u32(desc + 12) === (alpha ? rgb : 0) && (a > 0) === alpha && rgb + a === length);
    } else if (scheme === 2) verifyFrame(blocks[i], expected, codec);
    else requireFormat(length === expected);
    end += length;
  }
  requireFormat(end === buffer.byteLength);
  if (etc) {
    const file = new codec.KTX2File(new Uint8Array(buffer));
    try { requireFormat(file.isValid() && file.startTranscoding()); }
    finally { file.close(); file.delete(); }
  }
  return {descriptor, blocks};
}
