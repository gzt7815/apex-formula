import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    let data={};
    window.pilot=v=>{data=v;};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[{
      index:0,id:'GameSir (XInput)',connected:true,mapping:'standard',axes:data.axes??[0,0,0,0],
      buttons:Array.from({length:17},(_,i)=>({value:data[i]??0,pressed:(data[i]??0)>.5}))
    }]});
  });
  const send=values=>p.evaluate(v=>window.pilot(v),values);
  await openSite(p);
  await p.click('#settings-open');await p.click('[data-pref=controls]');
  await p.waitForSelector('#pad-preview [data-view="3d"] canvas');
  await send({axes:[-.38,.17,.29,-.24],6:.53,7:.74,2:1,10:1});
  await p.waitForFunction(()=>document.querySelector('#pad-preview .ctrl-rt span').textContent==='74%');
  assert.match(await p.textContent('#pad-preview .ctrl-lt'),'53%');
  assert.match(await p.textContent('#pad-preview .sticks'),/←38% ↓17%.*→29% ↑24%/);
  assert.match(await p.textContent('#pad-preview .ctrl-title'),/X \+ LS/);
  await send({});
  await p.click('#show-controller');
  assert.equal(await p.textContent('#show-controller b'),'始终显示');
  await p.click('#preferences-back');await p.click('#launch');
  await p.waitForSelector('#driver-pad [data-view="3d"] canvas',{timeout:55000});
  const [a,b]=await Promise.all([p.locator('#timing').boundingBox(),p.locator('#driver-pad').boundingBox()]);
  assert.ok(a.x<300&&b.x>820&&b.x+b.width<=1280&&b.y+b.height<=720);
  await send({7:.67,axes:[-.24,.07,0,0]});
  await p.waitForFunction(()=>document.querySelector('#driver-pad .ctrl-rt span').textContent==='67%');
  await send({6:.32,5:1});
  await p.waitForSelector('#driver-pad .shoulders .lit');
  assert.match(await p.textContent('#driver-pad .ctrl-lt'),'32%');
  await send({});await p.keyboard.press('h');
  await p.waitForSelector('#driver-pad',{state:'hidden'});
  await send({12:1});await p.waitForSelector('#driver-pad');
  await send({});await p.keyboard.press('Escape');
  await p.click('#backHome');await p.click('#settings-open');await p.click('[data-pref=controls]');
  await p.click('#show-controller');
  assert.equal(await p.textContent('#show-controller b'),'隐藏');
  await p.click('#academy-open');await p.click('#academy-launch');
  await p.waitForSelector('#academy-coach',{timeout:60000});
  assert.equal(await p.locator('#driver-pad').isVisible(),false);
  await p.keyboard.press('h');
  await p.waitForSelector('#driver-pad [data-input=coach]');
  assert.deepEqual(errors,[]);
  console.log('CONTROL 3D GameSir preview, raw analog travel, RB, hidden mode, keyboard and D-pad toggles, replay source');
}finally{await browser.close();}
