import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';

const dir=join(process.env.RUNNER_TEMP,'arrival');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});
const errors=[];
async function visit(options={},freeze=false){
  const page=await browser.newPage(options);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(freeze=>{
    window.steps=[];
    window.litFrames=0;
    if(!freeze){
      const observe=()=>{
        const screen=document.getElementById('loading');
        if(screen?.hidden)return;
        const car=document.getElementById('launch-car');
        if(screen?.hasAttribute('data-lit')&&car?.naturalWidth&&
          Number(getComputedStyle(car.parentElement).opacity)>.9&&
          Number(getComputedStyle(screen).opacity)>.9)window.litFrames++;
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
  },freeze);
  // Freeze the browser clock only for inspection of short-lived frames.
  // The subsequent navigation and the desktop playback run in real time.
  if(freeze){
    const t=Date.now();
    await page.clock.install({time:t});
    await page.clock.pauseAt(t+10000);
  }
  await openSite(page,'&mute=1&track=bahrain');
  return page;
}
// A decoded image and an opaque layer alone don't prove the compositor
// painted the car. Check the silver nose in the actual browser capture.
async function capture(page,name,scene){
  const rect=scene==='intro'?await page.locator('#launch-car').boundingBox():null;
  const frame=await page.screenshot({path:join(dir,name+'.jpg'),type:'jpeg',quality:91});
  if(scene!=='intro')return;
  const silver=await page.evaluate(async({rect,jpeg})=>{
    const shot=new Image();
    shot.src='data:image/jpeg;base64,'+jpeg;
    await shot.decode();
    const ctx=new OffscreenCanvas(48,48).getContext('2d');
    ctx.drawImage(shot,rect.x+rect.width*.463,rect.y+rect.height*.61,
      rect.width*.074,rect.height*.119,0,0,48,48);
    const {data}=ctx.getImageData(0,0,48,48);
    let count=0;
    for(let i=0;i<data.length;i+=4){
      const r=data[i],g=data[i+1],b=data[i+2];
      if(r>106&&g>94&&b>85&&Math.max(r,g,b)-Math.min(r,g,b)<55)count++;
    }
    return count/(48*48);
  },{rect,jpeg:frame.toString('base64')});
  console.log('ARRIVAL visible nose',name,silver);
  assert.ok(silver>.35,name+' car not painted');
}
async function shot(page,name,width,height,scene){
  await page.setViewportSize({width,height});
  if(scene==='intro'){
    await page.waitForSelector('#loading[data-lit]');
    await page.locator('#launch-car').evaluate(img=>img.decode());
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
    const brand=rect('launch-brand');
    const base={scene:screen.dataset.scene,viewport:[innerWidth,innerHeight],
      full:rect('loading').width>=innerWidth-1&&rect('loading').height>=innerHeight-1};
    if(scene==='intro'){
      const car=rect('launch-car'),lights=rect('launch-lights'),skip=rect('skip-intro');
      const arrow=document.querySelector('#skip-intro svg').getBoundingClientRect();
      return {...base,fits:['launch-brand','launch-lights','skip-intro'].every(fits),
        skip:skip.width>=76&&skip.height>=44&&arrow.width>=16&&arrow.right<=skip.right,
        lit:document.getElementById('launch-car').naturalWidth>0&&Number(getComputedStyle(document.querySelector('.studio-shot')).opacity)>.9,
        // The car spans 73.4% of its studio plate, from 17% to 86% vertically.
        wings:car.left+car.width*.13>=0&&car.right-car.width*.13<=innerWidth,
        gap:Math.round(car.top+car.height*.17-brand.bottom),
        floor:Math.round(lights.top-(car.top+car.height*.86))};
    }
    const ids=['launch-brand','arrival-mode','arrival-place','arrival-name','arrival-data','arrival-map','arrival-status'];
    return {...base,fits:ids.every(fits),gap:Math.round(rect('arrival-status').top-rect('arrival-data').bottom),
      floor:Math.round(rect('arrival-status').top-rect('arrival-map').bottom)};
  },scene);
  console.log('ARRIVAL',name,result);
  assert.equal(result.scene,scene);
  assert.ok(result.fits&&result.full&&result.gap>0&&result.floor>0);
  if(scene==='intro')assert.ok(result.wings&&result.skip&&result.lit);
}

try{
  const phone=await visit({isMobile:true,hasTouch:true,viewport:{width:390,height:844}},true);
  assert.equal(await phone.evaluate(()=>document.getElementById('home').inert),true);
  assert.equal(await phone.locator('#launch-lights i').count(),5);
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
    if(reducedMotion==='no-preference'){
      await page.waitForFunction(()=>window.litFrames>=3);
      await capture(page,'playback-intro','intro');
    }
    await page.waitForSelector('#home');
    await page.waitForSelector('#loading',{state:'hidden'});
    const frames=await page.evaluate(()=>window.litFrames);
    console.log('ARRIVAL live frames with car illuminated',reducedMotion,frames);
    assert.ok(reducedMotion==='reduce'?frames===0:frames>0);
    assert.equal(await page.getAttribute('#loading','data-scene'),reducedMotion==='reduce'?'still':'intro');
    assert.equal(await page.locator('#road canvas').count(),0);
    assert.equal(await page.evaluate(()=>document.getElementById('home').inert),false);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('apex-27.webp'))),
      reducedMotion!=='reduce');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('ARRIVAL autoplay, touch and keyboard skips, warm return, motion preference and live frame handoff passed');
}finally{await browser.close();}
