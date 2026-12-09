import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {publishSibling} from "../host-writer/publish-sibling.mjs";
import {webp, etc1s, uastc} from "./writer-textures.mjs";

const sourceName = "Inn 50%25 WeBp.WeBp";
const targetName = "Inn 50%25 WeBp.ktx2";
const folder = "GM Assets";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const profiles = [etc1s, uastc];

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "ktx2-writer-"));
  t.after(() => rm(root, {recursive: true, force: true}));
  const directory = join(root, folder);
  await mkdir(directory);
  await writeFile(join(directory, sourceName), webp);
  const request = {root, sourcePath: folder + "/" + sourceName, bytes: profiles[0], beforePublish: () => {}};
  return {root, directory, request, source: join(directory, sourceName), target: join(directory, targetName)};
}

test("complete staged KTX2 becomes visible under the exact sibling name only after final authority", async t => {
  const {request, directory, source, target} = await fixture(t);
  const result = await publishSibling({...request, beforePublish: async () => {
    assert.deepEqual(await readdir(directory), [sourceName]);
  }});
  assert.deepEqual(result, {path: folder + "/" + targetName, byteLength: profiles[0].length});
  assert.deepEqual(await readFile(target), profiles[0]);
  assert.equal(sha256(await readFile(source)), sha256(webp));
});

test("occupied sibling is preserved when a complete distinct payload is submitted", async t => {
  const {request, source, target} = await fixture(t);
  await writeFile(target, profiles[1]);
  await assert.rejects(publishSibling(request), {code: "EEXIST"});
  assert.equal(sha256(await readFile(target)), sha256(profiles[1]));
  assert.equal(sha256(await readFile(source)), sha256(webp));
});

test("two distinct staged publications to a single unused sibling have one matching winner", async t => {
  const {request, directory, source, target} = await fixture(t);
  const bothStaged = Promise.withResolvers();
  let ready = 0;
  const beforePublish = async () => {
    if (++ready === 2) bothStaged.resolve();
    await bothStaged.promise;
  };
  const outcomes = await Promise.allSettled(profiles.map(bytes => publishSibling({...request, bytes, beforePublish})));
  assert.equal(outcomes.filter(item => item.status === "fulfilled").length, 1);
  const winner = outcomes.findIndex(item => item.status === "fulfilled");
  assert.equal(outcomes[1 - winner].reason.code, "EEXIST");
  assert.deepEqual(await readFile(target), profiles[winner]);
  assert.deepEqual((await readdir(directory)).sort(), [sourceName, targetName].sort());
  assert.equal(sha256(await readFile(source)), sha256(webp));
});

test("revoked final authority preserves all files and returns the host's denial", async t => {
  const {request, directory, source} = await fixture(t);
  const denied = Object.assign(new Error("Upload permission revoked"), {status: 403});
  await assert.rejects(publishSibling({...request, beforePublish() { throw denied; }}), e => e === denied);
  await assert.rejects(publishSibling({...request, beforePublish: undefined}), {code: "EINVAL"});
  assert.deepEqual(await readdir(directory), [sourceName]);
  assert.equal(sha256(await readFile(source)), sha256(webp));
});

test("missing and invalid source files and incomplete texture bytes cause no publication", async t => {
  const {request, directory, source} = await fixture(t);
  for (const bytes of [profiles[0].subarray(0, 80), profiles[1].subarray(0, -1), webp]) {
    await assert.rejects(publishSibling({...request, bytes}), {code: "EINVAL"});
  }
  await assert.rejects(publishSibling({...request, sourcePath: folder + "/missing.webp"}), {code: "ENOENT"});
  const badSource = Buffer.from(webp);
  badSource.write("ANMF", 12);
  await writeFile(source, badSource);
  await assert.rejects(publishSibling(request), {code: "EINVAL"});
  assert.deepEqual(await readdir(directory), [sourceName]);
  assert.deepEqual(await readFile(source), badSource);
});

test("noncanonical and redirected local names are refused", async t => {
  const {root, request, directory} = await fixture(t);
  for (const sourcePath of ["/map.webp", "../map.webp", "assets//map.webp", "assets/map.png", "assets\\map.webp"]) {
    await assert.rejects(publishSibling({...request, sourcePath}), {code: "EINVAL"});
  }
  await symlink(directory, join(root, "alias"));
  await assert.rejects(publishSibling({...request, sourcePath: "alias/" + sourceName}));
  await symlink(sourceName, join(directory, "alias.webp"));
  await assert.rejects(publishSibling({...request, sourcePath: folder + "/alias.webp"}), {code: "ELOOP"});
  assert.deepEqual((await readdir(directory)).sort(), [sourceName, "alias.webp"].sort());
});

test("a directory moved during the authority check cannot receive confirmation or publication", async t => {
  const {root, request, directory} = await fixture(t);
  const moved = join(root, "retired");
  await assert.rejects(publishSibling({...request, beforePublish: async () => {
    await rename(directory, moved);
    await mkdir(directory);
  }}), {code: "ESTALE"});
  assert.deepEqual(await readdir(directory), []);
  assert.deepEqual(await readdir(moved), [sourceName]);
});
