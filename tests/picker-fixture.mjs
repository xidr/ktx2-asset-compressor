import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {after, before} from "node:test";
import {chromium} from "playwright";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("module.json", root)));
export const readPath = "maps/An%20Inn.WeBp";
export const action = 'button.ktx2-picker-action';
let browser;

before(async () => { browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH}); });
after(async () => { await browser?.close(); });

// Use the installed caller and its handlers with a fixture ApplicationV2 shell.
export async function loadInstalledFilePicker(page, installRoot) {
  const path = "/client/applications/apps/file-picker.mjs";
  await page.route("**" + path, route => route.fulfill({
    contentType: "text/javascript", path: join(installRoot, path)
  }));
  await page.evaluate(async path => {
    const imports = {
      "/client/applications/api/application.mjs": "data:text/javascript,export default class { constructor(options) { this.options = Object.freeze({...options}) } }",
      "/client/applications/api/handlebars-application.mjs": "data:text/javascript,export default base=>base",
      "/client/applications/ux/search-filter.mjs": "data:text/javascript,export default class {}",
      "@common/constants.mjs": "data:text/javascript,export const FILE_PICKER_PUBLIC_DIRS=[]"
    };
    const map = document.createElement("script");
    map.type = "importmap";
    map.textContent = JSON.stringify({imports});
    document.head.append(map);
    const {default: FilePicker} = await import(path);
    window.CONFIG = {ux: {FilePicker}};
    foundry.applications.apps = {FilePicker};
    game.release = {generation: 14, build: 371};
  }, path);
}

export async function fixture(t, {mode = "details", locale = "en", isGM = true, origin = "http://fixture.test", beforeClose} = {}) {
  const page = await browser.newPage();
  t.after(async () => {
    try { await beforeClose?.(page); } finally { await page.close(); }
  });
  // Intercept the fixture origin. Every runtime module and locale comes from this checkout.
  await page.context().route(`${origin}/**`, async route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path) return route.fulfill({contentType: "text/html", body: "<!doctype html><title>Picker fixture</title>"});
    const body = await readFile(new URL(path, root));
    return route.fulfill({contentType: path.endsWith(".css") ? "text/css" : path.endsWith(".wasm") ? "application/wasm" : "text/javascript", body});
  });
  await page.goto(`${origin}/`);
  const catalog = manifest.languages.find(entry => entry.lang === locale);
  const strings = JSON.parse(await readFile(new URL(catalog.path, root)));
  await page.evaluate(async ({manifest, mode, strings, locale, isGM, readPath}) => {
    const hooks = new Map();
    window.Hooks = {
      once: (name, handler) => hooks.set(name, handler),
      on: (name, handler) => hooks.set(name, handler)
    };
    window.game = {ready: true, user: {isGM, id: "gmA", can: permission => isGM && permission === "FILES_UPLOAD"}, world: {id: "world1"}, i18n: {
      lang: locale,
      localize(key) { return key.split(".").reduce((o, k) => o[k], strings); },
      format(key, data) {
        const value = key.split(".").reduce((o, k) => o[k], strings);
        return value.replace(/\{(\w+)\}/g, (_, k) => data[k]);
      }
    }};
    window.previews = [];
    const records = new Map();
    window.writes = [];
    game.settings = {
      register(namespace, key, config) { this.setting = {namespace, key, ...config}; },
      recordId(namespace, key) {
        const {setting} = this;
        if (namespace !== setting.namespace || key !== setting.key) throw Error("Unregistered setting");
        return JSON.stringify([game.world.id, setting.scope === "user" ? game.user.id : null, namespace, key]);
      },
      get(namespace, key) { return records.get(this.recordId(namespace, key)) ?? this.setting.default; },
      async set(namespace, key, value) {
        const id = this.recordId(namespace, key);
        writes.push(value);
        await window.beforeWrite?.();
        records.set(id, value);
      }
    };
    function notify(message) {
      const alert = document.createElement("p");
      alert.setAttribute("role", "alert");
      alert.textContent = message;
      document.body.append(alert);
    }
    window.ui = {notifications: {info: notify, error: notify}};
    // Mirror DialogV2's fresh form/buttons on render and its Escape, footer and frame close routes.
    class DialogV2 extends EventTarget {
      constructor(config) {
        super();
        this.config = config;
        previews.push(config);
        window.dialog = this;
      }
      render() {
        const document = this.config.content.ownerDocument;
        if (!this.element) {
          this.element = document.createElement("dialog");
          document.body.append(this.element);
          this.element.show();
          this.element.addEventListener("keydown", event => {
            if (event.key === "Escape") { event.preventDefault(); this.close(); }
          });
        }
        const frameClose = document.createElement("button");
        frameClose.type = "button";
        frameClose.setAttribute("aria-label", "Close window");
        frameClose.onclick = () => this.close();
        const form = document.createElement("form");
        form.innerHTML = this.config.content.innerHTML;
        form.onsubmit = event => this._onSubmit(event.submitter, event);
        for (const spec of this.config.buttons) {
          const button = document.createElement("button");
          button.type = spec.type || "submit";
          button.dataset.action = spec.action;
          button.disabled = Boolean(spec.disabled);
          button.textContent = spec.label === "APPLICATION.ACTIONS.Close" ? "Close" : game.i18n.localize(spec.label);
          button.onclick = event => (this.submission = this._onSubmit(button, event));
          form.append(button);
        }
        this.element.replaceChildren(frameClose, form);
        this.dispatchEvent(new Event("render"));
        return this;
      }
      _onDetach() {}
      _onAttach() {}
      async close() { this.element.remove(); return this; }
    }
    window.foundry = {utils: {encodeURL(path) {
      const url = URL.parse(path);
      if (url) path = path.slice(url.protocol.length);
      return (url?.protocol ?? "") + path.split("/").map(s => encodeURIComponent(s).replace(/'/g, "%27")).join("/");
    }},
      applications: {api: {DialogV2}}};
    for (const path of manifest.esmodules) await import("/" + path);
    hooks.get("init")();
    // Mirror Foundry 14.371's file row attributes and selection/drag listeners.
    document.body.innerHTML = `
      <form id="tileA"><file-picker name="texture.src"></file-picker></form>
      <form id="tileB"><file-picker name="texture.src"></file-picker></form>
      <form id="picker"><section data-files>
        <ul class="directory folders"><li data-directory data-action="pickDirectory" data-path="maps/folder.webp" data-name="folder.webp">folder.webp</li></ul>
        <ul class="directory files-list ${mode}">
          <li data-file data-action="pickFile" data-path="maps/other.webp" data-name="other.webp" draggable="true">other.webp</li>
          <li data-file data-action="pickFile" data-path="${readPath}" data-name="An Inn.WeBp" draggable="true">An Inn.WeBp</li>
          <li data-file data-action="pickFile" data-path="maps/map.jpg" data-name="map.jpg">map.jpg</li>
        </ul>
      </section></form>`;
    const element = document.querySelector("#picker");
    window.picker = {
      element, activeSource: "data", target: "maps", type: "image", allowUpload: true,
      get canUpload() { return this.allowUpload && this.type !== "folder" && this.target !== ""; }
    };
    window.fieldA = document.querySelector("#tileA file-picker");
    window.fieldB = document.querySelector("#tileB file-picker");
    for (const field of [fieldA, fieldB]) field.form = field.closest("form");
    fieldA.picker = picker;
    fieldB.picker = {element: document.createElement("form")};
    window.selected = "maps/other.webp";
    window.drags = 0;
    element.addEventListener("click", event => {
      const row = event.target.closest("[data-file]");
      if (row) window.selected = row.dataset.path;
    });
    element.querySelectorAll("[data-file]").forEach(row => row.addEventListener("dragstart", () => window.drags++));
    window.renderTile = sheet => hooks.get("renderTileConfig")(sheet, sheet.form);
    window.closeTile = sheet => hooks.get("closeTileConfig")(sheet);
    window.render = (app = picker) => hooks.get("renderFilePicker")(app, app.element);
    render();
  }, {manifest, mode, strings, locale, isGM, readPath});
  for (const path of manifest.styles) await page.addStyleTag({url: "/" + path});
  return page;
}
