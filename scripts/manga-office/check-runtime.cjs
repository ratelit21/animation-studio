// Headless only. Default checks the actual production URL. --artifact uses intercepted local dist files;
// artifact mode is explicitly NOT delivery verification of that URL.
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_MODULE||process.env.HOME+'/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const root=path.resolve(__dirname,'../..'),out='/tmp/atelier-manga-office/runtime-check';
const url=process.env.OFFICE_URL||'http://127.0.0.1:4186/';const artifact=process.argv.includes('--artifact');
const inspect=p=>p.evaluate(()=>window.__atelier.inspect());
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await pw.chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.HOME+'/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
 try{
  for(const [w,h] of [[1440,900],[390,844]]){
   const mobile=w===390,context=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference'});
   const p=await context.newPage();p.setDefaultTimeout(20000);
   const errors=[],bad=[],requests=[];
   p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   p.on('request',r=>requests.push(new URL(r.url()).pathname));p.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});
   if(artifact)await p.route('**/*',async route=>{
    const pathname=decodeURIComponent(new URL(route.request().url()).pathname),file=path.resolve(root,'dist','.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(path.resolve(root,'dist')+path.sep))return route.abort();
    if(pathname==='/favicon.ico')return route.fulfill({status:204});
    return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:'Missing artifact'});
   });
   const click=async selector=>mobile?p.locator(selector).tap():p.locator(selector).click();
   await p.goto(url);await p.waitForFunction(()=>window.__atelier&&document.querySelector('#loading').hidden);
   await p.screenshot({path:`${out}/entry-${w}.png`});
   const first=await inspect(p);await p.waitForTimeout(1000);assert.deepEqual((await inspect(p)).camera,first.camera,'idle camera');
   assert.equal(first.art.draw,0);assert.equal(first.view,'entry');
   await p.locator('#atelier canvas').focus();await p.keyboard.press('ArrowRight');await p.waitForTimeout(100);
   assert.deepEqual((await inspect(p)).gaze,first.gaze,'entry camera must be locked');
   // Try actual scene targets at desktop; accessible entry remains tested at 390.
   let physicalEntry=false;
   if(!mobile){
    for(const t of first.targets.filter(t=>t.kind==='enter'&&t.x>0&&t.x<w&&t.y>100&&t.y<h-80)){
     await p.mouse.click(t.x,t.y);const state=await inspect(p);
     if(state.transition||state.view==='desk'){physicalEntry=true;break;}
    }
    assert(physicalEntry,'physical furniture must enter');
   }else await click('[data-action="enter"]');
   await p.waitForFunction(()=>window.__atelier.inspect().view==='desk'&&!window.__atelier.inspect().transition);
   await p.screenshot({path:`${out}/desk-${w}.png`});
   const desk=await inspect(p);await p.locator('#atelier canvas').focus();await p.keyboard.press('ArrowRight');await p.waitForTimeout(100);
   assert.notEqual((await inspect(p)).gaze.targetYaw,desk.gaze.targetYaw);
   for(const kind of ['Program','Contacts']){await click(`[data-action="open${kind}"]`);assert.equal(await p.locator('.school-ui').getAttribute('data-doc'),kind.toLowerCase());await click('.school-ui__doc:not([hidden]) [data-action="closeDoc"]');}
   await click('[data-action="lookDown"]');await p.waitForFunction(()=>window.__atelier.inspect().view==='tablet'&&!window.__atelier.inspect().transition);
   assert.equal((await inspect(p)).art.draw,0);await p.screenshot({path:`${out}/tablet-blank-${w}.png`});
   const tablet=(await inspect(p)).targets.find(t=>t.kind==='tablet');assert(tablet);
   if(!mobile){await p.mouse.move(tablet.x-10,tablet.y);await p.mouse.move(tablet.x+10,tablet.y,{steps:10});}
   else{
    const session=await context.newCDPSession(p);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tablet.x-10,y:tablet.y}]});
    for(let i=0;i<10;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:tablet.x-10+i*2,y:tablet.y}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }
   const drawn=await inspect(p);assert(drawn.art.draw>0&&drawn.art.draw<.15,'local pointer mark');assert.equal(drawn.art.phase,'ink');await p.waitForTimeout(300);assert.equal((await inspect(p)).art.draw,drawn.art.draw,'idle art');
   await p.screenshot({path:`${out}/tablet-stroke-${w}.png`});
   await click('[data-action="resetDrawing"]');assert.equal((await inspect(p)).art.draw,0);
   assert.equal(bad.length,0,JSON.stringify(bad));assert.equal(errors.length,0,JSON.stringify(errors));
   assert(!requests.some(r=>/cc-standing|cc-lineart|Classroom|classroom/.test(r)));
   for(const name of ['chair','lamp','plant'])assert((await inspect(p)).assets.some(a=>a.name===name&&a.status==='loaded'),name+' loaded');
   console.log(JSON.stringify({mode:artifact?'artifact interception, URL delivery unverified':'production URL',url,width:w,checks:'PASS',physicalEntry,requests:requests.length,diagnostic:await inspect(p)}));
   await context.close();
  }
  // GPU failure must preserve document access through the same main.js entry.
  const context=await browser.newContext();const p=await context.newPage();
  if(artifact)await p.route('**/*',r=>{const f=path.join(root,'dist',new URL(r.request().url()).pathname==='/'?'index.html':new URL(r.request().url()).pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:204});});
  await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=function(){return null;};});
  await p.goto(url);await p.locator('[data-action="openProgram"]').click();assert.equal(await p.locator('.school-ui').getAttribute('data-doc'),'program');console.log('noWebGL documents: PASS');await context.close();
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
