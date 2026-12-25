import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createFreePaintSurface, DRAWING_PAPER } from './free-paint-surface.js';
import { PEN_DISPLAY, EDITOR, DRAW_UV } from './pen-display-geometry.js';

// The LCD texture supplies the document surround. The native controls are
// projected onto its physical side regions by the scene, without fake metadata.
function editorTexture() {
  const { width, height, artRect: a } = EDITOR;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const text = (value, x, y, size = 14, color = '#b1b8b2') => {
    c.font = `${size}px ui-monospace, Menlo, monospace`; c.fillStyle = color; c.fillText(value, x, y);
  };
  box(0, 0, width, height, '#303635');
  box(0, 0, width, 33, '#1d2425'); box(0, 32, width, 1, '#606965');
  text('ATELIER  /  FREE DRAWING', 22, 22, 16, '#e1e2d7');
  text('LOCAL DOCUMENT', 1225, 22, 14);
  box(a.x - 7, a.y - 5, a.w + 14, a.h + 10, '#191f20');
  box(a.x, a.y, a.w, a.h, DRAWING_PAPER);
  for (const x of [a.x - 17, a.x + a.w + 17]) for (const y of [a.y + 18, a.y + a.h - 18]) {
    box(x - 5, y, 11, 1, '#b18a6c'); box(x, y - 5, 1, 11, '#b18a6c');
  }
  // Subtle measured ticks outside the sheet establish a CAD-like work surface.
  for (let y = a.y + 40; y < a.y + a.h - 20; y += 20) box(a.x - 15, y, y % 100 === 82 ? 8 : 4, 1, '#65716b');
  box(0, 768, width, 42, '#1d2425'); box(0, 768, width, 1, '#606965');
  text('FREEHAND', 22, 794); text('PAPER / WARM WHITE', 1158, 794);
  const texture = new THREE.CanvasTexture(canvas); texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return { texture };
}

export async function buildTablet(world) {
  const papers = world.primitiveOwners.get('GFX_display');
  if (papers?.length !== 1 || !papers[0].material?.emissiveMap) throw new Error('Missing authored GFX display or UI');
  const paper = papers[0], material = paper.material;
  const { width, height, artRect } = EDITOR;
  const surface = createFreePaintSurface(artRect.w, artRect.h);
  const ink = new THREE.CanvasTexture(surface.canvas);
  ink.flipY = false; ink.colorSpace = THREE.SRGBColorSpace;
  ink.generateMipmaps = false; ink.minFilter = THREE.LinearFilter;
  const editor = editorTexture();
  // Measure the real authored plane, independently of the drawing UV or DOM.
  const positions = paper.geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const planeY = vertex.fromBufferAttribute(positions, 0).y;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    minX = Math.min(minX, vertex.x); maxX = Math.max(maxX, vertex.x);
    minZ = Math.min(minZ, vertex.z); maxZ = Math.max(maxZ, vertex.z);
  }
  const glassCorner = (u, v) => paper.localToWorld(new THREE.Vector3(
    THREE.MathUtils.lerp(minX, maxX, u), planeY, THREE.MathUtils.lerp(maxZ, minZ, v)));
  const uniforms = { tabletInk: { value: ink }, tabletEditor: { value: editor.texture } };
  const prior = material.onBeforeCompile, priorKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => priorKey + '|free-drawing-lcd-v1';
  material.onBeforeCompile = function(shader, renderer) {
    prior.call(this, shader, renderer); Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tabletInk, tabletEditor;
    `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance = emissive * texture2D(tabletEditor, vEmissiveMapUv).rgb;
      vec2 a = (vEmissiveMapUv - vec2(${artRect.x / width}, ${artRect.y / height})) / vec2(${artRect.w / width}, ${artRect.h / height});
      if (all(greaterThanEqual(a, vec2(0.))) && all(lessThanEqual(a, vec2(1.)))) {
        vec4 pigment = texture2D(tabletInk, a);
        vec3 page = vec3(${new THREE.Color(DRAWING_PAPER).toArray().join(',')});
        totalEmissiveRadiance = emissive * mix(page, pigment.rgb, pigment.a);
      }
    `);
  };
  material.needsUpdate = true;
  const {left,right,bottom,top}=DRAW_UV;
  function logicalUV(hitUv){
    if (!hitUv)return null;
    const u=(hitUv.x-left)/(right-left),v=((1-hitUv.y)-bottom)/(top-bottom);
    if(u< -1e-8||v< -1e-8||u>1+1e-8||v>1+1e-8)return null;
    return new THREE.Vector2(THREE.MathUtils.clamp(u,0,1),THREE.MathUtils.clamp(v,0,1));
  }
  function pointLocal(u,v){
    const U=THREE.MathUtils.lerp(left,right,u),V=THREE.MathUtils.lerp(bottom,top,v);
    return new THREE.Vector3((U-.5)*PEN_DISPLAY.width,PEN_DISPLAY.nibGap,(.5-V)*PEN_DISPLAY.height);
  }
  const pointWorld=(u,v)=>paper.localToWorld(pointLocal(u,v));
  const penAnchor=new THREE.Group();penAnchor.visible=false;paper.add(penAnchor);
  const graphite=new THREE.MeshPhysicalMaterial({color:'#132438',roughness:.57,metalness:.12,specularIntensity:.51,envMapIntensity:.30});
  const rubber=new THREE.MeshPhysicalMaterial({color:'#111c29',roughness:.89,specularIntensity:.29,envMapIntensity:.25});
  const nib=new THREE.MeshStandardMaterial({color:'#3c4656',roughness:.55,metalness:.02});
  const trim=new THREE.MeshStandardMaterial({color:'#566477',roughness:.38,metalness:.51});
  const axis=new THREE.Vector3(.58,.65,.49).normalize();
  penAnchor.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const component=(geometry,material,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);
    mesh.userData.ignoreHit=true;penAnchor.add(mesh);return mesh;
  };
  const lathe=(profile,material)=>component(new THREE.LatheGeometry(
    profile.map(([y,r])=>new THREE.Vector2(r,y)),36),material);
  // Only the replaceable polymer point occupies the first millimetres.
  lathe([[0,0],[.00005,.00019],[.003,.00065],[.006,.00102],[.0085,.00111],[.0085,0]],nib);
  lathe([[.0076,0],[.0076,.00131],[.009,.00148],[.013,.00247],[.018,.00405],
    [.023,.00508],[.026,.0055],[.028,.00562],[.028,0]],graphite);
  lathe([[.0255,0],[.0255,.00556],[.0265,.00568],[.0273,.00565],[.0274,0]],trim);
  const grip=[[.0275,0],[.0275,.00555],[.032,.0058]];
  // Microscopic circumferential ridges are one mesh, not separate draw calls.
  for(let i=0;i<24;i++){
    const y=.033+i*.00138,r=.00582+i*.000016;
    grip.push([y,r],[y+.00043,r+.00008],[y+.00104,r]);
  }
  grip.push([.067,.00624],[.069,.00616],[.069,0]);
  lathe(grip,rubber);
  lathe([[.0685,0],[.0685,.00619],[.073,.00628],[.098,.00619],[.116,.00591],
    [.129,.00538],[.140,.00451],[.147,.00380],[.1511,.00321],[.1514,0]],graphite);
  lathe([[.1494,0],[.1494,.00342],[.1500,.00341],[.15045,.00335],[.15055,0]],trim);
  lathe([[.1505,0],[.1505,.00335],[.15155,.00319],[.1524,.00286],[.15292,.00211],[.153,0]],rubber);
  const keyMat=new THREE.MeshPhysicalMaterial({color:'#3c526b',roughness:.53,metalness:.08,specularIntensity:.58,envMapIntensity:.25});
  const upper=new THREE.Vector3(0,1,0).applyQuaternion(penAnchor.quaternion.clone().invert());
  upper.y=0;upper.normalize();
  const heading=Math.atan2(upper.x,upper.z);
  for(const [y,length,depth] of [[.0565,.009,.00613],[.0670,.010,.00626]]){
    const button=component(new RoundedBoxGeometry(.0050,length,.0016,2,.00068),
      keyMat,upper.x*depth,y,upper.z*depth);button.rotation.y=heading;
  }
  let active = false, penPoint = null, uploaded = surface.version;
  function update() {
    let changed = false;
    if (uploaded !== surface.version) { ink.needsUpdate = true; uploaded = surface.version; changed = true; }
    return changed;
  }
  return {
    paper, logicalUV, pointWorld, glassCorner,
    setActive(value) {
      active = Boolean(value);
      if (!active) { surface.end(); penAnchor.visible = false; penPoint = null; }
    },
    movePen(point) {
      penPoint = active && point ? point : null; penAnchor.visible = Boolean(penPoint);
      if (penPoint) penAnchor.position.copy(pointLocal(point.x, point.y));
    },
    beginStroke: (point, input) => active && surface.begin(point, input),
    stroke: (point, input) => active && surface.extend(point, input),
    breakStroke: () => surface.breakLine(),
    endStroke: () => surface.end(),
    setDrawingTool: value => surface.setTool(value),
    setDrawingColor: value => surface.setColor(value),
    setDrawingSize: value => surface.setSize(value),
    undoDrawing: () => surface.undo(), redoDrawing: () => surface.redo(),
    clearDrawing: () => surface.clear(), exportDrawing: () => surface.exportPNG(),
    update,
    inspectTip() {
      if (!penPoint) return null;
      return { uv: [penPoint.x, penPoint.y], planeGap: penAnchor.position.y,
        world: paper.localToWorld(penAnchor.position.clone()).toArray() };
    },
    get state() { return surface.state; },
  };
}
