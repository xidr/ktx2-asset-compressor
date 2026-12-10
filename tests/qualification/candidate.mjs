import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export const bounds = Object.freeze({maxWidth: 11200, maxHeight: 11200, maxPixels: 125440000});

export async function candidateWorker(candidateBounds = bounds) {
  const script = await readFile(new URL("../../scripts/encoder-worker.js", import.meta.url), "utf8");
  assert.equal(script.split("stripBounds: null").length, 2, "expected the unpublished shipping profile");
  return script.replace("stripBounds: null", "stripBounds: " + JSON.stringify(candidateBounds));
}
