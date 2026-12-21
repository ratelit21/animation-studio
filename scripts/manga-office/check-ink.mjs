import assert from 'node:assert/strict';
import { createInkSurface } from '../../src/ink-surface.js';
const w=120,h=108;
const a=new Uint8Array(w*h);
for(let y=10;y<h-10;y++)for(let x=28;x<w-28;x++)a[y*w+x]=255;
const s=createInkSurface(w,h,a,{radius:12});
const p=(x,y)=>({x:x/w,y:1-y/h});
assert.equal(s.phase,'outline');
assert.equal(s.progress,0);
assert.equal(s.stroke(p(34,24),p(34,24)),false);
assert.equal(s.stroke(p(0,0),p(110,108)),false);
assert.equal(s.stroke(p(34,24),p(53,24)),true);
assert(s.line>0&&s.line<.4);
assert.equal(s.color,0);
assert.equal(s.pixels[(80*w+75)*4],0);
const first=s.pixels.slice();s.hint();assert.deepEqual(s.pixels,first);
function cover(phase){
  for(let y=8;y<=h-8&&s.phase===phase;y+=8){
    for(let x=20;x<100&&s.phase===phase;x+=16)
      s.stroke(p(x,y),p(x+16,y));
  }
}
cover('outline');
assert.equal(s.phase,'color');assert.equal(s.line,1);assert.equal(s.color,0);
for(let i=0;i<a.length;i++) if(a[i]){assert.equal(s.pixels[i*4],255);assert.equal(s.pixels[i*4+1],0);}
s.stroke(p(34,24),p(53,24));assert(s.color>0&&s.color<.4);
cover('color');
assert.equal(s.phase,'ready');assert.equal(s.line,1);assert.equal(s.color,1);
for(let i=0;i<a.length;i++) if(a[i])assert.equal(s.pixels[i*4+1],255);
s.reset();assert.equal(s.phase,'outline');assert.equal(s.line,0);assert.equal(s.color,0);assert(s.pixels.every(p=>p===0));
console.log('PASS: independent full outline; no color before boundary; local faster brush; exact alpha coverage; full color; reset');
