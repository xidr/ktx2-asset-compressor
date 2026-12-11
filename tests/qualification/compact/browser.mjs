// Functions serialized by Playwright execute in an isolated browser page.
export async function makeFixture({width, height, kind}) {
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext("2d");
  if (kind === "grid") {
    g.fillStyle = "#ece0b7";
    g.fillRect(0, 0, width, height);
    g.strokeStyle = "#514c46";
    g.beginPath();
    for (let x = 0.5; x < width; x += 53) { g.moveTo(x, 0); g.lineTo(x, height); }
    for (let y = 0.5; y < height; y += 37) { g.moveTo(0, y); g.lineTo(width, y); }
    g.stroke();
  } else {
    g.fillStyle = "#438f66";
    g.fillRect(0, 0, width / 3, height);
    g.fillStyle = "rgba(91,44,178,0.5)";
    g.fillRect(width / 3, 0, width / 3, height);
  }
  g.font = "16px monospace";
  for (let y = 256; y < height + 256; y += 256) {
    for (let x = 8; x < width; x += 181) {
      g.fillStyle = kind === "grid" ? "#332710" : "rgba(243,113,36,0.65)";
      g.fillText(`N ${x} / ${y}`, x, Math.min(height - 2, y + 3));
    }
  }
  if (kind.startsWith("limit") || kind.startsWith("long")) {
    // Broad landmarks survive the mip chain after the 16-pixel corner marks disappear.
    g.clearRect(0, 0, width / 4, height);
    g.fillStyle = "#b8b8b8";
    g.fillRect(0, 0, width / 4, height / 2);
    g.fillStyle = "rgba(60,60,60,0.25)";
    g.fillRect(0, height / 2, width / 4, height / 2);
  }
  if (kind === "alpha" || kind.startsWith("limit") || kind.startsWith("long")) {
    // Keep landmarks clear of antialiased glyph edges, through every band and the final short band.
    const center = Math.floor(width / 2);
    g.clearRect(center - 8, 0, 16, height);
    g.fillStyle = "rgba(91,44,178,0.5)";
    g.fillRect(center - 8, 0, 16, height);
    g.clearRect(width - 16, 0, 16, height);
    g.fillStyle = "#b9321a";
    g.fillRect(0, 0, 16, 16);
    g.fillStyle = "#1a32b9";
    g.fillRect(0, height - 16, 16, 16);
  }
  const bytes = await (await canvas.convertToBlob({type: "image/webp", quality: 0.95})).arrayBuffer();
  return Array.from(new Uint8Array(bytes));
}

export async function runPicker({mode, mipmaps, cancel}) {
  const {renderPicker} = await import("/scripts/file-picker.mjs");
  const {inspectWebP} = await import(mode === "raw" ? "/compact/encoder.mjs" : "/scripts/encoder.mjs");
  window.game = {ready: true, user: {isGM: true}, i18n: {format: () => "Qualify map"}};
  const form = document.createElement("form");
  form.innerHTML = '<section data-files><ul class="files-list"><li data-file data-action="pickFile" data-path="/source.webp" data-name="source.webp"></li></ul></section>';
  document.body.append(form);
  const picker = {element: form, activeSource: "data", target: "maps", canUpload: true};
  const buffers = [];
  window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener("message", ({data}) => {
        if (data.type === "qualification-buffers") buffers.push(data.sample);
      });
    }
  };
  let run;
  renderPicker(picker, form, ({path}) => { run = convert(path); });
  form.querySelector("button.ktx2-picker-action").click();
  if (!run) throw Error("The GM picker action did not start an inspection.");
  return await run;

  async function convert(path) {
    const source = await (await fetch(path)).arrayBuffer();
    const start = performance.now();
    const job = await inspectWebP(source);
    const preset = mode === "etc1s" ? "etc1s" : "uastc-zstd";
    if (!job.inspection.allowedPresets.includes(preset)) {
      job.close();
      throw Error("Expected the inspected route to allow " + preset);
    }
    const ready = performance.now();
    let last = ready, maxGapMs = 0, ticks = 0, progress = 0, previous = -1, total = 0;
    function tick() {
      const now = performance.now();
      maxGapMs = Math.max(maxGapMs, now - last);
      last = now;
    }
    const timer = setInterval(() => { ticks++; tick(); }, 50);
    let canceled = false;
    window.cancelQualification = () => { canceled = true; job.close(); };
    try {
      window.resultBytes = await job.encode({preset, mipmaps}, (done, expected) => {
        if (previous >= done || done > expected || (total && total !== expected)) {
          job.close();
          return;
        }
        progress++;
        previous = done;
        total = expected;
        if (cancel === "band" && done > 0) window.cancelQualification();
      });
      if (cancel || (job.inspection.path === "uastc-strips" && (!progress || previous !== total))) throw Error("Unexpected encode completion or progress.");
    } catch (error) {
      if (!cancel || !canceled || error.name !== "AbortError") throw error;
    } finally { delete window.cancelQualification; clearInterval(timer); tick(); }
    return {inspection: job.inspection, inspectMs: ready - start, encodeMs: last - ready,
      buffers, ticks, maxGapMs, progress, consumed: previous, total, canceled, size: window.resultBytes?.byteLength || 0};
  }
}

export function saveResult() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([window.resultBytes]));
  window.resultUrl = link.href;
  link.download = "texture.ktx2";
  link.click();
  window.resultBytes = undefined;
}

export async function sourceViews() {
  const {makeViews} = await import("/compact/views.mjs");
  const source = await createImageBitmap(await (await fetch("/source.webp")).blob());
  try {
    const views = makeViews(source.width, source.height);
    views.add(source, 0, 0, source.width, source.height);
    return await views.export();
  } finally { source.close(); }
}
