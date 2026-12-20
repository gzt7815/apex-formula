import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';
import {compareGrid} from './grid-budget.mjs';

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

// Exercise a capable desktop even on a small runner. The published renderer
// must send a fresh identity sheet for each field size to a new GL context.
async function careerLoads(){
  const p=await browser.newPage({viewport:{width:1120,height:660},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{
    if(m.type()==='error'&&/WebGL|Shader Error|THREE/.test(m.text()))errors.push(m.text().slice(0,320));
  });
  try{
    await p.addInitScript(()=>{
      Object.defineProperties(navigator,{hardwareConcurrency:{value:8},deviceMemory:{value:8}});
      const gl=WebGL2RenderingContext.prototype;
      const sheets=new WeakMap();
      window.sheetFor=ctx=>sheets.get(ctx);
      for(const name of ['texImage2D','texSubImage2D']){
        const upload=gl[name];
        gl[name]=function(...args){
          const src=args.at(-1);
          if(this.canvas.parentNode?.id==='road'&&src?.width===1504)sheets.set(this,src);
          return upload.apply(this,args);
        };
      }
      document.addEventListener('click',e=>{
        if(e.target.closest('#race-launch'))window.launchAt=performance.now();
      },true);
      new MutationObserver(()=>{
        const hud=document.getElementById('hud');
        if(window.launchAt&&hud&&!hud.hidden){
          window.elapsed=Math.round(performance.now()-window.launchAt);
          window.launchAt=null;
        }
      }).observe(document,{attributes:true,attributeFilter:['hidden'],subtree:true});
    });
    await openSite(p,'&race=1&track=bahrain&size=12&grid=last&compound=medium&mute=1');
    await p.waitForFunction(()=>performance.getEntriesByName('apex-course-ready').some(m=>m.detail==='bahrain'),
      null,{timeout:65000});
    assert.equal(await p.locator('#road canvas').count(),0);
    const open=async(size,phase)=>{
      await p.click('#race-launch');
      await p.waitForSelector('#hud:not([hidden]) #race-overlay[data-phase=grid]',{timeout:65000});
      const grid=await p.locator('#road').evaluate(el=>{
        const d=el.dataset,c=el.querySelector('canvas'),ctx=c.getContext('webgl2'),sheet=window.sheetFor(ctx);
        const fresh=!window.lastGrid||window.lastGrid!==ctx&&window.lastGrid.isContextLost()&&sheet!==window.oldSheet;
        window.lastGrid=ctx;window.oldSheet=sheet;
        return {fresh,rows:sheet?.height/256,models:+d.gridModels,triangles:+d.gridTriangles,
          counts:d.gridDetail.split('/').map(Number),phase:d.gridBuild,assembly:+d.gridMs,elapsed:window.elapsed,
          layout:+c.dataset.courseBytes||0,body:+c.dataset.bodyBytes||0,field:+d.gridBytes||0};
      });
      console.log('CAREER GRID',JSON.stringify(grid));
      assert.equal(grid.phase,phase);
      assert.equal(grid.models,size-1);
      assert.equal(grid.rows,grid.models);
      assert.ok(grid.fresh&&grid.triangles>140000&&grid.counts[0]>=2);
      assert.equal(grid.counts.reduce((a,b)=>a+b,0),grid.models);
      assert.ok(grid.elapsed>=grid.assembly&&grid.assembly>=0);
      if(phase==='reused'){
        assert.ok(grid.layout>0&&grid.body>0&&grid.field>0);
        assert.ok(grid.layout+grid.body+grid.field<=192*1024**2);
      }
      assert.equal(await p.textContent('#race-position'),'P'+size+' / '+size);
      assert.equal(await p.textContent('#time'),'00:00.000');
      await p.keyboard.press('Escape');
      await p.waitForSelector('#race-board');
      assert.equal(await p.locator('#race-list tr').count(),size);
      await p.click('#backHome');
      await p.waitForSelector('#home[data-page=race]:not([inert])');
      assert.match(await p.textContent('#career-progress'),/已完成 0 \/ 24 站/);
      assert.ok((await p.textContent('#grid-times')).includes(grid.models+' 辆对手车装配 '+grid.assembly+' ms'));
      return grid;
    };
    const first=await open(12,'staged');
    for(const size of [4,8,12]){
      await p.click('#race-size');
      const next=await open(size,'reused');
      assert.equal(next.triangles,first.triangles);
      if(size===12)assert.deepEqual(next.counts,first.counts);
    }
    // Discard the parked grid. Interrupt just the next idle slice of the
    // replacement and confirm that the launch can finish it synchronously.
    await p.click('#settings-open');
    await p.evaluate(()=>{
      performance.clearMarks('apex-course-rivals');
      const schedule=requestIdleCallback.bind(window),cancel=cancelIdleCallback.bind(window);
      window.requestIdleCallback=(fn,opt)=>{
        if(!window.heldGrid&&performance.getEntriesByName('apex-course-rivals').length){
          window.heldGrid=true;
          return -71;
        }
        return schedule(fn,opt);
      };
      window.cancelIdleCallback=id=>{
        if(id===-71)window.gridClaimed=true;
        else cancel(id);
      };
    });
    await p.click('#preferences-back');
    await p.waitForFunction(()=>window.heldGrid,null,{timeout:65000});
    const early=await open(12,'partial');
    assert.equal(await p.evaluate(()=>window.gridClaimed),true);
    assert.equal(early.triangles,first.triangles);
    assert.deepEqual(early.counts,first.counts);
  }finally{await p.close();}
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
  let serviceInterrupted=false;
  await p.route(/\/code\/service-[^/?]+\.js$/,async route=>{
    serviceInterrupted=true;
    await route.fulfill({status:503,body:'Temporarily unavailable'});
  });
  await p.click('#race-rehearse');
  await p.waitForSelector('#race-service[data-step=service]',{timeout:60000});
  assert.ok(serviceInterrupted,'Exercise the rehearsal recovery path on Pages');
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
  await careerLoads();
  await compareGrid(browser);
  assert.deepEqual(errors,[]);
  console.log('Official races: Spa 12 cars, pad, review and restart; Interlagos touch, 320–1280px, isolated controls.');
}finally{
  if(errors.length)console.error('Race browser errors',errors);
  await browser.close();
}
