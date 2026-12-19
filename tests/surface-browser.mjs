import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';

// Supply only a standard controller and a recording actuator. A normal RT
// launch and the real car crossing the verge must cause every effect.
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
async function leaveTrack(target){
  const p=await browser.newPage({viewport:{width:640,height:400}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(target=>{
    localStorage.setItem('apex.driver',JSON.stringify({mode:'standard',quality:'fast',camera:2,
      music:'off',sound:false,vibration:.72,carStatus:true}));
    const pos=()=>parseFloat(document.querySelector('#progress')?.getAttribute('stroke-dasharray'))||0;
    const feedback=window.signals=[];
    let braking=false;
    window.still=0;
    const keep=options=>{
      window.still=0;
      feedback.push({d:Math.round(pos()),at:Math.round(performance.now()),...options});
      // Don't keep accelerating back onto the grass after the vehicle
      // has stopped against the wall. Brake with the real left trigger.
      if(options.stop||(target==='grass'&&feedback.length>=3))braking=true;
    };
    const vibrationActuator={
      playEffect(type,options){keep({type,...options});return Promise.resolve('complete');},
      reset(){keep({stop:true});return Promise.resolve();}
    };
    Object.defineProperty(navigator,'getGamepads',{value:()=>{
      const turn=window.drive&&!braking&&target==='grass'&&pos()>=265;
      if(braking&&feedback.at(-1)?.stop&&Number(document.getElementById('speed')?.textContent)<=1)window.still++;
      else window.still=0;
      return [{index:0,id:'GameSir (XInput)',connected:true,mapping:'standard',vibrationActuator,
        axes:[turn?-.66:0,0,0,0],buttons:Array.from({length:17},(_,i)=>{
          const pressed=!!window.drive&&i===(braking?6:7);
          return {value:Number(pressed),pressed};
        })}];
    }});
  },target);
  try{
    await openSite(p,'&mute=1&track=monza&activity=free');
    await p.click('#launch');
    await p.waitForSelector('#hud:not([hidden]) #car-status',{timeout:60000});
    const fuel=await p.textContent('#fuel-state');
    await p.waitForTimeout(250);
    await p.evaluate(()=>{window.drive=true;});
    if(target==='kerb'){
      await p.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>58);
      await p.keyboard.press('v');await p.waitForSelector('#car-status',{state:'hidden'});
      await p.keyboard.press('v');await p.waitForSelector('#car-status');
      assert.equal(await p.getAttribute('body','data-controller'),'pad');
    }
    await p.waitForFunction(()=>window.still>=3,null,{polling:40,timeout:55000});
    const events=await p.evaluate(()=>window.signals);
    const effects=events.filter(e=>e.type==='dual-rumble');
    assert.ok(effects.length>0);
    assert.ok(effects.every(e=>e.duration>=90&&e.duration<=1000&&e.strongMagnitude<=.72&&e.weakMagnitude<=.72));
    assert.ok(events.at(-1).stop);
    assert.ok(Number(await p.textContent('#speed'))<=1);
    console.log('PAD END',target,JSON.stringify({count:events.length,last:events.slice(-3)}));
    assert.notEqual(fuel,await p.textContent('#fuel-state'));
    if(target==='kerb'){
      // No diagonal drift off the straight before reaching the kerb.
      // Hands off through the right bend. LF/LR touch the outside kerb.
      assert.ok(effects[0].d>850);
      assert.ok(effects.some(e=>e.strongMagnitude>=.54));
    }else{
      // The launch straight has no kerb. Steer left over the white line.
      assert.ok(effects[0].d>200&&effects[0].d<660);
      assert.ok(effects.every(e=>e.weakMagnitude>e.strongMagnitude));
    }
    assert.deepEqual(errors,[]);
  }finally{
    console.log('SURFACE',target,JSON.stringify(await p.evaluate(()=>[window.signals.slice(0,9),
      document.querySelector('#hud').innerText.slice(0,250)])),errors);
    await p.close();
  }
}
try{await leaveTrack('grass');await leaveTrack('kerb');}finally{await browser.close();}
