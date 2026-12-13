import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='.checks';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('console',m=>{if(['error','warning'].includes(m.type())){console.log(m.text().slice(0,700));if(m.type()==='error')errors.push(m.text())}});
  page.on('pageerror',e=>{errors.push(e.message);console.log(e)});
  await openSite(page);
  await page.waitForSelector('#loading',{state:'detached',timeout:60000});
  await page.waitForSelector('#studio canvas',{state:'visible'});
  async function shot(name){
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'});
  }
  await shot('main');
  for(const i of [1,4,2,3]){
    await page.click('[data-view="'+i+'"]');
    assert.equal(await page.getAttribute('[data-view="'+i+'"]','aria-pressed'),'true');
    await shot('view'+i);
  }
  await page.click('#reset');
  await page.click('#light');
  await shot('dark');
  await page.click('#turn');
  assert.equal(await page.getAttribute('#turn','aria-pressed'),'true');
  await page.mouse.move(650,420);await page.mouse.down();await page.mouse.move(780,460,{steps:2});await page.mouse.up();
  assert.equal(await page.getAttribute('#turn','aria-pressed'),'false');
  await page.mouse.wheel(0,-240);
  await shot('orbit');
  await page.click('#light');await page.click('#reset');
  await page.setViewportSize({width:390,height:844});
  await shot('phone');
  assert.deepEqual(errors,[]);
  console.log('正式站赛车展厅测试通过。');
}finally{await browser.close()}
