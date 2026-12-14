import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {openSite} from './live.mjs';

const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:650,height:400}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text());}});
  await openSite(page);
  await page.click('#settings-open');
  await page.click('[data-pref=display]');
  await page.click('#quality');
  const before=await page.evaluate(()=>({...localStorage}));
  await page.click('#graphics-check');
  await page.waitForSelector('#measure-title',{timeout:50000});
  assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
  assert.equal(await page.locator('meta[name=revision]').getAttribute('content'),process.env.GITHUB_SHA);
  const seen=new Set();
  await page.waitForSelector('#measure:not(.done)');
  const until=Date.now()+150000;
  while(Date.now()<until&&!(await page.locator('#measure.done').count())){
    const [quality,camera]=await page.locator('#road').evaluate(el=>[el.dataset.quality,el.dataset.camera]);
    seen.add(quality+'-'+camera);
    await page.waitForTimeout(500);
  }
  assert.equal(await page.locator('#measure.done').count(),1);
  assert.equal(seen.size,6);
  const rows=await page.locator('#measure tbody tr').allInnerTexts();
  assert.equal(rows.length,3);
  assert.match(rows[1],/650 × 400/);
  for (const row of rows) {
    assert.equal((row.match(/FPS/g)||[]).length,2);
    assert.doesNotMatch(row,/NaN|Infinity/);
  }
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  await page.setViewportSize({width:320,height:565});
  assert.ok(await page.locator('#measure').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.click('#measure-back');
  await page.waitForSelector('#graphics-check',{timeout:40000});
  assert.equal(await page.locator('#quality b').textContent(),'超采样');
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  assert.deepEqual(errors,[]);
  console.log('GRAPHICS live 6-pass Spa replay, completed-frame table, no automatic changes, return to display preferences');
} finally {await browser.close();}
