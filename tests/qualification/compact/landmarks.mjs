import assert from "node:assert/strict";

// Alpha and visible (premultiplied) RGB in 8-bit units. Hidden RGB is undefined.
function visible(rgba) {
  return rgba.map((value, c) => c === 3 ? value : value * rgba[3] / 255);
}

function isMixedMip({w, h}) {
  return w < 32 || h < 8;
}

function compareLandmarks(levels, rawLevels) {
  assert.equal(levels.length, rawLevels.length);
  return levels.map(({w, h, samples}, i) => {
    const raw = rawLevels[i];
    assert.deepEqual([raw.w, raw.h], [w, h]);
    const at = (points, x, y) => {
      const point = points.find(p => p.x === x && p.y === y);
      assert.ok(point, `missing mip ${i} landmark (${x},${y})`);
      return point;
    };
    if (!i) {
      for (const {x, y, actual, source} of samples) {
        if (x === 0 && (y === 0 || y === h - 1)) assert.ok(actual.every((v, c) => Math.abs(v - source[c]) <= 32));
        if (x === (w >> 1) || x === w - 1) assert.ok(Math.abs(actual[3] - source[3]) <= 12);
      }
    }

    const top = h >> 2, bottom = h - 1 - top, left = w >> 3;
    const mixed = isMixedMip(levels[i]);
    const single = w === 1 && h === 1;
    const rgbTolerance = single ? 20 : 32;
    const alphaTolerance = single ? 12 : 16;
    const maxWebpRGBError = single ? 32 : 72;
    const maxWebpAlphaError = single ? 32 : 96;
    let checked = 0, filterChecks = 0, worstRGB = 0, worstAlpha = 0;
    for (const x of new Set([left, w >> 1, w - 1 - left])) {
      for (const y of new Set([top, bottom])) {
        const sample = at(samples, x, y);
        const source = visible(sample.source), actual = visible(sample.actual);
        const sameFilter = visible(at(raw.samples, x, y).actual);
        for (let c = 0; c < 4; c++) {
          const tolerance = c === 3 ? alphaTolerance : rgbTolerance;
          const error = Math.abs(actual[c] - source[c]);
          const label = `ETC1S mip ${i} (${x},${y}) channel ${c}: ${actual[c]} vs WebP ${source[c]}, UASTC ${sameFilter[c]}`;
          const agreesWithSource = error <= tolerance;
          if (!agreesWithSource) {
            // A different mip filter can shift the local RGB reference. Allow
            // the same color tolerance around that reference, with a WebP cap.
            const controlTolerance = c === 3 && !single ? 64 : tolerance;
            assert.ok(mixed && error <= (c === 3 ? maxWebpAlphaError : maxWebpRGBError), label);
            assert.ok(Math.abs(actual[c] - sameFilter[c]) <= controlTolerance, label);
            filterChecks++;
          }
          if (c === 3) worstAlpha = Math.max(worstAlpha, error);
          else worstRGB = Math.max(worstRGB, error);
        }
        checked++;
      }
    }

    // The upper-left swatch is opaque and the lower-left swatch translucent.
    // Once both collapse to one row, horizontal color and alpha samples still apply.
    const delta = (points, key) => at(points, left, top)[key][3] - at(points, left, bottom)[key][3];
    const sourceContrast = delta(samples, "source"), controlContrast = delta(raw.samples, "actual");
    if (h >= 8 && w >= 32) assert.ok(sourceContrast >= 100 && controlContrast >= 100, `mip ${i} orientation reference`);
    const oriented = sourceContrast >= 48 && controlContrast >= 36;
    const actualContrast = delta(samples, "actual");
    if (oriented) assert.ok(actualContrast >= 12, `ETC1S mip ${i} vertical orientation`);
    return {level: i, w, h, checked, rgbTolerance, alphaTolerance, filterChecks, worstRGB, worstAlpha,
      oriented, sourceContrast, controlContrast, actualContrast};
  });
}

export function checkEtcLandmarks(levels, rawLevels) {
  const checked = compareLandmarks(levels, rawLevels);
  if (checked.length === 1) return {levels: checked};

  // Repeat the comparison with the sampled rows reversed in one lower mip.
  // All other samples, the two independent references and the base mip stay intact.
  const level = checked.findLast(entry => entry.level > 0 && entry.oriented)?.level;
  assert.ok(level, "Expected a distinguishable lower mip for the orientation control");
  const {h, samples} = levels[level];
  const flipped = samples.map(point => {
    const mirror = samples.find(p => p.x === point.x && p.y === h - 1 - point.y);
    return mirror ? {...point, actual: mirror.actual} : point;
  });
  const inverted = levels.with(level, {...levels[level], samples: flipped});
  assert.throws(() => compareLandmarks(inverted, rawLevels), new RegExp(`ETC1S mip ${level} `));

  // The center swatch still has distinct red and blue in the first mixed mip
  // of both fixtures. Exercise the fallback with the references left intact.
  const colorLevel = levels.findIndex((mip, i) => i > 0 && isMixedMip(mip));
  assert.ok(colorLevel > 0, "Expected a mixed lower mip for the color control");
  const colorMip = levels[colorLevel];
  const swapped = colorMip.samples.map(({actual: [r, g, b, a], ...point}) => ({...point, actual: [b, g, r, a]}));
  const recolored = levels.with(colorLevel, {...colorMip, samples: swapped});
  assert.throws(() => compareLandmarks(recolored, rawLevels), new RegExp(`ETC1S mip ${colorLevel} .* channel [02]:`));
  return {levels: checked, rejectedInvertedMip: level, rejectedRedBlueSwapMip: colorLevel};
}
