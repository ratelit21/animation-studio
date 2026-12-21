// A physical pass is local. The only phase boundary seals the last anti-aliased
// fragments of a >=99% covered pass; the same stroke never writes both layers.
export function createInkSurface(width, height, artworkAlpha, { radius = 37 } = {}) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const total = artworkAlpha.reduce((sum, a) => sum + a / 255, 0) || 1;
  let outline = 0, color = 0, phase = 'outline';
  const inside = p => p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  function stroke(from, to) {
    if (phase === 'ready' || !inside(from) || !inside(to)) return false;
    const ax = from.x * width, ay = (1 - from.y) * height;
    const bx = to.x * width, by = (1 - to.y) * height;
    const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy;
    // The pointer path establishes continuity. Rasterize even a fast sweep
    // as one capsule in the channel selected at the start of this segment.
    if (!Number.isFinite(d2) || d2 < .01) return false;
    const channel = phase === 'outline' ? 0 : 1;
    const left = Math.max(0, Math.floor(Math.min(ax,bx) - radius));
    const right = Math.min(width - 1, Math.ceil(Math.max(ax,bx) + radius));
    const top = Math.max(0, Math.floor(Math.min(ay,by) - radius));
    const bottom = Math.min(height - 1, Math.ceil(Math.max(ay,by) + radius));
    let delta = 0;
    for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
      const i = y * width + x;
      if (!artworkAlpha[i]) continue;
      const vx = x + .5 - ax, vy = y + .5 - ay;
      const t = Math.max(0, Math.min(1, (vx * dx + vy * dy) / d2));
      const qx = vx - t * dx, qy = vy - t * dy;
      const d = (qx * qx + qy * qy) / (radius * radius);
      if (d>=1) continue;
      const soft = Math.min(1, (1 - d) / .31);
      const value = Math.round(soft * soft * (3 - 2 * soft) * 255);
      const k = i * 4 + channel, previous = pixels[k];
      if (value<=previous) continue;
      pixels[k]=value;
      pixels[i * 4 + 3]=255;
      delta += (value - previous) / 255 * artworkAlpha[i] / 255;
    }
    if (!delta) return false;
    if (channel===0) outline += delta / total; else color += delta / total;
    // At most the last <1% of almost-complete feathered pixels is sealed. A
    // stopped pen never advances either pass, and the next channel stays zero.
    if ((channel===0 ? outline : color) >= .992) {
      for (let i=0;i<artworkAlpha.length;i++) if (artworkAlpha[i]) {
        pixels[i*4+channel]=255;
        pixels[i*4+3]=255;
      }
      if(channel===0){outline=1;phase='color';} else {color=1;phase='ready';}
    }
    return true;
  }
  return {
    pixels, stroke,
    reset(){pixels.fill(0);outline=color=0;phase='outline';},
    get phase(){return phase;},
    get line(){return outline;},
    get color(){return color;},
    get progress(){return phase==='outline'?outline:color;},
    hint(){
      const channel=phase==='outline'?0:1;
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const i=y*width+x;
        if(artworkAlpha[i] && pixels[i*4+channel]<245) return {x:(x+.5)/width,y:1-(y+.5)/height};
      }
      return {x:.5,y:.5};
    },
  };
}
