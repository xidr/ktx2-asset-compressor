import {encodeWebP} from "./encoder.mjs";
import {finishInPicker} from "./file-picker.mjs";
import {DEFAULT_OPTIONS, readPreferences, savePreferences} from "./preferences.mjs";
import {waitForReply} from "./wait-for-reply.mjs";

const prefix = "ktx2-asset-compressor.dialog.";
const label = key => game.i18n.localize(prefix + key);
const format = (key, data) => game.i18n.format(prefix + key, data);
const UPLOAD_IDLE_MS = 120_000;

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

function dialogContent(document, context, sibling, canCreate) {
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
    <p data-label="writerUnavailable"></p>
    <div role="status" aria-live="polite"></div>
    <progress hidden></progress>`;
  for (const element of content.querySelectorAll("[data-label]")) {
    element.textContent = label(element.dataset.label);
  }
  content.querySelector('[data-path="source"]').textContent = context.path;
  content.querySelector('[data-path="sibling"]').textContent = sibling;
  if (context.binding) content.querySelector('[data-label="noField"]').remove();
  if (canCreate) content.querySelector('[data-label="writerUnavailable"]').remove();
  return content;
}

class ConversionDialog extends foundry.applications.api.DialogV2 {
  #context;
  #destination;
  #options = readPreferences();
  #create;
  #controller;
  #stage = "idle";
  #message = "";
  #fraction;

  constructor(context, {createSibling} = {}) {
    const {name, directory, source, picker} = context;
    const filename = name.replace(/\.webp$/i, ".ktx2");
    const folder = directory.replace(/\/$/, "");
    const sibling = [decodeURIComponent(folder), filename].filter(Boolean).join("/");
    // Give encodeURL a path so a colon in the basename cannot be interpreted as a URI scheme.
    const path = [folder, foundry.utils.encodeURL("/" + filename).slice(1)].filter(Boolean).join("/");
    super({
      window: {title: "ktx2-asset-compressor.picker.convert"},
      content: dialogContent(picker.element.ownerDocument, context, sibling, Boolean(createSibling)),
      buttons: [
        {action: "convert", label: prefix + "convert", disabled: !createSibling},
        {action: "dismiss", label: "APPLICATION.ACTIONS.Close", type: "button"}
      ]
    });
    this.#context = context;
    this.#destination = Object.freeze({directory, source, filename, path});
    this.#create = createSibling;
    this.addEventListener("render", () => this.#bindOptions());
  }

  #bindOptions() {
    const {preset, mipmaps, useField, restore} = this.element.querySelector("form").elements;
    const change = changes => {
      if (this.#stage !== "idle") return;
      this.#options = {...this.#options, ...changes};
      savePreferences(changes);
      this.#display();
    };
    preset.addEventListener("change", () => change({preset: preset.value}));
    mipmaps.addEventListener("change", () => change({mipmaps: mipmaps.checked}));
    useField.addEventListener("change", () => {
      if (this.#context.binding) change({useField: useField.checked});
    });
    restore.addEventListener("click", () => change(DEFAULT_OPTIONS));
    this.#display();
  }

  #display() {
    const form = this.element.querySelector("form");
    const {preset, mipmaps, useField, restore} = form.elements;
    const locked = this.#stage !== "idle";
    preset.value = this.#options.preset;
    mipmaps.checked = this.#options.mipmaps;
    useField.checked = Boolean(this.#context.binding && this.#options.useField);
    preset.disabled = mipmaps.disabled = restore.disabled = locked;
    useField.disabled = locked || !this.#context.binding;
    form.querySelector('[data-action="convert"]').disabled = locked || !this.#create;
    form.querySelector('[role="status"]').textContent = this.#message;
    const progress = form.querySelector("progress");
    progress.hidden = !this.#controller;
    progress.setAttribute("aria-label", this.#message);
    if (this.#fraction === undefined) progress.removeAttribute("value");
    else progress.value = this.#fraction;
  }

  #enter(stage) {
    this.#stage = stage;
    this.#message = label(stage);
    this.#fraction = undefined;
    this.#display();
  }

  #progress(stage, loaded, total) {
    if (this.#stage !== stage || !(total > 0)) return;
    this.#fraction = Math.min(1, Math.max(0, loaded / total));
    this.#display();
  }

  // DialogV2 routes both footer clicks and keyboard submissions through this method.
  _onSubmit(target, event) {
    event.preventDefault();
    if (target?.dataset.action === "dismiss") return this.close();
    if (this.#stage === "idle" && this.#create) return this.#run();
  }

  async #run() {
    const options = {...this.#options, useField: Boolean(this.#context.binding && this.#options.useField)};
    const {signal} = this.#controller = new AbortController();
    this.#enter("reading");
    try {
      const source = await readWebP(this.#context.path, signal, (n, total) => this.#progress("reading", n, total));
      signal.throwIfAborted();
      this.#enter("encoding");
      const bytes = await encodeWebP(source, options, signal);
      signal.throwIfAborted();
      // This synchronous transition and the call that follows are the upload dispatch boundary.
      this.#enter("uploading");
      this.#message = await this.#upload(bytes, options.useField);
    } catch (error) {
      if (signal.aborted) return;
      const stage = ["validate", "decode"].includes(error?.stage) ? error.stage : this.#stage;
      this.#message = format("failed", {stage: label(stage), reason: error?.message || String(error)});
    } finally {
      this.#controller = undefined;
      if (!signal.aborted) {
        this.#stage = "done";
        this.#display();
      }
    }
  }

  async #upload(bytes, useField) {
    const size = bytes.byteLength;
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

    const saved = format("saved", {path: reply.path, size});
    const {listing, field} = await finishInPicker(this.#context, reply.path, useField);
    const messages = [saved];
    if (listing.status === "unavailable") messages.push(label("listingUnavailable"));
    if (listing.status === "failed") messages.push(format("listingFailed", {reason: listing.reason}));
    if (field.status === "unavailable") messages.push(label("fieldUnavailable"));
    if (field.status === "failed") messages.push(format("fieldFailed", {reason: field.reason}));
    return messages.join(" ");
  }

  async close(options) {
    if (this.#stage === "uploading") {
      this.#message = label("finishing");
      this.#display();
      return this;
    }
    if (this.#stage === "reading" || this.#stage === "encoding") {
      this.#stage = "closed";
      this.#controller.abort();
      ui.notifications.info(label("cancelled"));
    }
    this.#stage = "closed";
    return super.close(options);
  }
}

export function openConversionDialog(context, services) {
  return new ConversionDialog(context, services).render({
    force: true, window: {windowId: context.picker.element.ownerDocument.defaultView.id}
  });
}
