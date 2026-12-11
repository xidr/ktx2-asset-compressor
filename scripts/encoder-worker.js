// Foundry serves this classic worker alongside the module's vendored Emscripten build.
const basisDirectory = new URL("../vendor/basis-universal/", self.location.href);

// The qualified v2_50 WASM32 binary from vendor/basis-universal/README.md.
const wasm32 = Object.freeze({
  buildId: "basis-v2_50-wasm32-48d4e39c",
  integrity: "sha256-SNTjnMqh4pChfQDBOzU6coInu0ORCNXmyUT+argFUts=",
  singlePassPixelLimit: 12 * 1024 * 1024,
  stripBounds: Object.freeze({maxWidth: 12800, maxHeight: 12800, maxPixels: 163840000})
});

async function loadEncoder() {
  importScripts(new URL("basis_encoder.js", basisDirectory).href);
  const response = await fetch(new URL("basis_encoder.wasm", basisDirectory), {integrity: wasm32.integrity});
  if (!response.ok) throw new Error(`Could not load the encoder (HTTP ${response.status}).`);
  const basis = await BASIS({wasmBinary: await response.arrayBuffer()});
  basis.initializeBasis();
  return {basis, profile: wasm32};
}

async function loadZstd() {
  importScripts("../vendor/zstd-codec/zstd-codec-binding-wasm.js");
  const binding = {};
  await new Promise((resolve, reject) => {
    binding.onRuntimeInitialized = resolve;
    binding.onAbort = reject;
    Module(binding);
  });
  // The Emscripten binding's then() resolves to itself.
  return {ZstdCompressStreamBinding: binding.ZstdCompressStreamBinding};
}

function routeImage({width, height}, profile) {
  const pixels = width * height;
  if (pixels <= profile.singlePassPixelLimit) return {path: "single-pass", reason: "within-limit"};
  const bounds = profile.stripBounds;
  if (bounds) {
    if (width <= bounds.maxWidth && height <= bounds.maxHeight && pixels <= bounds.maxPixels) {
      return {path: "uastc-strips", reason: "within-strip-bounds"};
    }
    return {path: "unsupported", reason: "outside-strip-bounds"};
  }
  return {path: "unsupported", reason: "above-single-pass-limit"};
}

function requireSupportedPath({path, reason}, profile) {
  if (path !== "unsupported") return path;
  const format = value => value.toLocaleString("en-US");
  if (reason === "outside-strip-bounds") {
    const {maxWidth, maxHeight, maxPixels} = profile.stripBounds;
    throw new Error(`Strip encoding supports up to ${format(maxWidth)} pixels wide, ${format(maxHeight)} pixels high and ${format(maxPixels)} pixels total.`);
  }
  throw new Error(`The encoder supports up to ${format(profile.singlePassPixelLimit)} pixels.`);
}

// Bitmap decoding can apply an EXIF quarter turn to the frame. Only IFD0 orientation
// is relevant here. Bound every read to this metadata chunk and ignore unusable tags.
function readOrientation(view, start, end) {
  if (end - start >= 6 && view.getUint32(start) === 0x45786966 && view.getUint16(start + 4) === 0) start += 6;
  if (end - start < 8) return 1;
  const order = view.getUint16(start);
  const little = order === 0x4949;
  if ((!little && order !== 0x4d4d) || view.getUint16(start + 2, little) !== 42) return 1;
  const directory = start + view.getUint32(start + 4, little);
  if (directory < start + 8 || directory + 2 > end) return 1;
  const count = view.getUint16(directory, little);
  if (directory + 2 + count * 12 > end) return 1;
  for (let i = 0; i < count; i++) {
    const entry = directory + 2 + i * 12;
    if (view.getUint16(entry, little) !== 0x0112 || view.getUint16(entry + 2, little) !== 3 ||
        view.getUint32(entry + 4, little) !== 1) continue;
    const orientation = view.getUint16(entry + 8, little);
    return orientation >= 1 && orientation <= 8 ? orientation : 1;
  }
  return 1;
}

function inspectHeader(source) {
  const view = new DataView(source);
  const bytes = new Uint8Array(source);
  const tag = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));

  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WEBP" || view.getUint32(4, true) !== bytes.length - 8) {
    throw new Error("Invalid WebP RIFF header or file length.");
  }

  const uint24 = offset => view.getUint16(offset, true) + bytes[offset + 2] * 65536;
  let canvasWidth, canvasHeight;
  let frame;
  let orientation = 1;
  let firstExif, duplicateExif = false;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new Error("Truncated WebP chunk header.");
    const type = tag(offset);
    const length = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length;
    const next = end + length % 2;
    if (next > bytes.length || (next > end && bytes[end] !== 0)) throw new Error("Invalid WebP chunk length or padding.");
    if (type === "VP8X" && (offset !== 12 || length !== 10)) throw new Error("Invalid extended WebP header.");
    if (type === "ANIM" || type === "ANMF" || (type === "VP8X" && (bytes[start] & 2))) {
      throw new Error("Animated WebP is unsupported.");
    }
    if (type === "VP8X") {
      canvasWidth = 1 + uint24(start + 4);
      canvasHeight = 1 + uint24(start + 7);
    }
    if (type === "VP8 " || type === "VP8L") {
      if (frame || !length) throw new Error("Invalid WebP image chunk.");
      let width, height;
      if (type === "VP8L") {
        if (length < 5 || bytes[start] !== 0x2f) throw new Error("Invalid lossless WebP frame header.");
        const bits = view.getUint32(start + 1, true);
        if (bits >>> 29) throw new Error("Invalid lossless WebP version.");
        width = 1 + (bits & 0x3fff);
        height = 1 + ((bits >>> 14) & 0x3fff);
      } else {
        if (length < 10 || (bytes[start] & 1) || uint24(start + 3) !== 0x2a019d) {
          throw new Error("Invalid lossy WebP key frame header.");
        }
        const frameTag = uint24(start);
        const profile = (frameTag >>> 1) & 7;
        const showFrame = frameTag & 0x10;
        const firstPartitionSize = frameTag >>> 5;
        if (profile > 3 || !showFrame || firstPartitionSize > length - 10) {
          throw new Error("Invalid lossy WebP frame tag.");
        }
        width = view.getUint16(start + 6, true) & 0x3fff;
        height = view.getUint16(start + 8, true) & 0x3fff;
      }
      if (!width || !height) throw new Error("Invalid WebP dimensions.");
      if (canvasWidth !== undefined && (width !== canvasWidth || height !== canvasHeight)) {
        throw new Error("WebP image dimensions disagree with the canvas.");
      }
      frame = {width, height};
    }
    // The WebP container spec permits readers to use only the first EXIF chunk.
    if (type === "EXIF") {
      if (firstExif === undefined) {
        firstExif = offset;
        orientation = readOrientation(view, start, end);
      } else duplicateExif = true;
    }
    offset = next;
  }
  if (!frame) throw new Error("WebP image chunk is missing.");
  const {width, height} = frame;
  return {width: orientation >= 5 ? height : width, height: orientation >= 5 ? width : height,
    orientation, firstExif, duplicateExif};
}

// Copy compressed chunk ranges into the decoder Blob. For a known raw decode omit
// all EXIF. For a rectangular quarter turn keep the first EXIF and omit duplicates.
function decoderBlob(source, firstExif, keepFirst) {
  const view = new DataView(source);
  const bytes = new Uint8Array(source);
  const extended = view.getUint32(12) === 0x56503858; // VP8X
  const header = bytes.slice(0, extended ? 30 : 12);
  if (extended && !keepFirst) header[20] &= ~8;
  const parts = [header];
  let from = header.length;
  let length = bytes.length;
  // inspectHeader has already checked these chunk boundaries and padding.
  for (let offset = firstExif; offset < bytes.length;) {
    const size = view.getUint32(offset + 4, true);
    const next = offset + 8 + size + size % 2;
    if (view.getUint32(offset) === 0x45584946 && !(keepFirst && offset === firstExif)) {
      if (from < offset) parts.push(bytes.subarray(from, offset));
      from = next;
      length -= next - offset;
    }
    offset = next;
  }
  new DataView(header.buffer).setUint32(4, length - 8, true);
  if (from < bytes.length) parts.push(bytes.subarray(from));
  return new Blob(parts, {type: "image/webp"});
}

// Canvas coefficients for EXIF IFD0 orientations, indexed by tag value.
const transforms = [null, [1, 0, 0, 1], [-1, 0, 0, 1], [-1, 0, 0, -1], [1, 0, 0, -1],
  [0, 1, 1, 0], [0, 1, -1, 0], [0, -1, -1, 0], [0, -1, 1, 0]];

async function decodeSource(source, {width, height, orientation, firstExif, duplicateExif}, path, profile) {
  const quarterTurn = orientation >= 5;
  const distinctAxes = quarterTurn && width !== height;
  const forceRaw = firstExif !== undefined && !distinctAxes;
  const input = forceRaw || duplicateExif
    ? decoderBlob(source, firstExif, distinctAxes)
    : new Blob([source], {type: "image/webp"});
  const bitmap = await createImageBitmap(input);
  let keepBitmap = false;
  try {
    const rawAxes = quarterTurn && bitmap.width === height && bitmap.height === width;
    const displayedAxes = bitmap.width === width && bitmap.height === height;
    if (!(displayedAxes || rawAxes)) {
      throw new Error("Decoded WebP dimensions disagree with the inspected frame.");
    }
    if (requireSupportedPath(routeImage(bitmap, profile), profile) !== path) {
      throw new Error("Decoded WebP encoding path disagrees with inspection.");
    }
    const transform = forceRaw || !displayedAxes ? orientation : 1;
    const [a, b, c, d] = transforms[transform];
    const image = {
      width, height,
      draw(context, levelWidth, levelHeight, y) {
        const left = a < 0 || c < 0 ? levelWidth : 0;
        const top = b < 0 || d < 0 ? levelHeight : 0;
        context.setTransform(a, b, c, d, left, top - y);
        const swap = transform >= 5;
        context.drawImage(bitmap, 0, 0, swap ? levelHeight : levelWidth, swap ? levelWidth : levelHeight);
      },
      close() { bitmap.close(); }
    };
    if (path === "uastc-strips") {
      keepBitmap = true; // The strip caller releases it after the last band or on failure.
      return image;
    }
    const surface = new OffscreenCanvas(width, height);
    const context = surface.getContext("2d", {colorSpace: "srgb"});
    image.draw(context, width, height, 0);
    return context.getImageData(0, 0, width, height);
  } finally {
    if (!keepBitmap) bitmap.close();
  }
}

function removeUastcPaddingKey(bytes) {
  const header = new DataView(bytes);
  const start = header.getUint32(56, true);
  const end = start + header.getUint32(60, true);
  for (let entry = start; entry < end;) {
    const length = header.getUint32(entry, true);
    // v2_50 sometimes aligns the first UASTC block with a final 7f 7f 00 00
    // key/value. Make it ordinary zero mip padding at the same file offset.
    if (entry + 8 === end && length === 4 && header.getUint32(entry + 4, true) === 0x7f7f) {
      header.setUint32(60, entry - start, true);
      new Uint8Array(bytes, entry, 8).fill(0);
      return;
    }
    entry += 4 + Math.ceil(length / 4) * 4;
  }
}

function encodePixels(basis, {data, width, height}, preset, mipmaps, rawUastc = false) {
  const encoder = new basis.BasisEncoder();
  try {
    encoder.setCreateKTX2File(true);
    encoder.setUASTC(preset === "uastc");
    if (rawUastc) encoder.setKTX2UASTCSupercompression(false);
    if (preset === "etc1s") encoder.setQualityLevel(128);
    encoder.setSRGBOptions(true);
    encoder.setMipGen(mipmaps);
    if (!encoder.setSliceSourceImage(0, data, width, height, basis.ldr_image_type.cRGBA32.value)) {
      throw new Error("The encoder rejected the source pixels.");
    }

    // v2_50's copy_to_jsbuffer checks byteLength and calls set() with the complete WASM view.
    // Copy at that point so even a tiny source can produce a larger KTX2 without re-encoding.
    let bytes;
    const size = encoder.encode({byteLength: 0xffffffff, set(view) { bytes = view.slice().buffer; }});
    if (!size || bytes?.byteLength !== size) throw new Error("Basis Universal could not encode this image.");
    if (preset === "uastc" && !rawUastc) removeUastcPaddingKey(bytes);
    return bytes;
  } finally {
    encoder.delete();
  }
}

// One inspect and one encode per dedicated worker. Claim each phase before awaiting.
let phase = "new";
let job;
self.addEventListener("message", async ({data}) => {
  const {type, jobId} = data ?? {};
  let stage = "validate";
  try {
    if (type === "inspect" && phase === "new") {
      phase = "inspecting";
      const {source} = data;
      if (!(source instanceof ArrayBuffer) || !Number.isSafeInteger(jobId)) throw new Error("Invalid inspection request.");
      const frame = inspectHeader(source);
      stage = "encode";
      const {basis, profile} = await loadEncoder();
      if (phase !== "inspecting") return;
      const {path, reason} = routeImage(frame, profile);
      const {buildId, singlePassPixelLimit, stripBounds} = profile;
      const inspection = {jobId, width: frame.width, height: frame.height, buildId, singlePassPixelLimit,
        stripBounds, path, reason, compactAvailable: path === "uastc-strips"};
      job = {jobId, source, basis, profile, inspection, orientation: frame.orientation};
      phase = "ready";
      self.postMessage({type, jobId, inspection});
      return;
    }

    if (type !== "encode" || phase !== "ready" || jobId !== job.jobId || data.buildId !== job.profile.buildId) {
      throw new Error("Stale encoder job or build.");
    }
    phase = "encoding";
    const {source, basis, profile, inspection} = job;
    const frame = inspectHeader(source);
    const route = routeImage(frame, profile);
    if (frame.width !== inspection.width || frame.height !== inspection.height || frame.orientation !== job.orientation ||
        route.path !== inspection.path || route.path !== data.path || "source" in data) {
      throw new Error("Encode request disagrees with inspection.");
    }
    const path = requireSupportedPath(route, profile);
    const {preset, mipmaps} = data;
    const compact = preset === "uastc-zstd" && inspection.compactAvailable;
    if ((!compact && preset !== "etc1s" && preset !== "uastc") || typeof mipmaps !== "boolean") {
      throw new Error("Invalid encoding options.");
    }
    if (path === "uastc-strips" && preset === "etc1s") throw new Error("Strip encoding requires UASTC.");
    const reportPhase = phase => self.postMessage({type: "encode-phase", jobId, phase});
    stage = "decode";
    if (path === "uastc-strips") reportPhase("decode");
    const image = await decodeSource(source, frame, path, profile);
    try {
      if (phase !== "encoding") return;
      stage = "encode";
      let bytes;
      if (path === "uastc-strips") {
        reportPhase("preparingStrips");
        importScripts("encoder-strips.js");
        const progress = (completed, total) => {
          if (completed === 0) reportPhase("firstStrip");
          self.postMessage({type: "encode-progress", jobId, completed, total});
        };
        if (compact) {
          reportPhase("startingZstd");
          const zstd = await loadZstd();
          if (phase !== "encoding") return;
          bytes = encodeZstdStrips(basis, image, mipmaps, progress, zstd, () => reportPhase("assemblingCompact"));
        } else {
          bytes = encodeUastcStrips(basis, image, mipmaps, progress);
        }
      } else {
        bytes = encodePixels(basis, image, preset, mipmaps);
      }
      self.postMessage({type, jobId, bytes}, [bytes]);
    } finally {
      image.close?.(); // Strip mode keeps the decoded bitmap until the last band.
    }
  } catch (error) {
    self.postMessage({type, jobId, error: {stage, message: error?.message || String(error)}});
  }
  phase = "closed";
  job = undefined;
  self.close();
});
