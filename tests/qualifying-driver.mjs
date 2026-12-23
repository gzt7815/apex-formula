import assert from 'node:assert/strict';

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
        direction(held,false);return;
      }
      const d=Number.parseFloat(el('progress').getAttribute('stroke-dasharray'));
      const v=Number(el('speed').textContent)/3.6;
      const b=turns.find(t=>t.end>d)??turns[0];
      const gap=d>=b.start&&d<b.end?0:(b.start-d+length)%length;
      const side=gap<v*.65?b.side:0;
      if(side!==held){direction(held,false);direction(side,true);held=side;}
      requestAnimationFrame(drive);
    };
    requestAnimationFrame(drive);
  },{turns:track.turns,length:track.length});
  if(!rolling)await driver.keyboard.down('w');
  await driver.waitForFunction(()=>document.getElementById('lap').textContent==='LAP 02'||
    document.getElementById('valid').textContent==='本圈无效',null,{timeout:195000});
  await driver.keyboard.up('w');

}
