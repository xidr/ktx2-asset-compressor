import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {IncomingMessage, ServerResponse} from "node:http";
import {Socket} from "node:net";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {pathToFileURL} from "node:url";

// Feed the installed Express application an in-memory HTTP exchange, including
// its normal cookie/header handling. No listener, browser profile or world files.
export function postToFoundry(app, url, type, body, cookie) {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  const res = new ServerResponse(req);
  req.method = "POST";
  req.url = url;
  req.complete = true; // Emulate receipt of the complete HTTP body, including multipart uploads.
  req.headers = {
    host: "qualification.invalid",
    origin: "http://qualification.invalid",
    "content-type": type,
    "content-length": String(body.length)
  };
  if (cookie) req.headers.cookie = cookie;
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

export async function foundryWorld(t, world, routePrefix = "foundry") {
  const root = resolve(process.env.FOUNDRY_INSTALL);
  const load = path => import(pathToFileURL(join(root, path)).href);
  const {release} = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  assert.equal(release.generation, 14);
  assert.equal(release.build, 371);
  await load("common/server.mjs");
  const {default: Express} = await load("dist/server/express.mjs");
  const {default: User} = await load("dist/database/documents/user.mjs");
  const {createPassword} = await load("dist/core/auth.mjs");
  const data = await mkdtemp(join(tmpdir(), "foundry-native-upload-"));
  t.after(() => rm(data, {recursive: true, force: true}));

  // The world, activity and document lookup are in-memory fixtures. JoinView,
  // the session middleware, server User methods and native upload route are real.
  globalThis.release = {...release, version: "14.371"};
  globalThis.startupMessages = [];
  globalThis.logger = {info() {}, silly() {}};
  globalThis.paths = {root, data, user: data, config: data, common: join(root, "common"), public: join(root, "public")};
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
  const basePath = routePrefix ? "/" + routePrefix : "";
  globalThis.express = new Express({routePrefix}, paths);
  async function signIn(role, permissions) {
    const password = randomUUID();
    const {hash, salt} = createPassword(password);
    const user = new User({
      _id: "QualificationUs" + users.size, name: "Test role " + role, role, permissions,
      password: hash, passwordSalt: salt, color: "#ffffff"
    });
    users.set(user.id, user);
    const body = Buffer.from(JSON.stringify({action: "join", userId: user.id, password}));
    const login = await postToFoundry(express.app, basePath + "/join", "application/json", body);
    assert.equal(login.data.status, "success");
    const session = login.cookies.filter(cookie => cookie.startsWith("session=")).at(-1)?.split(";")[0];
    assert.ok(session);
    return session;
  }
  return {root, data, basePath, app: express.app, signIn, load};
}
