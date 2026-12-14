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
  assert.equal(await p.textContent('#control-response b'),'顺滑');
  await p.click('#control-response');
  assert.equal(await p.textContent('#control-response b'),'直接');
  await p.click('#control-response');
  await p.waitForSelector('#pad-preview [data-view="3d"] canvas');
  await send({axes:[-.38,.17,.29,-.24],6:.53,7:.74,2:1,10:1});
  await p.waitForFunction(()=>document.querySelector('#pad-preview .ctrl-rt span').textContent==='74%');
  assert.match(await p.textContent('#pad-preview .ctrl-lt'),/53%/);
  assert.match(await p.textContent('#pad-preview .sticks'),/←38% ↓17%.*→29% ↑24%/);
  assert.match(await p.textContent('#pad-preview .ctrl-title'),/X \+ LS/);
  await send({});
  await p.click('#show-controller');
  assert.equal(await p.textContent('#show-controller b'),'始终显示');
  await p.click('#preferences-back');await p.click('#launch');
  await p.waitForSelector('#driver-pad [data-view="3d"] canvas',{timeout:55000});
  assert.equal(await p.getAttribute('#road','data-response'),'smooth');
  const [a,b]=await Promise.all([p.locator('#timing').boundingBox(),p.locator('#driver-pad').boundingBox()]);
  assert.ok(a.x<300&&b.x>820&&b.x+b.width<=1280&&b.y+b.height<=720);
  await send({7:.67,axes:[-.24,.07,0,0]});
  await p.waitForFunction(()=>document.querySelector('#driver-pad .ctrl-rt span').textContent==='67%');
  await p.waitForFunction(()=>Number(document.getElementById('speed').textContent)>36);
  await send({6:.32,5:1});
  await p.waitForSelector('#driver-pad .shoulders .lit');
  assert.match(await p.textContent('#driver-pad .ctrl-lt'),/32%/);
  await send({});await p.waitForFunction(()=>document.querySelector('#driver-pad .ctrl-lt span').textContent==='0%');
  await send({6:.53,4:1});
  await p.waitForFunction(()=>document.querySelector('#driver-pad .ctrl-lt span').textContent==='53%');
  await send({});await p.keyboard.press('h');
  await p.waitForSelector('#driver-pad',{state:'hidden'});
  await send({12:1});await p.waitForSelector('#driver-pad');
  await send({});await p.keyboard.press('Escape');
  await p.click('#review-open');
  await p.waitForSelector('#review-detail');
  const time=await p.textContent('#time');
  await p.waitForSelector('#review-pad [data-view="3d"] canvas');
  assert.match(await p.textContent('#event-title'),/制动|降挡|挡/);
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
  assert.equal(await p.textContent('#show-controller b'),'隐藏');
  await p.click('#academy-open');await p.click('#academy-launch');
  await p.waitForSelector('#academy-coach',{timeout:60000});
  assert.equal(await p.locator('#driver-pad').isVisible(),false);
  await p.keyboard.press('h');
  await p.waitForSelector('#driver-pad [data-input=coach]');
  assert.deepEqual(errors,[]);
  console.log('CONTROL 3D GameSir preview, raw analog travel, RB, hidden mode, keyboard and D-pad toggles, replay source');
}finally{await browser.close();}
