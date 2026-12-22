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
    if(!r.url().startsWith(url))return;
    console.log('POSTBOX',r.request().method(),r.status());
    if(r.status()>=400)r.json().then(data=>{
      if(/^[a-z_]{1,40}$/.test(data.error))console.log('SERVICE',data.error);
    }).catch(()=>{});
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
    window.requested=0;
    if(window.CanvasCaptureMediaStreamTrack?.prototype.requestFrame){
      const frame=CanvasCaptureMediaStreamTrack.prototype.requestFrame;
      CanvasCaptureMediaStreamTrack.prototype.requestFrame=function(){
        requested++;
        return frame.call(this);
      };
    }
    MediaRecorder.prototype.start=function(...args){
      captured.push(this.stream);
      return start.apply(this,args);
    };
  });
  await openSite(page);
  await page.waitForSelector('#home:not([inert])');
  assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType('resource')
    .filter(r=>/\/code\/(submission|recorder|news|bulletins|duel|highlights)-/.test(r.name)).map(r=>r.name)),[]);
  return page;
}

async function snapshot(page,name){
  await page.evaluate(()=>document.fonts.ready);
  const shot=await page.screenshot({type:'jpeg',quality:84,
    mask:[page.locator('#rank-list .rank-identity,#rank-parts em,#film-list bdi,#proof-value,#recall-value').filter({visible:true})]});
  console.log('COMMUNITY_JPEG',name,shot.toString('base64'));
}
async function deliver(page,kind,shareTrack='',reopen=false){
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
  assert.equal(await page.evaluate(()=>document.querySelector('#proof-value').value===JSON.parse(probes.at(-1)).token),true);
  const scope=await page.evaluate(()=>JSON.parse(probes.at(-1)).share||null);
  if(shareTrack){
    assert.deepEqual(scope,{allow:true,scope:'qualifying-file-v1',track:shareTrack});
    assert.match(await page.textContent('#post-receipt'),/审核通过并选入后/);
    const pending=await page.evaluate(async url=>{
      const r=await fetch(url,{cache:'no-store',credentials:'omit'});
      if(!r.ok)throw Error('Gallery '+r.status);
      return (await r.json()).items.some(i=>i.author==='GZone 自动验收');
    },serviceOrigin+'/highlights/'+shareTrack);
    assert.equal(pending,false,'Consent alone never publishes a recording');
  }else assert.equal(scope,null);
  // Submit the same multipart feedback twice to exercise retry idempotency.
  if(kind==='feedback'){
    const again=await page.evaluate(async url=>{
      const data=new FormData();data.set('entry',probes.at(-1));
      const r=await fetch(url,{method:'POST',body:data});
      return [r.status,(await r.json()).receipt];
    },url);
    assert.deepEqual(again,[200,receipt]);
  }
  if(reopen){
    await page.click('#close-post');
    await page.waitForSelector('#dispatch',{state:'hidden'});
    await page.click('#share-ride');await page.click('#recall summary');
    // Keep the throwaway proof inside this browser, including on a test failure.
    await page.evaluate(()=>{document.querySelector('#recall-value').value=JSON.parse(probes.at(-1)).token;});
    await page.click('#recall-action');await page.click('#recall-action');
    await page.waitForFunction(()=>document.querySelector('#recall-status').textContent.includes('已撤回'));
    assert.equal(await page.inputValue('#recall-value'),'');
    console.log('VERIFIED withdrawal after reopening');
  }else{
    await page.click('#withdraw-post');
    await page.click('#withdraw-post');
    await page.waitForFunction(()=>document.querySelector('#post-result h3').textContent==='已撤回');
  }
  await page.evaluate(()=>{probes.pop();});
  console.log('VERIFIED',kind,'stored and withdrawn');
}
async function captureCheck(){
  const page=await visit(864,540);
  const beforeCount=submissions;
  await page.click('#drive-open');
  await page.click('#launch');
  await page.waitForSelector('#hud',{timeout:60000});
  assert.equal(await page.evaluate(()=>captured.length),0);
  assert.equal(await page.getAttribute('#sound','aria-pressed'),'true');
  await page.keyboard.press('b');
  await page.waitForSelector('#record-live');
  const overlap=await page.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect();
    const a=rect('record-live'),b=rect('race-pits');
    return b.width&&b.height?Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top):0;
  });
  assert.ok(overlap<=0,'The recording timer cannot cover the pit controls');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>Number(document.getElementById('speed').textContent)>40,null,{timeout:60000});
  // On software WebGL an expensive first draw can take over a second.
  // Accumulate motion after the start and a deliberate change of view.
  await page.keyboard.press('c');
  await page.waitForTimeout(4200);
  await page.keyboard.up('w');
  await page.keyboard.press('b');
  await page.waitForSelector('#dispatch[open] video');
  await page.waitForSelector('#post-send:enabled');
  assert.equal(submissions,beforeCount,'nothing uploads on stop or preview');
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
    let changed=0,frames=0;
    const inspect=()=>{
      const after=frame();
      changed=Math.max(changed,after.filter((n,i)=>Math.abs(n-before[i])>3).length);
      frames++;
    };
    video.muted=true;
    const ended=new Promise(resolve=>video.addEventListener('ended',resolve,{once:true}));
    await video.play();
    const timer=setInterval(inspect,150);
    await Promise.race([ended,new Promise(resolve=>setTimeout(resolve,18000))]);
    clearInterval(timer);
    inspect();
    video.pause();
    const blob=await (await fetch(video.currentSrc)).blob();
    window.testClip=new File([blob],'example.'+blob.type.split('/')[1],{type:blob.type});
    return {width:video.videoWidth,height:video.videoHeight,size:blob.size,
      tracks:captured.flatMap(s=>s.getTracks().map(t=>[t.kind,t.readyState])),
      lit:before.filter(n=>n>16).length,changed,frames,requested,playback:video.currentTime,
      decoded:video.getVideoPlaybackQuality().totalVideoFrames};
  });
  console.log('RECORDING',JSON.stringify(samples));
  await snapshot(page,'preview');
  if(!(samples.width>200&&samples.height>100&&samples.size>1500&&samples.lit>200&&samples.changed>40&&samples.decoded>=2))
    errors.push('Missing moving frames in recorded lap');
  assert.deepEqual(samples.tracks.sort(),[['audio','ended'],['video','ended']]);
  assert.equal(await page.isChecked('#post-share'),false);
  await page.check('#post-share');
  assert.equal(await page.inputValue('#post-circuit'),'monza');
  assert.equal(await page.isDisabled('#post-circuit'),true);
  await snapshot(page,'permission');
  await page.fill('#post-author','GZone 自动验收');
  await page.fill('#post-message','正式站录制检查，完成后自动撤回。');
  await deliver(page,'file','monza');
  await page.click('#post-more');
  assert.equal(await page.isChecked('#post-share'),false);
  await page.click('#discard-clip');await page.click('#discard-clip');
  await page.locator('#video-file').evaluate(el=>{
    const items=new DataTransfer();
    items.items.add(window.testClip);
    el.files=items.files;
    el.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await page.waitForSelector('#post-send:enabled');
  assert.ok(await page.locator('#preview-clip video').evaluate(v=>v.videoWidth>200));
  await page.check('#post-share');
  assert.equal(await page.isEnabled('#post-circuit'),true);
  assert.equal(await page.locator('#post-circuit option').count(),25);
  await page.selectOption('#post-circuit','bahrain');
  await page.check('#post-consent');
  await page.uncheck('#post-share');
  assert.equal(await page.isChecked('#post-consent'),false);
  assert.equal(submissions,beforeCount+1);
  await deliver(page,'file','',true);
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
  await page.click('#close-post');
}
async function commentCheck(){
  const phone=await visit(320,568,true);
  await phone.tap('#community-open');
  await phone.waitForSelector('#post-form');
  await phone.tap('[data-kind=feedback]');
  assert.equal(await phone.isVisible('#post-share'),false);
  assert.ok(await phone.locator('#dispatch').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await phone.selectOption('#feedback-category',{label:'性能'});
  await phone.fill('#post-author','GZone 自动验收');
  await phone.fill('#post-message','正式站反馈检查，完成后自动撤回。');
  await phone.locator('#post-message').pressSequentially('mfrw');
  assert.equal(await phone.getAttribute('#home','data-page'),'hub');
  await snapshot(phone,'phone');
  await deliver(phone,'feedback');
  await phone.tap('#post-more');
  await phone.tap('[data-kind=clip]');
  await phone.tap('[data-source=link]');
  assert.equal(await phone.isVisible('#post-share'),false);
  await phone.fill('#video-link','https://gzt7815.github.io/apex-formula/');
  await deliver(phone,'link');
  await phone.click('#close-post');
}
async function highlightsCheck(){
  const page=await visit(390,844,true),requests=[];
  const path=serviceOrigin+'/highlights/';
  page.on('request',r=>{if(r.url().startsWith(path))requests.push(r.url());});
  await page.tap('#rank-open');
  await page.waitForSelector('#rank-driver');
  assert.deepEqual(requests,[],'Opening a board must not download clips or their listing');
  for(const track of ['bahrain','monza']){
    const result=page.waitForResponse(r=>r.url().startsWith(path+track+'?'));
    await page.tap('#rank-films');
    const r=await result;
    assert.equal(r.status(),200);
    const data=await r.json();
    assert.equal(data.track,track);
    assert.ok(data.items.every(v=>Object.keys(v).sort().join(',')==='author,bytes,clip'&&
      v.author&&/^[a-f0-9]{32}$/.test(v.clip)&&Number.isInteger(v.bytes)));
    await page.waitForSelector('#film-reload:enabled');
    assert.equal(await page.locator('#film-list button').count(),data.items.length);
    assert.equal(await page.getAttribute('#film-view video','src'),null);
    assert.equal(await page.isVisible('#film-view'),false);
    assert.equal(await page.locator('#dispatch').evaluate(d=>d.scrollWidth<=d.clientWidth+1),true);
    assert.equal(requests.filter(url=>!url.includes('?offset=')).length,0,'no autoplay or thumbnail downloads');
    if(!data.items.length)assert.match(await page.textContent('#film-message'),/没有精选/);
    if(track==='bahrain'){
      assert.match(await page.textContent('#film-bar'),/巴林/);
      await snapshot(page,'films');
      await page.tap('#film-close');await page.tap('#rank-track');
      await page.tap('#tracks button[data-track=monza]');
    }else{
      assert.match(await page.textContent('#film-bar'),/蒙扎/);
      await page.tap('#film-add');await page.waitForSelector('#post-form');
      assert.equal(await page.isChecked('#post-share'),false);
      assert.equal(await page.isVisible('#post-share'),false);
      await page.tap('#close-post');
    }
  }
  assert.equal(await page.getAttribute('#home','data-page'),'rank');
  console.log('VERIFIED per-circuit highlights, anonymous metadata, lazy playback and private defaults');
}
async function inboxCheck(){
  const page=await visit(1024,680);
  await page.click('#community-open');
  const admin=await page.getAttribute('#inbox-link','href');
  assert.equal(admin,serviceOrigin+'/inbox');
  // A zero ID cannot be generated by randomUUID. No moderator credentials,
  // real submission or valid state are ever used for this check.
  const id='0'.repeat(32);
  const probe=admin+'/mark/'+id+'?tab=candidate&offset=0';
  // visit() owns a single-page context. Open a separate, signed-out
  // browser context for the reviewer page and its native navigation.
  const gate=await browser.newPage();
  try{
    const locked=await gate.goto(admin);
    assert.equal(locked.status(),401);
    assert.match(await locked.text(),/signin-with-chatgpt/);
    assert.equal(await locked.headerValue('referrer-policy'),'same-origin');
    // Use native form navigation in the deployed document. fetch() would
    // send Origin even with the old, broken no-referrer policy.
    const posted=gate.waitForResponse(r=>r.url()===probe&&r.request().method()==='POST');
    await gate.evaluate(action=>{
      const form=document.createElement('form'),button=document.createElement('button');
      form.method='post';
      form.action=action;
      button.name='state';
      button.value='check';
      form.append(button);
      document.body.append(form);
      form.requestSubmit(button);
    },probe);
    const result=await posted;
    assert.equal(await result.request().headerValue('origin'),serviceOrigin);
    assert.equal(result.status(),401,'correct origin still requires the reviewer login');
    assert.match(await result.text(),/请先登录/);
    console.log('PRIVATE INBOX Chrome native same-origin form reached sign-in gate',result.status());
  }finally{await gate.close();}
  for(const origin of ['null',new URL(page.url()).origin]){
    const blocked=await page.request.post(probe,{headers:{Origin:origin},form:{state:'check'},maxRedirects:0});
    assert.equal(blocked.status(),403);
    const message=await blocked.text();
    assert.match(message,/投稿状态没有更改/);
    assert.match(message,/href="\/inbox\?tab=candidate&amp;offset=0"/);
  }
  console.log('PRIVATE INBOX opaque and cross-origin forms rejected with a return link');
  const media=await page.request.get(admin+'/file/'+id);
  assert.equal(media.status(),401);
  console.log('PRIVATE INBOX anonymous visitors require sign-in');
}
try{
  for(const check of [inboxCheck,highlightsCheck,commentCheck,captureCheck]){
    try{await check();}
    catch(error){
      console.error(check.name,error.message.slice(0,520));
      errors.push(check.name+' failed');
    }
  }
  assert.deepEqual(errors,[]);
}finally{
  for(const p of pages){
    const status=await p.evaluate(async url=>Promise.all(probes.map(async entry=>
      (await fetch(url+'/withdraw',{method:'POST',body:JSON.parse(entry).token})).status)),url).catch(()=>[0]);
    if(status.length)console.log('Probe cleanup status',status);
  }
  await browser.close();
}
