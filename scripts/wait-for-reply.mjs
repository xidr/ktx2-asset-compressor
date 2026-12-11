export const PICKER_REPLY_MS = 15_000;

// The request may still complete after the caller stops waiting for its acknowledgement.
export function waitForReply(milliseconds, request) {
  let timer;
  let waiting = true;
  return new Promise((resolve, reject) => {
    function isPending(extendDeadline) {
      if (!waiting) return false;
      if (extendDeadline) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          reject(new Error(game.i18n.localize("ktx2-asset-compressor.dialog.replyTimeout")));
        }, milliseconds);
      }
      return true;
    }
    isPending(true);
    Promise.resolve(request(isPending)).then(resolve, reject);
  }).finally(() => {
    waiting = false;
    clearTimeout(timer);
  });
}

// A provider can keep its promise pending indefinitely. Give it only the
// resolvers for this observation so abort can release the waiting caller.
export function untilAborted(reply, signal) {
  if (!signal) return Promise.resolve(reply);
  const {promise, resolve, reject} = Promise.withResolvers();
  const stop = () => resolve();
  if (signal.aborted) stop();
  else signal.addEventListener("abort", stop, {once: true});
  Promise.resolve(reply).then(resolve, reject);
  return promise.finally(() => signal.removeEventListener("abort", stop));
}
