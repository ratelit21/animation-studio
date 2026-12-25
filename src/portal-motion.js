// Bounded to the entry↔desk portal. Rest and tablet keep their authored DPR.
const MOTION_PIXELS = 1_700_000;
const MAX_PORTAL_DT = .05;

export function portalPixelRatio(width, height, deviceRatio, moving, scale = 1, maxDimension = Infinity) {
  const normal = Math.min(deviceRatio || 1, width <= 700 ? 2 : 1.6);
  const safe = Math.min(normal, maxDimension / Math.max(width, height));
  if (!moving) return safe;
  // CSS DPR1 is not a quality floor: a large CSS viewport still needs a cap.
  return Math.min(safe, Math.sqrt(MOTION_PIXELS / (width * height))) * scale;
}

export function createPortalClock() {
  let previous = null;
  return {
    reset() { previous = null; },
    // The first submitted frame establishes the route clock, excluding the
    // trusted gesture/audio work. A stall may extend the walk, never catch up.
    tick(time) {
      const dt = previous === null ? 0 : Math.min(MAX_PORTAL_DT, Math.max(0, (time - previous) / 1000));
      previous = time;
      return dt;
    },
  };
}

function hermite(a, b, da, db, length, t) {
  return a + (b - a) * t * t * (3 - 2 * t)
    + length * (da * t * (1 - t) ** 2 - db * t * t * (1 - t));
}

// One common derivative at the authored midpoint; sign-limited scalar slopes
// keep FOV/shift within each pair of anchors, without a second easing stop.
export function createPortalLens(entry, mid, desk, knot) {
  const shots = [entry, mid, desk], lengths = [knot, 1 - knot];
  const fields = ['fov', 'shiftX', 'shiftY'];
  const curves = fields.map(key => {
    const values = shots.map(shot => shot[key]);
    const a = (values[1] - values[0]) / lengths[0];
    const b = (values[2] - values[1]) / lengths[1];
    return { values, slopes: [a, a * b > 0 ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0, b] };
  });
  // Align quaternion signs, then interpolate in their common hemisphere.
  // Normalized cubic Hermite has a shared tangent on S³ at the midpoint.
  const rotations = shots.map(shot => {
    const q = shot.quaternion;
    return [q.x, q.y, q.z, q.w];
  });
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  for (let i = 1; i < rotations.length; i++) {
    if (dot(rotations[i - 1], rotations[i]) < 0) rotations[i] = rotations[i].map(v => -v);
  }
  const secants = lengths.map((length, i) => rotations[i].map((v, j) => (rotations[i + 1][j] - v) / length));
  const tangents = [secants[0], secants[0].map((v, j) =>
    (v * lengths[1] + secants[1][j] * lengths[0]) / (lengths[0] + lengths[1])), secants[1]]
    .map((v, i) => {
      const radial = dot(v, rotations[i]);
      return v.map((x, j) => x - radial * rotations[i][j]);
    });
  const q = [0, 0, 0, 1];
  return function sample(t, out) {
    const i = t <= knot ? 0 : 1, length = lengths[i];
    const u = (t - (i ? knot : 0)) / length;
    for (let j = 0; j < fields.length; j++) {
      const { values, slopes } = curves[j];
      out[fields[j]] = hermite(values[i], values[i + 1], slopes[i], slopes[i + 1], length, u);
    }
    for (let j = 0; j < 4; j++) q[j] = hermite(rotations[i][j], rotations[i + 1][j], tangents[i][j], tangents[i + 1][j], length, u);
    out.quaternion.set(...q).normalize();
  };
}
