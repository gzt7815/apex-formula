import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Complement the per-venue physics checks with a real-time WebGL pit visit.
// Drive the Yas Marina tunnel on ordinary pad input and the on-screen HUD.
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
const page=await browser.newPage({viewport:{width:710,height:440}});
const errors=[],seen=new Set(),stages=[];
const dir=process.env.RUNNER_TEMP+'/onboard/';
await mkdir(dir,{recursive:true});
page.on('pageerror',e=>errors.push(e.message));
page.on('request',req=>{if(req.url().includes('apex-formula-timing.'))errors.push('timing service called');});
async function save(stage){
  if(seen.has(stage))return;
  seen.add(stage);
  const img=await page.screenshot({type:'jpeg',path:dir+'pit-'+stage+'.jpg',quality:80});
  if(['box','tunnel','fork','release'].includes(stage)){
    console.log('::group::Cockpit pit '+stage);
    console.log('PIT_JPEG '+stage+' '+img.toString('base64'));
    console.log('::endgroup::');
  }
}
function read(){
  const el=id=>document.getElementById(id);
  return {d:Math.round(parseFloat(el('progress').getAttribute('stroke-dasharray'))||0),
    t:el('time').textContent,lap:el('lap').textContent,speed:+el('speed').textContent,
    lane:el('hud').hasAttribute('data-inlane'),tyre:el('status-compound').textContent,
    radio:el('pit-radio').textContent,lesson:el('hud').dataset.lesson,mode:el('road').dataset.camera,
    damage:el('aero-damage').textContent};
}
async function pad(key=-1,x=0,y=0){
  const last=await page.evaluate(args=>window.setPad(args),[key,x,y]);
  await page.waitForFunction(n=>window.samples>=n+4,last,{polling:40});
}
try{
  await page.addInitScript(()=>{
    localStorage.setItem('apex.driver',JSON.stringify({quality:'fast',camera:2,mode:'beginner',
      instruments:'focus',sound:false,music:'off',projection:true,carStatus:true}));
    let key=-1,rx=0,ry=0;
    window.samples=0;
    window.setPad=([i,x,y])=>{key=i;rx=x;ry=y;return window.samples;};
    Object.defineProperty(navigator,'getGamepads',{value:()=>{
      window.samples++;
      return [{index:0,id:'GameSir XInput',connected:true,mapping:'standard',axes:[0,0,rx,ry],
        buttons:Array.from({length:17},(_,i)=>({value:Number(i===key),pressed:i===key}))}];
    }});
  });
  await openSite(page,'&track=abudhabi&activity=follow&mute=1');
  await page.click('#launch');
  await page.waitForSelector('#hud[data-lesson=follow]:not([hidden]) #car-status',{timeout:65000});
  await pad();await pad(11);await pad();
  assert.equal(await page.getAttribute('#pit-window','data-lap'),'1');
  await pad(-1,.95);await pad();
  assert.equal(await page.getAttribute('#pit-window','data-lap'),'2');
  await pad(-1,-.95);await pad();await pad(-1,0,-.96);await pad();
  assert.equal(await page.getAttribute('#pit-window','data-lap'),'1');
  const next=({soft:'软胎',medium:'中胎',hard:'硬胎'})[await page.getAttribute('#pit-cycle','data-compound')];
  assert.ok(next);
  await save('plan');
  await pad(7);
  const start=Date.now();
  let lastStage='',lastMovement=start,lastD=0,through=false;
  while(Date.now()-start<450000){
    const data=await page.evaluate(read);
    assert.equal(data.mode,'cockpit');assert.equal(data.lesson,'follow');
    assert.equal(data.damage,'无损伤');
    if(data.d!==lastD){lastMovement=Date.now();lastD=data.d;}
    assert.ok(Date.now()-lastMovement<20000,'stopped '+JSON.stringify(data));
    if(errors.length)throw Error(errors.join(', '));
    const stage=data.lane?
      /自动进站/.test(data.radio)?'fork':
      /换|等待/.test(data.radio)?'box':
      /隧道/.test(data.radio)?'tunnel':
      /准备接管/.test(data.radio)?'merge':
      data.lap==='LAP 02'?'out':'lane':
      seen.has('fork')?'release':'approach';
    if(lastStage!==stage){
      if(stage!=='release'||data.d>875){
        stages.push([stage,data]);lastStage=stage;
        console.log('YAS',stage,JSON.stringify(data));
        await save(stage);
      }
    }
    if(seen.has('release')&&data.d>1080&&data.speed>40){
      assert.equal(data.tyre,next);assert.equal(data.lap,'LAP 02');
      assert.equal(await page.getAttribute('#pit-call','aria-pressed'),'false');
      through=true;break;
    }
    await page.waitForTimeout(data.lane?80:350);
  }
  await pad();
  for(const stage of ['fork','box','tunnel','merge','release'])assert.ok(seen.has(stage),stage);
  assert.ok(through,'rack control after merge');
  assert.ok(stages.find(([k])=>k==='box')[1].speed===0);
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(dir+'pit-visit.json',JSON.stringify({sha:process.env.GITHUB_SHA,errors,stages},null,2));
  await browser.close();
}
