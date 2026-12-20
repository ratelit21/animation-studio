// The only writer of reveal pixels. No timers, progress thresholds or animation frames.
export function createInkSurface(width, height, artworkAlpha) {
  const dose = new Float32Array(width * height);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const radius = 10;
  let covered = 0;
  const total = artworkAlpha.reduce((sum, alpha) => sum + alpha / 255, 0) || 1;
  const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  function stroke(from, to) {
    const ax = from.x * width, ay = (1 - from.y) * height;
    const bx = to.x * width, by = (1 - to.y) * height;
    const distance = Math.hypot(bx - ax, by - ay);
    if (distance < .05 || distance > width * .23) return false;
    const steps = Math.ceil(distance / 3), stepDose = distance / steps / radius;
    for (let step = 1; step <= steps; step++) {
      const cx = ax + (bx - ax) * step / steps, cy = ay + (by - ay) * step / steps;
      for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(height - 1, Math.ceil(cy + radius)); y++) {
        for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(width - 1, Math.ceil(cx + radius)); x++) {
          const r = Math.hypot(x + .5 - cx, y + .5 - cy) / radius;
          if (r >= 1) continue;
          const i = y * width + x, p = i * 4;
          const oldColor = pixels[p + 1] / 255, oldLine = pixels[p] / 255;
          dose[i] = Math.min(5, dose[i] + stepDose * (1 - r * r));
          pixels[p] = Math.round(smooth(dose[i] / .75) * 255);
          pixels[p + 1] = Math.round(smooth((dose[i] - 1.6) / 2.8) * 255);
          pixels[p + 3] = 255;
          covered += ((pixels[p] / 255 - oldLine) * .28 + (pixels[p + 1] / 255 - oldColor) * .72) * artworkAlpha[i] / 255;
        }
      }
    }
    return true;
  }
  return {
    pixels, stroke,
    reset() { dose.fill(0); pixels.fill(0); covered = 0; },
    get progress() { return Math.max(0, Math.min(1, covered / total)); },
    hint() {
      // A local destination for the pen; moving there never paints by itself.
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (artworkAlpha[i] > 0 && pixels[i * 4 + 1] < 255) return { x: (x + .5) / width, y: 1 - (y + .5) / height };
      }
      return { x: .5, y: .5 };
    },
  };
}
