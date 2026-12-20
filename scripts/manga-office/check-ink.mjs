import assert from 'node:assert/strict';
import { createInkSurface } from '../../src/ink-surface.js';
const w=120,h=180,alpha=new Uint8Array(w*h).fill(255),ink=createInkSurface(w,h,alpha);
assert.equal(ink.progress,0);
const before=ink.pixels.slice();ink.hint();assert.deepEqual(ink.pixels,before,'hint must not draw');
assert.equal(ink.stroke({x:.4,y:.5},{x:.4,y:.5}),false);
assert.equal(ink.stroke({x:0,y:0},{x:1,y:1}),false,'disconnected strokes must not bridge');
ink.stroke({x:.4,y:.5},{x:.46,y:.5});
const center=(90*w+52)*4,far=(15*w+10)*4;
assert(ink.pixels[center]>0,'gesture produces local line');assert.equal(ink.pixels[center+1],0,'first pass is line only');
assert.equal(ink.pixels[far],0,'unvisited region stays empty');
for(let i=0;i<30;i++)ink.stroke({x:.4,y:.5},{x:.46,y:.5});
assert(ink.pixels[center+1]>0,'repeated local passes produce color');assert.equal(ink.pixels[far+1],0);
const snapshot=ink.pixels.slice(),progress=ink.progress;
for(let i=0;i<100;i++){void ink.progress;ink.hint();}
assert.deepEqual(ink.pixels,snapshot);assert.equal(ink.progress,progress,'idle does not draw');
ink.reset();assert.equal(ink.progress,0);assert(ink.pixels.every(x=>x===0));
// Complete coverage through actual small local strokes, never a global reveal method.
for(let pass=0;pass<14;pass++)for(let y=0;y<=h;y+=5)for(let x=0;x<w;x+=5){
  ink.stroke({x:x/w,y:1-y/h},{x:(x+5)/w,y:1-y/h});
}
assert(ink.progress>=.9995,`completion reachable with local strokes: ${ink.progress}`);
console.log(JSON.stringify({ink:'PASS',completion:ink.progress,checks:['blank','local line before color','no long bridge','idle','hint','reset','reachable completion']}));
