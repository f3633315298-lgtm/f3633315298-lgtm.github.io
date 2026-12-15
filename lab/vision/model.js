(() => {
  "use strict";
  const { samples, info, weights } = window.VisionModelData;
  const { kernels, convBias, classifier, classBias } = weights;
  const filters = info.filterCount;

  function predict(pixels) {
    if (pixels.length !== 64 || !pixels.every(p => Number.isFinite(p) && p >= 0 && p <= 16)) {
      throw new RangeError("需要 8 × 8 个灰度值，范围 0 到 16。");
    }
    // Each 3 × 3 filter slides across the image, producing a 6 × 6 map.
    // Pool the activated values directly into their 2 × 2 averaging windows.
    const pooled = new Float64Array(3 * 3 * filters);
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        const poolIndex = (Math.floor(y / 2) * 3 + Math.floor(x / 2)) * filters;
        for (let channel = 0; channel < filters; channel++) {
          let activation = convBias[channel];
          for (let ky = 0; ky < 3; ky++) {
            for (let kx = 0; kx < 3; kx++) {
              const pixel = pixels[(y + ky) * 8 + x + kx] / 16;
              activation += pixel * kernels[(ky * 3 + kx) * filters + channel];
            }
          }
          pooled[poolIndex + channel] += Math.max(activation, 0) / 4;
        }
      }
    }

    const scores = classBias.slice();
    for (let feature = 0; feature < pooled.length; feature++) {
      for (let label = 0; label < scores.length; label++) {
        scores[label] += pooled[feature] * classifier[feature * scores.length + label];
      }
    }
    const maximum = Math.max(...scores);
    const exponents = scores.map(score => Math.exp(score - maximum));
    const total = exponents.reduce((sum, value) => sum + value, 0);
    return exponents.map((value, label) => ({ label, probability: value / total }))
      .sort((a, b) => b.probability - a.probability);
  }

  window.VisionModel = { samples, info, predict };
})();
