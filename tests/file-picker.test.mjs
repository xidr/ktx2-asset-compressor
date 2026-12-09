import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {after, before, test} from "node:test";
import {chromium} from "playwright";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("module.json", root)));
const readPath = "maps/An%20Inn.WeBp";
const action = 'button.ktx2-picker-action';
let browser;

before(async () => { browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH}); });
after(async () => { await browser?.close(); });

async function fixture(t, {mode = "details", locale = "en", isGM = true} = {}) {
  const page = await browser.newPage();
  t.after(() => page.close());
  // Intercept the fixture origin. Every runtime module and locale comes from this checkout.
  await page.route("http://fixture.test/**", async route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path) return route.fulfill({contentType: "text/html", body: "<!doctype html><title>Picker fixture</title>"});
    const body = await readFile(new URL(path, root));
    return route.fulfill({contentType: path.endsWith(".css") ? "text/css" : "text/javascript", body});
  });
  await page.goto("http://fixture.test/");
  const catalog = manifest.languages.find(entry => entry.lang === locale);
  const strings = JSON.parse(await readFile(new URL(catalog.path, root)));
  await page.evaluate(async ({manifest, mode, strings, isGM, readPath}) => {
    const hooks = new Map();
    window.Hooks = {
      once: (name, handler) => hooks.set(name, handler),
      on: (name, handler) => hooks.set(name, handler)
    };
    window.game = {ready: true, user: {isGM, id: "gmA"}, world: {id: "world1"}, i18n: {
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
    window.ui = {notifications: {error(message) {
      const alert = document.createElement("p");
      alert.setAttribute("role", "alert");
      alert.textContent = message;
      document.body.append(alert);
    }}};
    window.foundry = {applications: {api: {DialogV2: {prompt(config) {
      previews.push(config);
      const element = document.createElement("dialog");
      const form = document.createElement("form");
      form.innerHTML = config.content.innerHTML;
      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "Close";
      close.onclick = () => element.remove();
      form.append(close);
      element.append(form);
      document.body.append(element);
      element.show();
      config.render(new Event("render"), {element});
    }}}}};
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
    window.render = () => hooks.get("renderFilePicker")(picker, element);
    render();
  }, {manifest, mode, strings, isGM, readPath});
  for (const path of manifest.styles) await page.addStyleTag({url: "/" + path});
  return page;
}

for (const mode of ["details", "thumbs", "tiles", "images"]) {
  test(`${mode} binds the clicked row once and preserves native interactions`, async t => {
    const page = await fixture(t, {mode});
    await page.evaluate(() => render());
    assert.equal(await page.locator(action).count(), 2);
    const row = page.locator('[data-name="An Inn.WeBp"]');
    const button = row.getByRole("button", {name: "Convert An Inn.WeBp to KTX2", exact: true});
    await button.focus();
    await page.keyboard.press("Enter");
    await button.click();
    assert.deepEqual(await page.evaluate(() => previews.map(p => p.content.querySelector('[data-path="source"]').textContent)), Array(2).fill(readPath));
    assert.equal(await page.evaluate(() => selected), "maps/other.webp");
    assert.equal(await button.evaluate(el => el.dispatchEvent(new DragEvent("dragstart", {bubbles: true, cancelable: true}))), false);
    assert.equal(await page.evaluate(() => drags), 0);
    await row.dispatchEvent("dragstart");
    await row.evaluate(el => el.click());
    assert.deepEqual(await page.evaluate(() => [selected, drags]), [readPath, 1]);
    // A replacement body must receive fresh listeners, while the stale control is inert.
    await page.evaluate(() => {
      const section = picker.element.querySelector("section");
      const old = section.querySelector(".ktx2-picker-action");
      section.replaceWith(section.cloneNode(true));
      render();
      old.click();
    });
    assert.equal(await page.locator(action).count(), 2);
    await button.press("Space");
    assert.equal(await page.evaluate(() => previews.length), 3);
  });
}

test("capture the original picker and binding, handle two tile sheets and a standalone picker", async t => {
  const page = await fixture(t);
  const contexts = await page.evaluate(async () => {
    const {renderPicker} = await import("/scripts/file-picker.mjs");
    const result = [];
    renderPicker(picker, picker.element, context => {
      const {path, name, directory, source, binding} = context;
      result.push({path, name, directory, source, samePicker: context.picker === picker,
        field: binding?.field === fieldA, form: binding?.form === fieldA.form, unbound: binding === null});
    });
    const button = picker.element.querySelector('[data-name="An Inn.WeBp"] button');
    button.click();
    document.querySelector("#tileA").remove();
    button.click();
    return result;
  });
  const expected = {path: readPath, name: "An Inn.WeBp", directory: "maps", source: "data", samePicker: true};
  assert.deepEqual(contexts, [
    {...expected, field: true, form: true, unbound: false},
    {...expected, field: false, form: false, unbound: true}
  ]);
});

test("detaching tile A keeps its picker bound to A while tile B stays open", async t => {
  const page = await fixture(t);
  const observed = await page.evaluate(async () => {
    const {renderPicker} = await import("/scripts/file-picker.mjs");
    const originalForm = fieldA.form;
    const detached = window.open("about:blank");
    try {
      detached.document.body.append(originalForm);
      const handoffs = [];
      renderPicker(picker, picker.element, ({binding}) => {
        handoffs.push(binding ? [binding.field === fieldA, binding.form === originalForm] : null);
      });
      const action = picker.element.querySelector(".ktx2-picker-action");
      action.click();
      // The still-open tile can start another picker before this picker is used again.
      fieldA.picker = {};
      action.click();
      return {handoffs, tileAInPopup: fieldA.ownerDocument === detached.document,
        tileBStillOpen: document.querySelector("#tileB file-picker") === fieldB};
    } finally {
      detached.close();
    }
  });
  assert.deepEqual(observed, {handoffs: [[true, true], null], tileAInPopup: true, tileBStillOpen: true});
});

test("a picker cannot acquire a replacement field or form after its first render", async t => {
  const page = await fixture(t);
  const results = await page.evaluate(async () => {
    const {renderPicker} = await import("/scripts/file-picker.mjs");
    const input = document.createElement("input");
    fieldA.form.append(input);
    const direct = {...picker, field: input};
    const standalone = {...picker};
    const handoffs = [];
    const render = app => renderPicker(app, app.element, ({binding}) => {
      handoffs.push(binding ? [binding.field === input, binding.form === fieldA.form] : null);
    });
    const activate = () => picker.element.querySelector(".ktx2-picker-action").click();
    render(direct);
    activate();
    fieldB.form.append(input);
    activate();
    direct.field = fieldB;
    render(direct);
    activate();
    render(standalone);
    fieldB.picker = standalone;
    render(standalone);
    activate();
    return handoffs;
  });
  assert.deepEqual(results, [[true, true], null, null, null]);
});

test("ineligible views remove controls and stale activation rechecks the current view", async t => {
  const page = await fixture(t);
  await page.evaluate(() => {
    const button = picker.element.querySelector(".ktx2-picker-action");
    picker.target = "elsewhere";
    button.click();
    picker.target = "maps";
  });
  for (const [key, val] of [["activeSource", "s3"], ["activeSource", "public"], ["allowUpload", false], ["type", "folder"], ["target", ""]]) {
    const count = await page.evaluate(([key, val]) => {
      const original = picker[key];
      picker[key] = val;
      picker.element.querySelector(".ktx2-picker-action").click();
      render();
      const count = picker.element.querySelectorAll(".ktx2-picker-action").length;
      picker[key] = original;
      render();
      return count;
    }, [key, val]);
    assert.equal(count, 0);
  }
  await page.evaluate(() => {
    game.user.isGM = false;
    picker.element.querySelector(".ktx2-picker-action").click();
    render();
  });
  assert.equal(await page.locator(action).count(), 0);
  assert.equal(await page.evaluate(() => previews.length), 0);
});

test("player entry point has no row action", async t => {
  const page = await fixture(t, {isGM: false});
  assert.equal(await page.locator(action).count(), 0);
});

test("Russian row label and preview resolve through the manifest catalog", async t => {
  const page = await fixture(t, {locale: "ru"});
  await page.getByRole("button", {name: "Преобразовать An Inn.WeBp в KTX2"}).click();
  const dialog = page.getByRole("dialog");
  assert.deepEqual(await dialog.locator("dl > *").allTextContents(), ["Исходный WebP", readPath, "Выходной KTX2", "maps/An Inn.ktx2"]);
  assert.equal(await dialog.getByLabel("Предустановка").inputValue(), "etc1s");
  assert.equal(await dialog.getByLabel("Мип-карты").isChecked(), true);
});

for (const mode of ["tiles", "images"]) {
  test(`${mode} leaves a separate hit target for the Dynamic Token Mask action`, async t => {
    const page = await fixture(t, {mode});
    await page.addStyleTag({content: `
      .files-list > li { height: 100px; width: 100px; }
      .mask-picker-control { position: absolute; inset-inline-end: 0.35rem; inset-block-end: 0.35rem; }
    `});
    const result = await page.locator('[data-name="An Inn.WeBp"]').evaluate(row => {
      const mask = document.createElement("button");
      mask.type = "button";
      mask.className = "mask-picker-control";
      mask.textContent = "Mask";
      row.prepend(mask);
      return [mask, row.querySelector(".ktx2-picker-action")].map(button => {
        const {left, top, width, height} = button.getBoundingClientRect();
        return document.elementFromPoint(left + width / 2, top + height / 2) === button;
      });
    });
    assert.deepEqual(result, [true, true]);
  });
}

const defaults = {preset: "etc1s", mipmaps: true, useField: true};
const openOptions = page => page.locator('[data-name="An Inn.WeBp"] button').click();
const closeOptions = page => page.getByRole("button", {name: "Close", exact: true}).click();
async function choices(page) {
  return page.getByRole("dialog").locator("form").evaluate(form => ({
    preset: form.elements.preset.value, mipmaps: form.elements.mipmaps.checked, useField: form.elements.useField.checked
  }));
}

test("edit both presets, close during a pending save, reopen and restore defaults", async t => {
  const page = await fixture(t);
  await openOptions(page);
  assert.deepEqual(await choices(page), defaults);
  assert.deepEqual(await page.locator("dialog dl > *").allTextContents(), ["Source WebP", readPath, "Output KTX2", "maps/An Inn.ktx2"]);
  assert.deepEqual(await page.locator("dialog option").allTextContents(), ["Smaller file (ETC1S)", "Higher detail (UASTC)"]);
  await page.evaluate(() => {
    const gate = new Promise(resolve => { window.release = resolve; });
    window.beforeWrite = () => gate;
  });
  await page.getByLabel("Mipmaps").uncheck();
  await page.getByLabel("Preset").selectOption("uastc");
  await page.getByLabel("Use it in the current field").uncheck();
  await closeOptions(page);
  await openOptions(page);
  const edits = [
    {...defaults, mipmaps: false},
    {...defaults, mipmaps: false, preset: "uastc"},
    {preset: "uastc", mipmaps: false, useField: false}
  ];
  assert.deepEqual(await choices(page), edits[2]);
  assert.deepEqual(await page.evaluate(() => writes), edits.slice(0, 1));
  await page.evaluate(() => release());
  assert.deepEqual(await page.evaluate(() => writes), edits);
  await page.getByRole("button", {name: "Restore defaults"}).click();
  assert.deepEqual(await choices(page), defaults);
  await closeOptions(page);
  await openOptions(page);
  assert.deepEqual(await choices(page), defaults);
  assert.deepEqual(await page.evaluate(() => writes), [...edits, defaults]);
});

test("preferences follow the GM and world and survive a standalone picker", async t => {
  const page = await fixture(t);
  await openOptions(page);
  assert.equal(await page.evaluate(() => game.settings.setting.scope), "user");
  await page.getByLabel("Preset").selectOption("uastc");
  await closeOptions(page);
  for (const [world, gm, preset] of [["world1", "gmB", "etc1s"], ["world2", "gmA", "etc1s"], ["world1", "gmA", "uastc"]]) {
    await page.evaluate(([world, gm]) => { game.world.id = world; game.user.id = gm; }, [world, gm]);
    await openOptions(page);
    assert.deepEqual(await choices(page), {...defaults, preset});
    await closeOptions(page);
  }
  await page.evaluate(() => { fieldA.picker = undefined; });
  await openOptions(page);
  assert.equal(await page.getByLabel("Use it in the current field").isDisabled(), true);
  assert.equal(await page.getByText("This picker has no associated field.").isVisible(), true);
  await page.getByLabel("Mipmaps").uncheck();
  await closeOptions(page);
  await page.evaluate(() => { fieldA.picker = picker; });
  await openOptions(page);
  assert.deepEqual(await choices(page), {...defaults, mipmaps: false, preset: "uastc"});
  assert.equal(await page.evaluate(() => writes.length), 2);
});

test("a failed preference save reports the failure and later edits still persist", async t => {
  const page = await fixture(t);
  await openOptions(page);
  await page.evaluate(() => {
    window.beforeWrite = () => { delete window.beforeWrite; throw Error("Save rejected"); };
  });
  await page.getByLabel("Mipmaps").uncheck();
  assert.equal(await page.getByRole("alert").textContent(), "Could not save your conversion preferences.");
  await closeOptions(page);
  await openOptions(page);
  assert.deepEqual(await choices(page), defaults);
  await page.getByLabel("Use it in the current field").uncheck();
  await closeOptions(page);
  await openOptions(page);
  assert.deepEqual(await choices(page), {...defaults, useField: false});
});

test("the output preview decodes the storage directory once and preserves the basename and source URL", async t => {
  const page = await fixture(t);
  const directory = "maps/GM%20Assets/%2520";
  const source = `/foundry/${directory}/50%25%20Keep.webp.WeBp`;
  await page.evaluate(({source, directory}) => {
    picker.target = directory;
    const row = picker.element.querySelector('[data-name="An Inn.WeBp"]');
    row.dataset.name = "50% Keep.webp.WeBp";
    row.dataset.path = source;
    render();
  }, {source, directory});
  await page.getByRole("button", {name: "Convert 50% Keep.webp.WeBp to KTX2"}).click();
  assert.deepEqual(await page.locator("dialog dd").allTextContents(), [source, "maps/GM Assets/%20/50% Keep.webp.ktx2"]);
  assert.equal(await page.evaluate(() => picker.target), directory);
});
