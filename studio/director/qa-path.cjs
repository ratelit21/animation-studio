'use strict';
// Capture unmodified real browser frames. No calls to set camera/masks and no WebGL framebuffer re-render.
const fs=require('node:fs/promises'),p=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:4195/'),out=process.argv[3]||'.project/evidence/g5/path';
if (url.hostname!=='127.0.0.1'&&url.hostname!=='localhost') throw Error('local review only');
const opts={executablePath:process.env.CHROME_EXECUTABLE||'/Users/it/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']};
(async()=>{
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch(opts);
try {
  for(const [width,height] of [[1440,900],[390,844]]){
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700,isMobile:width<700,serviceWorkers:'block'});const page=await ctx.newPage();
   try{
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===url.origin||['blob:','data:'].includes(u.protocol)?r.continue():r.abort()});
    const get=()=>page.evaluate(()=>{const s=window.__atelier.inspect();return {view:s.view,transition:s.transition,camera:s.camera,cameraAngle:s.cameraAngle,gaze:s.gaze};});
    const evidence={width,height,url:url.href,frames:[]};
    const shot=async n=>{let s=await get();await page.screenshot({path:p.join(out,width+'-'+n+'.png')});evidence.frames.push({name:n,...s});};
    const sync=state=>page.waitForFunction(v=>window.__atelier.inspect().view===v&&!window.__atelier.inspect().transition,state);
    const input=async action=>{const t=page.locator('[data-action="'+action+'"]');if(width<700)await t.tap();else await t.click();};
    await page.goto(url.href);await page.waitForFunction(()=>window.__atelier?.inspect&&!document.querySelector('#loading')?.matches(':not([hidden])'),null,{timeout:65000});
    await shot('01-threshold');await input('enter');await page.waitForTimeout(360);await shot('02-approach');await page.waitForTimeout(800);await shot('03-cross');await page.waitForTimeout(500);await shot('04-late-approach');
    await sync('desk');await shot('05-desk');await input('lookDown');await page.waitForTimeout(450);await shot('06-descend');
    await sync('tablet');await shot('07-tablet');await input('lookUp');await sync('desk');await shot('08-back');
    if(evidence.frames.slice(1,4).filter(x=>x.transition==='desk').length<2)throw Error('Insufficient actual motion samples: inspect times, do not claim continuity');
    await fs.writeFile(p.join(out,width+'-path.json'),JSON.stringify(evidence,null,2));
   }finally{await ctx.close();}
  }
}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
