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
  const page=await browser.newPage(options);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({freeze,sound})=>{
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
    await page.waitForSelector('#loading[data-playing]');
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
      const film=rect('launch-film'),skip=rect('skip-intro');
      const arrow=document.querySelector('#skip-intro svg').getBoundingClientRect();
      return {...base,fits:fits('skip-intro')&&film.left+film.width*.2>=0&&film.left+film.width*.82<=innerWidth,
        skip:skip.width>=76&&skip.height>=44&&arrow.width>=16&&arrow.right<=skip.right,
        gap:film.top+.42*film.height,floor:skip.top-(film.top+.58*film.height),
        aspect:Math.abs(film.width/film.height-16/9)<.01};
    }
    const ids=['launch-brand','arrival-mode','arrival-place','arrival-name','arrival-data','arrival-map','arrival-status'];
    return {...base,fits:ids.every(fits),gap:Math.round(rect('arrival-status').top-rect('arrival-data').bottom),
      floor:Math.round(rect('arrival-status').top-rect('arrival-map').bottom)};
  },scene);
  console.log('ARRIVAL',name,result);
  assert.equal(result.scene,scene);
  assert.ok(result.fits&&result.full&&result.gap>0&&result.floor>0);
  if(scene==='intro')assert.ok(result.aspect&&result.skip);
}

try{
  const phone=await visit({isMobile:true,hasTouch:true,viewport:{width:390,height:844}},true);
  assert.equal(await phone.evaluate(()=>document.getElementById('home').inert),true);
  assert.equal(await phone.isVisible('#intro-audio'),false);
  assert.deepEqual(await phone.locator('#launch-film').evaluate(v=>[v.videoWidth,v.videoHeight,Math.round(v.duration),v.muted,v.playsInline]),[1920,1080,4,true,true]);
  const src=await phone.locator('#launch-film').evaluate(v=>v.currentSrc);
  assert.equal(new URL(src).origin+new URL(src).pathname,'https://gzt7815.github.io/apex-formula/art/gzone-track.mp4');
  const supplied=await readFile(new URL('../drive/art/gzone-track.mp4',import.meta.url));
  const live=await phone.request.get(src);
  assert.ok(live.ok()&&(await live.body()).equals(supplied),'Published movie differs from the master');
  await shot(phone,'phone-intro',390,844,'intro');
  await shot(phone,'wide-intro',844,390,'intro');
  await shot(phone,'tablet-intro',768,1024,'intro');
  await phone.touchscreen.tap(384,510);
  await phone.clock.runFor(180);
  await phone.waitForSelector('#home');
  assert.equal(await phone.locator('#road canvas').count(),0);
  await phone.tap('#launch');
  await phone.waitForSelector('#loading[data-step=grid]');
  assert.equal(await phone.textContent('#arrival-name'),'巴林国际赛车场');
  assert.equal(await phone.textContent('#arrival-km'),'5.412');
  assert.equal(await phone.textContent('#arrival-turns'),'15');
  assert.equal(await phone.isVisible('#hud'),false);
  assert.ok(await phone.locator('.route-tail').evaluate(p=>p.getTotalLength()>5000&&p.getAnimations().length>0));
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
  await phone.close();

  const desktop=await visit({viewport:{width:1440,height:900}},true);
  await shot(desktop,'desktop-intro',1440,900,'intro');
  await desktop.keyboard.press('Enter');
  await desktop.clock.runFor(180);
  await desktop.waitForSelector('#home');
  assert.equal(await desktop.locator('#road canvas').count(),0);
  await desktop.click('#launch');
  await shot(desktop,'desktop-grid',1440,900,'track');
  await desktop.close();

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
    assert.ok(normal?stats.frames>=3&&stats.ended:stats.frames===0&&stats.requests===0);
    assert.equal(await page.getAttribute('#loading','data-scene'),normal?'intro':'still');
    assert.equal(await page.locator('#road canvas,#launch-film').count(),0);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('gzone-track.mp4'))),normal);
    await page.click('#replay-intro');
    await page.waitForFunction(()=>document.querySelector('#intro-replay')?.currentTime>.15);
    assert.ok(await page.locator('#intro-replay').evaluate(v=>v.muted&&v.playsInline));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#dispatch video',{state:'detached'});
    await page.close();
  }
  const sound=await visit({},false,true);
  await sound.waitForFunction(()=>document.querySelector('#launch-film')?.currentTime>1);
  assert.equal(await sound.getAttribute('#intro-audio','aria-pressed'),'false');
  await sound.click('#intro-audio');
  assert.ok(await sound.locator('#launch-film').evaluate(v=>!v.muted&&v.currentTime<.8&&!v.paused));
  await sound.click('#intro-audio');
  assert.ok(await sound.locator('#launch-film').evaluate(v=>v.muted));
  await sound.click('#skip-intro');
  await sound.waitForSelector('#home:not([inert])');
  await sound.close();

  for(const saveData of [true,false]){
    const page=await browser.newPage();
    const requests=[];
    if(saveData)await page.addInitScript(()=>Object.defineProperty(navigator.connection,'saveData',{get:()=>true}));
    await page.route('**/art/gzone-track.mp4*',route=>{
      requests.push(route.request().url());
      return route.abort('failed');
    });
    await openSite(page,'&mute=1&track=monza');
    await page.waitForSelector('#home:not([inert])');
    assert.equal(await page.locator('#loading[data-still]').count(),1);
    assert.equal(requests.length>0,!saveData);
    assert.equal(await page.locator('#launch-brand path').count(),3);
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('ARRIVAL original film, touch and keyboard skips, motion preference, mute, replay, fallback and grid handoff passed');
}finally{await browser.close();}
