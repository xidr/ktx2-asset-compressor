// Foundry serves this classic worker alongside the module's vendored Emscripten build.
const basisDirectory = new URL("../vendor/basis-universal/", self.location.href);

// v2_50's WASM32 wrapper enforces this limit for both LDR codecs.
function checkDimensions(width, height) {
  if (!width || !height) throw new Error("Invalid WebP dimensions.");
  if (width * height > 12 * 1024 * 1024) throw new Error("The encoder supports up to 12,582,912 pixels.");
}

function validateStaticWebP(source) {
  const view = new DataView(source);
  const bytes = new Uint8Array(source);
  const tag = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));

  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WEBP" || view.getUint32(4, true) !== bytes.length - 8) {
    throw new Error("Invalid WebP RIFF header or file length.");
  }

  const uint24 = offset => view.getUint16(offset, true) + bytes[offset + 2] * 65536;
  let canvasWidth, canvasHeight;
  let imageFound = false;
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
      checkDimensions(canvasWidth, canvasHeight);
    }
    if (type === "VP8 " || type === "VP8L") {
      if (imageFound || !length) throw new Error("Invalid WebP image chunk.");
      let width, height;
      if (type === "VP8L") {
        if (length < 5 || bytes[start] !== 0x2f) throw new Error("Invalid lossless WebP frame header.");
        const bits = view.getUint32(start + 1, true);
        width = 1 + (bits & 0x3fff);
        height = 1 + ((bits >>> 14) & 0x3fff);
      } else {
        if (length < 10 || (bytes[start] & 1) || uint24(start + 3) !== 0x2a019d) {
          throw new Error("Invalid lossy WebP key frame header.");
        }
        width = view.getUint16(start + 6, true) & 0x3fff;
        height = view.getUint16(start + 8, true) & 0x3fff;
      }
      checkDimensions(width, height);
      if (canvasWidth !== undefined && (width !== canvasWidth || height !== canvasHeight)) {
        throw new Error("WebP image dimensions disagree with the canvas.");
      }
      imageFound = true;
    }
    offset = next;
  }
  if (!imageFound) throw new Error("WebP image chunk is missing.");
}

async function decodePixels(source) {
  const bitmap = await createImageBitmap(new Blob([source], {type: "image/webp"}));
  try {
    checkDimensions(bitmap.width, bitmap.height);
    const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = surface.getContext("2d", {colorSpace: "srgb"});
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function encodePixels({data, width, height}, preset, mipmaps) {
  if (!["etc1s", "uastc"].includes(preset) || typeof mipmaps !== "boolean") {
    throw new Error("Invalid encoding options.");
  }
  importScripts(new URL("basis_encoder.js", basisDirectory).href);
  const basis = await BASIS({locateFile: name => new URL(name, basisDirectory).href});
  basis.initializeBasis();
  const encoder = new basis.BasisEncoder();
  try {
    encoder.setCreateKTX2File(true);
    encoder.setUASTC(preset === "uastc");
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
    return bytes;
  } finally {
    encoder.delete();
  }
}

self.addEventListener("message", async ({data: {source, preset, mipmaps}}) => {
  let stage = "validate";
  try {
    validateStaticWebP(source);
    stage = "decode";
    const pixels = await decodePixels(source);
    stage = "encode";
    const bytes = await encodePixels(pixels, preset, mipmaps);
    self.postMessage({bytes}, [bytes]);
  } catch (error) {
    self.postMessage({error: {stage, message: error.message || String(error)}});
  }
}, {once: true});
