import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {openSite} from './live.mjs';

const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:650,height:400}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text());}});
  await openSite(page,'&mute=1');
  await page.click('#settings-open');
  await page.click('[data-pref=display]');
  assert.equal(await page.textContent('#quality b'),'自适应');
  await page.click('#quality');
  await page.click('#quality');
  const before=await page.evaluate(()=>({...localStorage}));
  await page.click('#graphics-check');
  await page.waitForSelector('#measure-title',{timeout:50000});
  assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
  assert.equal(await page.locator('meta[name=revision]').getAttribute('content'),process.env.GITHUB_SHA);
  await page.waitForSelector('#measure:not(.done)');
  // Software rendering can spend several seconds draining each queue
  // when changing resolution. Retain every completed pass and diagnose
  // the exact stalled stage if the foreground benchmark stops progressing.
  await page.bringToFront();
  let stage='',changed=Date.now(),seen=-1,diagnosed=false;
  const start=changed;
  while(!await page.locator('#measure.done').isVisible()){
    const status=await page.evaluate(()=>[document.querySelector('#measure-title')?.textContent,document.querySelector('#measure-info')?.textContent,document.querySelector('#measure-progress')?.value]);
    if(status[0]!==stage){
      stage=status[0];changed=Date.now();
      console.log('Graphics stage',stage,'after',Math.round((changed-start)/1000),'s');
    }
    // A slow pass still progresses even when a driver requeues its warmup.
    if(status[2]!==seen){seen=status[2];changed=Date.now();diagnosed=false;}
    if(!diagnosed&&Date.now()-changed>7500){
      diagnosed=true;
      const state=await page.evaluate(()=>[document.visibilityState,document.hasFocus(),
        document.querySelector('#road canvas')?.width,document.querySelector('#measure-info')?.textContent]);
      console.log('Graphics delayed',status,state,errors);
      if(state[0]!=='visible'||!state[1])await page.bringToFront();
    }
    assert.ok(Date.now()-changed<90000&&Date.now()-start<300000,'No graphics progress '+status.join(' '));
    await page.waitForTimeout(900);
  }
  // Verify the actual rendered passes at the point of GPU completion.
  // Polling the stage title can miss one while the software driver is busy.
  const passes=await page.locator('#measure td[data-pass]').evaluateAll(cells=>
    cells.map(el=>[el.dataset.pass,el.title]));
  console.log('GRAPHICS measured on the CI renderer',passes);
  assert.deepEqual(passes.map(p=>p[0]),['auto-chase','auto-cockpit','fast-chase','fast-cockpit','native-chase',
    'native-cockpit','fine-chase','fine-cockpit']);
  assert.ok(passes.every(([,desc])=>/[1-9]\d* 个三角形/.test(desc)));
  const rows=await page.locator('#measure tbody tr').allInnerTexts();
  assert.equal(rows.length,4);
  assert.match(rows[0],/动态分辨率/);
  assert.equal((rows[0].match(/末帧 \d+ × \d+/g)||[]).length,2);
  assert.match(rows[1],/动态分辨率/);
  assert.equal((rows[1].match(/末帧 487 × 300/g)||[]).length,2);
  for(const [,desc] of passes.slice(2,4)){
    assert.match(desc,/单采样/);
    assert.match(desc,/超过 100 ms \d+ 次/);
  }
  assert.equal(await page.locator('#road canvas').count(),1);
  assert.match(rows[2],/650 × 400/);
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
  console.log('GRAPHICS live 8-pass Spa replay, completed-frame table, no automatic changes, return to display preferences');
  // Exercise the real grid and start of the endurance run. SwiftShader
  // is not representative of the speed of a physical integrated GPU.
  await page.setViewportSize({width:800,height:480});
  await openSite(page,'&benchmark=stint&mute=1');
  await page.waitForSelector('#road[data-camera=cockpit][data-grid-models="11"][data-quality=fast]',{timeout:70000});
  await page.waitForSelector('#race-overlay[data-phase=running]',{timeout:55000});
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>12,null,{timeout:45000});
  assert.match(await page.textContent('#measure-title'),/12 车座舱/);
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  await page.click('#measure-back');
  await page.waitForSelector('#graphics-check',{timeout:40000});
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  assert.deepEqual(errors,[]);
  console.log('GRAPHICS 12-car stint launched, accelerated and exited without changing the profile');
} finally {await browser.close();}
