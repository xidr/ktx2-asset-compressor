// Transfers the compressed source once. The caller owns the job until encode, close or abort.
let nextJobId = 0;
export async function inspectWebP(source, signal) {
  signal?.throwIfAborted();
  const worker = new Worker(new URL("./encoder-worker.js", import.meta.url));
  const jobId = ++nextJobId;
  let pending;
  let closed = false;
  let closeReason;
  function close(reason = new DOMException("Encoder job closed.", "AbortError")) {
    if (closed) return;
    closed = true;
    closeReason = reason;
    signal?.removeEventListener("abort", onAbort);
    worker.terminate();
    pending?.reject(reason);
    pending = undefined;
  }
  const onAbort = () => close(signal.reason);
  signal?.addEventListener("abort", onAbort, {once: true});
  worker.onerror = event => {
    event.preventDefault();
    close(Object.assign(new Error(event.message || "Encoder worker failed."), {stage: "encode"}));
  };
  worker.onmessage = ({data}) => {
    if (!pending || data.jobId !== jobId) return;
    if (pending.type === "encode" && data.type === "encode-progress") {
      pending.onProgress?.(data.completed, data.total);
      return;
    }
    if (pending.type === "encode" && data.type === "encode-phase") {
      pending.onPhase?.(data.phase);
      return;
    }
    if (data.type !== pending.type) return;
    if (data.error) {
      close(Object.assign(new Error(data.error.message), {stage: data.error.stage}));
    } else {
      pending.resolve(data);
      pending = undefined;
    }
  };

  function request(type, payload, {transfer = [], onProgress, onPhase} = {}) {
    return new Promise((resolve, reject) => {
      pending = {type, resolve, reject, onProgress, onPhase};
      worker.postMessage({type, jobId, ...payload}, transfer);
    });
  }

  try {
    const {inspection} = await request("inspect", {source}, {transfer: [source]});
    if (closed) throw closeReason;
    // Keep the worker's snapshot independent of the controls displaying it.
    Object.freeze(inspection.allowedPresets);
    Object.freeze(inspection);
    let submitted = false;
    return {
      inspection,
      close: () => close(),
      async encode(options, onProgress, onPhase) {
        if (closed) throw closeReason;
        if (submitted) throw new Error("Encoder job is already running.");
        submitted = true;
        try {
          const {preset, mipmaps} = options;
          const {buildId, path, width, height} = inspection;
          if ("source" in options) throw new Error("Cannot replace the inspected source.");
          for (const key of ["jobId", "buildId", "path", "width", "height"]) {
            if (key in options && options[key] !== inspection[key]) throw new Error("Encode request disagrees with inspection.");
          }
          const {bytes} = await request("encode", {buildId, path, width, height, preset, mipmaps}, {onProgress, onPhase});
          if (closed) throw closeReason;
          return bytes;
        } finally {
          close();
        }
      }
    };
  } catch (error) {
    close(error);
    throw error;
  }
}

// Existing dialog callers submit immediately after reading the source.
export async function encodeWebP(source, options, signal) {
  const job = await inspectWebP(source, signal);
  return job.encode(options);
}
