// Settled tablet cameras are square to the authored glass. Use a conservative
// inscribed rectangle, never the outer bounding box of a skewed projection.
// These coordinates come only from the scene's independent physical quads.
export function layoutTabletScreen({ glassQuad, artQuad, viewport }, chromeBottom = 0) {
  if (![glassQuad, artQuad].every(quad => quad?.length === 4 && quad.every(p =>
    Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && Math.abs(p.z) <= 1))) return null;
  const [tl, tr, br, bl] = glassQuad;
  const inset = 8;
  const left = Math.max(tl.x, bl.x, viewport.left) + inset;
  const right = Math.min(tr.x, br.x, viewport.right) - inset;
  // The sheet's working edges also clear the authored LCD title/footer strips.
  // The rectangles describe available space, not an opaque panel's height.
  const top = Math.max(Math.min(...artQuad.map(p => p.y)),
    Math.max(tl.y, tr.y, viewport.top, chromeBottom) + inset);
  const bottom = Math.min(Math.max(...artQuad.map(p => p.y)),
    Math.min(br.y, bl.y, viewport.bottom) - inset);
  const artLeft = Math.min(...artQuad.map(p => p.x));
  const artRight = Math.max(...artQuad.map(p => p.x));
  const leftWidth = Math.min(160, artLeft - inset - left);
  const rightWidth = Math.min(160, right - artRight - inset);
  if (Math.min(leftWidth, rightWidth) < 52 || bottom - top < 160) return null;
  const rect = (x, width) => ({ x, y: top, width, height: bottom - top });
  return {
    left: rect(artLeft - inset - leftWidth, leftWidth),
    right: rect(artRight + inset, rightWidth),
    compact: Math.min(leftWidth, rightWidth) < 100,
    short: bottom - top < 330,
  };
}
