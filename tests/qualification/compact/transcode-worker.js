// Execute the operator's installed Foundry worker functions on unmodified encoder output.
self.onmessage = async () => {
  try {
    const start = performance.now();
    importScripts("/foundry/libktx.js", "/foundry/ktx2-transcoder.js");
    await initializeKTX2("/foundry/libktx.wasm");
    const bytes = new Uint8Array(await (await fetch("/result.ktx2")).arrayBuffer());
    const loaded = performance.now();
    const [texture, transfer] = transcodeKTX2(bytes, {transcodeTarget: "BC3_RGBA"});
    self.postMessage({texture, loadMs: loaded - start, transcodeMs: performance.now() - loaded}, transfer);
  } catch (error) { self.postMessage({error: String(error)}); }
  self.close();
};
