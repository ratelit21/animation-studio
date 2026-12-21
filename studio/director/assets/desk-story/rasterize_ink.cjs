/** Deterministically rasterize only authored G5 images; Chrome handles open SVG paths correctly. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs=require('node:fs/promises'),p=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE||'/Users/it/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',headless:true});
 try {
  for (const n of ['evening-draft-edit','annotated-dailies','program-edition']){
   const svg=await fs.readFile(p.join(__dirname,n+'.svg'),'utf8'), [,w,h]=svg.match(/<svg [^>]+ width="(\d+)" height="(\d+)"/);
   const page=await browser.newPage({viewport:{width:Number(w),height:Number(h)},deviceScaleFactor:1});
   await page.route('**/*',r=>r.abort());
   await page.setContent('<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block}</style>'+svg);
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:p.join(__dirname,n+'.png')});
   await page.close();
  }
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
