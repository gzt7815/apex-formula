// Measure the real, published entry point and first presented 3D grid.
// The normal measurements use real clocks and game state. Separate tests
// cover a blocked worker, stalled requests and slow animation callbacks.
import {openSite,restrictModules} from './live.mjs';
import {measureBay} from './bay-load.mjs';
import {chromium} from 'playwright';
import {appendFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--mute-audio']});
const report=['### 进入车库和起跑 · 实际页面毫秒数','',
  '正常开场，不跳过。固定 1440 × 900。10M 设为 10 Mbit/s、80 ms 延迟，2M 设为 2 Mbit/s、320 ms 延迟。渲染使用云端软件 GPU。','',
  '| 条件 | 首屏 | 车库可操作 | 开始驾驶 → 驾驶舱 | 从打开到驾驶 | HTML KiB | 首次操作前 KiB | 其中片头 KiB |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
function observe(){
  const stamps=window.garageTimes={};
  const mark=s=>stamps[s]??=Math.round(performance.now());
  const home=()=>document.getElementById('home');
  // Observe browser work without blocking the GPU or altering any draw.
  const gl=WebGL2RenderingContext.prototype;
  const textures=window.trackMaps=new Set();
  for(const [method,tag] of [['compileShader','program'],['texSubImage2D','texture'],['drawElements','draw'],['fenceSync','fence']]){
    const fn=gl[method];
    gl[method]=function(...args){
      const racing=this.canvas.parentNode?.id==='road';
      const staged=this.canvas.dataset?.courseWarm;
      // The opt-in status portrait also draws offscreen and fences its
      // readback. Only count the grid frame once the road has been built.
      if(!stamps[tag]&&racing&&(tag!=='draw'&&tag!=='fence'||stamps.frame))mark(tag);
      if(!racing&&staged&&window.seenCourses){
        if(!window.seenCourses.has(staged))window.seenCourses.set(staged,{gl:this,program:0,texture:0,draw:0,fence:0});
        window.seenCourses.get(staged)[tag]++;
      }
      if(method==='texSubImage2D'&&(racing||staged)&&args.at(-1) instanceof HTMLCanvasElement)
        textures.add(args.at(-1));
      return fn.apply(this,args);
    };
  }
  const watch=new MutationObserver(records=>{
    for(const r of records){
      const el=r.target;
      if(el.id==='home'&&!el.inert&&!el.hidden){
        mark('garage');
        window.menuReading??=document.getElementById('load-times')?.textContent;
      }
      if(el.id==='feature'&&el.hasAttribute('data-ready'))mark('photo');
      if(el.id==='loading'&&el.dataset.step)mark(el.dataset.step);
      if(el.id==='hud'&&!el.hidden&&stamps.launch)mark('hud');
    }
  });
  watch.observe(document,{subtree:true,attributes:true,attributeFilter:['inert','hidden','data-step','data-ready']});
  document.addEventListener('garage-ready',()=>mark('menu'),true);
  document.addEventListener('click',e=>{
    if(e.target.closest('#drive-open')&&home()?.dataset.page==='hub')mark('practice');
    if(e.target.closest('#launch'))mark('launch');
  },true);
}
// Read small samples from the actual sources sent to WebGL, after timing.
async function swatches(page){
  return await page.evaluate(()=>{
    const probe=document.createElement('canvas');
    probe.width=36;probe.height=18;
    const ctx=probe.getContext('2d',{willReadFrequently:true}),out={};
    for(const map of window.trackMaps){
      const key=map.width+'x'+map.height;
      if(!['1024x1024','512x512','4096x1024','2048x512','2048x256'].includes(key))continue;
      ctx.clearRect(0,0,36,18);
      ctx.drawImage(map,0,0,36,18);
      (out[key]??=[]).push(Array.from(ctx.getImageData(0,0,36,18).data));
    }
    return out;
  });
}
let warmed;
async function sample(page,mode,dwell=0){
  await openSite(page,'&mute=1');
  await page.waitForSelector('#home[data-page=hub]:not([hidden]):not([inert])');
  assert.equal(await page.locator('#beta-portal,#lab-gate,#activities-open,a[href*="/beta/"]').count(),0,'The regular game has no beta sign-in or activity controls');
  await page.click('#events #drive-open');
  if(dwell)await page.waitForTimeout(dwell);
  await page.click('#launch');
  await page.waitForSelector('#hud:not([hidden])',{timeout:90000});
  assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
  const data=await page.evaluate(()=>{
    const s=window.garageTimes,n=performance.getEntriesByType('navigation')[0];
    const entries=performance.getEntriesByType('resource').filter(r=>r.startTime<=s.hud);
    const initial=entries.filter(r=>r.responseEnd<=s.garage);
    const clip=rows=>Math.round(rows.filter(r=>new URL(r.name).pathname.endsWith('/art/gzone-track.mp4'))
      .reduce((sum,r)=>sum+r.transferSize,0)/1024);
    const html=Math.round(n.transferSize/1024);
    const assets=entries.filter(r=>/\.m?js\b|\.(?:webp|avif)\b|\/survey\/|\/art\/ghost-/.test(r.name))
      .map(r=>[r.name.split('?')[0].split('/').at(-1),Math.round(r.transferSize/1024),Math.round(r.responseEnd)]);
    const covers=entries.filter(r=>/\/eau-rouge\.avif\?/.test(r.name))
      .map(r=>new URL(r.name).pathname.split('/gzone-track/').at(-1));
    return {...s,first:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime??0),
      html,film:clip(initial),filmToHud:clip(entries),total:Math.round((n.transferSize+initial.reduce((v,r)=>v+r.transferSize,0))/1024),
      toHud:Math.round((n.transferSize+entries.reduce((v,r)=>v+r.transferSize,0))/1024),
      decoded:Math.round(n.decodedBodySize/1024),responseEnd:Math.round(n.responseEnd),
      course:document.querySelector('#road canvas').dataset.courseBuild,
      rig:document.querySelector('#road canvas').dataset.buildTimes,
      shell:document.querySelector('#road canvas').dataset.bodyBuild,
      atlases:document.querySelector('#road canvas').dataset.atlases,
      readyToDrive:s.hud-s.launch,assets,covers};
  });
  console.log('STARTUP',mode,JSON.stringify(data));
  for(const name of ['garage','practice','launch','grid','scene','frame','ready','hud'])
    assert.ok(Number.isFinite(data[name]),mode+' missing '+name);
  assert.ok(data.garage<=data.practice&&data.launch>=data.practice&&data.readyToDrive>0);
  for(const stamp of ['program','texture','draw','fence'])assert.ok(data[stamp]>data.launch,stamp);
  assert.ok(!data.assets.some(([path])=>path.startsWith('bay-')),'do not fetch workshop artwork on a drive');
  assert.ok(!data.assets.some(([path])=>path.startsWith('ghost-')),'do not fetch a ghost for an empty first grid');
  assert.ok(data.assets.some(([path])=>path.startsWith('monza-')&&path.endsWith('.json')));
  if(mode==='10M-read-3s'){
    assert.deepEqual(data.atlases.split(' ').sort(),['asphalt','crowd','grass','leaves','sky']);
    warmed=await swatches(page);
    assert.equal(Object.keys(warmed).length,5);
  }
  if(mode==='10M-serial'){
    assert.equal(data.atlases,'');
    const serial=await swatches(page);
    for(const [size,maps] of Object.entries(warmed)){
      const diff=maps.map(a=>Math.min(...serial[size].map(b=>
        a.reduce((v,p,i)=>v+Math.abs(p-b[i]),0)/a.length)));
      console.log('ATLAS',size,diff);
      assert.ok(diff.every(error=>error<2.5),'Worker and fallback disagree at '+size);
    }
  }
  // The HTML contains the menu and shared modules. Check the whole transfer
  // and reject any wasted second copy fetched by the racing engine.
  assert.ok(data.decoded<=496,'Keep the dashboard and track controls off the menu transfer');
  assert.ok(!data.assets.some(([name])=>/^(graphics-check|tuning|technical|rain|race)-/.test(name)),
    'No benchmark, setup editor, technical archive, rivals or rain renderer on ordinary dry starts');
  assert.deepEqual(await page.locator('style[data-panel-style]').allTextContents(),['','','']);
  assert.equal(await page.locator('#tuning > *').count(),0,'Create the setup controls on demand');
  assert.ok(!data.assets.some(([name])=>name.startsWith('review-')),'Load comparison charts after the drive');
  assert.equal(await page.locator('#review-data canvas').count(),0,'The grid must not allocate hidden graph canvases');
  assert.ok(!(await page.textContent('style[data-driving-style="review"]')).includes('#trace-plot'),
    'Keep graph styles out of a normal grid');
  if(mode.endsWith('cold')){
    assert.equal(data.covers.length,1,'Preload must match the home image');
    assert.ok(data.covers.includes('art/1600/eau-rouge.avif'),'Select the matching cover for 1440 × 900');
    assert.ok(!data.assets.some(([path])=>/^(pavilion|cockpit|rear)\.webp$/.test(path)));
    // Retain the original budget for the game. Account separately for
    // the first-visit four-second video, including HTTP range overhead.
    assert.ok(data.total-data.film<350,'Bound first-visit game and garage bytes');
    assert.ok(data.toHud-data.filmToHud<815,'Bound game bytes through first drivable frame');
    assert.ok(data.filmToHud>0&&data.filmToHud<1200,'Play one copy of the movie on first entry');
  }
  if(mode.endsWith('warm')){
    assert.equal(data.filmToHud,0,'No repeated clip in a warm tab');
    const files=data.assets.filter(([name])=>/^(main|vehicle|three|bodywork)-.*\.js$/.test(name));
    console.log('WARM CACHE',mode,JSON.stringify(files));
    assert.deepEqual(files.map(([name])=>name.split('-')[0]).sort(),['bodywork','main','three','vehicle']);
    assert.ok(files.every(([,kib])=>kib===0),'Reopening the same release must reuse the driving modules');
  }
  const menuFiles=data.assets.filter(([name])=>/^(garage|shared|common)-.*\.js$/.test(name));
  assert.deepEqual(menuFiles.map(([file])=>file.split('-')[0]).sort(),
    mode==='10M-compatibility'?['common','shared']:[],'Once per module graph');
  const timeLabel=await page.evaluate(()=>window.menuReading);
  assert.match(timeLabel,/菜单可操作 [\d.]+ 秒/);
  assert.ok(Math.abs(parseFloat(timeLabel.split('菜单可操作 ')[1])*1000-data.garage)<100);
  report.push('| '+[mode,data.first,data.garage,data.readyToDrive,data.hud,data.html,data.total,data.film].join(' | ')+' |');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>=8,null,{timeout:30000});
  await page.keyboard.up('w');
  return data;
}
// A partial map must be discarded before any of its entries can be used.
async function externalMenu(partial){
  const page=await browser.newPage({viewport:{width:1220,height:760},reducedMotion:'reduce'});
  try{
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await restrictModules(page,partial);
    await openSite(page,'&mute=1');
    await page.waitForSelector('#home[data-page=hub]:not([inert])');
    const modules=await page.evaluate(()=>performance.getEntriesByType('resource')
      .filter(e=>e.name.includes('/code/')).map(e=>e.name.split('/').at(-1).split('-')[0]).sort());
    assert.deepEqual(modules,['common','garage','shared']);
    assert.deepEqual(await page.evaluate(()=>window.scriptProbe),{created:+partial,released:+partial});
    assert.equal(await page.locator('script[data-module]').count(),0);
    await page.click('#events #drive-open');
    await page.waitForSelector('#home[data-page=drive] #launch');
    if(partial){
      await page.click('#launch');
      await page.waitForSelector('#hud:not([hidden])',{timeout:60000});
      assert.equal(await page.locator('#hud #timing').count(),1);
      assert.equal(await page.getAttribute('#road','data-renderer'),'3d');
    }
    assert.deepEqual(errors,[]);
    console.log('EXTERNAL MENU',partial?'partial':'legacy',modules);
  }finally{await page.close();}
}
// Change venue five times without browser navigation. The same physical controls
// should still move one camera position per key and only the current car.
async function roundTrips(page){
  const epoch=await page.evaluate(()=>performance.timeOrigin);
  const navigations=[];
  page.on('request',r=>{if(r.isNavigationRequest())navigations.push(r.url());});
  const names={monza:/蒙扎/,madrid:/马德里/,spa:/斯帕/,bahrain:/巴林/,suzuka:/铃鹿/};
  const places={monza:'意大利 · 蒙扎',madrid:'西班牙 · 马德里',spa:'比利时 · 阿登',bahrain:'巴林 · 萨基尔',suzuka:'日本 · 三重'};
  for(const [index,course] of ['monza','madrid','spa','bahrain','suzuka','monza'].entries()){
    if(index){
      await page.click('#track-open');
      await page.click('#tracks [data-track='+course+']');
      await page.click('#launch');
      await page.waitForSelector('#hud:not([hidden])',{timeout:65000});
      assert.equal(await page.textContent('#speed'),'0');
      assert.equal(await page.locator('#road canvas').count(),1);
      assert.equal(await page.getAttribute('#road','data-renderer'),'3d');
      await page.keyboard.press('c');
      assert.match(await page.getAttribute('#camera','aria-label'),/车顶/);
      await page.keyboard.down('w');
      await page.waitForFunction(()=>+document.getElementById('speed').textContent>8);
      await page.keyboard.up('w');
    }
    assert.equal(await page.locator('#timing').count(),1,'One live timer on '+course);
    assert.equal(await page.locator('#hud:not([hidden]) #timing').count(),1);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#menu');
    await page.evaluate(()=>{
      const old=document.querySelector('#road canvas');
      window.previousGrid=old.getContext('webgl2');
      document.getElementById('backHome').addEventListener('click',()=>{
        window.returnClick=performance.now();
      },{once:true,capture:true});
    });
    await page.click('#backHome');
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    const result=await page.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return {
        elapsed:Math.round(performance.now()-window.returnClick),
        epoch:performance.timeOrigin,lost:window.previousGrid?.isContextLost(),
        venue:document.getElementById('track-open').textContent.trim().slice(0,36),
        road:document.querySelectorAll('#road canvas').length,
        timers:document.querySelectorAll('#timing').length,
        hidden:document.getElementById('hud').hidden
      };
    });
    console.log('RETURN',JSON.stringify({...result,navigations}));
    assert.deepEqual(navigations,[]);
    assert.equal(result.epoch,epoch);
    assert.ok(result.elapsed>=0&&result.lost&&result.road===0&&result.hidden);
    assert.equal(result.timers,0,'The previous session must release its timer on return');
    assert.equal(await page.locator('#hud:empty').count(),1);
    assert.match(await page.textContent('#load-times'),/上次出发到可驾驶 [\d.]+ 秒/);
    const breakdown=await page.evaluate(()=>({
      total:parseFloat(document.getElementById('load-times').textContent.split('上次出发到可驾驶 ')[1]),
      rows:[...document.querySelectorAll('#grid-times dd')].map(e=>parseInt(e.textContent)),
      setup:[...document.getElementById('grid-yields').textContent.matchAll(/(\d+) ms/g)].map(m=>Number(m[1])),
      display:document.querySelector('#grid-times p').textContent
    }));
    console.log('BREAKDOWN',course,JSON.stringify(breakdown));
    assert.equal(breakdown.rows.length,6);
    assert.equal(breakdown.setup.length,3);
    assert.equal(breakdown.setup[0]+breakdown.setup[1],breakdown.rows[1]);
    assert.ok(breakdown.setup[2]<=breakdown.rows[3]+1);
    assert.ok(breakdown.rows.every(ms=>Number.isInteger(ms)&&ms>=0));
    assert.ok(Math.abs(breakdown.rows.reduce((s,v)=>s+v,0)-breakdown.total*1000)<=6);
    assert.match(breakdown.display,names[course]);
    assert.equal(new URL(page.url()).searchParams.get('track'),course);
    assert.match(await page.textContent('#track-name'),names[course]);
    assert.equal(await page.textContent('#track-place'),places[course]);
    assert.ok(result.venue.includes(places[course]));
    assert.equal(await page.locator('meta[name=revision]').getAttribute('content'),process.env.GITHUB_SHA);
    report.push('',result.venue+'，返回菜单到下一次绘制 '+result.elapsed+' ms，未重新请求页面。');
  }
}
// A stalled photo request must not delay either the menu or a lap.
// Only navigation completion changes here. The revision and modules are
// still those of the live site, even when the cover never finishes.
async function blockedPhotos(){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  let release;
  const paused=new Promise(resolve=>{release=resolve;});
  const blocked=new Set(),errors=[],unexpected=[],waiting=new Set();
  let admit;
  const selected=new Promise(resolve=>{admit=resolve;});
  // An initial burst of slow requests must not hold the menu hostage.
  // Delay the whole network until an event has actually been selected.
  await page.route(/^https?:/,async route=>{
    const req=route.request();
    if(!req.isNavigationRequest()){
      waiting.add(new URL(req.url()).pathname.split('/').pop());
      await selected;
    }
    await route.continue();
  });
  await page.route(/\/code\/(?:garage|shared|common)-[^/]+\.js$/,r=>{
    unexpected.push(r.request().url());return r.abort();
  });
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(/\/(?:eau-rouge\.avif|gzone-track\.mp4)\?/,async route=>{
    blocked.add(new URL(route.request().url()).pathname.split('/').pop());
    await paused;
    await route.continue();
  });
  try{
    await openSite(page,'&mute=1','domcontentloaded');
    await page.waitForSelector('#home[data-page=hub]:not([inert])');
    await page.waitForSelector('#loading',{state:'hidden'});
    assert.ok(blocked.has('eau-rouge.avif'));
    assert.ok(blocked.has('gzone-track.mp4'));
    assert.ok(![...waiting].some(name=>/^(main|vehicle|three|bodywork|atlas)-/.test(name)),
      'The hub alone must not preload a race');
    const drivingStyles=['hud','review','projection','mobile','race-hud','instruments','weather'];
    const sheets=()=>page.locator('style[data-driving-style]').evaluateAll(nodes=>nodes.map(s=>
      [s.dataset.drivingStyle,s.sheet.cssRules.length>0]));
    assert.deepEqual(await sheets(),drivingStyles.map(name=>[name,false]));
    assert.equal(await page.locator('#hud:empty').count(),1,'No idle dashboard in the garage');
    assert.equal(await page.locator('#tuning:empty').count(),1,'No idle setup editor in the garage');
    assert.equal(await page.locator('link[data-engine]').count(),0);
    const preview=await page.evaluate(()=>({
      cover:document.querySelector('#feature .placeholder').naturalWidth,
      card:getComputedStyle(document.querySelector('#event-open'),':before').backgroundImage.includes('data:image/webp;'),
      fontSources:document.querySelectorAll('style#typefaces').length,
      bundles:performance.getEntriesByType('resource').filter(e=>/\/(?:garage|shared|common)-[^/]+\.js/.test(e.name)).length
    }));
    console.log('HOLD',JSON.stringify({blocked:[...blocked],preview}));
    assert.equal(preview.cover,420);
    assert.ok(preview.card&&preview.fontSources===1&&preview.bundles===0);
    // Even with every asset request stalled, tuning must not need the
    // inspection viewer or a second network round trip.
    await page.click('#choose-car');
    await page.click('#cal-tyre');
    await page.click('[data-setup=qualifying]');
    assert.equal(await page.inputValue('#setup-fuel'),'8');
    assert.equal(await page.getAttribute('#setup-compound','aria-valuetext'),'软胎');
    assert.equal(await page.locator('#tune-section canvas').count(),0);
    await page.keyboard.press('Escape');
    await page.click('#tune-open');
    await page.waitForSelector('#setup-frontWing');
    await page.click('[data-category=stint]');
    assert.equal(await page.inputValue('#setup-fuel'),'24','Discard an unapplied choice on exit');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.click('#events #drive-open');
    await page.waitForSelector('#home[data-page=drive] #launch');
    console.log('MENU selected before external responses',JSON.stringify([...waiting]));
    admit();
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:60000});
    assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(await sheets(),drivingStyles.map(name=>[name,true]));
    report.push('', '只收到主页就能调车、退出未应用的调校并选择练习。继续阻塞开场和车库高清图，仍可进入 3D 驾驶舱。');
  }finally{
    admit();release();
    await page.unrouteAll({behavior:'wait'});
    await page.close();
  }
}
// Exercise a capable desktop separately, even on a two-core Actions host.
// Never override device capabilities in the normal cold / warm samples.
async function settledEvent(){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],workers=[];
  page.on('worker',w=>{if(w.url().includes('/code/atlas-'))workers.push(w.url());});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/赛道预载中断|提前上传中断/.test(m.text()))console.log('PREPARE',m.text());});
  try{
    await page.addInitScript(observe);
    await page.addInitScript(()=>{
      Object.defineProperties(navigator,{hardwareConcurrency:{value:8},deviceMemory:{value:8}});
      window.seenCourses=new Map();
      // A selected venue with its documents already in memory should
      // move straight through grid setup, even on a slow compositor.
      const nextFrame=window.requestAnimationFrame.bind(window);
      window.gridWaits=0;
      window.sceneWaits=0;
      window.requestAnimationFrame=callback=>{
        const screen=document.getElementById('loading');
        if(screen?.dataset.step==='grid'&&!screen.hidden)window.gridWaits++;
        if(screen?.dataset.step==='scene'&&!screen.hidden)window.sceneWaits++;
        return nextFrame(callback);
      };
      localStorage.setItem('apex.driver',JSON.stringify({mode:'standard',carStatus:true}));
      // Observe the actual arrays, not just the label. A new renderer must
      // upload the original scenery unchanged, without keeping the old GL.
      const seen=new WeakMap(),gl=WebGL2RenderingContext.prototype,upload=gl.bufferData;
      const stats=window.repeats={shared:0,changed:0,bytes:0};
      gl.bufferData=function(target,data,...rest){
        if(this.canvas.parentNode?.id==='road'&&target===this.ARRAY_BUFFER&&
           data instanceof Float32Array&&data.byteLength>=12288){
          const old=seen.get(data);
          if(old&&this!==old.context){
            stats.shared++;
            if(data.some((x,i)=>x!==old.values[i]))stats.changed++;
          }else if(!old&&stats.bytes<24*1024**2){
            seen.set(data,{context:this,values:data.slice()});
            stats.bytes+=data.byteLength;
          }
        }
        return upload.call(this,target,data,...rest);
      };
      window.menuTasks=[];
      window.heavyFrames=[];
      if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))
        new PerformanceObserver(list=>{
          for(const f of list.getEntries())window.heavyFrames.push([Math.round(f.startTime),Math.round(f.duration),
            Math.round(f.renderStart?f.startTime+f.duration-f.renderStart:0),
            f.scripts.map(s=>[s.invoker,s.sourceFunctionName,Math.round(s.duration)]).sort((a,b)=>b[2]-a[2]).slice(0,2)]);
        }).observe({type:'long-animation-frame'});
      new PerformanceObserver(list=>{
        for(const t of list.getEntries())window.menuTasks.push([t.startTime,t.duration]);
      }).observe({type:'longtask'});
      document.addEventListener('click',e=>{
        if(e.target.closest('#track-open')){
          const time=performance.now();
          requestAnimationFrame(()=>requestAnimationFrame(()=>{window.switchMs=Math.round(performance.now()-time);}));
        }
      },true);
    });
    const waitMark=(name,id)=>page.waitForFunction(([name,id])=>
      performance.getEntriesByName('apex-course-'+name).some(e=>e.detail===id),[name,id],{timeout:35000});
    await openSite(page,'&mute=1');
    await page.waitForSelector('#home[data-page=hub]:not([inert])');
    await page.click('#events #drive-open');
    await waitMark('start','monza');
    await page.click('#track-open');
    await waitMark('cancel','monza');
    const flags=await page.locator('#tracks small img').evaluateAll(els=>els.map(img=>img.src));
    assert.equal(flags.length,24);
    assert.ok(flags.every(src=>src.startsWith('data:image/webp;')));
    await page.click('#tracks [data-track=spa]');
    await waitMark('uploaded','spa');
    await page.click('#track-open');
    await waitMark('cancel','spa');
    const dropped=await page.evaluate(()=>window.seenCourses.get('spa')?.gl.isContextLost());
    assert.equal(dropped,true,'Switching events releases the detached GL surface');
    await page.click('#tracks [data-track=madrid]');
    await waitMark('ready','madrid');
    const reading=await page.evaluate(()=>{
      const start=performance.getEntriesByName('apex-course-start')[0].startTime;
      const ready=performance.getEntriesByName('apex-course-ready')[0].startTime;
      const long=window.menuTasks.filter(([t])=>t>=start-3&&t<=ready).map(t=>t[1]);
      const {program,texture,draw,fence}=window.seenCourses.get('madrid')??{};
      const staged=performance.getEntriesByName('apex-course-graphics')[0]?.startTime;
      const slow=window.heavyFrames.filter(([t])=>t>=start-3&&t<=ready);
      return {build:Math.round(ready-start),long:long.length,longMs:long.reduce((a,b)=>a+b,0),
        upload:Math.round(ready-staged),program,texture,draw,fence,slow:slow.sort((a,b)=>b[1]-a[1]).slice(0,3),
        longest:Math.max(...long,0),switchMs:window.switchMs,
        driving:!document.getElementById('hud').hidden,canvas:document.querySelectorAll('#road canvas').length};
    });
    console.log('STAGING',JSON.stringify({dropped,...reading}));
    assert.ok(!reading.driving&&!reading.canvas&&reading.switchMs>0);
    assert.ok(reading.texture>=5&&reading.program>0&&!reading.draw&&!reading.fence);
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:65000});
    const canvas=page.locator('#road[data-renderer="3d"] canvas');
    assert.equal(await canvas.getAttribute('data-course-build'),'ready');
    assert.equal(await canvas.evaluate(c=>c.getContext('webgl2')===window.seenCourses.get('madrid').gl),true);
    assert.match(await canvas.getAttribute('aria-label'),/马德里/);
    assert.equal(await page.textContent('#speed'),'0');
    const inspectBody=async()=> {
      await page.waitForSelector('#status-car',{timeout:12000});
      return page.evaluate(()=>{
        const model=document.getElementById('status-car');
        const pixels=model.getContext('2d').getImageData(0,0,model.width,model.height).data;
        const prior=window.neutralBody;
        let covered=0,difference=0;
        for(let i=0;i<pixels.length;i++){
          if(i%4===3&&pixels[i]>96)covered++;
          if(prior)difference+=Math.abs(pixels[i]-prior[i]);
        }
        window.neutralBody=pixels;
        const data=document.querySelector('#road canvas').dataset;
        return {phase:data.bodyBuild,bytes:Number(data.bodyBytes),times:data.buildTimes.split(' ').map(Number),
          filled:covered*4/pixels.length,difference:difference/pixels.length};
      });
    };
    const original=await inspectBody();
    assert.equal(original.phase,'staged');
    assert.ok(original.filled>.18&&original.filled<.85);
    const t=await page.evaluate(()=>window.garageTimes);
    console.log('IDLE madrid',JSON.stringify({scene:t.frame-t.scene,launch:t.hud-t.launch,gpu:t.ready-t.fence,submit:t.fence-t.frame,...reading}));
    assert.ok(t.texture>t.launch&&t.program>t.launch&&t.draw>=t.frame&&t.fence>=t.draw&&t.ready>=t.fence);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.getElementById('speed').textContent>=72);
    await page.keyboard.down('a');
    await page.waitForFunction(()=>document.getElementById('aero-damage').textContent.includes('损 '),null,{timeout:35000});
    const damage=await page.textContent('#aero-damage');
    await page.keyboard.up('a');
    await page.keyboard.up('w');
    const previous=workers.length;
    assert.ok(previous>=2);
    await page.keyboard.press('Escape');
    await page.click('#backHome');
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    const again=await page.locator('#grid-times p').textContent();
    assert.match(again,/马德里.*复用预载贴图/);
    await page.evaluate(()=>{
      for(const k of Object.keys(window.garageTimes))delete window.garageTimes[k];
    });
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:65000});
    const maps=await page.getAttribute('#road canvas','data-atlases');
    assert.deepEqual(maps.split(' ').sort(),['asphalt','crowd','grass','leaves','sky']);
    const reuse=await page.evaluate(()=>{
      const stamp=window.garageTimes;
      const grid=document.querySelector('#road canvas'),first=window.seenCourses.get('madrid').gl;
      return {sameGL:first===grid.getContext('webgl2'),released:first.isContextLost(),
        phase:grid.dataset.courseBuild,layoutMiB:Math.round(Number(grid.dataset.courseBytes)/1024**2),
        build:stamp.frame-stamp.scene,launch:stamp.hud-stamp.launch,...window.repeats};
    });
    console.log('REUSE madrid',JSON.stringify({again,previous,newWorkers:workers.length-previous,maps,damage,...reuse}));
    assert.equal(reuse.phase,'reused');
    const restored=await inspectBody();
    await canvas.evaluate(c=>{window.madridContext=c.getContext('webgl2');});
    console.log('BODY madrid',JSON.stringify({original,restored}));
    assert.equal(restored.phase,'reused');
    assert.equal(await page.evaluate(()=>window.sceneWaits),0,'A completed or reused body waited for a setup paint');
    assert.ok(restored.bytes>0&&restored.bytes===original.bytes&&restored.bytes<=48*1024**2);
    assert.ok(restored.difference<1,'Neutral car changed after a damaged run');
    assert.ok(restored.times.length===6&&restored.times.every(n=>Number.isInteger(n)&&n>=0));
    assert.ok(reuse.released&&!reuse.sameGL&&reuse.layoutMiB>0&&reuse.layoutMiB<=192);
    assert.ok(reuse.shared>10&&reuse.changed===0,'Static buffers must survive the collision undistorted');
    assert.equal(await page.textContent('#aero-damage'),'无损伤');
    assert.equal(await page.textContent('#time'),'00:00.000');
    assert.equal(await page.textContent('#lap'),'LAP 01');
    report.push('', '马德里撞墙后重跑，复用 '+reuse.shared+' 个已检查的静态缓冲区。旧图形上下文已释放，车损和计时归零。出发后搭建 '+
      reuse.build+' ms，到可驾驶 '+reuse.launch+' ms。');
    assert.equal(workers.length,previous);
    assert.equal(await page.textContent('#speed'),'0');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.getElementById('speed').textContent>=8);
    await page.keyboard.up('w');
    await page.keyboard.press('Escape');
    await page.click('#backHome');
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    assert.match(await page.textContent('#grid-times p'),/马德里.*复用上局赛道.*复用车身模型/);
    assert.match(await page.textContent('#grid-times small'),/车身 \d+ ms.*镜头与特效 \d+ ms/);
    await page.click('#track-open');
    await waitMark('cancel','madrid');
    // Take the same car to another daylight venue with no menu dwell.
    // The old race, circuit and graphics context must not follow the car.
    await page.click('#tracks [data-track=spa]');
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:65000});
    assert.match(await canvas.getAttribute('aria-label'),/斯帕/);
    const changed=await inspectBody();
    const nextCourse=await canvas.getAttribute('data-course-build');
    console.log('TRANSFER madrid-spa',JSON.stringify({nextCourse,...changed}));
    assert.ok(await canvas.evaluate(c=>window.madridContext.isContextLost()&&
      window.madridContext!==c.getContext('webgl2')));
    assert.equal(changed.phase,'reused');
    assert.equal(changed.bytes,restored.bytes);
    assert.ok(changed.difference<1,'Changing circuits distorted the neutral body');
    assert.notEqual(nextCourse,'reused');
    assert.equal(await page.textContent('#aero-damage'),'无损伤');
    assert.equal(await page.textContent('#time'),'00:00.000');
    assert.equal(await page.textContent('#lap'),'LAP 01');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.getElementById('speed').textContent>=8);
    await page.keyboard.up('w');
    await page.keyboard.press('Escape');
    await page.click('#backHome');
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    assert.match(await page.textContent('#grid-times p'),/斯帕.*复用车身模型/);
    report.push('', '从马德里转到斯帕，重新建赛道，装配同一辆车用时 '+changed.times[1]+' ms。');
    // Leaving the events for settings must release the carried body.
    await page.click('#settings-open');
    await page.click('#preferences-back');
    await page.click('#track-open');
    // Hold only the next background slice of the new car. An ordinary
    // launch must claim the unfinished assembly without needing that slice.
    await page.evaluate(()=>{
      window.gridWaits=window.sceneWaits=0;
      const schedule=window.requestIdleCallback.bind(window);
      const cancel=window.cancelIdleCallback.bind(window);
      window.requestIdleCallback=(callback,options)=>{
        if(!window.heldBody&&performance.getEntriesByName('apex-course-body').some(m=>m.detail==='monza')){
          window.heldBody=true;
          return -17;
        }
        return schedule(callback,options);
      };
      window.cancelIdleCallback=id=>{
        if(id===-17)window.claimedBody=true;
        else cancel(id);
      };
    });
    await page.click('#tracks [data-track=monza]');
    await page.waitForFunction(()=>window.heldBody,null,{timeout:45000});
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:65000});
    assert.match(await canvas.getAttribute('aria-label'),/蒙扎/);
    assert.notEqual(await canvas.getAttribute('data-course-build'),'reused');
    const partial=await inspectBody();
    const waits=await page.evaluate(()=>({gridWaits:window.gridWaits,sceneWaits:window.sceneWaits}));
    console.log('BODY monza',JSON.stringify({...partial,...waits}));
    assert.equal(waits.gridWaits,0,'A prepared launch waited for an extra grid paint');
    assert.equal(waits.sceneWaits,1,'An incomplete car should still show assembly progress');
    assert.equal(await page.evaluate(()=>window.claimedBody),true);
    assert.equal(partial.phase,'partial');
    assert.ok(partial.difference<1,'An interrupted assembly changed the car');
    assert.equal(await page.textContent('#time'),'00:00.000');
    // The carried practice car has mediums. A last-minute choice of
    // hard tyres on the career page cannot reuse this sidewall set.
    await page.keyboard.press('Escape');
    await page.click('#backHome');
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    await page.click('#race-open');
    await page.click('#race-compound');
    assert.equal(await page.getAttribute('#race-compound','data-compound'),'hard');
    await page.click('#race-launch');
    await page.waitForSelector('#hud:not([hidden]) #car-status',{timeout:65000});
    const compound=await page.textContent('#status-compound');
    const changedBody=await canvas.getAttribute('data-body-build');
    console.log('TRANSFER race',JSON.stringify({compound,changedBody}));
    assert.equal(compound,'硬胎');
    assert.equal(changedBody,'new');
    assert.deepEqual(errors,[]);
    report.push('', '桌面预备测试，取消蒙扎和已上传的斯帕，改选马德里并复用同一个图形上下文。选单中准备 '+reading.build+
      ' ms，点击出发后搭建 '+(t.frame-t.scene)+' ms，到可驾驶 '+(t.hud-t.launch)+' ms。');
  }finally{await page.close();}
}
// Keep a real response suspended past the retry, including the case
// where a parent module is cached but one of its imports never arrives.
async function hangingStart(asset){
  const page=await browser.newPage({viewport:{width:1024,height:640}});
  let release;
  const blocked=new Promise(resolve=>{release=resolve;});
  const held=[],rescued=[],errors=[];
  // The opening lasts longer than the first network retry. Keep the
  // real retry pending until the driver actually sees download progress.
  let releaseRetry;
  const showProgress=new Promise(resolve=>{releaseRetry=resolve;});
  await page.route(/\?retry=\d+$/,async route=>{
    await showProgress;
    await route.continue().catch(()=>{});
  });
  const stuck=asset==='main'?/\/code\/main-[\w-]+\.js$/:
    /\/(?:code\/vehicle-[\w-]+\.js|survey\/madrid-[\w-]+\.json)$/;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{
    if(req.url().includes('?retry='))rescued.push(new URL(req.url()).pathname.split('/').at(-1));
  });
  await page.route(stuck,async route=>{
    held.push(new URL(route.request().url()).pathname.split('/').at(-1));
    await blocked;
    await route.continue().catch(()=>{});
  });
  try{
    await page.addInitScript(observe);
    await openSite(page,'&mute=1&track=madrid','domcontentloaded');
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    await page.click('#launch');
    await page.waitForSelector('#loading[data-step=grid]');
    assert.equal(await page.getAttribute('#road','aria-label'),'马德里城市赛道');
    await page.waitForFunction(()=>document.getElementById('arrival-status').textContent.includes('载入'));
    releaseRetry();
    await page.waitForSelector('#hud:not([hidden])',{timeout:45000});
    const t=await page.evaluate(()=>window.garageTimes);
    console.log('RECOVER',asset,JSON.stringify({held,rescued,files:t.scene-t.launch,elapsed:t.hud-t.launch}));
    assert.equal(await page.getAttribute('#road','data-renderer'),'3d');
    assert.equal(await page.getAttribute('#road','aria-label'),'马德里城市赛道');
    assert.ok(held.some(name=>name.startsWith(asset+'-')));
    assert.ok(held.every(name=>rescued.includes(name)));
    assert.ok(!rescued.some(name=>/^(garage|shared|common|three|bodywork)-/.test(name)));
    assert.equal(rescued.length,new Set(rescued).size);
    assert.equal(await page.locator('#road canvas').count(),1);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.getElementById('speed').textContent>=8);
    await page.keyboard.up('w');
    assert.deepEqual(errors,[]);
    report.push('', '模拟 '+held.length+' 个请求无响应，自动恢复。点击出发至文件就绪 '+(t.scene-t.launch)+
      ' ms，至可驾驶 '+(t.hud-t.launch)+' ms。');
  }finally{
    releaseRetry();release();
    await page.unrouteAll({behavior:'wait'});
    await page.close();
  }
}
// When both responses stall the player can still retry the chosen event.
async function stalledPair(){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const held=[];
  let release,loading=true;
  const blocked=new Promise(resolve=>{release=resolve;});
  await page.route(/\/survey\/madrid-[\w-]+\.json(?:\?retry=1)?$/,async route=>{
    if(loading){held.push(route.request().url());await blocked;}
    await route.continue().catch(()=>{});
  });
  try{
    await openSite(page,'&mute=1&track=madrid&car=strada','domcontentloaded');
    await page.tap('#launch');
    await page.waitForSelector('#loading[data-step=grid] #arrival-retry:not([hidden])',{timeout:24000});
    assert.equal(held.length,2);
    const apart=await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect();
      return box('arrival-status').right<box('arrival-retry').left&&box('arrival-retry').right<=innerWidth;
    });
    assert.ok(apart);
    loading=false;
    await Promise.all([page.waitForEvent('domcontentloaded'),page.tap('#arrival-retry')]);
    release();
    await page.waitForSelector('#home[data-page=drive]:not([inert])');
    assert.match(await page.textContent('#track-name'),/马德里/);
    assert.equal(new URL(page.url()).searchParams.get('car'),'apex');
    assert.equal(await page.getAttribute('meta[name=revision]','content'),process.env.GITHUB_SHA);
    await page.tap('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:65000});
    assert.match(await page.getAttribute('#road canvas','aria-label'),/GZone 27.*马德里/);
    console.log('RETRY manual',held.length,await page.getAttribute('#road canvas','aria-label'));
  }finally{
    release();
    await page.unrouteAll({behavior:'wait'});
    await page.close();
  }
}
// Delay overlay repaints and throttle the final short paint timer.
// A fully prepared launch should not request either kind of wait.
async function slowCompositor(prepared){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  try{
    await page.addInitScript(observe);
    await page.addInitScript(prepared=>{
      // Choose both paths explicitly. Host CPU count and the speed of
      // the download otherwise decide whether a plan beats the click.
      const capacity=prepared?8:2;
      Object.defineProperties(navigator,{
        hardwareConcurrency:{value:capacity},deviceMemory:{value:capacity}
      });
      const native=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
      const delayed=new Map();
      const info=window.slowGrid={count:0,cancelled:0,early:false,stages:[],held:0,expired:0};
      const schedule=window.setTimeout.bind(window);
      window.setTimeout=(fn,ms,...args)=>{
        if(ms===42&&document.getElementById('loading')?.dataset.step==='frame'){
          info.held++;
          return schedule(()=>{info.expired++;fn(...args);},1100);
        }
        return schedule(fn,ms,...args);
      };
      window.requestAnimationFrame=fn=>{
        if(document.getElementById('loading')?.dataset.scene!=='track')return native(fn);
        const id=-(++info.count);
        const step=document.getElementById('loading').dataset.step;
        const timer=setTimeout(()=>{
          delayed.delete(id);
          native(fn);
        },1000);
        delayed.set(id,{timer,step});
        return id;
      };
      window.cancelAnimationFrame=id=>{
        if(!delayed.has(id))return cancel(id);
        const {timer,step}=delayed.get(id);
        clearTimeout(timer);delayed.delete(id);
        info.stages.push(step);info.cancelled++;
      };
      const gl=WebGL2RenderingContext.prototype,wait=gl.clientWaitSync;
      gl.clientWaitSync=function(...args){
        const status=wait.apply(this,args);
        if(this.canvas.parentElement?.id==='road'&&
          (status===this.ALREADY_SIGNALED||status===this.CONDITION_SATISFIED))
          info.complete??=Math.round(performance.now());
        return status;
      };
      new MutationObserver(()=>{
        if(document.getElementById('hud')?.hidden===false&&!info.complete)info.early=true;
      }).observe(document,{attributes:true,attributeFilter:['hidden'],subtree:true});
    },prepared);
    await openSite(page,prepared?'&mute=1':'&mute=1&track=monaco');
    if(prepared){
      await page.click('#events #drive-open');
      await page.click('#track-open');
      await page.click('#tracks [data-track=monaco]');
      await page.waitForFunction(()=>
        performance.getEntriesByName('apex-course-ready').some(mark=>mark.detail==='monaco'),null,{timeout:45000});
    }
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:60000});
    const {stats,t}=await page.evaluate(()=>({stats:window.slowGrid,t:window.garageTimes}));
    const course=await page.getAttribute('#road canvas','data-course-build');
    console.log('THROTTLED',JSON.stringify({course,...stats,total:t.hud-t.launch,submit:t.fence-t.frame,
      gpu:t.ready-t.fence,display:t.hud-t.ready}));
    assert.equal(course,prepared?'ready':'direct');
    if(prepared)assert.equal(await page.getAttribute('#road canvas','data-body-build'),'staged');
    assert.ok(t.grid<=t.scene&&t.scene<=t.frame&&t.frame<=t.fence);
    assert.deepEqual(stats.stages,prepared?[]:['grid','scene','frame']);
    assert.equal(stats.cancelled,stats.count);
    assert.equal(stats.held,prepared?0:1);
    assert.equal(stats.expired,0);
    assert.ok(!stats.early&&stats.complete>=t.fence&&t.hud>=stats.complete);
    assert.equal(await page.textContent('#speed'),'0');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.getElementById('speed').textContent>=8);
    await page.keyboard.up('w');
    report.push('', '模拟加载动画每秒刷新一次，摩纳哥'+(prepared?'预载完成':'直接出发')+'到可驾驶 '+(t.hud-t.launch)+
      ' ms，显卡完成首帧后才显示仪表。');
  }finally{await page.close();}
}
const quick=[],smooth=[];
try{
  for(const mode of ['cold','10M-cold','fast-10M-cold','10M-2-cold','fast-10M-2-cold','10M-3-cold','fast-10M-3-cold','2M-cold','10M-serial','10M-retry','10M-compatibility']){
    const shaped=mode!=='cold';
    const errors=[];
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(observe);
    if(shaped){
      const link=await page.context().newCDPSession(page);
      await link.send('Network.enable');
      const slow=mode==='2M-cold';
      await link.send('Network.emulateNetworkConditions',{offline:false,
        latency:slow?320:80,downloadThroughput:slow?250000:1250000,uploadThroughput:slow?80000:400000});
    }
    if(mode.startsWith('fast-'))await page.addInitScript(()=>{
      localStorage.setItem('apex.driver',JSON.stringify({quality:'fast'}));
    });
    if(mode==='10M-compatibility')await page.addInitScript(()=>{
      // Older engines lack import maps and need the normal module graph.
      const native=HTMLScriptElement.supports.bind(HTMLScriptElement);
      HTMLScriptElement.supports=key=>key==='importmap'?false:native(key);
    });
    if(mode==='10M-serial')await page.route('**/code/atlas-*.js',route=>route.abort());
    let attempts=0;
    if(mode==='10M-retry')await page.route(/\/survey\/monza-[\w-]+\.json(?:\?retry=1)?$/,route=>{
      if(++attempts===1)return route.abort('connectionreset');
      return route.continue();
    });
    const data=await sample(page,mode);
    if(mode==='10M-retry'){
      console.log('SURVEY restored on attempt',attempts);
      assert.equal(attempts,2,'one retry should serve both preview and launch');
    }
    if(mode==='cold'||mode==='10M-cold')await sample(page,shaped?'10M-warm':'warm');
    if(mode.startsWith('10M-')&&mode.endsWith('cold'))quick.push(data);
    if(mode.startsWith('fast-')){
      assert.equal(await page.getAttribute('#road','data-quality'),'fast');
      smooth.push(data);
    }
    if(mode==='10M-cold'){
      await sample(page,'10M-read-3s',3000);
      await roundTrips(page);
    }
    await page.close();
    assert.deepEqual(errors,[]);
  }
  const medians=group=>{
    assert.equal(group.length,3);
    const median=key=>group.map(r=>r[key]).sort((a,b)=>a-b)[1];
    return Object.fromEntries(['first','garage','readyToDrive','hud','total','toHud'].map(k=>[k,median(k)]));
  };
  const results=medians(quick),fast=medians(smooth);
  console.log('SMOOTH_MEDIAN',JSON.stringify(fast));
  report.push('', '流畅画质三次独立冷启动的中位数，菜单 '+fast.garage+' ms，出发到可驾驶 '+fast.readyToDrive+
    ' ms，全程 '+fast.hud+' ms，累计接收 '+fast.toHud+' KiB。');
  const duration=(a,b)=>quick.map(sample=>sample[b]-sample[a]).sort((x,y)=>x-y)[1];
  const split={network:duration('launch','scene'),construction:duration('scene','frame'),
    drawing:duration('frame','fence'),gpu:duration('fence','ready'),fade:duration('ready','hud')};
  console.log('GRID_MEDIAN',JSON.stringify(split));
  report.push('', '从出发到首帧，分别取三次中位数。准备数据 '+split.network+' ms，搭建赛道和赛车 '+
    split.construction+' ms，提交绘制 '+split.drawing+' ms，等待显卡完成 '+split.gpu+
    ' ms，淡出 '+split.fade+' ms。累计收到 '+results.toHud+' KiB。');
  console.log('START_MEDIAN',JSON.stringify(results));
  report.push('', '限速首次打开三次的中位数，进入车库 '+results.garage+' ms，出发到可驾驶 '+
    results.readyToDrive+' ms，全程 '+results.hud+' ms。');
  await blockedPhotos();
  await externalMenu(false);
  await externalMenu(true);
  await settledEvent();
  await hangingStart('main');
  await hangingStart('vehicle');
  await stalledPair();
  await slowCompositor(false);
  await slowCompositor(true);
  await measureBay(browser,report);
}finally{
  await browser.close();
  await appendFile(process.env.GITHUB_STEP_SUMMARY,report.join('\n')+'\n');
}
