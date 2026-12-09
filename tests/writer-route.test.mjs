import assert from "node:assert/strict";
import {Readable} from "node:stream";
import test from "node:test";
import {mountWriter, readPolicy} from "../host-writer/foundry-route.mjs";

const directory = "assets/qualification";
const world = "gurps-4e-x-test";
const origin = "http://qualification.test";
const source = directory + "/GM 50% Inn.WeBP";
const bytes = Buffer.from("route-test payload");
const env = {KTX2_WRITER_WORLD: world, KTX2_WRITER_DIRECTORY: directory, KTX2_WRITER_ORIGIN: origin};

function fixture() {
  const session = {worlds: {[world]: "user"}};
  const user = {id: "user", isActive: true, isGM: true, hasPermission: key => key === "FILES_UPLOAD"};
  const host = {
    release: {generation: 14, build: 371}, paths: {data: "/test/Data"},
    config: {files: {storages: {data: {root: "/test/Data"}}}},
    game: {world: {id: world}, ready: true, active: true},
    express: {routePrefix: "game-host", sessions: {get: () => session}, app: {
      post(path, handler) { assert.equal(path, "/game-host/ktx2-writer/v1/sibling"); this.handler = handler; }
    }},
    db: {User: {get: async id => id === user.id ? user : undefined}},
    foundry: {utils: {
      getRoute: (route, {prefix}) => "/" + prefix + "/" + route,
      encodeURL: path => path.split("/").map(encodeURIComponent).join("/")
    }}
  };
  const state = {writes: [], host, user, session};
  const policy = readPolicy(env);
  mountWriter(host, policy, async ({root, sourcePath, bytes, beforePublish}) => {
    assert.equal(root, host.paths.data);
    state.whenStaged?.();
    await beforePublish();
    if (state.storageError) throw state.storageError;
    state.writes.push({sourcePath, bytes});
    return {path: sourcePath.replace(/\.webp$/i, ".ktx2"), byteLength: bytes.length};
  });
  state.send = async (changed = {}) => {
    const req = Object.assign(Readable.from([bytes]), {
      user: "user", query: {source}, headers: {origin, "content-type": "image/ktx2", "content-length": String(bytes.length)}
    }, changed);
    const res = {
      set() {return this;}, status(code) {this.code = code; return this;}, json(body) {this.body = body; return this;}
    };
    await host.express.app.handler(req, res);
    return res;
  };
  return state;
}

test("the pinned writer route confirms only the canonical path and exact length returned by storage", async () => {
  const f = fixture();
  const res = await f.send();
  assert.equal(res.code, 201);
  assert.deepEqual(res.body, {status: "created", byteLength: bytes.length, path: directory + "/GM%2050%25%20Inn.ktx2"});
  assert.deepEqual(f.writes, [{sourcePath: source, bytes}]);
});

for (const [name, change] of [
  ["unsigned world session", f => { f.host.express.sessions.get = () => null; }],
  ["setup administrator without a world login", f => { f.session.admin = true; delete f.session.worlds[world]; }],
  ["another active world", f => { f.host.game.world.id = "another-world"; }],
  ["inactive user", f => { f.user.isActive = false; }],
  ["player granted upload", f => { f.user.isGM = false; }],
  ["GM without upload permission", f => { f.user.hasPermission = () => false; }],
  ["different Foundry build", f => { f.host.release.build++; }],
  ["unavailable User Data", f => { f.host.config.files.storages.data = null; }]
]) {
  test("writer denies " + name + " without a write", async () => {
    const f = fixture();
    change(f);
    const res = await f.send();
    assert.equal(res.body.status, "rejected");
    assert.equal(f.writes.length, 0);
  });
}

test("destination and origin checks run before receiving the body", async () => {
  const f = fixture();
  for (const changed of [
    {query: {source: "assets/other/Inn.webp"}}, {query: {source: directory + "-other/Inn.webp"}},
    {query: {source: directory + "/../other/Inn.webp"}}, {query: {source: directory + "/old.ktx2"}},
    {headers: {origin: "http://other.test"}}
  ]) {
    const res = await f.send(changed);
    assert.deepEqual([res.code, res.body.status], [403, "rejected"]);
    assert.equal(f.writes.length, 0);
  }
  const override = await f.send({query: {source, destination: "assets/other/Inn.ktx2"}});
  assert.deepEqual([override.code, override.body.status, f.writes.length], [400, "rejected", 0]);
});

test("rechecks the original world session, role, upload permission and root at publication", async () => {
  for (const change of [
    f => { f.host.express.sessions.get = () => null; },
    f => { f.host.game.world = {id: world}; },
    f => { f.user.isGM = false; },
    f => { f.user.hasPermission = () => false; },
    f => { f.host.paths.data = f.host.config.files.storages.data.root = "/other/Data"; }
  ]) {
    const f = fixture();
    f.whenStaged = () => change(f);
    const res = await f.send();
    assert.deepEqual([res.code, res.body.status, f.writes.length], [403, "rejected", 0]);
  }
});

test("reports a collision or an unconfirmed storage outcome once", async () => {
  for (const [code, status, result] of [["EEXIST", 409, "rejected"], ["EUNCONFIRMED", 500, "unconfirmed"]]) {
    const f = fixture();
    f.storageError = Object.assign(new Error(), {code});
    const res = await f.send();
    assert.deepEqual([res.code, res.body.status], [status, result]);
  }
});

test("operator must name a world, an exact browser origin and a dedicated asset subtree", () => {
  assert.throws(() => readPolicy({}));
  assert.throws(() => readPolicy({...env, KTX2_WRITER_ORIGIN: "https://example.test/other"}));
  for (const entry of ["", "assets", "../assets/demo", "/srv/Data", "worlds/other-world/assets/demo", "modules/demo"]) {
    assert.throws(() => readPolicy({...env, KTX2_WRITER_DIRECTORY: entry}));
  }
  assert.equal(readPolicy({...env, KTX2_WRITER_DIRECTORY: "worlds/" + world + "/assets/test"}).world, world);
});
