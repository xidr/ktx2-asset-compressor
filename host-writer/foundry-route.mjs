import {posix} from "node:path";

export const ROUTE = "ktx2-writer/v1/sibling";
// Both supported encoder presets fit within this bound at the worker's pixel limit.
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_IN_FLIGHT = 2;

class Rejection extends Error {
  constructor(status, reason) {
    super(reason);
    this.status = status;
  }
}

function canonicalRelativePath(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 4096
    && !/[\\\u0000-\u001f\u007f]/u.test(value)
    && value.split("/").every(part => part && !part.startsWith("."));
}

export function readPolicy(env) {
  const world = env.KTX2_WRITER_WORLD;
  const directory = env.KTX2_WRITER_DIRECTORY;
  const origin = env.KTX2_WRITER_ORIGIN;
  if (!world || !/^[a-z0-9_-]+$/i.test(world) || !canonicalRelativePath(directory)) {
    throw new Error("Configure the qualification world and a dedicated local asset directory.");
  }
  const parts = directory.split("/");
  const inWorldAssets = parts[0] === "worlds" && parts[1] === world && parts[2] === "assets" && parts.length >= 4;
  const inSharedAssets = parts[0] === "assets" && parts.length >= 2;
  if (!inWorldAssets && !inSharedAssets) {
    throw new Error("The writer needs a dedicated asset directory outside package code.");
  }
  const url = URL.parse(origin);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.origin !== origin) {
    throw new Error("Configure the exact browser origin for this instance.");
  }
  return Object.freeze({world, directory, origin});
}

function checkBuildAndStorage(host) {
  if (host.release?.generation !== 14 || host.release?.build !== 371 || host.fatalError
    || !host.paths?.data || host.config?.files?.storages?.data?.root !== host.paths.data) {
    throw new Rejection(503, "This Foundry build or local storage is unavailable.");
  }
}

function identity(host, policy, req, res) {
  checkBuildAndStorage(host);
  const {game} = host;
  if (game?.ready !== true || game.active !== true || game.world?.id !== policy.world) {
    throw new Rejection(403, "The configured game world is unavailable.");
  }
  const session = host.express.sessions.get(req, res);
  const id = session?.worlds?.[policy.world];
  // req.user was set by Foundry's own world middleware for this HTTP request.
  if (!id || id !== req.user) throw new Rejection(403, "An authenticated world session is required.");
  return {session, world: game.world, id};
}

async function authorize(host, policy, req, res, original) {
  const current = identity(host, policy, req, res);
  const expected = original ?? current;
  const user = await host.db.User.get(current.id);
  const latest = identity(host, policy, req, res);
  if (latest.session !== expected.session || latest.world !== expected.world || latest.id !== expected.id
    || user?.id !== expected.id || user.isActive !== true || user.isGM !== true
    || user.hasPermission("FILES_UPLOAD") !== true) {
    throw new Rejection(403, "This session requires an active GM with file upload permission.");
  }
  return expected;
}

function checkDestination(sourcePath, policy) {
  if (!canonicalRelativePath(sourcePath) || !sourcePath.startsWith(policy.directory + "/")
    || posix.extname(sourcePath).toLowerCase() !== ".webp") {
    throw new Rejection(403, "The source is outside the permitted WebP sibling scope.");
  }
}

async function readUpload(req) {
  if (req.headers["content-type"] !== "image/ktx2" || req.headers["content-encoding"]) {
    throw new Rejection(415, "Expected uncompressed image/ktx2 upload bytes.");
  }
  const length = Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(length) || length < 1 || length > MAX_BYTES) {
    throw new Rejection(413, "A nonempty KTX2 body within the writer size limit is required.");
  }
  const bytes = Buffer.allocUnsafe(length);
  let received = 0;
  for await (const chunk of req) {
    if (chunk.length > length - received) throw new Rejection(400, "Upload length mismatch.");
    bytes.set(chunk, received);
    received += chunk.length;
  }
  if (received !== length) throw new Rejection(400, "Incomplete upload.");
  return bytes;
}

// Called only from the operator's preload. Mount behind Foundry's 14.371
// middleware on its own Express app so the browser uses its normal world session.
export function mountWriter(host, policy, publishSibling) {
  checkBuildAndStorage(host);
  let active = 0;
  const route = host.foundry.utils.getRoute(ROUTE, {prefix: host.express.routePrefix});
  host.express.app.post(route, async (req, res) => {
    let claimed = false;
    res.set("Cache-Control", "no-store");
    try {
      if (req.headers.origin !== policy.origin) throw new Rejection(403, "This origin is not permitted.");
      const query = req.query;
      if (Object.keys(query).length !== 1 || !Object.hasOwn(query, "source")) {
        throw new Rejection(400, "Provide one WebP source. The host chooses the sibling destination.");
      }
      const sourcePath = query.source;
      checkDestination(sourcePath, policy);
      if (active >= MAX_IN_FLIGHT) throw new Rejection(503, "The writer is busy.");
      active++;
      claimed = true;
      const principal = await authorize(host, policy, req, res);
      const root = host.paths.data;
      const bytes = await readUpload(req);
      const beforePublish = async () => {
        await authorize(host, policy, req, res, principal);
        if (host.paths.data !== root) throw new Rejection(403, "The local storage root changed.");
        checkDestination(sourcePath, policy);
      };
      const result = await publishSibling({root, sourcePath, bytes, beforePublish});
      if (result.path !== sourcePath.replace(/\.webp$/i, ".ktx2") || result.byteLength !== bytes.length) {
        return res.status(500).json({status: "unconfirmed"});
      }
      const path = host.foundry.utils.encodeURL("/" + result.path).slice(1);
      return res.status(201).json({status: "created", path, byteLength: result.byteLength});
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      if (error instanceof Rejection) return res.status(error.status).json({status: "rejected", reason: error.message});
      if (error.code === "EEXIST") return res.status(409).json({status: "rejected", reason: "The sibling already exists."});
      if (["EINVAL", "ENOENT", "EACCES", "ENOTDIR", "ELOOP", "ESTALE"].includes(error.code)) {
        return res.status(400).json({status: "rejected", reason: "Invalid source, destination, or KTX2 payload."});
      }
      return res.status(500).json({status: "unconfirmed"});
    } finally {
      if (claimed) active--;
    }
  });
  return route;
}
