import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {test} from "node:test";
import {guardField} from "../scripts/field-guard.mjs";

function origin(t) {
  const form = {isConnected: true};
  const field = Object.assign(new EventTarget(), {
    form, isConnected: true, ownerDocument: {defaultView: {closed: false}},
    value: "maps/Original%20Tile.webp", matches: () => false
  });
  const oldGame = globalThis.game;
  globalThis.game = {ready: true, user: {isGM: true, id: "original-gm"}};
  t.after(() => {
    if (oldGame === undefined) delete globalThis.game;
    else globalThis.game = oldGame;
  });
  return {field, form, guard: () => guardField(field, form, () => !field.replaced)};
}

for (const event of ["input", "change"]) {
  test(`an observed ${event} away and back invalidates the captured field`, async t => {
    const {guard, field} = origin(t);
    const original = field.value;
    const active = guard();
    for (const value of ["maps/user-edit.webp", original]) {
      field.value = value;
      field.dispatchEvent(new Event(event));
    }
    assert.deepEqual(await active.apply(() => assert.fail("stale write")), {status: "changed"});
    assert.equal(field.value, original);
    assert.equal(getEventListeners(field, "change").length, 0);
    assert.equal(getEventListeners(field, "input").length, 0);
  });
}

test("the literal field is rechecked even when an edit produced no event", async t => {
  const {guard, field} = origin(t);
  const active = guard();
  field.value = "maps/Original Tile.webp";
  assert.deepEqual(await active.apply(() => assert.fail("silent edit overwritten")), {status: "changed"});
});

test("out-of-order receipts apply once and a later guard observes the applied path", async t => {
  const {guard, field} = origin(t);
  const first = guard(), second = guard();
  const pendingWrite = Promise.withResolvers();
  const applying = second.apply(() => {
    field.value = "second.ktx2";
    field.dispatchEvent(new Event("input"));
    return pendingWrite.promise;
  });
  assert.equal(field.value, "second.ktx2");
  assert.deepEqual(await first.apply(() => assert.fail("earlier receipt overwrote later edit")), {status: "changed"});
  assert.deepEqual(await second.apply(() => assert.fail("repeated write")), {status: "unavailable"});
  pendingWrite.resolve();
  assert.deepEqual(await applying, {status: "applied"});
  const next = guard();
  assert.equal(next.status(), "available");
  next.dispose();
});

for (const [reason, invalidate] of Object.entries({
  "replacement": ({field}) => { field.replaced = true; },
  "field removal": ({field}) => { field.isConnected = false; },
  "form removal": ({form}) => { form.isConnected = false; },
  "form transfer": ({field}) => { field.form = {}; },
  "window closure": ({field}) => { field.ownerDocument.defaultView.closed = true; },
  "disabled field": ({field}) => { field.editable = false; },
  "read-only input": ({field}) => { field.input = {readOnly: true}; },
  "role change": () => { game.user.isGM = false; },
  "user ID change": () => { game.user.id = "different"; },
  "user replacement": () => { game.user = {...game.user}; },
  "world closure": () => { game.ready = false; }
})) {
  test(`confirmed path cannot apply after ${reason}`, async t => {
    const current = origin(t);
    const active = current.guard();
    invalidate(current);
    assert.deepEqual(await active.apply(() => assert.fail("stale write")), {status: "unavailable"});
  });
}

test("a dismissed guard and a throwing field callback release both listeners", async t => {
  const {guard, field} = origin(t);
  const dismissed = guard(), failed = guard();
  dismissed.dispose();
  assert.deepEqual(await dismissed.apply(() => assert.fail("dismissed write")), {status: "unavailable"});
  await assert.rejects(failed.apply(() => { throw Error("field rejected"); }), /field rejected/);
  assert.deepEqual(await failed.apply(() => assert.fail("retried write")), {status: "unavailable"});
  for (const event of ["input", "change"]) assert.equal(getEventListeners(field, event).length, 0);
});
