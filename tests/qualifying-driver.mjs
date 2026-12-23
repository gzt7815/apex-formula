import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';

export function usePlanView(page){
  return page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type.startsWith('webgl')?null:get.call(this,type,...args);
    };
  });
}

// A dry-only test (e.g. event eligibility) still goes through the deployed
// random draw. Relay the actual response unchanged, in the test partition.
export async function dryDraw(route,url){
  assert.match(url.searchParams.get('probe')??'',/^[a-f0-9]{32}$/);
  for(let i=0;i<12;i++){
    const response=await route.fetch({url:url.href});
    assert.ok(response.ok(),'Live weather HTTP '+response.status());
    if((await response.json()).weather==='dry')return route.fulfill({response});
  }
  throw Error('No dry response from the timing service');
}

// Use the same speedometer, course data and keyboard input on each surface.
export async function keyboardLap(driver,track,rolling=false){
  await driver.evaluate(({turns,length})=>{
    const el=id=>document.getElementById(id);
    let held=0;
    const direction=(side,on)=>{
      if(!side)return;
      const key=side>0?'a':'d';
      document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{
        key,code:'Key'+key.toUpperCase(),bubbles:true,cancelable:true
      }));
    };
    const drive=()=>{
      const lap=el('lap').textContent;
      if(lap!=='LAP 01'||el('valid').textContent==='本圈无效'){
        updates.disconnect();direction(held,false);return;
      }
      const d=Number.parseFloat(el('progress').getAttribute('stroke-dasharray'));
      const v=Number(el('speed').textContent)/3.6;
      const b=turns.find(t=>t.end>d)??turns[0];
      const gap=d>=b.start&&d<b.end?0:(b.start-d+length)%length;
      const side=gap<v*.65?b.side:0;
      if(side!==held){direction(held,false);direction(side,true);held=side;}
    };
    // Steering cues use the new position on each actual HUD update,
    // including input-clock paints between two animation callbacks.
    const updates=new MutationObserver(drive);
    updates.observe(el('progress'),{attributes:true,attributeFilter:['stroke-dasharray']});
    drive();
  },{turns:track.turns,length:track.length});
  if(!rolling)await driver.keyboard.down('w');
  await driver.waitForFunction(()=>document.getElementById('lap').textContent==='LAP 02'||
    document.getElementById('valid').textContent==='本圈无效',null,{timeout:195000});
  await driver.keyboard.up('w');
}

// Do not intercept, discard or reorder any weather response. Starting with
// the actual flying button, press F through an entire rain-to-dry cycle.
// Only the score partition differs from a normal player's requests.
export async function randomRetries(page){
  const {serviceOrigin}=await import('../src/service.js');
  const probe=randomBytes(16).toString('hex'),history=[];
  let pass=null,held=false;
  await page.route(serviceOrigin+'/v1/**',route=>{
    const url=new URL(route.request().url());
    url.searchParams.set('probe',probe);
    return route.continue({url:url.href});
  });
  for(let i=0;i<64;i++){
    const result=page.waitForResponse(r=>r.url().startsWith(serviceOrigin+'/v1/interlagos')&&
      r.request().method()==='POST'&&JSON.parse(r.request().postData()).action==='conditions');
    if(i)await page.keyboard.press('f');
    else await page.click('#rank-flying');
    const response=await result;
    assert.equal(response.status(),200);
    const sent=JSON.parse(response.request().postData());
    assert.equal(sent.previous??null,pass);
    assert.ok(!sent.weather&&!sent.pass);
    const grant=await response.json();
    const weather=grant.weather;
    if(grant.rainEnabled===false)assert.deepEqual([weather,grant.percent,grant.pass],['dry',0,null]);
    pass=grant.pass;
    await page.waitForFunction(w=>document.querySelector('#road:not([aria-busy])')?.dataset.weather===w&&
      document.querySelector('#hud:not([hidden]):not([inert]) #rank-status')?.dataset.weather===w,weather);
    await page.waitForSelector('#race-notice[data-mode=pilot]:visible');
    assert.doesNotMatch(await page.textContent('#rank-status'),/离线/);
    history.push(weather);
    if(held&&weather==='dry'){
      await page.waitForFunction(()=>document.getElementById('time').textContent!=='00:00.000');
      await page.waitForFunction(()=>parseFloat(document.getElementById('gas').style.transform.slice(7))>.6);
      await page.keyboard.up('w');
      console.log('LIVE unfiltered flying retries and held throttle',history.join(' -> '));
      return;
    }
    if(!held&&(weather!=='dry'||grant.rainEnabled===false&&i>=1)){await page.keyboard.down('w');held=true;}
  }
  throw Error('No rain to dry transition after '+history.join(','));
}
