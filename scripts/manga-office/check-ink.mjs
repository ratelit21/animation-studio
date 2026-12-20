import assert from 'node:assert/strict';
import {createInkSurface} from '../../src/ink-surface.js';
const w=120,h=180,alpha=new Uint8Array(w*h).fill(255),ink=createInkSurface(w,h,alpha);
const p=(x,y)=>(y*w+x)*4;
assert.equal(ink.phase,'ink');assert.equal(ink.progress,0);
const before=ink.pixels.slice();ink.hint();assert.deepEqual(ink.pixels,before);
assert.equal(ink.stroke({x:.4,y:.5},{x:.4,y:.5}),false);
assert.equal(ink.stroke({x:0,y:0},{x:1,y:1}),false);
ink.stroke({x:.4,y:.5},{x:.46,y:.5});
assert(ink.pixels[p(52,90)]>0);assert.equal(ink.pixels[p(10,15)],0);
for(let i=0;i<30;i++)ink.stroke({x:.4,y:.5},{x:.46,y:.5});
assert.equal(ink.phase,'ink');assert(ink.pixels.every((x,i)=>i%4!==1||x===0),'no color in the entire first stage');
const snapshot=ink.pixels.slice(),progress=ink.progress;
ink.hint();assert.deepEqual(ink.pixels,snapshot);assert.equal(ink.progress,progress);
function cover(stage){
  for(let y=0;y<=h&&ink.phase===stage;y+=4)
    for(let x=0;x<w&&ink.phase===stage;x+=4)ink.stroke({x:x/w,y:1-y/h},{x:(x+4)/w,y:1-y/h});
}
cover('ink');assert.equal(ink.phase,'color');assert.equal(ink.progress,.5);
assert(ink.pixels.every((x,i)=>i%4!==0||x===255),'complete line before color');
assert(ink.pixels.every((x,i)=>i%4!==1||x===0),'stage transition never paints color');
ink.stroke({x:.4,y:.5},{x:.46,y:.5});assert(ink.pixels[p(52,90)+1]>0);assert.equal(ink.pixels[p(10,15)+1],0);
cover('color');assert.equal(ink.phase,'ready');assert.equal(ink.progress,1);
assert(ink.pixels.every((x,i)=>i%4===2||x===255));
ink.reset();assert.equal(ink.phase,'ink');assert.equal(ink.progress,0);assert(ink.pixels.every(x=>x===0));
console.log('PASS: local ink, no color until full contour, separate color, idle, hint, reset, completion');
