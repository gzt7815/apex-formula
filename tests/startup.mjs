// Measure the real, published entry point and first presented 3D grid.
// No clock interception, resource stubs or direct changes to game state.
import {openSite} from './live.mjs';
import {chromium} from 'playwright';
import {appendFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--mute-audio']});
const report=['### 进入车库和起跑 · 实际页面毫秒数','',
  '正常开场，不跳过。固定 1440 × 900。受限网络采用 10 Mbit/s、80 ms 延迟。渲染使用云端软件 GPU。','',
  '| 条件 | 首屏 | 车库可操作 | 开始驾驶 → 驾驶舱 | 从打开到驾驶 | HTML KiB | 首次操作前 KiB |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: |'];
function observe(){
  const stamps=window.garageTimes={};
  const mark=s=>stamps[s]??=Math.round(performance.now());
  const home=()=>document.getElementById('home');
  // Observe browser work without blocking the GPU or altering any draw.
  const gl=WebGL2RenderingContext.prototype;
  for(const [method,tag] of [['compileShader','program'],['texSubImage2D','texture'],['drawElements','draw'],['fenceSync','fence']]){
    const fn=gl[method];
    gl[method]=function(...args){
      if(!stamps[tag]&&this.canvas.parentNode?.id==='road')mark(tag);
      return fn.apply(this,args);
    };
  }
  const watch=new MutationObserver(records=>{
    for(const r of records){
      const el=r.target;
      if(el.id==='home'&&!el.inert&&!el.hidden)mark('garage');
      if(el.id==='feature'&&el.dataset.shot==='0')mark('photo');
      if(el.id==='loading'&&el.dataset.step)mark(el.dataset.step);
      if(el.id==='hud'&&!el.hidden&&stamps.launch)mark('hud');
    }
  });
  watch.observe(document,{subtree:true,attributes:true,attributeFilter:['inert','hidden','data-step','data-shot']});
  document.addEventListener('garage-ready',()=>mark('menu'),true);
  document.addEventListener('click',e=>{
    if(e.target.closest('#drive-open')&&home()?.dataset.page==='hub')mark('practice');
    if(e.target.closest('#launch'))mark('launch');
  },true);
}
async function sample(page,mode,dwell=0){
  await openSite(page,'&mute=1');
  await page.waitForSelector('#home[data-page=hub]:not([hidden]):not([inert])');
  await page.click('#events #drive-open');
  if(dwell)await page.waitForTimeout(dwell);
  await page.click('#launch');
  await page.waitForSelector('#hud:not([hidden])',{timeout:90000});
  assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
  const data=await page.evaluate(()=>{
    const s=window.garageTimes,n=performance.getEntriesByType('navigation')[0];
    const entries=performance.getEntriesByType('resource').filter(r=>r.startTime<=s.hud);
    const initial=entries.filter(r=>r.responseEnd<=s.garage);
    const html=Math.round(n.transferSize/1024);
    const assets=entries.filter(r=>/\.m?js\b|\.webp\b|apex-27|\/survey\//.test(r.name))
      .map(r=>[r.name.split('?')[0].split('/').at(-1),Math.round(r.transferSize/1024),Math.round(r.responseEnd)]);
    return {...s,first:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime??0),
      html,total:Math.round((n.transferSize+initial.reduce((v,r)=>v+r.transferSize,0))/1024),
      decoded:Math.round(n.decodedBodySize/1024),responseEnd:Math.round(n.responseEnd),
      atlases:document.querySelector('#road canvas').dataset.atlases,
      readyToDrive:s.hud-s.launch,assets};
  });
  console.log('STARTUP',mode,JSON.stringify(data));
  for(const name of ['garage','practice','launch','grid','scene','frame','ready','hud'])
    assert.ok(Number.isFinite(data[name]),mode+' missing '+name);
  assert.ok(data.garage<=data.practice&&data.launch>=data.practice&&data.readyToDrive>0);
  for(const stamp of ['program','texture','draw','fence'])assert.ok(data[stamp]>data.launch,stamp);
  assert.ok(data.assets.some(([path])=>path.startsWith('monza-')&&path.endsWith('.json')));
  if(mode==='10M-read-3s')assert.deepEqual(data.atlases.split(' ').sort(),['asphalt','crowd','grass','leaves','sky']);
  assert.ok(data.decoded<=450,'Keep the menu HTML light');
  if(mode.endsWith('cold'))assert.ok(data.total<980,'No 3D or racing engine downloads before entry');
  report.push('| '+[mode,data.first,data.garage,data.readyToDrive,data.hud,data.html,data.total].join(' | ')+' |');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>=8,null,{timeout:30000});
  await page.keyboard.up('w');
  return data;
}
try{
  for(const shaped of [false,true]){
    const errors=[];
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(observe);
    if(shaped){
      const link=await page.context().newCDPSession(page);
      await link.send('Network.enable');
      await link.send('Network.emulateNetworkConditions',{offline:false,
        latency:80,downloadThroughput:1250000,uploadThroughput:400000});
    }
    await sample(page,shaped?'10M-cold':'cold');
    await sample(page,shaped?'10M-warm':'warm');
    if(shaped){
      await sample(page,'10M-read-3s',3000);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#menu');
      const start=Date.now();
      await page.click('#backHome');
      await page.waitForSelector('#home[data-page=drive]:not([inert])');
      const result=await page.evaluate(()=>({
        html:performance.getEntriesByType('navigation')[0].transferSize,
        ready:window.garageTimes.garage,
        venue:document.getElementById('track-open').textContent.trim().slice(0,36)
      }));
      console.log('RETURN',JSON.stringify({...result,elapsed:Date.now()-start}));
      assert.ok(result.ready>0);
      assert.equal(new URL(page.url()).searchParams.get('track'),'monza');
      assert.equal(await page.locator('meta[name=revision]').getAttribute('content'),process.env.GITHUB_SHA);
    }
    await page.close();
    assert.deepEqual(errors,[]);
  }
}finally{
  await browser.close();
  await appendFile(process.env.GITHUB_STEP_SUMMARY,report.join('\n')+'\n');
}
