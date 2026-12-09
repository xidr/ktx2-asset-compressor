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
