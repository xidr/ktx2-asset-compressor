// The qualification server mounts this entry at /compact/encoder-worker.js.
// Initialize the experimental WASM before handing the inspection to the stock worker.
self.addEventListener("message", async ({data}) => {
  try {
    importScripts("./zstd-codec-binding-wasm.js");
    const binding = {};
    await new Promise((resolve, reject) => {
      binding.onRuntimeInitialized = resolve;
      binding.onAbort = reject;
      Module(binding);
    });
    self.qualificationZstd = binding;
    importScripts("/scripts/encoder-worker.js");
    self.dispatchEvent(new MessageEvent("message", {data}));
  } catch (error) {
    self.postMessage({type: data.type, jobId: data.jobId, error: {stage: "encode", message: String(error)}});
    self.close();
  }
}, {once: true});
