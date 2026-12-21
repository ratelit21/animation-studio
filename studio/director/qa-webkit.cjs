'use strict';
/* Independent WebKit desktop spot check. It is not a substitution for Safari/iPhone acceptance. */
const {webkit}=require(process.env.PLAYWRIGHT_MODULE||'/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs=require('node:fs/promises'),p=require('node:path');
const url=new URL(process.argv[2]||'http://127.0.0.1:4195/'),out=process.argv[3]||'.project/evidence/g5/webkit';
if(url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')throw Error('Local route only');
const inspect=pg=>pg.evaluate(()=>window.__atelier.inspect());
(async()=>{
await fs.mkdir(out,{recursive:true});
const b=await webkit.launch({headless:true,executablePath:process.env.WEBKIT_EXECUTABLE||process.env.HOME+'/Library/Caches/ms-playwright/webkit-2370/pw_run.sh'});
try {
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
  await c.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===url.origin||['data:','blob:'].includes(u.protocol)?r.continue():r.abort()});
  const pg=await c.newPage();const errors=[];const failures=[];const samples=[];pg.on('pageerror',x=>errors.push(x.message));pg.on('response',x=>{if(x.status()>=400)failures.push(x.url())});
  const wait=v=>pg.waitForFunction(s=>window.__atelier?.inspect().view===s&&!window.__atelier.inspect().transition,v,{timeout:30000}); // argument is the inspect state, no setters
  const click=name=>pg.locator('[data-action="'+name+'"]').click();
  const shot=async n=>{await pg.screenshot({path:p.join(out,n+'.png')});samples.push({id:n,art:(await inspect(pg)).art})};
  await pg.goto(url.href);await pg.waitForFunction(()=>window.__atelier?.inspect,null,{timeout:25000});await shot('01-entry');
  await click('enter');await wait('desk');await shot('02-desk');
  await click('lookDown');await wait('tablet');let a=(await inspect(pg)).artCorners;
  const x=f=>a[0].x+(a[1].x-a[0].x)*f,y=f=>a[0].y+(a[1].y-a[0].y)*f;
  async function stroke(f){await pg.mouse.move(x(.16),y(f));await pg.mouse.down();await pg.mouse.move(x(.83),y(f),{steps:1});await pg.mouse.up();await pg.mouse.move(2,2)}
  await stroke(.24);await shot('03-part-before-return');
  await click('lookUp');await wait('desk');await click('lookDown');await wait('tablet');await pg.mouse.move(2,2);await shot('04-retained');
  await stroke(.65);await shot('05-resumed');
  const before=samples[2].art,retained=samples[3].art,after=samples[4].art;
  const pass=before.line>0&&retained.line===before.line&&after.line>retained.line&&after.color===0&&!errors.length&&!failures.length;
  await fs.writeFile(p.join(out,'result.json'),JSON.stringify({result:pass?'PASS':'FAIL',browser:'Headless WebKit (not Safari app or phone)',url:url.href,samples,errors,failures},null,2));
  if(!pass)throw Error('WebKit input smoke did not pass; inspect evidence');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
