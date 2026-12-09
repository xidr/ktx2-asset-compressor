import {spawn} from "node:child_process";
import {isAbsolute} from "node:path";
import {createInterface} from "node:readline";
import {fileURLToPath} from "node:url";

const helper = fileURLToPath(new URL("./publish_sibling.py", import.meta.url));

function storageError(code, message) {
  return Object.assign(new Error(message), {code});
}

// root and beforePublish come from the host, never from the browser. Paths are
// decoded local names. The HTTP adapter owns Foundry authorization and URL encoding.
export async function publishSibling({root, sourcePath, bytes, beforePublish}) {
  if (typeof root !== "string" || !isAbsolute(root) || typeof sourcePath !== "string"
    || sourcePath.split("/").some(part => !part || part === "." || part === "..")
    || /[\\\x00-\x1f\x7f]/u.test(sourcePath) || !/\.webp$/i.test(sourcePath)
    || !(bytes instanceof Uint8Array) || !bytes.byteLength || typeof beforePublish !== "function") {
    throw storageError("EINVAL", "Invalid sibling publication request.");
  }

  const process = spawn("/usr/bin/python3", ["-I", helper, root, sourcePath, String(bytes.byteLength)], {
    stdio: ["pipe", "pipe", "inherit", "pipe"]
  });
  const control = process.stdio[3];
  // A helper that rejects the source or filesystem can close a pipe before
  // a buffered write completes. The helper's terminal response decides the result.
  process.stdin.on("error", () => {});
  control.on("error", () => {});
  const exited = new Promise(resolve => {
    process.once("error", () => resolve(null));
    process.once("close", resolve);
  });
  const lines = createInterface({input: process.stdout, crlfDelay: Infinity});
  let authorized = false;
  let created = false;
  let rejection;
  try {
    process.stdin.end(bytes);
    for await (const line of lines) {
      if (line === "ready" && !authorized && !rejection) {
        // The helper has staged all bytes into an unnamed inode. The host can
        // still revoke this request without creating any directory entry.
        if (await beforePublish() === false) throw storageError("EACCES", "Publication denied.");
        authorized = true;
        control.end("publish\n");
      } else if (line === "created" && authorized) {
        created = true;
      } else if (/^error E[A-Z0-9]+$/.test(line)) {
        const code = line.slice(6);
        rejection = storageError(code, code === "EEXIST" ? "The sibling already exists." : "Publication failed (" + code + ").");
      } else {
        throw storageError("EUNCONFIRMED", "Unrecognized response from the publication helper.");
      }
    }
    const status = await exited;
    if (rejection && !created) throw rejection;
    if (!created || status !== 0) {
      throw storageError(authorized ? "EUNCONFIRMED" : "EIO", "The publication helper did not confirm creation.");
    }
    return {path: sourcePath.slice(0, -5) + ".ktx2", byteLength: bytes.byteLength};
  } finally {
    control.destroy();
    if (process.exitCode === null) process.kill();
    await exited;
  }
}
