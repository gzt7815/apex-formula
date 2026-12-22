import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';

// This is the real garage and driving loop, including sound, status,
// driver assists and the personal reference path. Never use software
// rendering speed as a proxy for a player's graphics card.
function observe(){
  localStorage.setItem('apex.driver',JSON.stringify({quality:'fast',motion:'standard'}));
  const stats=window.departure={sizes:[],events:{},stalls:[]};
  const stamp=()=>Math.round(performance.now()-stats.start);
  const proto=WebGL2RenderingContext.prototype;
  for(const key of ['fenceSync','linkProgram','texStorage2D','bufferData','copyTexSubImage2D']){
    const draw=proto[key];
    proto[key]=function(...args){
      if(this.canvas.parentNode?.id==='road'){
        const t=stamp(),size=this.canvas.width+'×'+this.canvas.height;
        if(key==='fenceSync'&&stats.sizes.at(-1)?.size!==size)
          stats.sizes.push({size,t:stats.start?t:'grid'});
        if(stats.start){
          const e=stats.events[key]??={first:t,n:0,last:t};
          e.n++;e.last=t;
          if(key==='bufferData')e.bytes=(e.bytes??0)+(args[1]?.byteLength??Number(args[1])??0);
        }
      }
      return draw.apply(this,args);
    };
  }
  new PerformanceObserver(list=>{
    for(const e of list.getEntries())if(e.startTime>=stats.start)
      stats.stalls.push([Math.round(e.startTime-stats.start),Math.round(e.duration)]);
  }).observe({type:'longtask'});
  addEventListener('keydown',e=>{if(e.code==='KeyW')stats.start??=performance.now();},true);
}

const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--mute-audio']});
const errors=[];
async function visit(){
  const page=await browser.newPage({viewport:{width:1536,height:960},deviceScaleFactor:1.5});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/WebGL|Shader|THREE/.test(m.text()))errors.push(m.text());});
  return page;
}
try{
  for(const race of [false,true]){
    const page=await visit();
    await page.addInitScript(observe);
    await openSite(page,race?'&race=1&track=bahrain&size=12&grid=mid':'');
    if(!race)await page.click('#events #drive-open');
    await page.click(race?'#race-launch':'#launch');
    await page.waitForSelector('#hud:not([hidden])',{timeout:90000});
    assert.equal(await page.getAttribute('#road','data-renderer'),'3d');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.getElementById('speed').textContent>=15,null,{timeout:60000});
    await page.waitForTimeout(13000);
    await page.keyboard.up('w');
    const summary=await page.evaluate(()=>{
      const {start,...s}=window.departure;
      const files=performance.getEntriesByType('resource').filter(e=>e.responseEnd>start)
        .map(e=>[new URL(e.name).pathname.split('/').at(-1),Math.round(e.startTime-start),e.transferSize]);
      return {...s,ms:Math.round(performance.now()-start),files,stalls:s.stalls.slice(0,8)};
    });
    console.log('THROTTLE',race?'race':'solo',JSON.stringify(summary));
    assert.ok(summary.events.fenceSync.n>1);
    assert.equal(summary.events.texStorage2D?.n??0,0,'no delayed texture allocation');
    assert.equal(summary.events.bufferData?.n??0,0,'prepare the grid, motion pass and brake beacons before moving');
    assert.equal(summary.events.linkProgram?.n??0,0,'all launch shaders must be ready on the grid');
    assert.equal(summary.sizes[0].size,'910×569');
    assert.ok(!summary.sizes.slice(1).some(({t})=>t<5500),'Keep the initial buffer through launch');
    assert.ok(!summary.files.some(([file])=>/graphics-check|survey|main-|three-|ghost-.*\.bin|\.svg$/.test(file)));
    await page.close();
  }
  for(const [args,n] of [['&track=monza',4],['&track=bahrain&size=12&camera=cockpit',6],['&track=bahrain&car=mp44&camera=cockpit&blur=off',4]]){
    const page=await visit();
    await openSite(page,'&benchmark=launch&mute=1'+args);
    await page.waitForSelector('#measure.done',{timeout:150000});
    const rows=await page.locator('#measure tbody tr').allTextContents();
    console.log('STANDING START',args,JSON.stringify(rows),await page.locator('#measure article p').allTextContents());
    assert.equal(rows.length,n);
    const notes=await page.locator('#measure article p').allTextContents();
    assert.doesNotMatch(notes.join(' '),/(程序|几何体|贴图)\+\d/);
    assert.ok(rows.every(row=>!/(NaN|Infinity)/.test(row)));
    assert.equal(await page.evaluate(()=>localStorage.getItem('apex.driver')),null);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
