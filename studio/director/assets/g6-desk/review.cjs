'use strict';
// Intercepts just two GLB URLs in this automation's own Chromium context. The app and
// its real entry interactions, rig, lightmaps, WebGL pipeline and performance are untouched.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs=require('node:fs/promises');
const [url,dir]=process.argv.slice(2);
if (new URL(url).hostname!=='127.0.0.1') throw Error('local baseline required');
(async()=>{
const browser=await chromium.launch({executablePath:'/Users/it/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
try {
  for(const [width,height] of [[1440,900],[390,844]]){
    const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700,isMobile:width<700,serviceWorkers:'block'});
    try {
      const t=await c.newPage(), errors=[];
      t.on('pageerror',e=>errors.push(String(e)));t.on('console',e=>{if(e.type()==='error') console.error('browser:',e.text());}); t.on('requestfailed',r=>console.error('request:',r.url(),r.failure()));
      if(!dir.endsWith('old')) await c.route(/registration-window\/studio(?:-compact)?\.glb$/,r=>r.fulfill({path:dir+'/'+new URL(r.request().url()).pathname.split('/').pop(),contentType:'model/gltf-binary'}));
      const shot=async n=>t.screenshot({path:dir+'/'+width+'-'+n+'.png'});
      const sync=state=>t.waitForFunction(v=>window.__atelier.inspect().view===v&&!window.__atelier.inspect().transition,state);
      const input=async action=>{const b=t.locator('[data-action="'+action+'"]');if(width<700)await b.tap();else await b.click()};
      await t.goto(url);await t.waitForFunction(()=>window.__atelier?.inspect&&!document.querySelector('#loading')?.matches(':not([hidden])'),null,{timeout:65000});
      await shot('entry');await input('enter');await t.waitForTimeout(1080);await shot('cross');await sync('desk');await shot('desk');
      await input('lookDown');await sync('tablet');await shot('tablet');await input('lookUp');await sync('desk');
      await fs.writeFile(dir+'/'+width+'.json',JSON.stringify({errors,view:await t.evaluate(()=>window.__atelier.inspect().view)},null,2));
      if(errors.length) throw Error(errors.join('\n'));
    }finally{await c.close()}
  }
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
