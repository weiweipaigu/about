// Real Chrome visual QA with only a mocked, read-only CMS response.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {tmpdir} from 'node:os';
const root=resolve('.'),out=resolve('qa-about');
await mkdir(out,{recursive:true});
// Resolve the deployed shared files once, and serve the exact bytes locally.
const shared=new Map();
for(const path of ['shared/brand-v1.css','shared/brand-v1.js','assets/07_Logo/logo.webp','assets/07_Logo/favicon.png']){
 const data=process.env.WW_ASSET_DIR
  ?await readFile(resolve(process.env.WW_ASSET_DIR,path))
  :await (async()=>{const r=await fetch('https://www.weiweipaigu.com/'+path);assert.ok(r.ok,path);return Buffer.from(await r.arrayBuffer());})();
 shared.set('/'+path,data);
}
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const server=createServer(async(req,res)=>{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 try{
  if(shared.has(p))return res.writeHead(200,{'content-type':types[extname(p)]}).end(shared.get(p));
  const file=resolve(root,'.'+p+(p.endsWith('/')?'index.html':''));
  if(!file.startsWith(root+sep))return res.writeHead(403).end();
  let data=await readFile(file);
  if(extname(file)==='.html')data=data.toString().replaceAll('https://www.weiweipaigu.com/shared/brand-v1','/shared/brand-v1').replaceAll('https://www.weiweipaigu.com/assets/07_Logo/','/assets/07_Logo/');
  res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'}).end(data);
 }catch(e){res.writeHead(404).end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(resolve(tmpdir(),'about-chrome-'));
const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws,log='';chrome.stderr.on('data',b=>log=(log+b).slice(-3000));chrome.on('error',e=>log+=e.message);
try{
 let port;for(let i=0;i<200&&chrome.exitCode===null;i++){try{port=Number((await readFile(resolve(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}await sleep(100);}
 assert.ok(port,'Chrome startup '+log);
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let seq=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
 await call('Network.setBlockedURLs',{urls:['*aexhjnpskprtvpqbxriy.supabase.co*','https://*']});
 await call('Emulation.setTimezoneOverride',{timezoneId:'Asia/Taipei'});
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const base='http://127.0.0.1:'+server.address().port+'/';
 const fixture={name:'測試｜CMS 預覽',intro_1:'<i>測試文字</i>\n第二行',gallery_1_caption:'測試照片說明',gallery_1_photo:'images/about2.jpg',gallery_2_photo:'javascript:alert(1)'};
 const mock='window.__cmsReads=0;const actualFetch=window.fetch;window.fetch=function(input,options){const u=new URL(typeof input==="string"?input:input.url,location.href);if(u.pathname.includes("/rest/v1/about_content_live")){window.__cmsReads++;const rows=location.search.includes("qa-cms=1")?[{manifest:'+JSON.stringify(fixture)+'}]:[];return Promise.resolve(new Response(JSON.stringify(rows),{status:200,headers:{"Content-Type":"application/json"}}));}return actualFetch.call(window,input,options);};';
 async function waitFor(expr){for(let i=0;i<100;i++){if(await ev(expr).catch(()=>false))return;await sleep(100)}throw Error('Timed out: '+expr)}
 async function readyImages(){await ev("(async()=>{const imgs=[...document.querySelectorAll('img')];imgs.forEach(img=>img.loading='eager');await Promise.race([Promise.all(imgs.map(img=>img.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,6500))]);await document.fonts.ready;})()")}
 async function shot(name,mobile,faq=false){
  await readyImages();
  await ev("window.scrollTo({top:0,behavior:'instant'})");await sleep(150);
  const metrics=await call('Page.getLayoutMetrics'),size=metrics.cssContentSize;
  const y=faq?await ev("Math.floor(document.querySelector('#faq').getBoundingClientRect().top+scrollY)"):0;
  const height=faq?Math.min(size.height-y,1000):Math.min(size.height,mobile?1550:1210);
  const s=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y,width:size.width,height,scale:1}});
  await writeFile(resolve(out,name+'.png'),Buffer.from(s.data,'base64'));
 }
 let oldScript;
 for(const [mode,time] of [['day','2026-12-23T02:00:00Z'],['night','2026-12-23T12:00:00Z']]){
  if(oldScript)await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:oldScript});
  oldScript=(await call('Page.addScriptToEvaluateOnNewDocument',{source:'{const OriginalDate=Date;const mockNow=OriginalDate.parse('+JSON.stringify(time)+');window.Date=class extends OriginalDate{constructor(...args){super(...(args.length?args:[mockNow]));}static now(){return mockNow;}};'+mock+'}'})).identifier;
  for(const [label,width,height,mobile] of [['desktop',1280,1000,false],['mobile',390,844,true],['narrow',320,640,true]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
   await call('Page.navigate',{url:base});
   await waitFor("document.documentElement.dataset.wwTheme && document.querySelector('.profile-photo img')?.naturalWidth>0 && window.__cmsReads===1");
   const state=await ev(`(()=>{const d=document.documentElement,art=document.querySelector('.hero-forest'),card=document.querySelector('.service-card'),photo=document.querySelector('.profile-photo'),contact=document.querySelector('.contact-card'),links=[...document.querySelectorAll('.jump-nav a')];return {theme:d.dataset.wwTheme,day:getComputedStyle(art.querySelector('.day-detail')).display,night:getComputedStyle(art.querySelector('.night-detail')).display,bg:getComputedStyle(document.body).backgroundColor,card:getComputedStyle(card).backgroundColor,faqColor:getComputedStyle(document.querySelector('#faq h2')).color,contactGradient:getComputedStyle(contact).backgroundColor,overflow:d.scrollWidth>innerWidth,photoWidth:photo.getBoundingClientRect().width,buttons:[...document.querySelectorAll('.hero-actions .btn,.social-link,.jump-nav a')].every(n=>n.getBoundingClientRect().height>=44),links:links.map(a=>a.getAttribute('href')),targets:links.every(a=>document.querySelector(a.getAttribute('href'))),faq:document.querySelectorAll('#faq article').length,copy:document.querySelector('#experience').innerText.includes('還算混得過去，但還是想學有所用。'),gallery:document.querySelectorAll('#gallery figure').length}})()`);
   assert.equal(state.theme,mode);assert.equal(state.day==='none',mode==='night');assert.equal(state.night==='none',mode==='day');assert.equal(state.bg,mode==='day'?'rgb(243, 246, 245)':'rgb(20, 40, 50)');assert.equal(state.card,mode==='day'?'rgb(255, 255, 255)':'rgb(29, 53, 62)');
   assert.equal(state.faqColor,mode==='day'?'rgb(24, 51, 45)':'rgb(232, 242, 238)');assert.ok(state.contactGradient===(mode==='day'?'rgb(18, 77, 64)':'rgb(21, 46, 73)'));
   assert.ok(!state.overflow&&state.buttons&&state.targets&&state.copy&&state.photoWidth>=150);assert.equal(state.faq,4);assert.equal(state.gallery,4);
   assert.deepEqual(state.links,['#services','#story','#experience','#gallerySection','#faq','#contact']);
   await waitFor("document.querySelector('.ww-brand img')?.naturalWidth>0");
   const shell=await ev(`(()=>{const h=document.querySelector('.ww-header'),f=document.querySelector('.ww-footer'),select=h.querySelector('select');return {links:[...h.querySelectorAll('.ww-nav a')].map(a=>a.dataset.wwLink),current:h.querySelector('[aria-current=page]').dataset.wwLink,logo:h.querySelector('img').naturalWidth>0,theme:select.value,enabled:!select.disabled,legal:[...f.querySelectorAll('a')].map(a=>a.href)}})()`);
   assert.deepEqual(shell.links,['home','explore','calendar','shopping','about']);
   assert.equal(shell.current,'about');assert.ok(shell.logo&&shell.enabled);assert.equal(shell.theme,'auto');
   assert.deepEqual(shell.legal,['https://privacy.weiweipaigu.com/','https://terms.weiweipaigu.com/']);
   await ev("(()=>{const s=document.querySelector('[data-ww-theme-control]');s.value='"+(mode==='day'?'night':'day')+"';s.dispatchEvent(new Event('change'))})()");
   assert.equal(await ev("document.documentElement.dataset.wwTheme"),mode==='day'?'night':'day');
   await ev("(()=>{const s=document.querySelector('[data-ww-theme-control]');s.value='auto';s.dispatchEvent(new Event('change'))})()");
   assert.equal(await ev("document.documentElement.dataset.wwTheme"),mode);
   if(label!=='narrow')await shot(mode+'-'+label,mobile);
   if(label==='desktop'){
    await readyImages();
    assert.ok(await ev("[...document.querySelectorAll('#gallery img')].every(i=>i.naturalWidth>0)"));
    await shot(mode+'-faq-contact',false,true);
    await ev("document.querySelector('.jump-nav a[href=\"#faq\"]').click()");
    await waitFor("location.hash==='#faq'");
    await ev("document.querySelector('#faq a[href=\"#contact\"]').click()");
    await waitFor("location.hash==='#contact'");
    assert.ok(await ev("document.querySelector('#contact a[href^=\"mailto:\"]') && document.querySelector('#contact a[href=\"https://www.facebook.com/weiweipaigu\"]') && document.querySelector('#contact a[href=\"https://www.instagram.com/weiweipaigu/\"]')"));
   }
   console.log(mode,label,'OK');
  }
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await call('Page.navigate',{url:base+'?qa-cms=1'});
  await waitFor("document.querySelector('[data-about-text=name]').textContent==='測試｜CMS 預覽'");
  assert.equal(await ev("document.querySelector('[data-about-text=intro_1]').textContent"),'<i>測試文字</i>第二行');
  assert.equal(await ev("document.querySelector('[data-about-text=intro_1] i')===null"),true);
  assert.equal(await ev("document.querySelector('[data-about-photo=gallery_1_photo]').getAttribute('src')"),'images/about2.jpg');
  assert.equal(await ev("document.querySelector('[data-about-photo=gallery_2_photo]').getAttribute('src')"),'images/about2.jpg');
  assert.equal(await ev("document.querySelector('[data-about-photo=gallery_1_photo]').alt"),'測試照片說明');
  assert.equal(await ev("document.querySelectorAll('#faq article').length"),4);
  assert.equal(await ev("document.documentElement.scrollWidth<=innerWidth"),true);
  console.log(mode,'mock CMS text, image validity and fallback preserved');
 }
 assert.deepEqual(errors,[],'uncaught errors');
 console.log('About 320/390/1280 responsive day-night, links, FAQs, photos, and mocked CMS passed.');
}finally{ws?.close();chrome.kill();server.close();await sleep(250);await rm(profile,{recursive:true,force:true}).catch(()=>{});}
