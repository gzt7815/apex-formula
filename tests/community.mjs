import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {openSite} from './live.mjs';

const {serviceOrigin}=await import('../src/service.js');
const url=serviceOrigin+'/submissions';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
const errors=[],pages=[];
let submissions=0;

async function visit(width,height,touch=false){
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'});
  pages.push(page);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{
    if(req.method()!=='POST'||req.url()!==url)return;
    submissions++;
  });
  page.on('response',r=>{
    if(r.url().startsWith(url))console.log('POSTBOX',r.request().method(),r.status());
  });
  page.on('requestfailed',req=>{if(req.url().startsWith(url))console.log('Network',req.failure()?.errorText);});
  await page.addInitScript(()=>{
    // Browsers may omit binary forms from network logs. Keep withdrawal
    // proofs only inside this synthetic, signed-out browser until cleanup.
    const send=XMLHttpRequest.prototype.send;
    window.probes=[];
    XMLHttpRequest.prototype.send=function(body){
      if(body instanceof FormData&&body.has('entry'))probes.push(body.get('entry'));
      return send.apply(this,arguments);
    };
    const start=MediaRecorder.prototype.start;
    window.captured=[];
    MediaRecorder.prototype.start=function(...args){
      captured.push(this.stream);
      return start.apply(this,args);
    };
  });
  await openSite(page);
  await page.waitForSelector('#home:not([inert])');
  assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType('resource')
    .filter(r=>/\/code\/(submission|recorder|news)-/.test(r.name)).map(r=>r.name)),[]);
  return page;
}

async function snapshot(page,name){
  await page.evaluate(()=>document.fonts.ready);
  const shot=await page.screenshot({type:'jpeg',quality:84});
  console.log('COMMUNITY_JPEG',name,shot.toString('base64'));
}
async function deliver(page,kind){
  await page.check('#post-consent');
  const response=page.waitForResponse(r=>r.url()===url&&r.request().method()==='POST',{timeout:45000});
  await page.click('#post-send');
  await page.waitForFunction(()=>!document.getElementById('post-result').hidden||
    (!document.querySelector('#post-form fieldset').disabled&&document.getElementById('post-notice').textContent));
  if(!await page.isVisible('#post-result')){
    await response.catch(()=>{});
    throw Error('Receipt missing for '+kind+' '+await page.textContent('#post-notice'));
  }
  const result=await response;
  assert.equal(result.status(),201);
  const {receipt}=await result.json();
  assert.match(receipt,/^[A-F0-9]{12}$/);
  assert.ok((await page.textContent('#post-receipt')).includes(receipt));
  assert.equal(await page.evaluate(()=>JSON.parse(probes.at(-1)).kind),kind);
  // Submit the same multipart feedback twice to exercise retry idempotency.
  if(kind==='feedback'){
    const again=await page.evaluate(async url=>{
      const data=new FormData();data.set('entry',probes.at(-1));
      const r=await fetch(url,{method:'POST',body:data});
      return [r.status,(await r.json()).receipt];
    },url);
    assert.deepEqual(again,[200,receipt]);
  }
  await page.click('#withdraw-post');
  await page.click('#withdraw-post');
  await page.waitForFunction(()=>document.querySelector('#post-result h3').textContent==='已撤回');
  await page.evaluate(()=>{probes.pop();});
  console.log('VERIFIED',kind,'stored and withdrawn');
}
try{
  const page=await visit(1080,700);
  await page.click('#drive-open');
  await page.click('#launch');
  await page.waitForSelector('#hud',{timeout:60000});
  assert.equal(await page.evaluate(()=>captured.length),0);
  assert.equal(await page.getAttribute('#sound','aria-pressed'),'true');
  await page.keyboard.press('b');
  await page.waitForSelector('#record-live');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>40);
  await page.waitForTimeout(2200);
  await page.keyboard.up('w');
  await page.keyboard.press('b');
  await page.waitForSelector('#dispatch[open] video');
  await page.waitForSelector('#post-send:enabled');
  assert.equal(submissions,0,'nothing uploads on stop or preview');
  assert.equal(await page.isVisible('#menu'),true);
  const samples=await page.locator('#dispatch video').evaluate(async video=>{
    const canvas=document.createElement('canvas');
    canvas.width=48;canvas.height=28;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    function frame(){
      ctx.drawImage(video,0,0,48,28);
      return ctx.getImageData(0,0,48,28).data.filter((_,i)=>i%4!==3);
    }
    const before=frame();
    video.muted=true;
    await video.play();
    await new Promise(resolve=>setTimeout(resolve,1100));
    const after=frame();
    video.pause();
    const blob=await (await fetch(video.currentSrc)).blob();
    window.testClip=new File([blob],'example.'+blob.type.split('/')[1],{type:blob.type});
    return {width:video.videoWidth,height:video.videoHeight,size:blob.size,
      tracks:captured.flatMap(s=>s.getTracks().map(t=>[t.kind,t.readyState])),
      lit:before.filter(n=>n>16).length,changed:after.filter((n,i)=>Math.abs(n-before[i])>3).length};
  });
  console.log('RECORDING',JSON.stringify(samples));
  assert.ok(samples.width>200&&samples.height>100&&samples.size>1500&&samples.lit>200&&samples.changed>40);
  assert.deepEqual(samples.tracks.sort(),[['audio','ended'],['video','ended']]);
  await snapshot(page,'preview');
  await page.fill('#post-author','APEX 自动验收');
  await page.fill('#post-message','正式站录制检查，完成后自动撤回。');
  await deliver(page,'file');
  await page.click('#post-more');
  await page.click('#discard-clip');await page.click('#discard-clip');
  await page.locator('#video-file').evaluate(el=>{
    const items=new DataTransfer();
    items.items.add(window.testClip);
    el.files=items.files;
    el.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await page.waitForSelector('#post-send:enabled');
  assert.ok(await page.locator('#preview-clip video').evaluate(v=>v.videoWidth>200));
  assert.equal(submissions,1);
  await deliver(page,'file');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#dispatch',{state:'hidden'});
  assert.ok(await page.isVisible('#menu'));
  await page.click('#record-toggle');
  await page.waitForSelector('#record-live');
  await page.keyboard.down('w');
  await page.waitForTimeout(1600);
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.getElementById('record-toggle').textContent==='预览录像');
  await page.click('#backHome');
  await page.waitForSelector('#home:not([inert])');
  await page.click('#hub-open');
  await page.click('#community-open');
  await page.waitForSelector('#post-send:enabled');
  assert.equal(await page.isVisible('#preview-clip video'),true,'clip survives leaving a session');
  await page.click('[data-source=link]');
  await page.fill('#video-link','https://gzt7815.github.io/apex-formula/');
  await page.fill('#post-author','APEX 自动验收');
  await deliver(page,'link');
  await page.click('#close-post');
  const phone=await visit(320,568,true);
  await phone.tap('#community-open');
  await phone.waitForSelector('#post-form');
  await phone.tap('[data-kind=feedback]');
  assert.ok(await phone.locator('#dispatch').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await phone.selectOption('#feedback-category',{label:'性能'});
  await phone.fill('#post-author','APEX 自动验收');
  await phone.fill('#post-message','正式站反馈检查，完成后自动撤回。');
  await phone.locator('#post-message').pressSequentially('mfrw');
  assert.equal(await phone.getAttribute('#home','data-page'),'hub');
  await snapshot(phone,'phone');
  await deliver(phone,'feedback');
  const admin=await phone.getAttribute('#inbox-link','href');
  assert.equal(admin,serviceOrigin+'/inbox');
  const locked=await phone.request.get(admin,{maxRedirects:0});
  assert.equal(locked.status(),401);
  assert.match(await locked.text(),/signin-with-chatgpt/);
  const media=await phone.request.get(admin+'/file/'+'0'.repeat(32));
  assert.equal(media.status(),401);
  console.log('PRIVATE INBOX anonymous visitors require sign-in');
  assert.deepEqual(errors,[]);
}finally{
  for(const p of pages){
    const status=await p.evaluate(async url=>Promise.all(probes.map(async entry=>
      (await fetch(url+'/withdraw',{method:'POST',body:JSON.parse(entry).token})).status)),url).catch(()=>[0]);
    if(status.length)console.log('Probe cleanup status',status);
  }
  await browser.close();
}
