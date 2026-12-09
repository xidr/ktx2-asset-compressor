// Transfers ownership of the source ArrayBuffer. The job can abort even a synchronous WASM encode.
export async function encodeWebP(source, {preset, mipmaps}, signal) {
  signal?.throwIfAborted();
  const worker = new Worker(new URL("./encoder-worker.js", import.meta.url));
  let onAbort;
  try {
    return await new Promise((resolve, reject) => {
      onAbort = () => reject(signal.reason);
      signal?.addEventListener("abort", onAbort, {once: true});
      worker.onmessage = ({data}) => {
        if (data.error) reject(Object.assign(new Error(data.error.message), {stage: data.error.stage}));
        else resolve(data.bytes);
      };
      worker.onerror = event => {
        event.preventDefault();
        reject(Object.assign(new Error(event.message || "Encoder worker failed."), {stage: "encode"}));
      };
      worker.postMessage({source, preset, mipmaps}, [source]);
    });
  } finally {
    signal?.removeEventListener("abort", onAbort);
    worker.terminate();
  }
}
