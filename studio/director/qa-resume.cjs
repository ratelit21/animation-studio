'use strict';
// Run from repository root: node studio/director/qa-resume.cjs URL OUT [1440|390]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs=require('node:fs/promises'),p=require('node:path'),cp=require('node:child_process');
const base=new URL(process.argv[2]||'http://127.0.0.1:4195/'),out=process.argv[3]||'.project/evidence/g5/qa';
if(base.hostname!=='127.0.0.1')throw Error('Local QA only');
function pixels(f){return cp.execFileSync('/opt/homebrew/bin/magick',[f,'-alpha','off','-colorspace','sRGB','-depth','8','rgb:-'],{maxBuffer:6e6})}
function diff(a,b){if(a.length!==b.length)throw Error('Crop changed');let px=0,large=0;for(let i=0;i<a.length;i+=3){let d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));if(d>=3)px++;if(d>=12)large++}return {changed:px,large,total:a.length/3}}
async function run(browser,w,h){
 const phone=w<700, ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone,deviceScaleFactor:1});
 let page=await ctx.newPage(), cdp=await ctx.newCDPSession(page), steps=[], errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 let get=()=>page.evaluate(()=>window.__atelier.inspect()), wait=view=>page.waitForFunction(v=>window.__atelier?.inspect().view===v&&!window.__atelier.inspect().transition,view,{timeout:15000});
 const act=async k=>{const el=page.locator('[data-action="'+k+'"]');return phone?el.tap():el.click()};
 const tap=async (x,y)=>phone?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1}]});
 let corners,clip, active;
 const point=(u,v)=>({x:corners[0].x+u*(corners[1].x-corners[0].x),y:corners[0].y+v*(corners[1].y-corners[0].y)});
 async function down(co){active=true;if(phone)await touch('touchStart',co.x,co.y);else {await page.mouse.move(co.x,co.y);await page.mouse.down()}}
 async function mv(co){if(phone)await touch('touchMove',co.x,co.y);else await page.mouse.move(co.x,co.y)}
 async function up(){active=false;if(phone)await touch('touchEnd');else await page.mouse.up()}
 async function line(u,v,x,y){const a=point(u,v),b=point(x,y);await down(a);try{for(let i=1;i<=13;i++)await mv({x:a.x+(b.x-a.x)*i/13,y:a.y+(b.y-a.y)*i/13})}finally{await up()}}
 async function cover(phase){await down(point(.003,.003));try{for(let row=0;row<=26;row++){for(let j=0;j<=9;j++)await mv(point(row%2?1-j/9:j/9,row/26));if((await get()).art.phase!==phase)break}}finally{await up()}await page.waitForTimeout(430)}
 async function snap(tag,{parkPen=true}={}){if(parkPen&&!phone)await page.mouse.move(2,2);await page.waitForTimeout(140);const name=p.join(out,w+'-'+tag+'.png');await page.screenshot({path:name,clip,timeout:14000});return {image:pixels(name),art:(await get()).art}}
 function record(id,ok,e){steps.push({id,ok,e});if(!ok)console.error(w,id,JSON.stringify(e));}
 async function returnTablet(physical){await act('lookUp');await wait('desk');if(physical){const t=(await get()).targets.find(x=>x.kind==='tablet'&&x.x>0&&x.y>0&&x.x<w&&x.y<h);if(!t)throw Error('Primary tablet not in frame');await tap(t.x,t.y)}else await act('lookDown');await wait('tablet');}
 function preserve(id,b,a){const d=diff(b.image,a.image), keys=['phase','line','color'];record(id,keys.every(k=>a.art[k]===b.art[k])&&d.changed<=7,{d, before:b.art,after:a.art});}
 function improves(id,b,a,k){const d=diff(b.image,a.image);record(id,b.art[k]<a.art[k]&&d.changed>85&&d.large>20,{d,before:b.art,after:a.art});}
 try {
  await page.goto(base.href);await wait('entry');await act('enter');await wait('desk');await act('lookDown');await wait('tablet');
  corners=(await get()).artCorners;const [a,b]=corners;clip={x:Math.ceil(a.x)+4,y:Math.ceil(a.y)+4,width:Math.floor(b.x-a.x)-8,height:Math.floor(b.y-a.y)-8};
  await line(.20,.25,.78,.26);
  const a1=await snap('outline-part');record('partial-outline',a1.art.line>0&&a1.art.line<.4&&a1.art.color===0,a1.art);
  await returnTablet(true);const b1=await snap('outline-reopen');preserve('partial-outline-preserved',a1,b1);
  // The first point after a confirmed exit/reentry starts a new stroke:
  // connecting it to the old pen location would paint across an untouched area.
  if(phone)await tap(point(.87,.75).x,point(.87,.75).y);
  else await page.mouse.move(point(.87,.75).x,point(.87,.75).y);
  const resumedStart=await snap('new-mark-does-not-bridge');
  if(!phone)preserve('reopen-first-point-does-not-bridge',b1,resumedStart);
  else {
   const q=point(.87,.75);
   let away=0;
   for(let j=0;j<b1.image.length;j+=3){
    const x=clip.x+(j/3)%clip.width,y=clip.y+Math.floor(j/3/clip.width);
    if(Math.hypot(x-q.x,y-q.y)>35&&Math.max(...[0,1,2].map(k=>Math.abs(b1.image[j+k]-resumedStart.image[j+k])))>=3)away++;
   }
   record('reopen-first-point-does-not-bridge',away<=7&&resumedStart.art.color===0,{pixelsBeyondDab:away,d:diff(b1.image,resumedStart.image)});
  }

  if(!phone){
   for(let i=0;i<13;i++) {let q=point(.15+.05*i,.74);await page.mouse.move(q.x,q.y);}
   const hover=await snap('outline-hover-resumed');improves('desktop-hover-after-reopen',resumedStart,hover,'line');
  }
  await line(.19,.62,.81,.65);const c1=await snap('outline-resumed');improves('partial-outline-resumed',b1,c1,'line');
  // Each jump is a real one-sample browser event, modeling a rapid pass during
  // frame/input pressure. Points remain on the same paintable sheet with contact.
  if(process.env.ATELIER_QA_SPARSE==='1'){
   async function fast(y){await down(point(.16,y));try{await mv(point(.83,y));}finally{await up()}}
   const f0=await snap('fast-baseline');await fast(.42);const f1=await snap('fast-before');improves('sparse-continuous-before-return',f0,f1,'line');
   await returnTablet(true);const f2=await snap('fast-reopen');preserve('sparse-partial-preserved',f1,f2);
   await fast(.51);const f3=await snap('fast-after');improves('sparse-continuous-after-return',f2,f3,'line');
  }
  if(process.env.ATELIER_QA_HOT!=='1'){
  await cover('outline');const a2=await snap('outline-complete');record('outline-complete',a2.art.phase==='color'&&a2.art.line===1&&a2.art.color===0,a2.art);
  await returnTablet(false);const b2=await snap('color-reopen');preserve('completed-outline-preserved',a2,b2);
  await line(.16,.33,.84,.34);const c2=await snap('color-first');improves('first-color-after-reopen',b2,c2,'color');
  await returnTablet(true);const a3=await snap('partial-color-reopen');preserve('partial-color-preserved',c2,a3);
  await line(.17,.70,.84,.69);const b3=await snap('partial-color-resumed');improves('continued-color-after-reopen',a3,b3,'color');
  // Cancel interrupted touch tracking / navigate via Esc while a desktop drag
  // is active. These are native browser event transports, not dispatchEvent.
  if(phone) {
   await down(point(.41,.70));await touch('touchCancel');active=false;
   await returnTablet(false);
  } else {
   await down(point(.41,.70));await page.keyboard.press('Escape');
   await up();await wait('desk');await act('lookDown');await wait('tablet');
  }
  const c3=await snap('partial-color-repeat');preserve('interrupted-pointer-repeated-transition-preserved',b3,c3);

  await cover('color');await page.waitForFunction(()=>window.__atelier.inspect().art.phase==='ready'&&window.__atelier.inspect().art.motion>.72,null,{timeout:6000});{
   // Park the desktop pen while the picture is still animated. Do not send
   // any pointer event after changing the media preference until the first snap.
   if(!phone){await page.mouse.move(2,2);await page.waitForTimeout(150);}
   await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(240);
  }
  const noUserRedraw=await snap('ready-after-reduced-motion',{parkPen:false});
  // A real tap outside the LCD invalidates the canvas but must never alter its ink.
  await tap(7,Math.max(7,clip.y-22));
  const a4=await snap('ready-complete');preserve('reduced-motion-redraws-without-user-input',noUserRedraw,a4);
  await returnTablet(true);const b4=await snap('ready-reopen');preserve('finished-result-preserved',a4,b4);
  await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>window.__atelier.inspect().art.motion>.7,null,{timeout:5000});
  const m1=await snap('animate-a');await page.waitForTimeout(650);const m2=await snap('animate-b');const md=diff(m1.image,m2.image);record('animation-resumes',md.changed>30&&m2.art.phase==='ready'&&m2.art.motion>.7,md);
  }
 } catch(e){record('execution',false,String(e.stack||e));try{await page.screenshot({path:p.join(out,w+'-FAIL.png')});}catch{}}
 finally{record('page-errors',errors.length===0,errors);await ctx.close();}
 return {width:w,height:h,phone,steps,passed:steps.every(x=>x.ok)};
}
(async()=>{await fs.mkdir(out,{recursive:true});let b=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE||'/Users/it/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});let results=[];try{for(const dims of [[1440,900],[390,844]].filter(([w])=>!process.argv[4]||Number(process.argv[4])===w))results.push(await run(b,...dims));}finally{await b.close()}const data={url:base.href,method:'Browser mouse and CDP touch; program state is read-only. Same LCD raster clip, no stylus in the stills. Mobile is Chromium on Mac, not an iPhone.',results,passed:results.every(x=>x.passed)};await fs.writeFile(p.join(out,'report.json'),JSON.stringify(data,null,2));console.log(JSON.stringify({passed:data.passed,widths:results.map(x=>[x.width,x.steps.length,x.passed])}));if(!data.passed)process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1});
