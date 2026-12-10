// The same top-down windows are used for independent WebP pixels and both BC3 renders.
export function makeViews(width, height) {
  function view(name, x, y, w, h, outW = w, outH = h) {
    const canvas = new OffscreenCanvas(outW, outH);
    return {name, x, y, w, h, canvas, ctx: canvas.getContext("2d")};
  }
  const scale = 384 / Math.max(width, height);
  const views = [
    view("overview", 0, 0, width, height, Math.round(width * scale), Math.round(height * scale)),
    view("seam-256", 0, 192, 256, 128),
    view("center-seam", Math.floor(width / 2) - 128, Math.floor(height / 512) * 256 - 64, 256, 128),
    view("last-band", width - 256, height - 128, 256, 128)
  ];
  return {
    add(image, x, y, w, h) {
      for (const v of views) {
        const left = Math.max(x, v.x), top = Math.max(y, v.y);
        const right = Math.min(x + w, v.x + v.w), bottom = Math.min(y + h, v.y + v.h);
        if (right <= left || bottom <= top) continue;
        const sx = v.canvas.width / v.w, sy = v.canvas.height / v.h;
        v.ctx.drawImage(image, left - x, top - y, right - left, bottom - top,
          (left - v.x) * sx, (top - v.y) * sy, (right - left) * sx, (bottom - top) * sy);
      }
    },
    async export() {
      const images = {};
      for (const {name, canvas} of views) {
        const reader = new FileReader();
        const done = new Promise((ok, fail) => { reader.onload = ok; reader.onerror = () => fail(reader.error); });
        reader.readAsDataURL(await canvas.convertToBlob({type: "image/png"}));
        await done;
        images[name] = reader.result.split(",")[1];
      }
      return images;
    }
  };
}
