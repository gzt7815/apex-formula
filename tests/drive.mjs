import { chromium } from 'playwright';
import { openSite } from './live.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:780},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>{console.log(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text());}});
  await openSite(page);
  await page.waitForSelector('#hud',{timeout:60000});
  await page.waitForSelector('#road canvas');
  assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
  assert.equal(await page.textContent('#speed'),'0');
  const start=Date.now();
  await page.keyboard.down('w');
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=30,null,{timeout:60000});
  await page.keyboard.up('w');
  console.log('Chrome startup to displayed 30 km/h, wall ms',Date.now()-start);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#menu');
  const paused=await page.textContent('#time');
  await page.click('[data-mode="standard"]');
  assert.equal(await page.textContent('#time'),paused);
  await page.click('#resume');
  await page.keyboard.press('c');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent<5);
  await page.keyboard.up('s');
  await page.keyboard.press('r');
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent===0);
  await page.click('#pause');
  await page.click('#restart');
  await page.setViewportSize({width:390,height:844});
  const rect=await page.locator('[data-input=KeyW]').boundingBox();
  assert.ok(rect && rect.x+rect.width<=390 && rect.y+rect.height<=844);
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[{x:rect.x+12,y:rect.y+12}]);
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=10);
  await touch('touchEnd',[]);
  console.log('线上驾驶、刹车、暂停、设置、复位及触屏油门通过',paused);
  await page.setViewportSize({width:1100,height:650});
  await page.click('#pause');
  await page.click('[data-mode="beginner"]');
  await page.click('#restart');
  await page.keyboard.press('c');
  // A real-time pass through T1. Read only the same timing cues as the
  // player and send ordinary key presses, including overlapping inputs.
  const run=Date.now();
  await page.keyboard.down('w');
  await page.getByText('按住左转',{exact:true}).waitFor({state:'visible',timeout:45000});
  await page.keyboard.down('a');
  await page.getByText('松开方向',{exact:true}).waitFor({state:'visible',timeout:12000});
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  const result=await page.evaluate(()=>Object.fromEntries(['time','valid','meters','speed'].map(id=>
    [id,document.getElementById(id).textContent])));
  console.log('Live T1, overlapping W+A, wall ms',Date.now()-run,JSON.stringify(result));
  assert.equal(result.valid,'最佳圈速');
  assert.ok(parseFloat(result.meters)>=.95);
  assert.deepEqual(errors,[]);

  const plan=await browser.newPage({viewport:{width:390,height:844}});
  const planErrors=[];
  plan.on('pageerror',e=>planErrors.push(e.message));
  plan.on('console',m=>{if(m.type()==='error') planErrors.push(m.text());});
  await plan.addInitScript(()=>{
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2' || type==='webgl' || type==='experimental-webgl'
        ? null : getContext.call(this,type,...args);
    };
  });
  await openSite(plan);
  await plan.waitForSelector('#road[data-renderer="plan"] canvas');
  await plan.waitForSelector('#hud');
  assert.match(await plan.locator('#track').textContent(),/轻量/);
  assert.equal(await plan.locator('#camera').getAttribute('aria-label'),'切换俯视远近');
  assert.equal(await plan.locator('#speed').textContent(),'0');
  const before=await plan.evaluate(()=>{
    const canvas=document.querySelector('#road canvas');
    const top=Math.floor(canvas.height*.64)-25;
    const left=Math.floor(canvas.width/2)-30;
    return Array.from(canvas.getContext('2d').getImageData(left,top,60,50).data).join(',');
  });
  await plan.keyboard.down('w');
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent>=30);
  await plan.keyboard.up('w');
  await plan.waitForFunction(before=>{
    const canvas=document.querySelector('#road canvas');
    const top=Math.floor(canvas.height*.64)-25;
    const left=Math.floor(canvas.width/2)-30;
    return Array.from(canvas.getContext('2d').getImageData(left,top,60,50).data).join(',')!==before;
  },before);
  await plan.keyboard.press('c');
  await plan.keyboard.down('s');
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent<5);
  await plan.keyboard.up('s');
  await plan.keyboard.press('r');
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent===0);
  assert.equal(await plan.locator('#road canvas').count(),1);
  assert.deepEqual(planErrors,[]);
  await plan.close();
  console.log('正式站 Canvas 2D 回退：禁用 WebGL 仍可起步、切视角、制动并复位');
} finally { await browser.close(); }
