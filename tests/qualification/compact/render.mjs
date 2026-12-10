// Hash every rendered texel using bounded BC3 tiles even on GPUs below the map's extent.
// The order is mip, tile Y, tile X. readPixels row zero corresponds to KTX block row zero.
export async function renderLevels(reference) {
  const {makeViews} = await import("/compact/views.mjs");
  const views = makeViews(reference[0].width, reference[0].height);
  const worker = new Worker("/compact/transcode-worker.js");
  let reply;
  try {
    reply = await new Promise((resolve, reject) => {
      worker.onmessage = ({data}) => data.error ? reject(Error(data.error)) : resolve(data);
      worker.onerror = e => reject(Error(e.message));
      worker.postMessage({});
    });
  } finally { worker.terminate(); }
  const {texture, transcodeMs, loadMs} = reply;
  const tileSize = 512;
  const gl = new OffscreenCanvas(tileSize, tileSize).getContext("webgl2", {
    antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true
  });
  const ext = gl?.getExtension("WEBGL_compressed_texture_s3tc");
  if (!ext) throw Error("BC3 WebGL2 rendering unavailable on this device.");
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const device = {renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    vendor: gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE), webgl: gl.getParameter(gl.VERSION)};
  const program = gl.createProgram();
  function attach(kind, code) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, "#version 300 es\n" + code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  attach(gl.VERTEX_SHADER, 'void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }');
  attach(gl.FRAGMENT_SHADER, 'precision highp float; uniform highp sampler2D tex; out vec4 color; void main(){ color=texelFetch(tex,ivec2(gl_FragCoord.xy),0); }');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.disable(gl.DITHER);
  const digest = async data => new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const hex = data => Array.from(data, b => b.toString(16).padStart(2, "0")).join("");
  const tile = new OffscreenCanvas(tileSize, tileSize);
  const tileContext = tile.getContext("2d");
  const levels = [];
  if (texture.levelBuffers.length !== reference.length) throw Error("Unexpected transcoded mip count.");
  for (const {levelID, levelWidth: w, levelHeight: h, levelBuffer} of texture.levelBuffers) {
    const expected = reference[levelID];
    const stride = 16 * Math.ceil(w / 4);
    if (w !== expected.width || h !== expected.height || levelBuffer.length !== stride * Math.ceil(h / 4)) {
      throw Error("Unexpected BC3 extent.");
    }
    const hashes = [], samples = [];
    let worstAlpha = 0, worstVisibleRGB = 0;
    for (let y = 0; y < h; y += tileSize) {
      for (let x = 0; x < w; x += tileSize) {
        const tw = Math.min(tileSize, w - x), th = Math.min(tileSize, h - y);
        const rowBytes = 16 * Math.ceil(tw / 4), blockRows = Math.ceil(th / 4);
        const blocks = new Uint8Array(rowBytes * blockRows);
        for (let r = 0; r < blockRows; r++) {
          const pos = (y / 4 + r) * stride + x / 4 * 16;
          blocks.set(levelBuffer.subarray(pos, pos + rowBytes), r * rowBytes);
        }
        gl.compressedTexImage2D(gl.TEXTURE_2D, 0, ext.COMPRESSED_RGBA_S3TC_DXT5_EXT,
          rowBytes / 4, blockRows * 4, 0, blocks);
        gl.viewport(0, 0, tw, th);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(tw * th * 4);
        gl.readPixels(0, 0, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error("GPU tile rendering failed.");
        hashes.push(await digest(pixels));
        if (levelID === 0) {
          tileContext.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), tw, th), 0, 0);
          views.add(tile, x, y, tw, th);
        }
        for (const sample of expected.samples) {
          if (sample.x < x || sample.x >= x + tw || sample.y < y || sample.y >= y + th) continue;
          const i = ((sample.y - y) * tw + sample.x - x) * 4;
          const actual = Array.from(pixels.subarray(i, i + 4));
          const source = sample.rgba;
          worstAlpha = Math.max(worstAlpha, Math.abs(actual[3] - source[3]));
          for (let c = 0; c < 3; c++) worstVisibleRGB = Math.max(worstVisibleRGB,
            Math.abs(actual[c] * actual[3] - source[c] * source[3]) / 255);
          samples.push({x: sample.x, y: sample.y, source, actual});
        }
      }
    }
    if (samples.length !== expected.samples.length) throw Error("Missing seam or orientation sample.");
    const combined = new Uint8Array(hashes.length * 32);
    hashes.forEach((hash, i) => combined.set(hash, i * 32));
    levels.push({w, h, tiles: hashes.length, bc3Sha256: hex(await digest(levelBuffer)),
      renderedTileDigestSha256: hex(await digest(combined)), worstAlpha, worstVisibleRGB, samples});
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return {device, target: "BC3_RGBA", tileSize, loadMs, transcodeMs, levels, views: await views.export()};
}
