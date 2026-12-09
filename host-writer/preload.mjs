import {realpathSync} from "node:fs";
import {isAbsolute, relative, sep} from "node:path";
import {fileURLToPath} from "node:url";
import {isMainThread} from "node:worker_threads";
import {mountWriter, readPolicy} from "./foundry-route.mjs";
import {publishSibling} from "./publish-sibling.mjs";

function install() {
  const policy = readPolicy(process.env);
  // --import runs before Foundry's asynchronous bootstrap. Register once its
  // own app, local storage and session manager are available.
  const timer = setInterval(() => {
    if (!globalThis.express?.app) return;
    clearInterval(timer);
    try {
      const location = relative(realpathSync(globalThis.paths.data), realpathSync(fileURLToPath(import.meta.url)));
      if (location !== ".." && !location.startsWith(".." + sep) && !isAbsolute(location)) {
        throw new Error("Install the operator-owned preload outside User Data.");
      }
      const route = mountWriter(globalThis, policy, publishSibling);
      globalThis.logger.info(`KTX2 writer candidate mounted at ${route} for ${policy.world}.`);
    } catch (error) {
      console.error("KTX2 writer candidate unavailable:", error.message);
    }
  }, 250);
  timer.unref();
}

if (isMainThread) {
  try {
    install();
  } catch (error) {
    console.error("KTX2 writer candidate unavailable:", error.message);
  }
}
