import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {exerciseDualSense} from './dualsense-browser.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    // Existing users may still have the retired "always" preference.
    if(!localStorage.getItem('apex.driver'))localStorage.setItem('apex.driver',JSON.stringify({pad:'on',deadzone:.05,steeringCurve:1.4}));
    let data={},polls=0;
    window.signals=[];
    const vibrationActuator={
      playEffect:(effect,options)=>{
        window.signals.push({effect,...options});
        return window.denyMotor?Promise.reject(new Error('denied')):Promise.resolve('complete');
      },
      reset:()=>{window.signals.push({reset:true});}
    };
    window.padSamples=()=>polls;
    window.pilot=v=>{data=v;};
    Object.defineProperty(navigator,'getGamepads',{value:()=>{polls++;return [{
      index:0,id:'GameSir (XInput)',connected:true,mapping:'standard',axes:data.axes??[0,0,0,0],
      vibrationActuator:window.noMotor?undefined:vibrationActuator,
      buttons:Array.from({length:17},(_,i)=>({value:data[i]??0,pressed:(data[i]??0)>.5}))
    }];}});
  });
  const send=async values=>{
    const before=await p.evaluate(v=>{window.pilot(v);return window.padSamples();},values);
    await p.waitForFunction(n=>window.padSamples()>=n+2,before);
  };
  await openSite(p,'&mute=1');
  await p.click('#settings-open');await p.click('[data-pref=controls]');
  const status=state=>p.waitForSelector('#rumble-state[data-state="'+state+'"]');
  await status('ready');
  assert.match(await p.textContent('#rumble'),/路肩.*草地/);
  assert.deepEqual(await p.evaluate(()=>window.signals),[]);
  await p.click('#rumble-test');await status('complete');
  const testSignal=await p.evaluate(()=>window.signals[0]);
  assert.equal(testSignal.effect,'dual-rumble');
  assert.equal(testSignal.strongMagnitude,.72);
  assert.equal(testSignal.duration,440);
  await p.evaluate(()=>{window.denyMotor=true;});
  await p.click('#rumble-test');await status('failed');
  await p.evaluate(()=>{window.denyMotor=false;window.noMotor=true;});
  await status('unsupported');
  assert.ok(await p.isDisabled('#rumble-test'));
  await p.evaluate(()=>{window.noMotor=false;});
  await p.click('#rumble');await p.click('#rumble');await status('off');
  assert.ok(await p.isDisabled('#rumble-test'));
  await p.click('#rumble');await p.click('#rumble');
  await p.click('#rumble-test');await status('complete');
  await p.evaluate(()=>{window.signals.length=0;});
  assert.equal(await p.textContent('#control-response b'),'顺滑');
  await p.click('#control-response');
  assert.equal(await p.textContent('#control-response b'),'直接');
  await p.click('#control-response');
  await p.waitForSelector('#pad-preview [data-view="3d"] canvas');
  assert.equal(await p.textContent('#pad-center b'),'8%');
  assert.equal(await p.textContent('#pad-curve b'),'细腻');
  await send({axes:[.075,0,0,0]});
  await p.waitForFunction(()=>document.querySelector('#stick-input').textContent.includes('8%'));
  assert.equal(await p.textContent('#stick-output'),'0%');
  await send({axes:[.25,0,0,0]});
  await p.waitForFunction(()=>document.querySelector('#stick-output').textContent==='→ 6%');
  await p.click('#pad-center');await p.click('#pad-curve');
  assert.equal(await p.textContent('#pad-center b'),'10%');
  assert.equal(await p.textContent('#pad-curve b'),'柔和');
  await p.click('#stick-default');
  assert.equal(await p.textContent('#pad-center b'),'8%');
  assert.equal(await p.textContent('#pad-curve b'),'细腻');
  assert.equal(await p.textContent('#control-response b'),'顺滑');
  await send({axes:[-.38,.17,.29,-.24],6:.53,7:.74,2:1,10:1});
  await p.waitForFunction(()=>document.querySelector('#pad-preview .ctrl-rt span').textContent==='74%');
  assert.match(await p.textContent('#pad-preview .ctrl-lt'),/53%/);
  assert.match(await p.textContent('#pad-preview .sticks'),/←38% ↓17%.*→29% ↑24%/);
  assert.match(await p.textContent('#pad-preview .ctrl-title'),/X \+ LS/);
  await send({});
  assert.equal(await p.textContent('#show-controller b'),'示范与复盘');
  await p.click('#preferences-back');await p.click('#drive-open');await p.click('#launch');
  await p.waitForSelector('#hud',{timeout:55000});
  const noLivePad=async()=>{
    assert.equal(await p.isVisible('#driver-pad'),false);
    assert.equal(await p.locator('#driver-pad canvas').count(),0);
  };
  await noLivePad();
  assert.equal(await p.getAttribute('#road','data-response'),'smooth');
  // A remote WebGL frame can take longer than first gear. Sample the HUD
  // from the page and send the next physical button on that same update.
  await p.evaluate(()=>{
    const speed=document.querySelector('#speed'),gear=document.querySelector('#gear');
    const trace=window.padGears=[];
    let stage=0;
    const observe=new MutationObserver(()=>{
      const row={speed:Number(speed.textContent),gear:Number(gear.textContent),
        mode:document.querySelector('#shiftMode').textContent,pad:!document.querySelector('#driver-pad').hidden};
      if(!stage&&row.speed>36){
        stage=1;trace.push(row);window.pilot({6:.32,5:1});
      }else if(stage===1&&row.mode==='手动'&&row.gear===trace[0].gear+1){
        stage=2;trace.push(row);window.pilot({});
        setTimeout(()=>{stage=3;window.pilot({6:.53,4:1});},145);
      }else if(stage===3&&row.gear===trace[0].gear){
        trace.push(row);observe.disconnect();window.pilot({});
      }
    });
    for(const el of [speed,gear,document.querySelector('#time')])observe.observe(el,{childList:true,subtree:true});
    window.pilot({7:.67});
  });
  try{await p.waitForFunction(()=>window.padGears.length===3,null,{polling:32,timeout:16000});}
  catch(e){console.error('Paddles',await p.evaluate(()=>[window.padGears,document.querySelector('#hud').innerText]));throw e;}
  const gears=await p.evaluate(()=>window.padGears);
  const driveSignals=await p.evaluate(()=>window.signals.filter(item=>item.effect));
  if(driveSignals.length)console.error('Unexpected road signal',gears,await p.evaluate(()=>document.querySelector('#hud').innerText));
  assert.deepEqual(driveSignals,[]);
  console.log('RUMBLE XInput effects on asphalt during throttle, shifts and braking',driveSignals.length);
  console.log('CONTROL paddles',JSON.stringify(gears));
  assert.ok(gears.every(g=>!g.pad));
  assert.match(await p.textContent('#keyHelp'),/RT.*LT/);
  await noLivePad();
  await send({});await p.keyboard.press('h');
  await noLivePad();
  await send({12:1});await noLivePad();
  await send({});await p.keyboard.press('Escape');
  await p.click('#review-open');
  await p.waitForSelector('#review-detail');
  const time=await p.textContent('#time');
  await p.waitForSelector('#review-pad [data-view="3d"] canvas');
  assert.match(await p.textContent('#event-title'),/制动|降挡|挡/);
  assert.match(await p.textContent('#review-pad .ctrl-title'),/我的手柄/);
  assert.match(await p.textContent('#review-pad .ctrl-lt'),/32%|53%/);
  await p.keyboard.press('h');await p.waitForSelector('#review-pad',{state:'hidden'});
  await p.click('#trace-pad');await p.waitForSelector('#review-pad canvas');
  const advance=async i=>{
    await send({[i]:1});await p.waitForTimeout(130);await send({});await p.waitForTimeout(130);
  };
  const before=await p.textContent('#event-index');
  await advance(5);
  assert.notEqual(await p.textContent('#event-index'),before);
  await p.click('#event-prev');
  assert.equal(await p.textContent('#event-index'),before);
  await advance(2);
  assert.match(await p.textContent('#review-pad .ctrl-title'),/教练/);
  await advance(2);
  await p.locator('#trace-cursor').press('Home');
  await advance(3);
  await p.waitForFunction(()=>document.querySelector('#trace-cursor').valueAsNumber>0);
  await p.click('#trace-rate');
  assert.equal(await p.textContent('#trace-rate'),'0.25×');
  await send({axes:[0,0,.94,0]});
  await p.waitForFunction(()=>document.querySelector('#trace-play').textContent==='播放');
  await send({});
  assert.equal(await p.textContent('#time'),time);
  for(const [width,height] of [[1280,720],[852,393],[390,844],[320,568]]){
    await p.setViewportSize({width,height});
    assert.ok(await p.locator('#academy-result').evaluate(el=>el.scrollWidth<=el.clientWidth+1),String(width));
  }
  await p.setViewportSize({width:1280,height:720});
  await advance(1);
  await p.waitForSelector('#academy-result',{state:'hidden'});
  assert.ok(await p.locator('#menu').isVisible());
  assert.equal(await p.textContent('#time'),time);
  console.log('CONTROL unassisted stint review in 3D, triggers, stick, LB/RB, X/Y, 320px to desktop, pause preserved');
  await p.click('#backHome');await p.click('#settings-open');await p.click('[data-pref=controls]');
  await p.click('#show-controller');
  assert.equal(await p.textContent('#show-controller b'),'仅复盘');
  await p.click('#show-controller');
  assert.equal(await p.textContent('#show-controller b'),'隐藏');
  await p.click('#drive-open');await p.click('#academy-open');await p.click('#academy-launch');
  await p.waitForSelector('#academy-coach',{timeout:60000});
  await p.waitForFunction(()=>document.querySelector('#time').textContent!=='00:00.000');
  assert.equal(await p.locator('#driver-pad').isVisible(),false);
  await p.keyboard.press('h');
  await p.waitForSelector('#driver-pad [data-input=coach] [data-view="3d"] canvas');
  const [a,b]=await Promise.all([p.locator('#timing').boundingBox(),p.locator('#driver-pad').boundingBox()]);
  assert.ok(a.x<300&&b.x>820&&b.x+b.width<=1280&&b.y+b.height<=720);
  await send({12:1});await p.waitForSelector('#driver-pad',{state:'hidden'});
  await send({});await send({12:1});await p.waitForSelector('#driver-pad');
  await send({});
  await p.click('#academy-demo-try');
  assert.equal(await p.isVisible('#driver-pad'),false);
  await send({7:.4});await p.keyboard.press('h');
  assert.equal(await p.isVisible('#driver-pad'),false);
  assert.deepEqual(errors,[]);
  console.log('CONTROL 3D GameSir preview, raw analog travel, RB, hidden mode, keyboard and D-pad toggles, replay source');
  await p.close();
  await exerciseDualSense(browser,openSite);
}finally{await browser.close();}
