import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const errors=[];
async function pageFor(mobile=false){
  const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},hasTouch:mobile});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',e=>{if(e.type()==='error')console.error('Browser:',e.text().slice(0,1200));});
  await p.addInitScript(fallback=>{
    if(fallback){
      const base=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type.startsWith('webgl')?null:base.call(this,type,...args);
      };
    }
    let key=-1,seen=0,on=false,rx=0,ry=0;
    window.flick=([x,y])=>{rx=x;ry=y;return seen;};
    window.button=k=>{on=true;key=k;return seen;};
    window.count=()=>seen;
    Object.defineProperty(navigator,'getGamepads',{value:()=>{
      seen++;
      return on?[{index:0,id:'GameSir Standard',connected:true,mapping:'standard',axes:[0,0,rx,ry],
        buttons:Array.from({length:17},(_,i)=>({value:i===key?1:0,pressed:i===key}))}]:[];
    }});
  },mobile);
  return p;
}
async function press(p,key){
  for(const n of [key,-1]){
    const k=await p.evaluate(n=>window.button(n),n);
    await p.waitForFunction(old=>window.count()>=old+3,k);
  }
}
async function separate(p,selectors){
  const problems=await p.evaluate(list=>{
    const rects=list.map(id=>[id,document.querySelector(id).getBoundingClientRect()]);
    const errors=[];
    for(let i=0;i<rects.length;i++){
      const [name,r]=rects[i];
      if(r.width===0||r.left<-.1||r.right>innerWidth+.1||r.top<-.1||r.bottom>innerHeight+.1)errors.push(name+' outside');
      for(const [b,t] of rects.slice(i+1)){
        if(r.right>t.left+1 && t.right>r.left+1 && r.top<t.bottom-1 && t.top<r.bottom-1)errors.push([name,b]);
      }
    }
    return errors;
  },selectors);
  assert.deepEqual(problems,[],JSON.stringify([p.viewportSize(),problems]));
}
try{
  const p=await pageFor();
  await openSite(p,'&race=1&track=monza&distance=100%25&size=12&grid=last&compound=soft');
  await p.waitForSelector('#race-event');
  assert.match(await p.textContent('#race-distance'),/53 圈/);
  assert.match(await p.textContent('#race-location'),/意大利/);
  await p.click('#race-track');await p.click('#tracks [data-track=spa]');
  await p.waitForSelector('#race-event');
  assert.match(await p.textContent('#race-distance'),/44 圈/);
  await p.click('#race-car');await p.click('#car-apply');await p.waitForSelector('#race-event');
  await p.click('#race-distance');
  assert.match(await p.textContent('#race-distance'),/3 圈/);
  await p.click('#race-rehearse');
  await p.waitForSelector('#race-service[data-step=service]');
  await p.click('#service-pause');
  const clock=await p.textContent('#service-clock');
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await p.textContent('#service-clock'),clock);
  assert.equal(await p.getAttribute('#race-service','data-service-teams'),'1');
  await p.click('#service-pause');
  await p.waitForSelector('#race-service[data-step=finished]');
  assert.equal(await p.textContent('#service-clock'),'2.70 s');
  assert.equal(await p.getAttribute('#race-service','data-tyre'),'medium');
  await p.click('#race-rehearse');
  await p.waitForSelector('#race-track');
  await p.click('#race-launch');await p.waitForSelector('#hud:not([hidden]) #race-overlay[data-phase=grid]');
  assert.equal(await p.getAttribute('#road','data-renderer'),'3d');
  assert.equal(await p.getAttribute('#road','data-rivals'),'11');
  assert.equal(await p.textContent('#race-position'),'P12 / 12');
  assert.equal(await p.textContent('#pit-rubber'),'S');
  assert.equal(await p.isVisible('#driver-pad'),false);
  assert.equal(await p.isVisible('#projection'),false);
  await separate(p,['#timing','.tools','#race-lights','#race-pits','#dash','#chart']);
  await p.keyboard.press('c');await p.keyboard.press('c');
  await p.waitForSelector('#hud[data-camera=cockpit]');
  assert.equal(await p.isVisible('#dash .numbers'),false);
  await separate(p,['#timing','.tools','#race-lights','#race-pits','#chart']);
  await p.keyboard.press('c');await p.keyboard.press('c');
  await p.waitForSelector('#hud[data-camera=chase]');
  assert.equal(await p.isVisible('#dash .numbers'),true);
  await p.keyboard.press('i');
  assert.equal(await p.getAttribute('#pit-call','aria-pressed'),'true');
  const next=await p.getAttribute('#pit-cycle','data-compound');
  await p.keyboard.press('t');
  assert.notEqual(await p.getAttribute('#pit-cycle','data-compound'),next);
  await p.keyboard.down('w');
  await p.waitForSelector('#race-overlay[data-phase=lights]');
  await p.waitForSelector('#race-overlay[data-phase=running]');
  await p.waitForSelector('#hud[data-moving]');
  // At racing speed the start gantry and classification must be gone.
  // An active pit request belongs at the bottom, away from the next apex.
  const sightline=await p.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect();
    const clock=rect('timing'),pit=rect('pit-radio');
    return {off:['race-lights','race-board','driver-pad'].filter(id=>rect(id).height),
      compact:clock.height>0&&clock.bottom<innerHeight*.14&&clock.right<innerWidth*.24,
      pit:pit.height>0&&pit.top>innerHeight*.69&&pit.bottom<=innerHeight};
  });
  assert.deepEqual(sightline,{off:[],compact:true,pit:true});
  console.log('Official race sightline after launch',sightline);
  await p.keyboard.up('w');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#race-board');
  assert.equal(await p.locator('#race-list tr').count(),12);
  assert.equal(await p.locator('#race-list tr.my-rank').count(),1);
  assert.equal(await p.locator('#race-list td[data-tyre]').count(),12);
  assert.equal(await p.locator('#race-list tr[data-intent]:not(.my-rank)').count(),11);
  assert.equal(new Set(await p.locator('#race-list td b').allTextContents()).size,12);
  assert.equal(await p.isVisible('#coach-open'),false);
  await p.click('#review-open');await p.waitForSelector('#review-close');
  await p.click('#review-close');await p.waitForSelector('#race-board');
  await p.click('#restart');await p.waitForSelector('#race-overlay[data-phase=grid]');
  assert.equal(await p.getAttribute('#pit-call','aria-pressed'),'false');
  await press(p,11);
  assert.equal(await p.getAttribute('#pit-call','aria-pressed'),'true');
  assert.match(await p.textContent('#pit-call'),/R3/);
  const flick=async(x,y)=>{
    const seen=await p.evaluate(v=>window.flick(v),[x,y]);
    await p.waitForFunction(n=>window.count()>n+5,seen);
  };
  await flick(.9,.9);await flick(0,0);
  assert.equal(await p.getAttribute('#pit-window','data-lap'),'1');
  await flick(.9,0);await flick(0,0);
  assert.equal(await p.getAttribute('#pit-window','data-lap'),'2');
  await flick(0,-.94);await flick(0,0);
  assert.notEqual(await p.getAttribute('#pit-cycle','data-compound'),next);
  await flick(-.95,0);await flick(0,0);
  await flick(0,.94);await flick(0,0);
  assert.equal(await p.getAttribute('#pit-window','data-lap'),'1');
  assert.equal(await p.getAttribute('#pit-cycle','data-compound'),next);
  await press(p,11);
  assert.equal(await p.getAttribute('#pit-call','aria-pressed'),'false');
  await press(p,12);
  await p.waitForSelector('#car-status');
  await p.waitForSelector('#status-car',{timeout:10000});
  assert.deepEqual(await p.locator('.tyre-reading small').allTextContents(),['FL','FR','RL','RR']);
  const area=await p.locator('#status-car').evaluate(canvas=>{
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let filled=0;
    for(let i=3;i<data.length;i+=4)if(data[i]>96)filled++;
    return filled/(canvas.width*canvas.height);
  });
  assert.ok(area>.18&&area<.85,'car alpha coverage '+area);
  for(const id of ['car-status','timing']){
    console.log('::group::Instrument '+id);
    console.log('PANEL_JPEG '+id+' '+(await p.locator('#'+id).screenshot({type:'jpeg',quality:96})).toString('base64'));
    console.log('::endgroup::');
  }
  assert.match(await p.textContent('#engine-temp'),/引擎 \d+°/);
  await separate(p,['#timing','#message','#car-status','#race-pits','#race-lights','.tools']);
  await press(p,12);
  assert.equal(await p.isVisible('#car-status'),false);
  await press(p,9);await p.waitForSelector('#race-board');
  await p.click('#backHome');
  await p.waitForSelector('#race-event');
  assert.match(await p.textContent('#race-distance'),/3 圈/);
  assert.equal(await p.textContent('#race-start'),'P12');
  await p.close();

  const m=await pageFor(true);
  await openSite(m,'&race=1&track=interlagos&distance=100%25&size=4');
  await m.waitForSelector('#race-event');
  assert.match(await m.textContent('#race-strategy'),/左侧进站/);
  for(const [width,height] of [[320,680],[390,844],[760,540],[844,390]]){
    await m.setViewportSize({width,height});
    assert.ok(await m.evaluate(()=>[...document.querySelectorAll('#sections button,.race-field,#race-launch')].every(el=>{
      const rect=el.getBoundingClientRect();
      return rect.left>=0&&rect.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1;
    })),'narrow menu '+width);
  }
  await m.tap('#race-rehearse');
  await m.waitForSelector('#race-service[data-step=service]');
  await m.tap('#race-rehearse');
  await m.tap('#race-launch');await m.waitForSelector('#hud[data-touch] #race-overlay[data-phase=grid]');
  assert.equal(await m.getAttribute('#road','data-renderer'),'plan');
  await m.tap('#pause');await m.waitForSelector('#race-board');
  await m.tap('#status-toggle');
  await m.tap('#resume');await m.waitForSelector('#hud[data-status] #car-status');
  await m.tap('#pit-call');await m.tap('#pit-cycle');
  assert.equal(await m.getAttribute('#pit-call','aria-pressed'),'true');
  for(const [width,height] of [[844,390],[740,360],[667,375],[568,320],[511,310],[390,844],[320,664]]){
    await m.setViewportSize({width,height});
    if(width>=511&&width<=715){
      const pit=await m.locator('#race-pits').boundingBox();
      assert.ok(pit.y>=height*.58,'small landscape pit group below sightline');
    }
    await separate(m,['#timing','.tools','#race-lights','#race-pits','#dash','#touch-systems','#touch-steer','.pedal[data-input=KeyW]','.pedal[data-input=KeyS]']);
    const hud=['#timing','#car-status','#race-lights','#race-pits','.pedal[data-input=KeyW]','.pedal[data-input=KeyS]','#touch-steer'];
    await separate(m,hud);
    assert.ok(await m.isVisible('#time'),'visible time '+width);
    assert.ok(await m.evaluate(()=>{
      const clock=document.getElementById('time'),bounds=document.getElementById('timing').getBoundingClientRect();
      return clock.textContent==='00:00.000'&&clock.children.length===9&&[...clock.children].every(s=>{
        const {left,right}=s.getBoundingClientRect();
        return left>=bounds.left&&right<=bounds.right;
      });
    }),'visible digits '+width);
    if(width===568||width===390){
      console.log('::group::Phone pit controls '+width);
      console.log('PHONE_JPEG '+width+' '+(await m.screenshot({type:'jpeg',quality:82})).toString('base64'));
      console.log('::endgroup::');
    }
  }
  await m.tap('#pause');await m.waitForSelector('#race-board');
  assert.equal(await m.locator('#race-list tr').count(),4);
  await m.close();
  assert.deepEqual(errors,[]);
  console.log('Official races: Spa 12 cars, pad, review and restart; Interlagos touch, 320–1280px, isolated controls.');
}finally{
  if(errors.length)console.error('Race browser errors',errors);
  await browser.close();
}
