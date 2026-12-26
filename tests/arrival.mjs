import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';

const dir=join(process.env.RUNNER_TEMP,'arrival');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});
const errors=[];
async function visit(options={},freeze=false,sound=false){
  // Share a profile and HTTP cache between tabs in the same visit, while
  // keeping each independent playback scenario in its own browser context.
  const context=await browser.newContext(options);
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({freeze,sound})=>{
    // An earlier game opening must never hide a new film.
    sessionStorage.setItem('apex.opened','1');
    window.steps=[];
    window.intro={frames:0,ended:false,requests:0};
    if(sound)localStorage.setItem('apex.driver',JSON.stringify({sound:false}));
    document.addEventListener('play',e=>{
      if(e.target.id==='launch-film')intro.requests++;
    },true);
    document.addEventListener('ended',e=>{
      if(e.target.id==='launch-film')intro.ended=true;
    },true);
    if(!freeze){
      const observe=()=>{
        const screen=document.getElementById('loading');
        if(screen?.hidden)return;
        const v=document.getElementById('launch-film');
        if(v?.readyState>=2&&v.currentTime>.12&&!v.paused&&
            Number(getComputedStyle(screen).opacity)>.9)intro.frames++;
        requestAnimationFrame(observe);
      };
      requestAnimationFrame(observe);
    }
    new MutationObserver(changes=>{
      for(const {target} of changes){
        const v=target.dataset.step;
        if(v&&v!==steps.at(-1))steps.push(v);
      }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-step']});
  },{freeze,sound});
  // Freeze the browser clock only for inspection of short-lived frames.
  // The subsequent navigation and the desktop playback run in real time.
  if(freeze){
    const t=Date.now();
    await page.clock.install({time:t});
    await page.clock.pauseAt(t+10000);
  }
  await openSite(page,(sound?'':'&mute=1')+'&track=bahrain');
  if(freeze){
    await page.waitForSelector('#loading:is([data-playing],[data-blocked],[data-still])');
    const view=await page.locator('#loading').evaluate(el=>({
      playing:el.hasAttribute('data-playing'),state:el.dataset.scene,
      blocked:el.hasAttribute('data-blocked'),fallback:el.hasAttribute('data-still'),
      hidden:document.hidden,network:navigator.connection?.effectiveType
    }));
    console.log('FILM',view);
    assert.ok(view.playing&&!view.fallback&&!view.blocked);
    // A native movie has its own media clock. Seek an actual decoded
    // title frame for the viewport checks, then test playback separately.
    await page.locator('#launch-film').evaluate(async v=>{
      v.pause();
      await new Promise(resolve=>{
        v.addEventListener('seeked',resolve,{once:true});
        v.currentTime=2.6;
      });
    });
  }
  return page;
}
// Check the compositor, not just the video metadata. V5 settles on its
// complete mark at 2s. Sample the actual silver letters and blue Z.
async function capture(page,name,scene){
  const rect=scene==='intro'?await page.locator('#launch-film').boundingBox():null;
  const frame=await page.screenshot({path:join(dir,name+'.jpg'),type:'jpeg',quality:91});
  if(['phone-intro','desktop-grid','playback-intro'].includes(name))console.log('ARRIVAL_JPEG',name,frame.toString('base64'));
  if(scene!=='intro')return;
  const pixels=await page.evaluate(async({rect,jpeg})=>{
    const shot=new Image();
    shot.src='data:image/jpeg;base64,'+jpeg;
    await shot.decode();
    const ctx=new OffscreenCanvas(330,44).getContext('2d');
    ctx.drawImage(shot,rect.x+rect.width*388/1920,rect.y+rect.height*463/1080,
      rect.width*1183/1920,rect.height*153/1080,0,0,330,44);
    const {data}=ctx.getImageData(0,0,330,44);
    let silver=0,blue=0,tail=0;
    for(let i=0;i<data.length;i+=4){
      const r=data[i],g=data[i+1],b=data[i+2],x=i/4%330;
      if(r>118&&g>125&&b>135&&b-r<80){
        silver++;
        if(x>303)tail++;
      }
      if(x<78&&b>126&&b-r>78)blue++;
    }
    return {silver,blue,tail};
  },{rect,jpeg:frame.toString('base64')});
  console.log('ARRIVAL chrome, blue and last letter',name,pixels);
  assert.ok(pixels.silver>2100&&pixels.blue>180&&pixels.tail>75,name+' incomplete title');
}
async function shot(page,name,width,height,scene){
  await page.setViewportSize({width,height});
  if(scene==='intro'){
    await page.waitForSelector('#launch-film');
  }else await page.locator('#arrival-place img').evaluate(img=>img.decode());
  await page.evaluate(()=>document.fonts.ready);
  // Do not disable CSS animations at capture time. The compositor may
  // still have the previous opacity even after a forced animation finish.
  await page.waitForFunction(()=>document.getElementById('loading').getAnimations({subtree:true})
    .every(a=>!Number.isFinite(a.effect.getTiming().iterations)||a.playState==='finished'),
    null,{polling:80,timeout:10000});
  await capture(page,name,scene);
  const result=await page.evaluate(scene=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect();
    const fits=id=>{
      const r=rect(id);
      return r.width>0&&r.height>0&&r.left>=-.5&&r.right<=innerWidth+.5&&r.top>=-.5&&r.bottom<=innerHeight+.5;
    };
    const screen=document.getElementById('loading');
    const base={scene:screen.dataset.scene,viewport:[innerWidth,innerHeight],
      full:rect('loading').width>=innerWidth-1&&rect('loading').height>=innerHeight-1};
    if(scene==='intro'){
      const film=rect('launch-film');
      return {...base,fits:film.left+film.width*.2>=0&&film.left+film.width*.82<=innerWidth,
        gap:film.top+.42*film.height,floor:innerHeight-(film.top+.58*film.height),
        aspect:Math.abs(film.width/film.height-16/9)<.01};
    }
    const ids=['launch-brand','arrival-mode','arrival-place','arrival-name','arrival-data','arrival-status'];
    return {...base,fits:ids.every(fits),gap:Math.round(rect('arrival-status').top-rect('arrival-data').bottom),
      floor:Math.round(rect('arrival-name').top-rect('launch-brand').bottom)};
  },scene);
  console.log('ARRIVAL',name,result);
  assert.equal(result.scene,scene);
  assert.ok(result.fits&&result.full&&result.gap>0&&result.floor>0);
  if(scene==='intro'){
    assert.ok(result.aspect);
    assert.equal(await page.locator('#skip-intro').count(),0);
  }
}

async function finishFilm(page){
  assert.ok(await page.locator('#home').evaluate(el=>el.inert));
  // The inspection clock has paused only JS. Let the actual media decoder
  // reach the end, then advance just the transition to the menu.
  await page.locator('#launch-film').evaluate(async video=>{
    const ended=new Promise(resolve=>video.addEventListener('ended',resolve,{once:true}));
    await video.play();
    await ended;
  });
  await page.clock.runFor(210);
  await page.waitForSelector('#home:not([inert])');
  assert.ok(await page.evaluate(()=>window.intro.ended));
}

try{
  const phone=await visit({isMobile:true,hasTouch:true,viewport:{width:390,height:844}},true);
  assert.equal(await phone.evaluate(()=>document.getElementById('home').inert),true);
  assert.equal(await phone.isVisible('#intro-audio'),false);
  assert.deepEqual(await phone.locator('#launch-film').evaluate(v=>[v.videoWidth,v.videoHeight,Math.round(v.duration),v.muted,v.playsInline]),[1920,1080,4,true,true]);
  const src=await phone.locator('#launch-film').evaluate(v=>v.currentSrc);
  assert.equal(new URL(src).origin+new URL(src).pathname,'https://gzt7815.github.io/gzone-track/art/gzone-track.mp4');
  const supplied=await readFile(new URL('../drive/art/gzone-track.mp4',import.meta.url));
  const live=await phone.request.get(src);
  assert.ok(live.ok()&&(await live.body()).equals(supplied),'Published movie differs from the master');
  // At 2.6 s the chrome varies vertically. A white join inside either
  // letter makes the horizontal contrast spike even at native resolution.
  const joins=await phone.locator('#launch-film').evaluate(video=>{
    const ctx=new OffscreenCanvas(640,12).getContext('2d');
    ctx.drawImage(video,896,552,640,12,0,0,640,12);
    const {data}=ctx.getImageData(0,0,640,12);
    function contrast(left,right,rows){
      let total=0;
      for(let y=0;y<rows;y++){
        let min=255,max=0;
        for(let x=left;x<=right;x++){
          const g=data[(y*640+x-896)*4+1];
          min=Math.min(min,g);
          max=Math.max(max,g);
        }
        total+=max-min;
      }
      return total/rows;
    }
    return {e:contrast(899,915,12),k:contrast(1484,1517,8)};
  });
  console.log('ARRIVAL internal title contrast',joins);
  assert.ok(joins.e<16&&joins.k<16,'Visible seam inside the opening title');
  await shot(phone,'phone-intro',390,844,'intro');
  await shot(phone,'wide-intro',844,390,'intro');
  await shot(phone,'tablet-intro',768,1024,'intro');
  await phone.touchscreen.tap(384,510);
  await finishFilm(phone);
  assert.equal(await phone.locator('#road canvas').count(),0);
  await phone.tap('#launch');
  await phone.waitForSelector('#loading[data-step=grid]');
  assert.equal(await phone.textContent('#arrival-name'),'巴林国际赛车场');
  assert.equal(await phone.textContent('#arrival-km'),'5.412');
  assert.equal(await phone.textContent('#arrival-turns'),'15');
  assert.equal(await phone.isVisible('#hud'),false);
  assert.equal(await phone.locator('#arrival-map,.route-tail,#loading canvas').count(),0);
  assert.ok(await phone.locator('#launch-brand svg path:last-child').evaluate(p=>p.getAnimations().length>0));
  await phone.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await phone.locator('#launch-brand').evaluate(el=>el.getAnimations({subtree:true}).length),0);
  await phone.emulateMedia({reducedMotion:'no-preference'});
  await shot(phone,'phone-grid',390,844,'track');
  await shot(phone,'compact-grid',320,568,'track');
  await shot(phone,'wide-grid',844,390,'track');
  await phone.clock.resume();
  await phone.waitForSelector('#hud',{timeout:60000});
  assert.deepEqual(await phone.evaluate(()=>window.steps),['grid','scene','frame','ready']);
  assert.equal(await phone.locator('#loading').count(),0);
  assert.equal(await phone.textContent('#speed'),'0');
  assert.equal(await phone.locator('#road canvas').count(),1);
  await phone.keyboard.press('Escape');
  await phone.click('#backHome');
  await phone.waitForSelector('#home');
  assert.equal(await phone.locator('#loading').getAttribute('data-scene'),'return');
  assert.equal(new URL(phone.url()).searchParams.has('fromTrack'),false);
  await phone.context().close();

  const desktop=await visit({viewport:{width:1440,height:900}},true);
  await shot(desktop,'desktop-intro',1440,900,'intro');
  await desktop.keyboard.press('Enter');
  await desktop.keyboard.press('Space');
  await desktop.keyboard.press('Escape');
  await finishFilm(desktop);
  assert.equal(await desktop.locator('#road canvas').count(),0);
  await desktop.click('#launch');
  await shot(desktop,'desktop-grid',1440,900,'track');
  await desktop.context().close();

  for(const reducedMotion of ['no-preference','reduce']){
    const page=await visit({reducedMotion,viewport:{width:1440,height:900}});
    const normal=reducedMotion==='no-preference';
    if(normal){
      await page.waitForFunction(()=>document.getElementById('launch-film')?.currentTime>=2.18);
      await capture(page,'playback-intro','intro');
    }
    await page.waitForSelector('#home:not([inert])');
    await page.waitForSelector('#loading',{state:'hidden'});
    const stats=await page.evaluate(()=>window.intro);
    console.log('ARRIVAL live frames',reducedMotion,stats);
    assert.ok(stats.frames>=3&&stats.ended&&stats.requests===1);
    assert.equal(await page.getAttribute('#loading','data-scene'),'intro');
    assert.equal(await page.locator('#road canvas,#launch-film').count(),0);
    const movieCount=()=>page.evaluate(()=>performance.getEntriesByType('resource')
      .filter(e=>e.name.includes('gzone-track.mp4')).length);
    assert.ok(await movieCount()>0);
    // A wordmark should be inert on both mouse and keyboard.
    const box=await page.locator('#brand').boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    assert.equal(await page.locator('video,#dispatch[open]').count(),0);
    assert.equal(await page.locator('.identity :is(button,a,[tabindex])').count(),0);
    await page.reload();
    await page.waitForSelector('#home:not([inert])');
    assert.equal(await page.getAttribute('#loading','data-scene'),'return');
    assert.equal(await movieCount(),0);
    if(normal){
      // Same browser, same cache and profile, but a fresh tab.
      const fresh=await page.context().newPage();
      fresh.on('pageerror',e=>errors.push(e.message));
      await openSite(fresh,'&mute=1');
      await fresh.waitForFunction(()=>document.getElementById('launch-film')?.currentTime>.3);
      assert.ok(await fresh.locator('#home').evaluate(el=>el.inert));
      await fresh.waitForSelector('#home:not([inert])');
      assert.ok(await fresh.evaluate(()=>!!sessionStorage.getItem('gzone.track.intro')));
      await fresh.close();
    }
    await page.context().close();
  }
  const sound=await visit({},false,true);
  await sound.waitForFunction(()=>document.querySelector('#launch-film')?.currentTime>1);
  assert.equal(await sound.getAttribute('#intro-audio','aria-pressed'),'false');
  await sound.click('#intro-audio');
  assert.ok(await sound.locator('#launch-film').evaluate(v=>!v.muted&&v.currentTime<.8&&!v.paused));
  await sound.click('#intro-audio');
  assert.ok(await sound.locator('#launch-film').evaluate(v=>v.muted));
  await sound.keyboard.press('Escape');
  await sound.waitForSelector('#home:not([inert])');
  assert.ok(await sound.evaluate(()=>window.intro.ended));
  await sound.context().close();

  // An interrupted decoder can report a late timeupdate as load() resets
  // the media clock. Keep the static title brief, then retry on reload.
  const interrupted=await visit();
  await interrupted.waitForFunction(()=>document.getElementById('launch-film')?.currentTime>.35);
  await interrupted.locator('#launch-film').evaluate(v=>{
    v.dispatchEvent(new Event('error'));
    v.dispatchEvent(new Event('timeupdate'));
    v.dispatchEvent(new Event('progress'));
  });
  await interrupted.waitForSelector('#loading[data-still] #launch-brand');
  await interrupted.waitForSelector('#home:not([inert])',{timeout:7000});
  assert.equal(await interrupted.evaluate(()=>sessionStorage.getItem('gzone.track.intro')),null);
  await interrupted.reload();
  await interrupted.waitForFunction(()=>document.getElementById('launch-film')?.currentTime>.35);
  const pausedAt=await interrupted.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
    return document.getElementById('launch-film').currentTime;
  });
  await interrupted.waitForTimeout(400);
  assert.ok(await interrupted.locator('#launch-film').evaluate((v,t)=>
    v.paused&&Math.abs(t-v.currentTime)<.1&&document.getElementById('home').inert,pausedAt));
  await interrupted.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await interrupted.waitForSelector('#home:not([inert])');
  assert.ok(await interrupted.evaluate(()=>intro.ended&&!!sessionStorage.getItem('gzone.track.intro')));
  await interrupted.context().close();
  console.log('ARRIVAL fresh tab, interrupted playback, retry and background pause passed');

  // A browser can require a user gesture even for muted playback. Keep the
  // garage locked until that gesture starts the real movie and it ends.
  const blocked=await browser.newPage();
  blocked.on('pageerror',e=>errors.push(e.message));
  await blocked.addInitScript(()=>{
    const play=HTMLMediaElement.prototype.play;
    let allowed=false;
    document.addEventListener('click',event=>{
      if(event.isTrusted&&event.target.closest('#intro-audio'))allowed=true;
    },true);
    HTMLMediaElement.prototype.play=function(){
      if(this.id==='launch-film'&&!allowed)
        return Promise.reject(new DOMException('A gesture is required','NotAllowedError'));
      return play.call(this);
    };
  });
  await openSite(blocked);
  await blocked.waitForSelector('#loading[data-blocked] #intro-audio');
  assert.equal(await blocked.textContent('#intro-audio span'),'播放片头');
  await blocked.keyboard.press('Escape');
  assert.ok(await blocked.locator('#home').evaluate(el=>el.inert));
  await blocked.click('#intro-audio');
  await blocked.waitForFunction(()=>document.getElementById('launch-film')?.currentTime>.3);
  await blocked.waitForSelector('#home:not([inert])');
  assert.ok(await blocked.evaluate(()=>!!sessionStorage.getItem('gzone.track.intro')));
  await blocked.close();

  for(const saveData of [true,false]){
    const page=await browser.newPage();
    const requests=[];
    if(saveData)await page.addInitScript(()=>Object.defineProperties(navigator.connection,{
      saveData:{get:()=>true},downlink:{get:()=>.6},effectiveType:{get:()=>'2g'}
    }));
    await page.route('**/art/gzone-track.mp4*',route=>{
      requests.push(route.request().url());
      return saveData?route.continue():route.abort('failed');
    });
    await openSite(page,'&mute=1');
    await page.waitForSelector('#home:not([inert])');
    assert.ok(requests.length>0);
    assert.equal(await page.locator('#loading[data-still]').count(),saveData?0:1);
    assert.equal(await page.evaluate(()=>!!sessionStorage.getItem('gzone.track.intro')),saveData);
    assert.equal(await page.locator('#launch-brand path').count(),3);
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('ARRIVAL full first entry, static garage logo, repeat visit, audio controls, fallback and grid handoff passed');
}finally{await browser.close();}
