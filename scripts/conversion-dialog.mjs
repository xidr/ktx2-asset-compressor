import {inspectWebP} from "./encoder.mjs";
import {finishInPicker} from "./file-picker.mjs";
import {prepareDestination, supportsUploadFilename} from "./native-upload.mjs";
import {DEFAULT_OPTIONS, readPreferences, savePreferences} from "./preferences.mjs";
import {bindSettingHints} from "./setting-hints.mjs";
import {untilAborted} from "./wait-for-reply.mjs";

const prefix = "ktx2-asset-compressor.dialog.";
const label = key => game.i18n.localize(prefix + key);
const format = (key, data) => game.i18n.format(prefix + key, data);
const UPLOAD_IDLE_MS = 120_000;

// A promise-only picker can retain its callbacks indefinitely. Disconnect the
// observer on dismissal while the writer remains responsible for its own request.
async function observeUpload(create, destination, bytes, observer, signal) {
  try {
    signal.throwIfAborted();
    const reply = create(destination, bytes, (n, total) => observer?.progress(n, total), {
      dispatch: write => observer?.dispatch(write), bodySent: () => observer?.bodySent(), signal
    });
    bytes = undefined;
    return await untilAborted(reply, signal);
  } finally {
    observer = undefined;
  }
}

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
    <div data-setting="preset"><label><span data-label="preset"></span>
      <select name="preset">
        <option value="etc1s" data-label="smaller"></option>
        <option value="uastc" data-label="detail"></option>
      </select>
    </label><span hidden data-label="presetHint"></span><p hidden data-reason aria-live="polite"></p></div>
    <div data-setting="mipmaps"><label><input type="checkbox" name="mipmaps"> <span data-label="mipmaps"></span></label>
      <span hidden data-label="mipmapsHint"></span></div>
    <div data-setting="useField"><label><input type="checkbox" name="useField"> <span data-label="useField"></span></label>
      <span hidden data-label="useFieldHint"></span><p data-reason data-label="noField"></p></div>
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
  #stripPreset;
  #compactAvailable = false;
  #presetReason = "";
  #hints;
  #stage = "idle";
  #message = "";
  #fraction;
  #uploadTimer;
  #canDismissUpload = false;

  constructor(context, {createSibling} = {}) {
    const {picker} = context;
    const destination = prepareDestination(context);
    let uploadWarning;
    if (!supportsUploadFilename(destination.filename)) uploadWarning = "unsupportedFilename";
    else if (!createSibling) uploadWarning = "writerUnavailable";
    const blocked = Boolean(uploadWarning);
    if (!blocked && !createSibling.measured) uploadWarning = "progressUnavailable";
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
    this.#create = blocked ? undefined : createSibling;
    this.addEventListener("render", () => this.#bindOptions());
  }

  #bindOptions() {
    const form = this.element.querySelector("form");
    this.#configureStripOptions(form);
    this.#bindHints(form);
    const {preset, mipmaps, useField, restore} = form.elements;
    const change = changes => {
      if (this.#stage !== "idle" && this.#stage !== "ready") return;
      this.#options = {...this.#options, ...changes};
      savePreferences(changes);
      this.#display();
    };
    preset.addEventListener("change", () => {
      if (preset.disabled) return;
      if (this.#stripPreset) {
        this.#stripPreset = this.#compactAvailable && preset.value === "uastc-zstd" ? "uastc-zstd" : "uastc";
        this.#display();
      } else change({preset: preset.value});
    });
    mipmaps.addEventListener("change", () => change({mipmaps: mipmaps.checked}));
    useField.addEventListener("change", () => {
      if (this.#context.binding) change({useField: useField.checked});
    });
    restore.addEventListener("click", () => {
      if (restore.disabled) return;
      if (this.#stripPreset) this.#stripPreset = "uastc";
      change(DEFAULT_OPTIONS);
    });
    if (this.#stage === "idle" && this.#create) void this.#inspect();
    else this.#display();
  }

  #configureStripOptions(form) {
    if (!this.#stripPreset) return;
    const preset = form.elements.preset;
    preset.querySelector('[value="etc1s"]').disabled = true;
    if (this.#compactAvailable && !preset.querySelector('[value="uastc-zstd"]')) {
      const option = form.ownerDocument.createElement("option");
      option.value = "uastc-zstd";
      option.textContent = label("compact");
      preset.append(option);
    }
    form.querySelector('[data-label="presetHint"]').textContent = label(this.#compactAvailable ? "compactHint" : "rawStripHint");
  }

  #bindHints(form) {
    this.#hints?.destroy();
    this.#hints = bindSettingHints(form);
    this.#hints.update(this.#presetReason);
  }

  // ApplicationV2 can adopt the existing form into another document after render.
  _onDetach(from, to) {
    super._onDetach(from, to);
    this.#bindHints(this.element.querySelector("form"));
  }

  _onAttach(from, to) {
    super._onAttach(from, to);
    this.#bindHints(this.element.querySelector("form"));
  }

  get #effectivePreset() {
    return this.#stripPreset ?? this.#options.preset;
  }

  #display() {
    const form = this.element.querySelector("form");
    const {preset, mipmaps, useField, restore} = form.elements;
    const locked = this.#stage !== "idle" && this.#stage !== "ready";
    if (this.#stage === "size-rejected") {
      const option = form.ownerDocument.createElement("option");
      option.textContent = label("noPresetForSize");
      option.value = "";
      preset.replaceChildren(option);
    } else {
      preset.value = this.#effectivePreset;
    }
    mipmaps.checked = this.#options.mipmaps;
    useField.checked = Boolean(this.#context.binding && this.#options.useField);
    preset.disabled = mipmaps.disabled = restore.disabled = locked;
    useField.disabled = locked || !this.#context.binding;
    this.#hints.update(this.#presetReason);
    form.querySelector('[data-action="convert"]').disabled = this.#stage !== "ready";
    form.querySelector('[role="status"]').textContent = this.#message;
    const progress = form.querySelector("progress");
    progress.hidden = !["reading", "checking", "encoding", "preparingUpload", "uploading", "confirming"].includes(this.#stage);
    progress.setAttribute("aria-label", this.#message);
    if (progress.hidden || this.#fraction === undefined) progress.removeAttribute("value");
    else progress.value = this.#fraction;
  }

  #enter(stage, message = stage) {
    this.#stage = stage;
    this.#message = label(message);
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
      const {path, reason, width, height, singlePassPixelLimit, stripBounds} = job.inspection;
      if (path === "single-pass" || path === "uastc-strips") {
        this.#job = job;
        if (path === "uastc-strips") {
          this.#stripPreset = "uastc";
          this.#compactAvailable = job.inspection.compactAvailable === true;
          this.#configureStripOptions(this.element.querySelector("form"));
          this.#presetReason = label("stripWarning");
        }
        const limit = rendererTextureLimit();
        if (limit !== undefined && (width > limit || height > limit)) {
          this.#message = format("rendererLimitWarning", {width, height, limit});
        } else this.#message = "";
        this.#stage = "ready";
      } else {
        job.close();
        this.#controller = undefined;
        this.#stage = "size-rejected";
        this.#presetReason = reason === "outside-strip-bounds"
          ? format("outsideStripBounds", {width, height, ...stripBounds})
          : format("aboveSinglePassLimit", {width, height, singlePassPixelLimit});
        this.#message = "";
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
    const controller = this.#controller;
    const {signal} = controller;
    let savedPath;
    this.#enter("encoding", this.#stripPreset ? "preparingStrips" : "encoding");
    try {
      const onProgress = (loaded, total) => {
        if (this.#stripPreset && loaded > 0) this.#progress("encoding", loaded, total);
      };
      const onPhase = phase => {
        if (this.#stripPreset && this.#stage === "encoding") this.#enter("encoding", phase);
      };
      let bytes = await this.#job.encode(options, onProgress, onPhase);
      this.#job = undefined;
      signal.throwIfAborted();
      this.#enter("preparingUpload");
      const byteLength = bytes.byteLength;
      const pending = this.#upload(bytes, signal);
      bytes = undefined;
      const reply = await pending;
      if (signal.aborted) return;
      if (reply?.status === "rejected") {
        this.#message = [label("rejected"), reply.reason].filter(Boolean).join(" ");
        return;
      }
      if (reply?.status !== "created" || reply.path !== this.#destination.path) {
        this.#message = format("unconfirmed", {path: this.#destination.path});
        return;
      }
      savedPath = reply.path;
      const size = (byteLength / 1_000_000).toLocaleString(game.i18n.lang, {
        minimumFractionDigits: 2,
        // Keep sub-0.005 MB payloads visible down to a single byte.
        maximumFractionDigits: byteLength < 5_000 ? 6 : 2
      });
      this.#message = format("saved", {path: savedPath, size});
    } catch (error) {
      if (signal.aborted) return;
      this.#message = ["uploading", "confirming"].includes(this.#stage)
        ? [format("unconfirmed", {path: this.#destination.path}), error?.message].filter(Boolean).join(" ")
        : this.#failure(error);
      return;
    } finally {
      clearTimeout(this.#uploadTimer);
      this.#job = undefined;
      this.#controller = undefined;
      if (!signal.aborted) {
        this.#stage = "done";
        controller.abort();
        this.#display();
      }
    }

    // The matching acknowledgement has been displayed. Each picker outcome belongs to this dialog.
    const saved = this.#message;
    const notes = {};
    await finishInPicker(this.#context, savedPath, options.useField, (operation, outcome) => {
      if (this.#stage === "closed") return;
      if (outcome.status === "unavailable") notes[operation] = label(operation + "Unavailable");
      else if (outcome.status === "failed") notes[operation] = format(operation + "Failed", {reason: outcome.reason});
      else return;
      this.#message = [saved, notes.listing, notes.field].filter(Boolean).join(" ");
      this.#display();
    });
  }

  #upload(bytes, signal) {
    let transferred = 0;
    const armTimer = () => {
      clearTimeout(this.#uploadTimer);
      this.#canDismissUpload = false;
      this.#uploadTimer = setTimeout(() => {
        this.#canDismissUpload = true;
        const message = this.#stage === "confirming" ? label("confirmationDelayed")
          : this.#create.measured ? format("uploadStalled", {bytes: transferred}) : label("pickerSilent");
        this.#message = message + " " + label("dismissUpload");
        this.#display();
      }, UPLOAD_IDLE_MS);
    };
    const bodySent = () => {
      if (this.#stage !== "uploading" || signal.aborted) return;
      this.#enter("confirming");
      armTimer();
    };
    const progress = (loaded, total) => {
      if (this.#stage !== "uploading" || signal.aborted || !Number.isSafeInteger(loaded) || loaded < transferred) return;
      const measured = Number.isSafeInteger(total) && total > 0 && loaded <= total;
      if (measured && loaded === total) return bodySent();
      if (loaded > transferred) armTimer();
      else if (this.#canDismissUpload) return;
      transferred = loaded;
      this.#fraction = measured ? loaded / total : undefined;
      this.#message = measured ? format("uploadProgress", {percent: Math.floor(100 * loaded / total)})
        : format("uploadBytes", {bytes: loaded});
      this.#display();
    };
    const uploading = label("uploading");
    const dispatch = write => {
      // The writer can synchronously ask to close. Claim transfer immediately
      // before invoking it, and render only after it has taken the file.
      this.#stage = "uploading";
      this.#message = uploading;
      const reply = write();
      if (this.#uploadTimer === undefined) armTimer();
      this.#display();
      return reply;
    };
    return observeUpload(this.#create, this.#destination, bytes, {progress, bodySent, dispatch}, signal);
  }

  async close(options) {
    if (["uploading", "confirming"].includes(this.#stage) && !this.#canDismissUpload) return this;
    clearTimeout(this.#uploadTimer);
    const cancelled = ["reading", "checking", "encoding", "preparingUpload"].includes(this.#stage);
    this.#stage = "closed";
    this.#controller?.abort();
    this.#controller = undefined;
    this.#job = undefined;
    this.#hints?.destroy();
    if (cancelled) ui.notifications.info(label("cancelled"));
    return super.close(options);
  }
}

export function openConversionDialog(context, services) {
  return new ConversionDialog(context, services).render({
    force: true, window: {windowId: context.picker.element.ownerDocument.defaultView.id}
  });
}
