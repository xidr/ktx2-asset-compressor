import assert from "node:assert/strict";
import {mkdir, readdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {test} from "node:test";
import {publishSibling} from "../host-writer/publish-sibling.mjs";
import {mountWriter, readPolicy} from "../host-writer/foundry-route.mjs";
import {foundryWorld, post} from "./foundry-world-fixture.mjs";

test("14.371 join cookies authorize one exact sibling for two GMs in an isolated world", {
  skip: !process.env.FOUNDRY_INSTALL && "set FOUNDRY_INSTALL to the 14.371 application directory"
}, async t => {
  const world = "writer-test";
  const origin = "http://qualification.invalid";
  const {data, app, signIn} = await foundryWorld(t, world);
  const policy = readPolicy({KTX2_WRITER_WORLD: world, KTX2_WRITER_DIRECTORY: "assets/test", KTX2_WRITER_ORIGIN: origin});
  const route = mountWriter(globalThis, policy, publishSibling);
  const {webp, etc1s, uastc} = await import("./writer-textures.mjs");
  const source = "assets/test/Inn 50%.WeBp";
  const sibling = "assets/test/Inn 50%.ktx2";
  const otherSource = "assets/other/Inn 50%.WeBp";
  for (const dir of ["test", "other"]) {
    await mkdir(join(data, "assets", dir), {recursive: true});
    await writeFile(join(data, "assets", dir, "Inn 50%.WeBp"), webp);
  }
  const gmA = await signIn(CONST.USER_ROLES.GAMEMASTER);
  const gmB = await signIn(CONST.USER_ROLES.GAMEMASTER);
  const assistant = await signIn(CONST.USER_ROLES.ASSISTANT, {FILES_UPLOAD: false});
  const player = await signIn(CONST.USER_ROLES.PLAYER, {FILES_UPLOAD: true});
  const upload = (cookie, body, path = source) => post(app,
    route + "?" + new URLSearchParams({source: path}), "image/ktx2", body, cookie);

  for (const [cookie, path] of [[undefined, source], [assistant, source], [player, source], [gmA, otherSource]]) {
    assert.equal((await upload(cookie, etc1s, path)).code, 403);
    for (const dir of ["test", "other"]) {
      assert.deepEqual(await readdir(join(data, "assets", dir)), ["Inn 50%.WeBp"]);
      assert.deepEqual(await readFile(join(data, "assets", dir, "Inn 50%.WeBp")), webp);
    }
  }

  const requests = [[gmA, etc1s], [gmB, uastc]];
  const results = await Promise.all(requests.map(([cookie, body]) => upload(cookie, body)));
  assert.deepEqual(results.map(r => r.code).sort(), [201, 409]);
  const winner = results.findIndex(r => r.code === 201);
  const bytes = requests[winner][1];
  assert.deepEqual(results[winner].data, {status: "created", path: "assets/test/Inn%2050%25.ktx2", byteLength: bytes.length});
  assert.deepEqual(await readFile(join(data, sibling)), bytes);
  assert.deepEqual(await readFile(join(data, source)), webp);
  assert.equal((await upload(...requests[1 - winner])).code, 409);
  assert.deepEqual(await readFile(join(data, sibling)), bytes);
  assert.deepEqual(await readFile(join(data, source)), webp);
});
