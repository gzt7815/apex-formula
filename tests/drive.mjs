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
} finally { await browser.close(); }
