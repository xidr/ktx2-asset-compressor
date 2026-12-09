import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdir, mkdtemp, readdir, readFile, rm, writeFile} from "node:fs/promises";
import {IncomingMessage, ServerResponse} from "node:http";
import {Socket} from "node:net";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {test} from "node:test";
import {pathToFileURL} from "node:url";
import {publishSibling} from "../host-writer/publish-sibling.mjs";
import {mountWriter, readPolicy} from "../host-writer/foundry-route.mjs";

// Feed the installed Express application an in-memory HTTP exchange, including
// its normal cookie/header handling. No listener, browser profile or world files.
function post(app, url, type, body, sessionCookie) {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  const res = new ServerResponse(req);
  req.method = "POST";
  req.url = url;
  req.headers = {
    host: "qualification.invalid",
    origin: "http://qualification.invalid",
    "content-type": type,
    "content-length": String(body.length)
  };
  if (sessionCookie) req.headers.cookie = sessionCookie;
  req.push(body);
  req.push(null);
  return new Promise((done, reject) => {
    res.end = data => {
      try {
        done({code: res.statusCode, data: JSON.parse(data), cookies: res.getHeader("set-cookie") ?? []});
      } catch (error) {
        reject(error);
      } finally {
        socket.destroy();
      }
    };
    app.handle(req, res, error => reject(error ?? new Error("Unmatched Foundry route")));
  });
}

test("14.371 join cookies authorize one exact sibling for two GMs in an isolated world", {
  skip: !process.env.FOUNDRY_INSTALL && "set FOUNDRY_INSTALL to the 14.371 application directory"
}, async t => {
  const root = resolve(process.env.FOUNDRY_INSTALL);
  const load = path => import(pathToFileURL(join(root, path)).href);
  const {release} = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  assert.equal(release.generation, 14);
  assert.equal(release.build, 371);
  await load("common/server.mjs");
  const {default: Express} = await load("dist/server/express.mjs");
  const {default: User} = await load("dist/database/documents/user.mjs");
  const {createPassword} = await load("dist/core/auth.mjs");
  const data = await mkdtemp(join(tmpdir(), "foundry-writer-route-"));
  t.after(() => rm(data, {recursive: true, force: true}));
  const world = "writer-test";
  const origin = "http://qualification.invalid";

  // The world, activity and document lookup are in-memory fixtures. JoinView,
  // the session middleware, server User methods and filesystem writer are real.
  globalThis.release = {...release, version: "14.371"};
  globalThis.startupMessages = [];
  globalThis.logger = {info() {}, silly() {}};
  globalThis.paths = {root, data, common: join(root, "common"), public: join(root, "public")};
  globalThis.config = {options: {}, license: {}, files: {storages: {data: {root: data}}}};
  globalThis.CONFIG = {User: {documentClass: User}};
  globalThis.game = {
    release: globalThis.release, ready: true, active: true, system: {id: "test", version: "1"},
    permissions: {FILES_UPLOAD: [CONST.USER_ROLES.ASSISTANT, CONST.USER_ROLES.GAMEMASTER]},
    activity: {users: {}},
    world: {
      id: world, canJoin(user) { assert.ok(user); },
      onUserLogin(user) { game.activity.users[user.id] = true; }
    }
  };
  User._db = {sublevels: {users: {}}};
  const users = new Map();
  globalThis.db = {User: {get: async id => users.get(id)}};
  globalThis.express = new Express({routePrefix: "foundry"}, paths);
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
  async function signIn(role, permissions) {
    const password = randomUUID();
    const {hash, salt} = createPassword(password);
    const user = new User({
      _id: "QualificationUs" + users.size, name: "Test role " + role, role, permissions,
      password: hash, passwordSalt: salt, color: "#ffffff"
    });
    users.set(user.id, user);
    const body = Buffer.from(JSON.stringify({action: "join", userId: user.id, password}));
    const login = await post(express.app, "/foundry/join", "application/json", body);
    assert.equal(login.data.status, "success");
    const session = login.cookies.filter(cookie => cookie.startsWith("session=")).at(-1)?.split(";")[0];
    assert.ok(session);
    return session;
  }
  const gmA = await signIn(CONST.USER_ROLES.GAMEMASTER);
  const gmB = await signIn(CONST.USER_ROLES.GAMEMASTER);
  const assistant = await signIn(CONST.USER_ROLES.ASSISTANT, {FILES_UPLOAD: false});
  const player = await signIn(CONST.USER_ROLES.PLAYER, {FILES_UPLOAD: true});
  const upload = (cookie, body, path = source) => post(express.app,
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
