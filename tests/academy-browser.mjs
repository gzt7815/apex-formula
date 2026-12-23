import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';
import {venue} from '../src/circuits/venues.js';
import {landscapeFloor} from '../src/circuits/terrain.js';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const errors=[];
async function trainingPage({fallback=false,mobile=false,captureFloor=false}={}){
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1000,height:690},hasTouch:mobile});
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(({fallback,captureFloor})=>{
    if(captureFloor){
      // Read the actual vertex positions submitted to WebGL, without
      // replacing the page bundle or adding production debug endpoints.
      window.landscapePlane=[];
      const original=WebGL2RenderingContext.prototype.bufferData;
      WebGL2RenderingContext.prototype.bufferData=function(target,src,...args){
        if(target===this.ARRAY_BUFFER && src instanceof Float32Array && src.length===12 &&
            [0,3,6,9].every(i=>Math.abs(src[i])===3800 && Math.abs(src[i+2])===3800)){
          window.landscapePlane.push([src[1],src[4],src[7],src[10]]);
        }
        return original.call(this,target,src,...args);
      };
    }
    if(fallback){
      const base=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'||type==='webgl'?null:base.call(this,type,...args);
      };
    }
    let selected=false,throttle=0;
    window.trainingGas=value=>{selected=true;throttle=value;};
    Object.defineProperty(navigator,'getGamepads',{value:()=>selected?[{
      index:0,id:'Xbox Standard',mapping:'standard',connected:true,axes:[0,0],
      buttons:Array.from({length:17},(_,i)=>({value:i===7?throttle:0,pressed:i===7&&throttle>.5}))
    }]:[]});
  },{fallback,captureFloor});
  await openSite(p);
  await p.waitForSelector('#home');
  await p.locator('#academy-open').click();
  await p.waitForSelector('#academy-portal');
  return p;
}
async function choose(p,id,group='solo',watch=false){
  if(group!=='solo')await p.locator('[data-group="'+group+'"]').click();
  await p.locator('[data-challenge="'+id+'"]').click();
  if(group==='iconic'){
    assert.equal(await p.locator('.academy-corners button').count(),24);
    assert.ok(await p.locator('#academy-route .lesson-sector').evaluate(el=>el.getTotalLength()>15));
    assert.ok(await p.locator('.academy-corners').evaluate(el=>el.clientWidth>=el.scrollWidth-1));
  }
  await p.locator('#academy-launch').click();
  await p.waitForSelector('#academy-coach',{timeout:60000});
  if(!watch)await skipDemo(p);
}
async function skipDemo(page){
  const demo=page.locator('#academy-demo');
  if(await demo.isVisible())await page.locator('#academy-demo-try').click();
  await demo.waitFor({state:'hidden'});
}
async function finishFollow(phone){
  await phone.evaluate(()=>window.trainingGas(.18));
  for(let i=0;i<75 && !await phone.locator('#academy-result').isVisible();i++){
    await phone.evaluate(()=>{
      const speed=Number(document.querySelector('#speed').textContent);
      window.trainingGas(speed>121?.06:speed<117?.32:.18);
    });
    await new Promise(r=>setTimeout(r,130));
  }
  try {await phone.waitForSelector('#academy-result',{timeout:4500});}
  catch(e){console.error('Follow state:',await phone.locator('#hud').innerText(),errors);throw e;}
  await phone.waitForSelector('#review-data');
  assert.ok((await phone.textContent('style[data-driving-style="review"]')).includes('#trace-plot'));
  await phone.click('#review-ops');
  await phone.waitForSelector('#review-pad [data-view="flat"] canvas');
  assert.match(await phone.textContent('#review-pad .ctrl-title'),/手柄/);
  await phone.locator('[data-channel="gear"]').click();
  console.log('FOLLOW',await phone.locator('#trace-values').innerText(),
    await phone.textContent('#trace-place'),await phone.textContent('#trace-origin'));
  assert.match(await phone.textContent('#trace-own'),/挡/);
  assert.match(await phone.textContent('#trace-other'),/挡/);
  assert.match(await phone.textContent('#review-stars'),/★/);
  assert.ok(await phone.locator('#academy-result').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.match(await phone.textContent('#academy-result-title'),/练习通过/);
}
try {
  const p=await trainingPage();
  assert.equal(await p.locator('#academy-lessons button').count(),5);
  await p.locator('#settings-open').click();
  await p.locator('#gearChoice').click();
  await p.locator('#preferences-back').click();
  await choose(p,'upshift');
  assert.match(await p.textContent('#academy-screen-title'),/加速升挡/);
  assert.equal(await p.textContent('#shiftMode'),'手动');
  assert.ok(Number(await p.textContent('#speed'))>100);
  await p.keyboard.down('w');
  try {
    for (const gear of ['3','4']) {
      await p.waitForFunction(()=>Number(document.querySelector('#rpm').textContent)>11600,{},{timeout:9000});
      await p.keyboard.press('e');
      await p.waitForFunction(g=>document.querySelector('#gear').textContent===g,gear,{timeout:4000});
    }
  } finally {await p.keyboard.up('w');}
  await p.waitForFunction(()=>document.querySelector('#academy-metric').textContent.includes('2 / 2'));
  await p.keyboard.press('Escape');await p.locator('#backHome').click();
  await p.waitForSelector('#academy-portal');
  await p.close();
  const phone=await trainingPage({fallback:true,mobile:true});
  await phone.locator('#school-car').click();
  await phone.locator('#cars button').nth(1).click();
  await phone.locator('#car-apply').click();
  const paint=await phone.textContent('#modelName');
  await choose(phone,'follow','race');
  assert.equal(await phone.getAttribute('#road','data-renderer'),'plan');
  assert.equal(await phone.getAttribute('#road','data-rivals'),'2');
  assert.match(await phone.textContent('#academy-screen-title'),/稳定跟车/);
  await finishFollow(phone);
  await phone.locator('#academy-retry').click();
  await phone.evaluate(()=>window.trainingGas(0));
  await phone.waitForSelector('#academy-coach');
  assert.match(await phone.textContent('#academy-screen-stage'),/准备/);
  await phone.waitForFunction(()=>document.querySelector('#academy-metric').textContent.includes('开始'));
  await finishFollow(phone);
  assert.match(await phone.textContent('#academy-next'),/下一关.*尾流/);
  await phone.locator('#academy-next').click();
  await phone.waitForSelector('#academy-coach',{timeout:60000});
  assert.match(await phone.textContent('#academy-screen-title'),/吸尾流/);
  assert.equal(await phone.locator('#home').count(),0);
  await phone.waitForSelector('#academy-demo[data-state="playing"]');
  await skipDemo(phone);
  assert.ok((await phone.textContent('#details')).includes(paint));
  assert.equal(new URL(phone.url()).searchParams.has('drive'),false);
  await phone.keyboard.press('Escape');
  await phone.locator('#backHome').click();
  await phone.waitForSelector('#academy-portal');
  assert.match(await phone.textContent('#academy-group-note'),/已通过 1 \/ 4/);
  assert.equal(await phone.locator('[data-challenge="draft"]').getAttribute('aria-pressed'),'true');
  assert.equal(await phone.textContent('#modelName'),paint);
  await phone.close();

  const t=await trainingPage();
  await t.evaluate(()=>{
    const gl=WebGL2RenderingContext.prototype,draw=gl.drawElementsInstanced;
    window.closeWheels=false;
    gl.drawElementsInstanced=function(mode,count,type,offset,n){
      // Front and rear axles now use separate 305 and 405 mm profiles.
      if(mode===this.TRIANGLES && (n===2||n===4) && count>=3*14*64*2)window.closeWheels=true;
      return draw.call(this,mode,count,type,offset,n);
    };
  });
  await choose(t,'draft','race');
  await t.waitForFunction(()=>Number(document.querySelector('#road').dataset.nearby)>=1 && window.closeWheels);
  assert.equal(await t.getAttribute('#road','data-renderer'),'3d');
  assert.equal(await t.getAttribute('#road','data-rivals'),'2');
  assert.ok(Number(await t.getAttribute('#road','data-grid-triangles'))>45000);
  await t.close();
  const race=await trainingPage({fallback:true});
  await choose(race,'race','race');
  assert.equal(await race.getAttribute('#road','data-rivals'),'3');
  assert.match(await race.textContent('#track'),/红牛环/);
  await race.keyboard.down('w');
  try {await race.waitForFunction(()=>document.querySelector('#academy-metric').textContent.includes('P4 / 4'));}
  finally {await race.keyboard.up('w');}
  await race.close();

  const wing=await trainingPage({fallback:true});
  await wing.click('#settings-open');
  await wing.click('#wingChoice');
  await wing.click('#preferences-back');
  await choose(wing,'classic-drs','controls');
  assert.match(await wing.textContent('#academy-screen-title'),/DRS 开翼与关翼/);
  await wing.keyboard.down('w');
  try {
    await wing.getByText('接近许可区',{exact:true}).waitFor({timeout:4000});
    await wing.keyboard.press('x');
    await wing.getByText('区外请求已拒绝',{exact:true}).waitFor({timeout:3500});
    assert.equal(await wing.locator('#drs.open').count(),0);
    await wing.locator('#drs.ready').waitFor({timeout:7000});
    await wing.keyboard.press('x');
    await wing.locator('#drs.open').waitFor({timeout:4500});
    await wing.getByText('现在制动',{exact:true}).waitFor({timeout:7000});
  } finally {await wing.keyboard.up('w');}
  await wing.keyboard.down('s');
  try {
    await wing.waitForSelector('#academy-result',{timeout:5000});
    assert.match(await wing.textContent('#academy-result-title'),/练习通过/);
  } finally {await wing.keyboard.up('s');}
  await wing.locator('#academy-next').click();
  await wing.waitForSelector('#academy-coach',{timeout:60000});
  assert.match(await wing.textContent('#academy-screen-title'),/电能释放与回收/);
  await skipDemo(wing);
  await wing.close();

  const touch=await trainingPage({fallback:true,mobile:true});
  await choose(touch,'energy-deploy','controls');
  const point=async(code,id)=>{
    const box=await touch.locator('#touch [data-input="'+code+'"]').boundingBox();
    assert.ok(box,'visible touch input '+code);
    return {x:box.x+box.width/2,y:box.y+box.height/2,id};
  };
  const go=await point('KeyW',0), boost=await point('ShiftLeft',1), stop=await point('KeyS',2);
  assert.notEqual(go.x,boost.x);
  const cdp=await touch.context().newCDPSession(touch);
  try {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[go]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[go,boost]});
    await touch.getByText('留意制动点',{exact:true}).waitFor({timeout:8000});
    await touch.getByText('松开 BOOST · 制动',{exact:true}).waitFor({timeout:7000});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[stop]});
    await touch.waitForSelector('#academy-result',{timeout:5000});
    assert.match(await touch.textContent('#academy-result-title'),/练习通过/);
  } finally {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  }
  await touch.close();
  console.log('Official Academy controls: keyboard DRS refusal/open/brake closure and 390px two-finger Boost/regen');

  const brake=await trainingPage({fallback:true});
  await choose(brake,'brake','solo',true);
  await brake.keyboard.press('v');await brake.keyboard.press('v');
  await brake.waitForSelector('#projection[data-phase=prepare]');
  const goal=await brake.textContent('#brake-gear');
  assert.match(goal,/^[1-8]$/);
  await brake.waitForSelector('#driver-pad [data-input=coach]');
  for(const [width,height] of [[320,568],[390,844],[736,375],[1280,720]]){
    await brake.setViewportSize({width,height});
    const overlaps=await brake.locator('#projection').evaluate(box=>{
      const rect=box.getBoundingClientRect();
      if(!document.querySelector('#hud').hasAttribute('data-focus')||rect.height>49||
        rect.bottom>Math.max(93,innerHeight*.13)||rect.left<0||rect.right>innerWidth||
        getComputedStyle(document.querySelector('#brake-link')).display!=='none')
        return ['focus strip',rect.top,rect.bottom,rect.height];
      const other=[...document.querySelectorAll('#driver-pad,#timing,.tools,#academy-coach,#dash')];
      if(innerWidth<innerHeight){
        const side=['#driver-pad','#academy-coach','#dash'].map(sel=>document.querySelector(sel).getBoundingClientRect());
        if(side.some(a=>a.top<innerHeight*.45||a.left<0||a.right>innerWidth||a.bottom>innerHeight))return ['portrait road'];
        if(side[0].left<side[1].right || side[2].top<Math.max(side[0].bottom,side[1].bottom))return ['portrait overlap'];
      }
      return other.filter(el=>{
        const a=el.getBoundingClientRect();
        return rect.left<a.right&&rect.right>a.left&&rect.top<a.bottom&&rect.bottom>a.top;
      }).map(el=>el.id||el.className);
    });
    assert.deepEqual(overlaps,[],width+'×'+height);
  }
  await brake.waitForSelector('#projection[data-phase=brake]',{timeout:9000});
  assert.equal(await brake.textContent('#brake-gear'),goal);
  assert.match(await brake.textContent('#brake-action'),/制动|刹车/);
  await skipDemo(brake);
  assert.equal(await brake.isVisible('#driver-pad'),false);
  assert.equal(await brake.isVisible('#projection'),false);
  await brake.evaluate(()=>window.trainingGas(.41));
  await brake.waitForSelector('#projection[data-phase=prepare]');
  assert.equal(await brake.isVisible('#driver-pad'),false);
  await brake.waitForSelector('#projection[data-phase=brake]',{timeout:6000});
  assert.equal(await brake.textContent('#brake-gear'),goal);
  assert.equal(await brake.textContent('#brake-key'),'LT');
  assert.equal(await brake.isVisible('#driver-pad'),false);
  await brake.keyboard.press('Escape');
  assert.equal(await brake.isVisible('#projection'),false);
  await brake.close();
  console.log('Official Academy brake projection: target',goal,'controller handoff, LT, pause and 320px to desktop');

  const demo=await trainingPage({fallback:true});
  await choose(demo,'classic-drs','controls',true);
  await demo.waitForSelector('#academy-demo[data-state="playing"]');
  await demo.locator('#demo-speed').click();
  assert.equal(await demo.textContent('#demo-speed'),'0.5×');
  await demo.keyboard.press('v');
  assert.equal(await demo.textContent('#demo-speed'),'0.25×');
  await demo.keyboard.press('v');
  for(const [width,height] of [[390,844],[736,375],[1000,690]]){
    await demo.setViewportSize({width,height});
    assert.ok(await demo.locator('#academy-demo button:visible').evaluateAll(bs=>bs.every(b=>
      b.scrollHeight<=b.clientHeight+1 && b.scrollWidth<=b.clientWidth+1 &&
      b.getBoundingClientRect().right<=b.closest('aside').getBoundingClientRect().right)));
  }
  await demo.waitForFunction(()=>document.querySelector('#academy-distance').value>.05,{},{timeout:9000});
  assert.match(await demo.textContent('#academy-demo-state'),/不计成绩/);
  await demo.waitForSelector('#academy-demo[data-state="done"]',{timeout:22000});
  assert.equal(await demo.isVisible('#driver-pad'),false);
  assert.equal(await demo.isVisible('#projection'),false);
  assert.match(await demo.textContent('#academy-demo-state'),/示范结束/);
  assert.equal(await demo.locator('#academy-result').isVisible(),false);
  assert.deepEqual(await demo.evaluate(()=>[
    localStorage.getItem('apex.academy.demo.classic-drs'),localStorage.getItem('apex.academy.classic-drs')
  ]),['1',null],'watching is separate from passing');
  await demo.locator('#academy-demo-replay').click();
  await demo.waitForSelector('#academy-demo[data-state="playing"]');
  await skipDemo(demo);
  assert.equal(await demo.isVisible('#driver-pad'),false);
  await demo.waitForFunction(()=>document.querySelector('#time').textContent==='00:00.000');
  assert.equal(await demo.locator('#drs.open').count(),0);
  await demo.keyboard.press('Escape');await demo.locator('#backHome').click();
  await demo.waitForSelector('#academy-portal');
  assert.match(await demo.textContent('#academy-group-note'),/已通过 0 \/ 3/);
  await demo.locator('#academy-launch').click();
  await demo.waitForSelector('#academy-coach');
  assert.equal(await demo.locator('#academy-demo').isVisible(),false);
  await demo.close();
  console.log('Official Academy demo: first entrance, full playback, no pass credit, replay, skip, reset and next visit');

  for(const [id,label,place,mobile] of [
    ['stowe','Stowe','银石',false],['senna-s','塞纳 S 弯','英特拉格斯',true],
    ['eau-rouge','Eau Rouge','斯帕',false],['shanghai-spiral','上海螺旋弯','上海',true],
    ['nouvelle','港口减速弯','摩纳哥',false],['monumental','La Monumental','马德里',true],
    ['north-hairpin','亚斯北发卡','亚斯',true]
  ]){
    const corner=await trainingPage({mobile,fallback:mobile,captureFloor:id==='eau-rouge'});
    assert.equal(await corner.locator('#academy-groups button').count(),4);
    await choose(corner,id,'iconic');
    assert.ok((await corner.textContent('#academy-screen-title')).includes(label));
    assert.ok((await corner.textContent('#track')).includes(place));
    assert.equal(await corner.getAttribute('#road','data-rivals'),'0');
    assert.equal(await corner.getAttribute('#road','data-renderer'),mobile?'plan':'3d');
    if(id==='eau-rouge'){
      const floor=landscapeFloor(venue('spa'));
      await corner.waitForFunction(()=>window.landscapePlane?.length>0,{},{timeout:8000});
      const planes=await corner.evaluate(()=>window.landscapePlane);
      assert.ok(planes.every(y=>y.length===4 && y.every(value=>value===floor)),JSON.stringify(planes));
      console.log('Official Spa GPU terrain plane:',floor,'m; live Eau Rouge rolling start');
    }
    assert.ok(Number(await corner.textContent('#speed'))>85);
    await corner.keyboard.down('w');
    try{
      await corner.waitForFunction(()=>document.querySelector('#academy-distance').value>.021,{},{timeout:8000});
      assert.match(await corner.textContent('#academy-metric'),/\d \/ \d · \d+ km\/h/);
    }finally{await corner.keyboard.up('w');}
    console.log('Official Academy iconic start:',id,place,mobile?'390px Canvas':'WebGL');
    await corner.close();
  }

  for (const [id,name] of [['silverstone','银石'],['spa','斯帕'],['interlagos','英特拉格斯']]){
    const course=await browser.newPage({viewport:{width:1024,height:700}});
    course.on('pageerror',e=>errors.push(e.message));
    await openSite(course);
    await course.click('#drive-open');await course.click('#track-open');
    await course.locator('[data-track="'+id+'"]').click();
    await course.locator('#launch').click();
    await course.waitForSelector('#hud',{timeout:60000});
    assert.equal(await course.getAttribute('#road','data-renderer'),'3d',name+' 三维场景');
    assert.ok((await course.textContent('#track')).includes(name));
    await course.keyboard.down('w');
    try {
      await course.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>25,{},{timeout:10000});
    } finally {await course.keyboard.up('w');}
    console.log('Official WebGL circuit smoke:',id,name);
    await course.close();
  }
  assert.deepEqual(errors,[]);
  console.log('正式站驾驶学院：滚动升挡 ×2、390px 跟车通关、重试及保留赛车直达尾流关、三维练习车、四车竞速起跑通过');
} finally {await browser.close();}
