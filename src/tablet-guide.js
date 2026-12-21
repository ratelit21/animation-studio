// Deterministic working-sheet guides. Shader art UV is y-down (flipY=false);
// surface.hint() and logical strokes are y-up. Reticle uniforms use shader UV.

const TILE = 32;
const SAMPLE = 4;
const UNPAINTED = 245;

function adaptiveHalf(coord, base) {
  const room = Math.min(coord, 1 - coord);
  return Math.max(.018, Math.min(base, room + .02));
}

export function remainingPatch(pixels, width, height, channel, coverage, hint, alpha) {
  if (!(coverage >= .90) || coverage >= 1 || !pixels || width < 1 || height < 1) return null;
  const cols = Math.ceil(width / TILE);
  const rows = Math.ceil(height / TILE);
  const remain = new Float64Array(cols * rows);
  const hits = new Int32Array(cols * rows);
  const samples = [];

  for (let ty = 0; ty < rows; ty++) {
    const y0 = ty * TILE, y1 = Math.min(height, y0 + TILE);
    for (let tx = 0; tx < cols; tx++) {
      const x0 = tx * TILE, x1 = Math.min(width, x0 + TILE);
      for (let y = y0; y < y1; y += SAMPLE) {
        for (let x = x0; x < x1; x += SAMPLE) {
          const iPix = y * width + x;
          if (alpha && !alpha[iPix]) continue;
          const value = pixels[iPix * 4 + channel];
          if (value >= UNPAINTED) continue;
          const mass = (UNPAINTED - value) / UNPAINTED;
          const i = ty * cols + tx;
          remain[i] += mass;
          hits[i] += 1;
          samples.push({ x, y, i, mass });
        }
      }
    }
  }

  let x, y;
  if (samples.length) {
    const seen = new Uint8Array(cols * rows);
    const clusterOf = new Int32Array(cols * rows);
    clusterOf.fill(-1);
    const stack = [];
    let bestId = -1, bestMass = 0, clusterId = 0;
    for (let start = 0; start < remain.length; start++) {
      if (seen[start] || hits[start] <= 0) continue;
      let mass = 0;
      stack.push(start);
      seen[start] = 1;
      clusterOf[start] = clusterId;
      while (stack.length) {
        const i = stack.pop();
        const tx = i % cols, ty = (i / cols) | 0;
        mass += remain[i];
        if (tx > 0) {
          const left = i - 1;
          if (!seen[left] && hits[left] > 0) { seen[left] = 1; clusterOf[left] = clusterId; stack.push(left); }
        }
        if (tx + 1 < cols) {
          const right = i + 1;
          if (!seen[right] && hits[right] > 0) { seen[right] = 1; clusterOf[right] = clusterId; stack.push(right); }
        }
        if (ty > 0) {
          const up = i - cols;
          if (!seen[up] && hits[up] > 0) { seen[up] = 1; clusterOf[up] = clusterId; stack.push(up); }
        }
        if (ty + 1 < rows) {
          const down = i + cols;
          if (!seen[down] && hits[down] > 0) { seen[down] = 1; clusterOf[down] = clusterId; stack.push(down); }
        }
      }
      if (bestId < 0 || mass > bestMass) { bestId = clusterId; bestMass = mass; }
      clusterId += 1;
    }

    let n = 0, sx = 0, sy = 0;
    for (const sample of samples) {
      if (clusterOf[sample.i] !== bestId) continue;
      n += 1;
      sx += sample.x + .5;
      sy += sample.y + .5;
    }
    const cx = sx / n, cy = sy / n;
    let chosen = null, bestDist = Infinity;
    for (const sample of samples) {
      if (clusterOf[sample.i] !== bestId) continue;
      const dx = sample.x + .5 - cx, dy = sample.y + .5 - cy;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) { bestDist = dist; chosen = sample; }
    }
    x = (chosen.x + .5) / width;
    y = (chosen.y + .5) / height;
  } else {
    const point = typeof hint === 'function' ? hint() : hint;
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      x = point.x;
      y = 1 - point.y;
    } else {
      return null;
    }
  }

  return { x, y, hw: adaptiveHalf(x, .052), hh: adaptiveHalf(y, .044) };
}

export const GUIDE_COMMON = `
      uniform float tabletGuide,tabletPhase;
      uniform vec4 tabletTarget;
      float pencilHatch(vec2 a){
        vec2 p=a*vec2(480.,720.);
        float band=abs(fract((p.x*.78+p.y)*.078)-.5);
        float stroke=1.-smoothstep(.055,.19,band);
        float skip=smoothstep(.16,.38,abs(fract((p.x-p.y*.42)*.034)-.5));
        return stroke*(.42+.58*skip);
      }
      float registerMarks(vec2 a,vec2 c,vec2 halfSize){
        vec2 q=abs(a-c);
        float thick=.0026;
        float armX=min(.022,halfSize.x*.55);
        float armY=min(.020,halfSize.y*.55);
        float vBar=1.-smoothstep(thick,thick*2.1,abs(q.x-halfSize.x));
        float hBar=1.-smoothstep(thick,thick*2.1,abs(q.y-halfSize.y));
        float vArm=vBar*step(halfSize.y-armY,q.y)*step(q.y,halfSize.y+thick);
        float hArm=hBar*step(halfSize.x-armX,q.x)*step(q.x,halfSize.x+thick);
        return max(vArm,hArm);
      }
`;

export const GUIDE_APPLY = `
          if(tabletOpen>.5 && tabletGuide>.5){
            float inkAmt=max(photoInk,traced*.92);
            if(tabletPhase<.5){
              float drawnInk=clamp(max(photoInk*1.78,traced*.97),0.,1.);
              vec3 graphite=mix(page,vec3(.078,.072,.070),drawnInk);
              vec3 ghost=mix(page,vec3(.50,.51,.52),inkAmt*.52);
              float cover=stage.r;
              float unfinished=1.-cover;
              float hatch=pencilHatch(a);
              vec3 paperTone=mix(ghost,vec3(.73,.77,.79),.36*unfinished);
              paperTone=mix(paperTone,vec3(.36,.40,.44),hatch*.54*unfinished);
              art=mix(paperTone,graphite,cover);
            }else{
              float unfinished=1.-stage.g;
              float hatch=pencilHatch(a);
              vec3 marked=mix(art,vec3(.73,.77,.79),.30*unfinished);
              marked=mix(marked,vec3(.34,.38,.42),hatch*.52*unfinished);
              art=mix(art,marked,unfinished);
            }
          }
`;

export const GUIDE_RETICLE = `
          if(tabletOpen>.5 && tabletGuide>.5 && tabletTarget.z>0. && tabletTarget.w>0.){
            float pending=1.-(tabletPhase<.5?stage.r:stage.g);
            float vis=smoothstep(.035,.22,pending);
            float marks=registerMarks(a,tabletTarget.xy,tabletTarget.zw);
            vec2 d=abs(a-tabletTarget.xy);
            float hx=1.-smoothstep(.018,.024,d.x);
            float hy=1.-smoothstep(.0036,.0052,d.y);
            float bar=hx*hy;
            art=mix(art,vec3(.15,.16,.17),marks*.58*vis);
            art=mix(art,vec3(.12,.13,.14),bar*vis*.80);
          }
`;
