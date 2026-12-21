'use strict';
const fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const [url,dir]=process.argv.slice(2);
if(new URL(url).hostname!=='127.0.0.1') throw Error('local baseline required');
(async()=>{
const browser=await chromium.launch({executablePath:'/Users/it/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.on('console',e=>{if(e.type()==='error') console.error('browser:',e.text())});
  if(dir.includes('new'))await page.route(/registration-window\/studio(?:-compact)?\.glb$/,r=>r.fulfill({path:dir+'/'+new URL(r.request().url()).pathname.split('/').pop(),contentType:'model/gltf-binary'}));
  if(process.env.CAMERA_E_MODULE)await page.route('**/src/director-camera.js',async r=>{
    const response=await r.fetch(); let body=await response.text();
    const pairs=[
      ["id === 'entry' ? 73 : id === 'mid' ? 83 : 98","id === 'entry' ? 69 : id === 'mid' ? 79 : 95"],
      ["[.115, -.182, 1.40]","[.115, -.100, 1.45]"],
      ["[.22, 1.30, 1.02]","[.17, 1.30, 1.115]"],
      [".082 * handset",".050 * handset"],
      ["[.128, 1.30, 1.055]","[.026, 1.30, 1.080]"],
    ];
    for(const [a,b] of pairs){if(!body.includes(a))throw Error('E camera route drift: '+a);body=body.replace(a,b);}
    await r.fulfill({response,body});
  });
  await page.goto(url);await page.waitForFunction(()=>window.__atelier?.inspect&&!document.querySelector('#loading')?.matches(':not([hidden])'));
  await page.locator('[data-action="enter"]').tap();
  await page.waitForFunction(()=>{const s=window.__atelier.inspect();return s.view==='desk'&&!s.transition});
  const before=await page.evaluate(()=>window.__atelier.inspect());
  const target=before.targets.find(x=>(x.owner??x.id)==='PROP_contacts_printed_face');
  await page.screenshot({path:dir+'/390-desk.png'});
  if(dir.includes('new')){
    if(!target)throw Error('real mobile contact prop absent: '+JSON.stringify(before.targets));
    await page.touchscreen.tap(target.x,target.y);
    await page.locator('#school-ui-contacts').waitFor({state:'visible',timeout:6500});
    await page.screenshot({path:dir+'/390-contact.png'});
  }
  await fs.writeFile(dir+'/390.json',JSON.stringify({target,targets:before.targets,cam:before.camera,contactsOpened:await page.locator('#school-ui-contacts').isVisible()},null,2));
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
