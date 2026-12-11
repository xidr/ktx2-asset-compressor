import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {action, fixture, readPath} from "./picker-fixture.mjs";

const open = page => page.locator('[data-name="An Inn.WeBp"] ' + action).click();
const settingNames = ["preset", "mipmaps", "useField"];
const selector = name => `dialog [name="${name}"]`;
const popup = page => page.getByRole("tooltip");
const noHint = async page => assert.equal(await popup(page).count(), 0);

async function clock(page) {
  await page.clock.install({time: new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
}

// Read the computed name and description exposed by Chromium to assistive technology.
async function accessible(session, selector, name, description) {
  const {root} = await session.send("DOM.getDocument");
  const {nodeId} = await session.send("DOM.querySelector", {nodeId: root.nodeId, selector});
  const {nodes: [node]} = await session.send("Accessibility.getPartialAXTree", {nodeId, fetchRelatives: false});
  assert.equal(node.name?.value, name, selector);
  assert.equal(node.description?.value, description, selector);
}

async function delayedHint(page, expected) {
  await page.clock.runFor(999);
  await noHint(page);
  await page.clock.runFor(1);
  assert.deepEqual(await popup(page).allTextContents(), [expected]);
}

async function focused(page, selector) {
  assert.ok(await page.locator(selector).evaluate(el => el === el.ownerDocument.activeElement), selector);
}

async function clickHintAndEscape(page, field) {
  const events = await page.locator(field).evaluateHandle(el => {
    const events = [];
    for (const type of ["blur", "focus"]) el.addEventListener(type, () => events.push(type), {once: true});
    return events;
  });
  try {
    await popup(page).click();
    await focused(page, field);
    await page.keyboard.press("Escape");
    await noHint(page);
    await focused(page, field);
    assert.deepEqual(await events.jsonValue(), [], "Click and Escape preserve uninterrupted focus");
  } finally { await events.dispose(); }
}

function dialogGeometry(page) {
  return page.locator("dialog, dialog form, dialog [data-setting], dialog :is(button, select, input)")
    .evaluateAll(elements => elements.map(el => el.getBoundingClientRect().toJSON()));
}

async function hoverHint(page) {
  const hint = popup(page);
  const {x, y, width, height} = await hint.boundingBox();
  const center = {x: x + width / 2, y: y + height / 2};
  const delivery = await hint.evaluateHandle(el => {
    const result = {trusted: false};
    el.addEventListener("pointermove", event => { result.trusted = event.isTrusted; }, {once: true});
    return result;
  });
  try {
    await page.mouse.move(center.x, center.y, {steps: 20});
    assert.ok((await delivery.jsonValue()).trusted, "Tooltip received the pointer move");
    assert.ok(await hint.evaluate((el, point) =>
      el.ownerDocument.elementFromPoint(point.x, point.y) === el, center), "Pointer ended on the tooltip");
  } finally { await delivery.dispose(); }
}

async function clickMipmapsFromPreset(page, hint) {
  const mipmaps = page.locator(selector("mipmaps"));
  const before = await mipmaps.isChecked();
  await page.addStyleTag({content: ":root { --font-body: monospace; --font-size-14: 18px; --font-size-16: 22px; }"});
  const preset = page.locator(selector("preset"));
  await preset.hover();
  const geometry = await dialogGeometry(page);
  const {x, y, width, height} = await mipmaps.boundingBox();
  await delayedHint(page, hint);
  assert.deepEqual(await dialogGeometry(page), geometry);
  const typography = await popup(page).evaluate(el => {
    const style = el.ownerDocument.defaultView.getComputedStyle(el);
    return [style.fontFamily, style.fontSize, style.lineHeight];
  });
  assert.deepEqual(typography, ["monospace", "18px", "22px"]);
  assert.ok(await mipmaps.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return el.ownerDocument.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el;
  }), "Mipmaps remains directly clickable with the preset hint open");
  await hoverHint(page);
  await page.clock.runFor(1000);
  assert.equal(await popup(page).textContent(), hint);
  // A locator click can retry after interception. Exercise the user's first physical click.
  await page.mouse.click(x + width / 2, y + height / 2);
  assert.equal(await mipmaps.isChecked(), !before);
  await focused(page, selector("mipmaps"));
}

for (const locale of ["en", "ru"]) {
  const catalog = JSON.parse(await readFile(new URL(`../lang/${locale}.json`, import.meta.url)));
  const strings = catalog["ktx2-asset-compressor"].dialog;

  test(`${locale} pointer passes, keyboard traversal and Escape preserve setting descriptions and preferences`, async t => {
    const page = await fixture(t, {locale});
    const ax = await page.context().newCDPSession(page);
    await open(page);
    await clock(page);
    const frameClose = page.getByRole("button", {name: "Close window"});
    await frameClose.focus();
    for (const name of settingNames) {
      const field = selector(name);
      const hint = strings[name + "Hint"];
      await accessible(ax, field, strings[name], hint);
      await page.locator(field).hover();
      await page.clock.runFor(500);
      await noHint(page);
      await frameClose.hover();
      await page.clock.runFor(600);
      await noHint(page);
      await page.locator(field).hover();
      const geometry = await dialogGeometry(page);
      await delayedHint(page, hint);
      assert.deepEqual(await dialogGeometry(page), geometry);
      await popup(page).hover();
      await page.clock.runFor(1000);
      assert.equal(await popup(page).textContent(), hint);
      await page.keyboard.press("Escape");
      assert.deepEqual(await dialogGeometry(page), geometry);
      await focused(page, '[aria-label="Close window"]');
      await accessible(ax, field, strings[name], hint);
      await frameClose.hover();
      await noHint(page);
    }

    for (const [key, names] of [["Tab", settingNames], ["Shift+Tab", [...settingNames].reverse()]]) {
      if (key === "Shift+Tab") await page.locator(selector("restore")).focus();
      for (const name of names) {
        const field = selector(name);
        await page.keyboard.press(key);
        await focused(page, field);
        await page.clock.runFor(500);
        await page.locator(field).hover(); // Combining focus and hover shares the original deadline.
        await page.clock.runFor(499);
        await noHint(page);
        await page.clock.runFor(1);
        assert.deepEqual(await popup(page).allTextContents(), [strings[name + "Hint"]]);
        await frameClose.hover();
        assert.equal(await popup(page).count(), 1);
        await page.keyboard.press("Escape");
        await page.clock.runFor(1100);
        await noHint(page);
        await focused(page, field);
        await accessible(ax, field, strings[name], strings[name + "Hint"]);
      }
    }
    assert.deepEqual(await page.evaluate(() => writes), []);
    const mipmaps = page.locator(selector("mipmaps"));
    await mipmaps.hover();
    await delayedHint(page, strings.mipmapsHint);
    await mipmaps.click();
    assert.equal(await mipmaps.isChecked(), false);
    assert.deepEqual(await page.evaluate(() => writes), [{preset: "uastc-zstd", mipmaps: false, useField: true}]);
    await clickMipmapsFromPreset(page, strings.presetHint);
    assert.deepEqual(await page.evaluate(() => writes.map(value => value.mipmaps)), [false, true]);
  });

  test(`${locale} cramped preset hint stays hoverable and leaves the first Mipmaps click in place`, async t => {
    const page = await fixture(t, {locale});
    await page.setViewportSize({width: 360, height: 480});
    await open(page);
    await clock(page);
    await page.locator('[data-setting="preset"]').evaluate(row => {
      row.ownerDocument.body.style.minHeight = "200vh";
      row.scrollIntoView({block: "start"});
    });
    await clickMipmapsFromPreset(page, strings.presetHint);
    for (const name of ["mipmaps", "useField"]) {
      await page.locator(selector(name)).focus();
      const geometry = await dialogGeometry(page);
      await delayedHint(page, strings[name + "Hint"]);
      assert.deepEqual(await dialogGeometry(page), geometry);
      await page.keyboard.press("Escape");
      await noHint(page);
      await focused(page, selector(name));
      assert.deepEqual(await dialogGeometry(page), geometry);
    }
    assert.deepEqual(await page.evaluate(() => writes.map(value => value.mipmaps)), [false]);
  });

  for (const unavailable of ["etc1s", "all"]) {
    test(`${locale} exposes ${unavailable} unavailable and the standalone field reason by pointer and keyboard`, async t => {
      const page = await fixture(t, {locale});
      const ax = await page.context().newCDPSession(page);
      const bounds = {maxWidth: 7000, maxHeight: 6800, maxPixels: 15000000};
      const inspection = unavailable === "etc1s"
        ? {path: "uastc-strips", reason: "within-strip-bounds", width: 6000, height: 2200, allowedPresets: ["uastc-zstd"]}
        : {path: "unsupported", reason: "outside-strip-bounds", width: 7020, height: 3000};
      Object.assign(inspection, {stripBounds: bounds, singlePassPixelLimit: 12582912});
      await page.route("**/" + readPath, route => route.fulfill({body: Buffer.from([1])}));
      await page.evaluate(inspection => {
        fieldA.picker = undefined;
        picker.constructor = {upload() { throw Error("Unexpected upload"); }};
        window.Worker = class {
          postMessage({type, jobId}) {
            if (type !== "inspect") throw Error("Unexpected encoding");
            this.onmessage({data: {type, jobId, inspection}});
          }
          terminate() {}
        };
      }, inspection);
      await open(page);
      const preset = selector("preset");
      const presetRow = '[data-setting="preset"]';
      const reason = unavailable === "etc1s" ? strings.stripWarning
        : strings.outsideStripBounds.replace(/\{(\w+)\}/g, (_, key) => ({...inspection, ...bounds})[key]);
      await page.locator(presetRow + " [data-reason]").waitFor();
      assert.equal(await page.locator(presetRow + " [data-reason]").textContent(), reason);
      const rejected = unavailable === "all";
      const presetHint = rejected ? reason : strings.presetHint + " " + reason;
      await accessible(ax, preset, strings.preset, presetHint);
      assert.equal(await page.locator(preset).isDisabled(), rejected);
      if (rejected) await accessible(ax, presetRow, strings.preset, reason);
      else {
        const option = page.locator(preset + ' option[value="etc1s"]');
        assert.ok(await option.isDisabled());
        assert.equal(await option.textContent(), strings.smaller);
        assert.equal(await option.evaluate(el => el.ownerDocument
          .getElementById(el.getAttribute("aria-describedby")).textContent), reason);
      }
      const standalone = '[data-setting="useField"]';
      assert.ok(await page.locator(selector("useField")).isDisabled());
      await accessible(ax, selector("useField"), strings.useField, strings.noField);
      await accessible(ax, standalone, strings.useField, strings.noField);
      await clock(page);
      const frameClose = page.getByRole("button", {name: "Close window"});
      await frameClose.focus();
      for (const [field, text] of [[rejected ? presetRow : preset, presetHint], [standalone, strings.noField]]) {
        // A disabled input still participates in pointer hit testing through its containing row.
        await page.locator(field === standalone ? selector("useField") : preset).hover({force: true});
        await delayedHint(page, text);
        await frameClose.hover();
        await page.clock.runFor(250); // Allow pointer travel if the frame lies between the row and its hint.
        await noHint(page);
        await page.keyboard.press("Tab");
        if (field === standalone && !rejected) await page.keyboard.press("Tab"); // Enabled mipmaps intervenes.
        await focused(page, field);
        await delayedHint(page, text);
        await clickHintAndEscape(page, field);
      }
      assert.deepEqual(await page.evaluate(() => writes), []);
    });
  }
}

for (const gap of [0, 4, 20]) {
  test(`first click reaches the original checkbox with ${gap}px gaps in a short settings viewport`, async t => {
    const page = await fixture(t);
    await open(page);
    await page.setViewportSize({width: 260, height: 64});
    await page.addStyleTag({content: `
      dialog[open] {
        position: fixed; inset: 0; margin: 0; padding: 0; border: 0; overflow: auto;
        width: auto; height: auto; max-width: none; max-height: none;
      }
      dialog form { display: flex; flex-direction: column; gap: ${gap}px; }
      dialog [data-setting] { flex: none; height: 32px; display: flex; align-items: center; }
      dialog [data-setting="useField"] { align-items: flex-start; }
    `});
    await clock(page);
    const field = page.locator(selector("mipmaps"));
    const row = page.locator('[data-setting="mipmaps"]');
    await row.evaluate(el => el.scrollIntoView({block: "start"}));
    assert.equal((await row.boundingBox()).y, 0);
    if (gap === 4) await field.focus();
    else await field.hover();
    // In the 4px gap the old tooltip padding spilled onto the next checkbox.
    const name = gap === 4 ? "useField" : "mipmaps";
    const target = page.locator(selector(name));
    const {x, y, width, height} = await target.boundingBox();
    const point = {x: x + width / 2, y: y + height / 2};
    const before = await target.isChecked();
    const description = await row.locator('[data-label="mipmapsHint"]').textContent();
    await delayedHint(page, description);
    await page.clock.runFor(1000);
    const result = await popup(page).evaluate((el, point) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        readable: box.top === 0 && box.bottom <= innerHeight && el.clientHeight
          >= parseFloat(style.paddingTop) + parseFloat(style.lineHeight) + parseFloat(style.paddingBottom),
        coversClick: box.left <= point.x && point.x < box.right && box.top <= point.y && point.y < box.bottom,
        target: el.ownerDocument.elementFromPoint(point.x, point.y)?.name
      };
    }, point);
    assert.deepEqual(result, {readable: true, coversClick: true, target: name});
    await page.mouse.click(point.x, point.y);
    assert.equal(await target.isChecked(), !before);
    assert.deepEqual(await page.evaluate(name => writes.map(value => value[name]), name), [!before]);
  });
}

test("a scrollable hint accepts wheel input and a click preserves the focused checkbox through Escape", async t => {
  const page = await fixture(t);
  await open(page);
  await page.addStyleTag({content: ".ktx2-setting-tooltip { max-width: 10rem; max-height: 3rem; }"});
  await clock(page);
  const field = selector("mipmaps");
  await page.locator(field).focus();
  await page.clock.runFor(1000);
  const hint = popup(page);
  await hint.hover();
  await page.clock.resume();
  await page.mouse.wheel(0, 40);
  await page.waitForFunction(() => document.querySelector('[role="tooltip"]')?.scrollTop > 0);
  await clickHintAndEscape(page, field);
  await page.keyboard.press("Tab");
  await focused(page, selector("useField"));
  assert.deepEqual(await page.evaluate(() => writes), []);
});

test("pending Escape, target changes, rerender and close cancel hint timers and listeners", async t => {
  const page = await fixture(t);
  await open(page);
  await clock(page);
  const preset = page.locator(selector("preset"));
  const mipmaps = page.locator(selector("mipmaps"));
  await preset.focus();
  await page.clock.runFor(500);
  await page.keyboard.press("Escape");
  await page.clock.runFor(1000);
  await noHint(page);
  await focused(page, selector("preset"));
  await page.keyboard.press("Tab");
  await page.clock.runFor(500);
  await page.keyboard.press("Shift+Tab");
  await page.clock.runFor(500);
  await noHint(page);
  await page.clock.runFor(500);
  assert.equal(await popup(page).count(), 1);
  await page.evaluate(() => dialog.render());
  await noHint(page);

  await mipmaps.focus();
  await page.clock.runFor(500);
  await page.evaluate(() => {
    window.oldRow = dialog.element.querySelector('[data-setting="mipmaps"]');
    dialog.render();
    // A disconnected stale row must have released its listeners. Reinsert and exercise it.
    document.body.append(oldRow);
    oldRow.dispatchEvent(new PointerEvent("pointerenter"));
  });
  await page.clock.runFor(1100);
  await noHint(page);
  await page.evaluate(() => oldRow.remove());
  await preset.focus();
  await page.clock.runFor(500);
  await page.evaluate(() => dialog.close());
  await page.clock.runFor(1000);
  await noHint(page);
  await open(page);
  await mipmaps.focus();
  await page.clock.runFor(1000);
  assert.equal(await popup(page).count(), 1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.deepEqual(await page.evaluate(() => writes), []);
});

test("a picker in a detached window owns its descriptions, popup and Escape handling", async t => {
  const page = await fixture(t, {locale: "ru"});
  const created = page.waitForEvent("popup");
  await page.evaluate(() => {
    const child = window.open("about:blank");
    child.document.body.append(picker.element);
    render();
  });
  const child = await created;
  try {
    await child.addStyleTag({content: await readFile(new URL("../styles/file-picker.css", import.meta.url), "utf8")});
    await open(child);
    await clock(child);
    const mipmaps = child.locator(selector("mipmaps"));
    await mipmaps.focus();
    const text = await mipmaps.evaluate(el => el.ownerDocument.getElementById(el.getAttribute("aria-describedby")).textContent);
    await delayedHint(child, text);
    await noHint(page);
    await popup(child).hover();
    await child.keyboard.press("Escape");
    await focused(child, selector("mipmaps"));
    await noHint(child);

    await child.getByRole("button", {name: "Close window"}).hover();
    await child.keyboard.press("Shift+Tab");
    await child.clock.runFor(500);
    await page.evaluate(() => {
      const from = dialog.element.ownerDocument;
      document.body.append(dialog.element);
      dialog._onAttach(from, document);
    });
    await page.clock.runFor(1000);
    await noHint(page);
    await page.locator(selector("mipmaps")).focus();
    await delayedHint(page, text);
    await page.evaluate(() => {
      const to = picker.element.ownerDocument;
      to.body.append(dialog.element);
      dialog._onDetach(document, to);
    });
    await noHint(page);
    await noHint(child);
    await mipmaps.focus();
    await delayedHint(child, text);
    await child.keyboard.press("Escape");
    await focused(child, selector("mipmaps"));
    assert.deepEqual(await page.evaluate(() => writes), []);
    const presetHint = await child.locator('[data-label="presetHint"]').textContent();
    await child.setViewportSize({width: 360, height: 480});
    await child.locator('[data-setting="preset"]').evaluate(row => {
      row.ownerDocument.body.style.minHeight = "200vh";
      row.scrollIntoView({block: "start"});
    });
    assert.equal(await child.evaluate(() => document.compatMode), "BackCompat");
    assert.ok(await child.evaluate(() => document.documentElement.clientHeight > window.innerHeight));
    await clickMipmapsFromPreset(child, presetHint);
    assert.deepEqual(await page.evaluate(() => writes.map(value => value.mipmaps)), [false]);

    // Keep the frame control reachable while the preset row is scrolled to the top.
    await child.addStyleTag({content: 'dialog > [aria-label="Close window"] { position: fixed; top: 0; right: 0; z-index: 1; }'});
    await child.getByRole("button", {name: "Close window"}).hover();
    await child.keyboard.press("Shift+Tab");
    await focused(child, selector("preset"));
    await child.locator('[data-setting="preset"]').evaluate(row => row.scrollIntoView({block: "start"}));
    // Force the hint to use the available vertical gap in this tall document.
    await child.addStyleTag({content: ".ktx2-setting-tooltip { height: 100vh; }"});
    const geometry = await dialogGeometry(child);
    await delayedHint(child, presetHint);
    assert.ok(await popup(child).evaluate(el => {
      const {top, bottom} = el.getBoundingClientRect();
      return top >= 0 && bottom <= el.ownerDocument.defaultView.innerHeight;
    }), "The full tooltip box fits inside the detached viewport");
    assert.deepEqual(await dialogGeometry(child), geometry);
    await child.keyboard.press("Escape");
    await noHint(child);
    assert.deepEqual(await dialogGeometry(child), geometry);
    await focused(child, selector("preset"));
  } finally { await child.close(); }
});
