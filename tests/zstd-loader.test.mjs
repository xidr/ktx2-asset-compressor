import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

const worker = new URL("../scripts/encoder-worker.js", import.meta.url);
const source = readFileSync(worker, "utf8");

function loadWith(Module) {
  const context = vm.createContext({
    URL, Module, self: {location: worker, addEventListener() {}},
    importScripts(path) { assert.equal(path, "../vendor/zstd-codec/zstd-codec-binding-wasm.js"); }
  });
  vm.runInContext(source, context);
  return context.loadZstd();
}

test("Zstandard startup exposes the stream constructors without assimilating the binding", async () => {
  class ZstdCompressStreamBinding {}
  class ZstdDecompressStreamBinding {}
  const api = await loadWith(binding => {
    // The shipped Emscripten thenable resolves to itself. Fail immediately on assimilation.
    Object.defineProperty(binding, "then", {get() { throw new Error("Read the binding's then"); }});
    queueMicrotask(() => {
      binding.ZstdCompressStreamBinding = ZstdCompressStreamBinding;
      binding.ZstdDecompressStreamBinding = ZstdDecompressStreamBinding;
      binding.onRuntimeInitialized();
    });
  });
  assert.equal(api.ZstdCompressStreamBinding, ZstdCompressStreamBinding);
  assert.equal(api.ZstdDecompressStreamBinding, ZstdDecompressStreamBinding);
  assert.equal(api.then, undefined);
});

test("Zstandard startup propagates the original abort reason", async () => {
  const failure = new Error("WASM initialization aborted");
  await assert.rejects(loadWith(binding => queueMicrotask(() => binding.onAbort(failure))),
    error => error === failure);
});
