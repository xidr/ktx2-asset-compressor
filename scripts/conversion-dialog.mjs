import {inspectWebP} from "./encoder.mjs";
import {finishInPicker} from "./file-picker.mjs";
import {prepareDestination, supportsUploadFilename} from "./native-upload.mjs";
import {DEFAULT_OPTIONS, readPreferences, savePreferences} from "./preferences.mjs";
import {waitForReply} from "./wait-for-reply.mjs";

const prefix = "ktx2-asset-compressor.dialog.";
const label = key => game.i18n.localize(prefix + key);
const format = (key, data) => game.i18n.format(prefix + key, data);
const UPLOAD_IDLE_MS = 120_000;

function rendererTextureLimit() {
  try {
    const gl = globalThis.canvas?.app?.renderer?.gl;
    if (!gl || gl.isContextLost()) return;
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (Number.isSafeInteger(limit) && limit > 0) return limit;
  } catch {
    // Foundry can release the renderer while the File Picker is open.
  }
}

async function readWebP(path, signal, progress) {
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
  const total = Number(response.headers.get("content-length"));
  if (!(total > 0) || !response.body || response.headers.has("content-encoding")) return response.arrayBuffer();

  let loaded = 0;
  progress(0, total);
  const measured = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      progress(loaded, total);
      controller.enqueue(chunk);
    }
  }));
  return new Response(measured).arrayBuffer();
}

function dialogContent(document, context, sibling, uploadWarning) {
  const content = document.createElement("div");
  content.innerHTML = `
    <dl>
      <dt data-label="source"></dt><dd data-path="source"></dd>
      <dt data-label="sibling"></dt><dd data-path="sibling"></dd>
    </dl>
    <label><span data-label="preset"></span>
      <select name="preset">
        <option value="etc1s" data-label="smaller"></option>
        <option value="uastc" data-label="detail"></option>
      </select>
    </label>
    <label><input type="checkbox" name="mipmaps"> <span data-label="mipmaps"></span></label>
    <label><input type="checkbox" name="useField"> <span data-label="useField"></span></label>
    <p data-label="noField"></p>
    <button type="button" name="restore" data-label="restore"></button>
    <p data-upload-warning></p>
    <div role="status" aria-live="polite"></div>
    <progress hidden></progress>`;
  const warning = content.querySelector("[data-upload-warning]");
  if (uploadWarning) warning.dataset.label = uploadWarning;
  else warning.remove();
  for (const element of content.querySelectorAll("[data-label]")) {
    element.textContent = label(element.dataset.label);
  }
  content.querySelector('[data-path="source"]').textContent = context.path;
  content.querySelector('[data-path="sibling"]').textContent = sibling;
  if (context.binding) content.querySelector('[data-label="noField"]').remove();
  return content;
}

class ConversionDialog extends foundry.applications.api.DialogV2 {
  #context;
  #destination;
  #options = readPreferences();
  #create;
  #controller;
  #job;
  #strips = false;
  #stage = "idle";
  #message = "";
  #fraction;

  constructor(context, {createSibling} = {}) {
    const {picker} = context;
    const destination = prepareDestination(context);
    let uploadWarning;
    if (!supportsUploadFilename(destination.filename)) uploadWarning = "unsupportedFilename";
    else if (!createSibling) uploadWarning = "writerUnavailable";
    super({
      window: {title: "ktx2-asset-compressor.picker.convert"},
      content: dialogContent(picker.element.ownerDocument, context, decodeURIComponent(destination.path), uploadWarning),
      buttons: [
        {action: "convert", label: prefix + "convert", disabled: true},
        {action: "dismiss", label: "APPLICATION.ACTIONS.Close", type: "button"}
      ]
    });
    this.#context = context;
    this.#destination = destination;
    this.#create = uploadWarning ? undefined : createSibling;
    this.addEventListener("render", () => this.#bindOptions());
  }

  #bindOptions() {
    const {preset, mipmaps, useField, restore} = this.element.querySelector("form").elements;
    const change = changes => {
      if (this.#stage !== "idle" && this.#stage !== "ready") return;
      this.#options = {...this.#options, ...changes};
      savePreferences(changes);
      this.#display();
    };
    preset.addEventListener("change", () => {
      if (!this.#strips) change({preset: preset.value});
    });
    mipmaps.addEventListener("change", () => change({mipmaps: mipmaps.checked}));
    useField.addEventListener("change", () => {
      if (this.#context.binding) change({useField: useField.checked});
    });
    restore.addEventListener("click", () => change(DEFAULT_OPTIONS));
    if (this.#stage === "idle" && this.#create) void this.#inspect();
    else this.#display();
  }

  get #effectivePreset() {
    return this.#strips ? "uastc" : this.#options.preset;
  }

  #display() {
    const form = this.element.querySelector("form");
    const {preset, mipmaps, useField, restore} = form.elements;
    const locked = this.#stage !== "idle" && this.#stage !== "ready";
    if (this.#stage === "size-rejected") {
      preset.replaceChildren(new Option(label("noPresetForSize"), ""));
    } else {
      preset.querySelector('[value="etc1s"]').disabled = this.#strips;
      preset.value = this.#effectivePreset;
    }
    mipmaps.checked = this.#options.mipmaps;
    useField.checked = Boolean(this.#context.binding && this.#options.useField);
    preset.disabled = mipmaps.disabled = restore.disabled = locked;
    useField.disabled = locked || !this.#context.binding;
    form.querySelector('[data-action="convert"]').disabled = this.#stage !== "ready";
    form.querySelector('[role="status"]').textContent = this.#message;
    const progress = form.querySelector("progress");
    progress.hidden = !["reading", "checking", "encoding", "uploading"].includes(this.#stage);
    progress.setAttribute("aria-label", this.#message);
    if (progress.hidden || this.#fraction === undefined) progress.removeAttribute("value");
    else progress.value = this.#fraction;
  }

  #enter(stage) {
    this.#stage = stage;
    if (stage === "encoding" && this.#strips) {
      this.#progress(stage, 0, 1); // Decode precedes the first assembled band.
      return;
    }
    this.#message = label(stage);
    this.#fraction = undefined;
    this.#display();
  }

  #progress(stage, loaded, total) {
    if (this.#stage !== stage || !(total > 0)) return;
    this.#fraction = Math.min(1, Math.max(0, loaded / total));
    if (stage === "encoding") {
      this.#message = format("encodingProgress", {percent: Math.floor(100 * loaded / total)});
    }
    this.#display();
  }

  // DialogV2 routes both footer clicks and keyboard submissions through this method.
  _onSubmit(target, event) {
    event.preventDefault();
    if (target?.dataset.action === "dismiss") return this.close();
    if (this.#stage === "ready") return this.#run();
  }

  async #inspect() {
    const {signal} = this.#controller = new AbortController();
    this.#enter("reading");
    try {
      const source = await readWebP(this.#context.path, signal, (n, total) => this.#progress("reading", n, total));
      signal.throwIfAborted();
      this.#enter("checking");
      const job = await inspectWebP(source, signal);
      signal.throwIfAborted();
      const {path, width, height, singlePassPixelLimit, stripBounds} = job.inspection;
      if (path === "single-pass" || path === "uastc-strips") {
        this.#job = job;
        this.#strips = path === "uastc-strips";
        const messages = this.#strips ? [label("stripWarning")] : [];
        const limit = rendererTextureLimit();
        if (limit !== undefined && (width > limit || height > limit)) {
          messages.push(format("rendererLimitWarning", {width, height, limit}));
        }
        this.#message = messages.join(" ");
        this.#stage = "ready";
      } else {
        job.close();
        this.#controller = undefined;
        this.#stage = "size-rejected";
        this.#message = stripBounds
          ? format("outsideStripBounds", {width, height, ...stripBounds})
          : format("aboveSinglePassLimit", {width, height, singlePassPixelLimit});
      }
    } catch (error) {
      if (signal.aborted) return;
      this.#message = this.#failure(error);
      this.#controller = undefined;
      this.#stage = "done";
    }
    this.#display();
  }

  #failure(error) {
    const stage = ["validate", "decode"].includes(error?.stage) ? error.stage : this.#stage;
    return format("failed", {stage: label(stage), reason: error?.message || String(error)});
  }

  async #run() {
    const options = {
      preset: this.#effectivePreset,
      mipmaps: this.#options.mipmaps,
      useField: Boolean(this.#context.binding && this.#options.useField)
    };
    const {signal} = this.#controller;
    this.#enter("encoding");
    try {
      const onProgress = this.#strips ? (loaded, total) => this.#progress("encoding", loaded, total) : undefined;
      const bytes = await this.#job.encode(options, onProgress);
      signal.throwIfAborted();
      // This synchronous transition and the call that follows are the upload dispatch boundary.
      this.#enter("uploading");
      const size = bytes.byteLength;
      const uploadError = await this.#upload(bytes);
      if (uploadError !== undefined) {
        this.#message = uploadError;
        return;
      }
      this.#message = format("saved", {path: this.#destination.path, size});
    } catch (error) {
      if (signal.aborted) return;
      this.#message = this.#failure(error);
      return;
    } finally {
      this.#job = undefined;
      this.#controller = undefined;
      if (!signal.aborted) {
        this.#stage = "done";
        this.#display();
      }
    }

    // The matching acknowledgement has been displayed. Each picker outcome belongs to this dialog.
    const saved = this.#message;
    const notes = {};
    await finishInPicker(this.#context, this.#destination.path, options.useField, (operation, outcome) => {
      if (this.#stage === "closed") return;
      if (outcome.status === "unavailable") notes[operation] = label(operation + "Unavailable");
      else if (outcome.status === "failed") notes[operation] = format(operation + "Failed", {reason: outcome.reason});
      else return;
      this.#message = [saved, notes.listing, notes.field].filter(Boolean).join(" ");
      this.#display();
    });
  }

  async #upload(bytes) {
    let reply;
    try {
      let transferred = 0;
      reply = await waitForReply(UPLOAD_IDLE_MS, isPending => this.#create(this.#destination, bytes, (loaded, total) => {
        if (!Number.isFinite(loaded) || loaded < transferred || !isPending(loaded > transferred)) return;
        transferred = loaded;
        this.#progress("uploading", loaded, total);
      }));
    } catch (error) {
      return [label("unconfirmed"), error?.message || String(error)].join(" ");
    }
    if (reply?.status === "rejected") return [label("rejected"), reply.reason].filter(Boolean).join(" ");
    if (reply?.status !== "created" || reply.path !== this.#destination.path) return label("unconfirmed");
  }

  async close(options) {
    if (this.#stage === "uploading") {
      this.#message = label("finishing");
      this.#display();
      return this;
    }
    if (["reading", "checking", "encoding"].includes(this.#stage)) {
      ui.notifications.info(label("cancelled"));
    }
    this.#stage = "closed";
    this.#controller?.abort();
    this.#controller = undefined;
    this.#job = undefined;
    return super.close(options);
  }
}

export function openConversionDialog(context, services) {
  return new ConversionDialog(context, services).render({
    force: true, window: {windowId: context.picker.element.ownerDocument.defaultView.id}
  });
}
