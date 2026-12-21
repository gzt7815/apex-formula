import {chromium} from 'playwright';
import {engineClip} from './engine-clip.mjs';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';

// Observe the actual published audio graph, including the worklet. A zero
// gain stage AND a muted browser keep all measurements silent.
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--autoplay-policy=user-gesture-required']});
const errors=[];
async function visit({mobile=false,quiet=false,lean=false,external=false}={}){
  const page=await browser.newPage({viewport:mobile?{width:375,height:812}:{width:1050,height:720},hasTouch:mobile});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200));});
  await page.addInitScript(({legacy,lean,external})=>{
    if(external){
      const native=HTMLScriptElement.supports.bind(HTMLScriptElement);
      HTMLScriptElement.supports=key=>key==='importmap'?false:native(key);
      const create=URL.createObjectURL.bind(URL);
      URL.createObjectURL=file=>{
        if(file.type==='text/javascript')throw Error('Blocked script blob');
        return create(file);
      };
    }
    const probe=window.probe={contexts:0,closed:0,loops:0,started:0,stopped:0,ended:0,worklets:0,legacy:0,failures:0};
    const original=AudioNode.prototype.connect,taps=new Map(),Node=window.AudioWorkletNode;
    AudioNode.prototype.connect=function(dest,...args){
      const ac=this.context;
      if(dest!==ac.destination)return original.call(this,dest,...args);
      // Sample the final mix. A disconnected analyser can keep returning
      // its last nonzero block forever after a menu fade has ended.
      if(!taps.has(ac)){
        const tap=ac.createAnalyser(),silent=ac.createGain(),clock=ac.createConstantSource();
        tap.fftSize=2048;silent.gain.value=0;clock.offset.value=0;
        original.call(clock,tap);clock.start();
        original.call(tap,silent);
        original.call(silent,dest);
        taps.set(ac,[tap,new Float32Array(tap.fftSize)]);
        if(!legacy)window.monitor={ac,tap,silent,Node};
      }
      original.call(this,taps.get(ac)[0]);
      return dest;
    };
    window.volume=()=>Math.max(0,...Array.from(taps.values(),([tap,pcm])=>{
      tap.getFloatTimeDomainData(pcm);
      let energy=0;
      for(const x of pcm)energy+=x*x;
      return Math.sqrt(energy/pcm.length);
    }));
    const start=AudioBufferSourceNode.prototype.start;
    const stop=AudioBufferSourceNode.prototype.stop;
    const disconnect=AudioBufferSourceNode.prototype.disconnect;
    const playing=new Set();
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.loop){
        probe.channels=this.buffer.numberOfChannels;
        probe.seconds=this.buffer.duration;
        probe.started++;playing.add(this);probe.loops=playing.size;
        this.addEventListener('ended',()=>probe.ended++);
      }
      return start.apply(this,args);
    };
    AudioBufferSourceNode.prototype.stop=function(...args){
      if(playing.has(this))probe.stopped++;
      return stop.apply(this,args);
    };
    AudioBufferSourceNode.prototype.disconnect=function(...args){
      const result=disconnect.apply(this,args);
      playing.delete(this);probe.loops=playing.size;
      return result;
    };
    window.AudioContext=class extends AudioContext{
      constructor(...args){
        super(...args);probe.contexts++;
        if(legacy)Object.defineProperty(this,'audioWorklet',{value:null});
      }
      async close(){
        await super.close();
        if(this.state!=='closed')return;
        taps.delete(this);
        probe.closed++;probe.contexts--;
      }
      createScriptProcessor(...args){probe.legacy++;return super.createScriptProcessor(...args);}
    };
    window.AudioWorkletNode=class extends AudioWorkletNode{
      constructor(...args){
        super(...args);probe.worklets++;
        this.onprocessorerror=()=>probe.failures++;
      }
    };
    if(legacy){
      // Exercise the lean view and both mobile audio fallbacks.
      window.Worker=undefined;
    }
    if(legacy||lean){
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        return kind.includes('webgl')?null:get.call(this,kind,...args);
      };
    }
  },{legacy:mobile,lean,external});
  await openSite(page,quiet?'&mute=1':'');
  await page.waitForSelector('#home');
  const state=()=>page.evaluate(()=>({...window.probe,rms:window.volume()}));
  async function waitForAudio(predicate){
    try{
      await page.waitForFunction(predicate);
      return await state();
    }catch(error){
      console.error('Audio state at timeout',await state(),errors);
      throw error;
    }
  }
  const audible=()=>waitForAudio(()=>window.volume()>.002);
  const silent=()=>waitForAudio(()=>!window.probe.loops &&
    window.probe.started===window.probe.stopped && window.volume()<.00005);
  const profile=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('apex.driver')));
  const click=selector=>mobile?page.tap(selector):page.click(selector);
  assert.equal((await state()).contexts,0);
  assert.equal(await page.getAttribute('#music','aria-pressed'),String(!quiet));
  assert.equal(await page.evaluate(()=>{
    const m=document.querySelector('#music').getBoundingClientRect();
    const nav=document.querySelector('#sections').getBoundingClientRect();
    const icon=document.querySelector('#music svg').getBoundingClientRect();
    return m.x>=0 && m.right<=innerWidth && (m.left>=nav.right || m.bottom<=nav.top) &&
      icon.width>=18 && icon.width<=24 && icon.height===icon.width;
  }),true);
  return {page,state,audible,silent,profile,click};
}

try{
  for(const mobile of [false,true]){
    const {page,state,audible,silent,profile,click}=await visit({mobile});
    await click('#settings-open');
    const music=await audible();
    console.log('Menu after gesture',mobile?'touch':'desktop',JSON.stringify(music));
    assert.equal(music.loops,1);
    assert.equal(music.channels,2);
    assert.ok(music.seconds>60);
    await click('[data-pref=display]');
    assert.equal(await page.textContent('#music-pref b'),'轻柔');
    await click('#music-pref');
    assert.equal((await profile()).music,'normal');
    await click('#music-pref');
    assert.equal((await profile()).music,'off');
    assert.equal((await profile()).sound,true);
    await silent();
    assert.equal(await page.getAttribute('#music','aria-pressed'),'false');
    if(mobile)await click('#music');else await page.keyboard.press('m');
    assert.equal((await profile()).music,'normal');
    await audible();
    await click('#audio-pref');
    assert.equal((await profile()).sound,false);
    assert.equal((await audible()).loops,1);
    await click('#audio-pref');
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await silent();
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await audible();
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await silent();
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal((await audible()).loops,1);
    await click('#drive-open');await click('#launch');
    await page.waitForSelector('#hud');
    console.log('Grid',JSON.stringify(await silent()));
    await page.keyboard.down('w');
    const driving=await audible();
    console.log('Live throttle',mobile?'fallback':'worklet',JSON.stringify(driving));
    assert.equal(driving.loops,0);
    assert.equal(driving.contexts,1);
    assert.equal(driving.worklets,mobile?0:1);
    assert.equal(driving.legacy,mobile?1:0);
    assert.equal(driving.failures,0);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource')
      .filter(r=>r.name.includes('/src/v6-audio.js')).length),0,'Do not download the motor twice');
    if(!mobile)await engineClip(page);
    await page.keyboard.press('m');await silent();
    await page.keyboard.press('m');await audible();
    await page.keyboard.up('w');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#menu');await silent();
    // A keyboard stint on touch hardware ends with one physical tap.
    // Capture the hit target on both sides of the input-mode switch.
    const hit=[];
    page.on('console',msg=>{if(msg.text().startsWith('PAUSE_INPUT '))hit.push(JSON.parse(msg.text().slice(12)));});
    await page.evaluate(()=>{
      for(const name of ['pointerdown','pointerup','click'])
        document.addEventListener(name,e=>{
          const b=document.getElementById('backHome');
          console.log('PAUSE_INPUT '+JSON.stringify([name,e.target.id,
            document.elementFromPoint(e.clientX,e.clientY)?.closest('button')?.id,b.getBoundingClientRect().y]));
        },{capture:true,once:true});
    });
    try{
      await click('#backHome');
      await page.waitForSelector('#home:not([inert])');
    }catch(error){
      console.log('Pause return failed',page.url(),hit,errors);
      throw error;
    }
    console.log('Pause return',mobile?'touch':'desktop',page.url(),hit);
    assert.deepEqual(hit.map(row=>row.slice(0,2)),['pointerdown','pointerup','click'].map(k=>[k,'backHome']));
    for(const record of hit){
      assert.equal(record[2],'backHome');
      assert.ok(Math.abs(hit[0][3]-record[3])<1);
    }
    await page.waitForFunction(()=>window.probe.closed===1&&window.probe.contexts===0);
    await silent();
    // A second start must not layer two motors or leave a live worklet
    // from the previous session. The menu has not reloaded the document.
    await click('#launch');await page.waitForSelector('#hud');
    await page.keyboard.down('w');
    const again=await audible();
    assert.equal(again.contexts,1);
    assert.equal(again.closed,1);
    assert.equal(again.worklets,mobile?0:2);
    assert.equal(again.legacy,mobile?2:0);
    assert.equal(again.failures,0);
    await page.keyboard.up('w');await page.keyboard.press('Escape');
    await click('#backHome');await page.waitForSelector('#home:not([inert])');
    await page.waitForFunction(()=>window.probe.closed===2&&window.probe.contexts===0);
    console.log('AUDIO two sessions',JSON.stringify(await silent()));
    if(mobile){
      // Going back by touch must restore the mobile device label even
      // when the preceding stint used the physical keyboard.
      assert.equal(await page.textContent('#device'),'触控');
      await page.keyboard.press('w');
      assert.equal(await page.textContent('#device'),'键盘 / 鼠标');
    }
    await page.evaluate(()=>{
      window.musicHit=[];
      for(const name of ['pointerdown','pointerup','click']){
        document.addEventListener(name,e=>window.musicHit.push([
          name,e.target.closest('button')?.id,
          document.elementFromPoint(e.clientX,e.clientY)?.closest('button')?.id,
          document.getElementById('music').getBoundingClientRect().left
        ]),{once:true,capture:true});
      }
    });
    await click('#music');
    const hitMusic=await page.evaluate(()=>window.musicHit);
    console.log('MUSIC HIT',mobile?'touch':'desktop',JSON.stringify(hitMusic));
    assert.deepEqual(hitMusic.map(row=>row.slice(0,3)),['pointerdown','pointerup','click'].map(k=>[k,'music','music']));
    assert.ok(hitMusic.every(row=>Math.abs(hitMusic[0][3]-row[3])<1));
    assert.equal((await profile()).music,'off');
    if(mobile)assert.equal(await page.textContent('#device'),'触控');
    await page.reload();
    await page.waitForSelector('#home');
    await click('#settings-open');
    assert.equal(await page.getAttribute('#music','aria-pressed'),'false');
    assert.equal((await state()).contexts,0);
    await page.close();
  }
  // Same production worklet under higher-frequency physics updates.
  // Compare the full 3D launch on a software GPU with the light renderer.
  {
    const {page,audible,click}=await visit({lean:true});
    await click('#drive-open');await click('#launch');await page.waitForSelector('#hud');
    assert.equal(await page.getAttribute('#road','data-renderer'),'plan');
    await page.keyboard.down('w');await audible();
    await engineClip(page,'apex-engine-lean.wav');
    await page.keyboard.up('w');await page.close();
  }
  {
    const {page,audible,click}=await visit({lean:true,external:true});
    await click('#drive-open');await click('#launch');await page.waitForSelector('#hud');
    await page.keyboard.down('w');
    const actual=await audible();
    console.log('External motor',JSON.stringify(actual));
    assert.equal(actual.loops,0);
    assert.equal(actual.worklets,1);
    assert.equal(actual.failures,0);
    await page.keyboard.up('w');await page.close();
  }
  const {page,state,click,profile}=await visit({quiet:true});
  const before=await profile();
  await click('#settings-open');
  await page.keyboard.press('m');
  await click('#drive-open');await click('#launch');await page.waitForSelector('#hud');
  await page.keyboard.down('w');await page.keyboard.press('m');
  await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>3);
  await page.keyboard.up('w');
  assert.equal((await state()).contexts,0);
  assert.equal(await page.getAttribute('#sound','aria-pressed'),'false');
  await page.keyboard.press('Escape');await click('#backHome');
  await page.waitForSelector('#home');
  assert.equal(new URL(page.url()).searchParams.get('mute'),'1');
  await click('#settings-open');
  assert.equal((await state()).contexts,0);
  assert.deepEqual(await profile(),before);
  await page.close();
  assert.deepEqual(errors,[]);
  console.log('Muted launch and return, saved levels, suspension, music handoff and engine pause passed');
}finally{await browser.close();}
