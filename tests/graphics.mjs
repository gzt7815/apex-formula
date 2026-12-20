import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {openSite} from './live.mjs';

// Optional real-time run. Keep the standard CI smoke check short, and
// measure this one from the published UI with no simulated frame clock.
async function checkStint(page,opened){
  const cdp=await page.context().newCDPSession(page);
  const samples=[];
  do{
    const stats=await page.evaluate(()=>{
      const read=id=>document.getElementById(id).textContent;
      const canvas=document.querySelector('#road canvas');
      return {finished:document.getElementById('measure').classList.contains('done'),
        status:read('measure-info'),lap:read('lap'),kmh:+read('speed'),
        reduced:document.getElementById('road').hasAttribute('data-reduced-detail'),
        levels:document.getElementById('road').dataset.gridDetail,
        canvases:document.querySelectorAll('#road canvas').length,
        lost:canvas.getContext('webgl2').isContextLost()};
    });
    const heap=await cdp.send('Runtime.getHeapUsage');
    const seconds=Math.round((Date.now()-opened)/1000);
    const sample={seconds,...stats,usedMiB:Math.round(heap.usedSize/1048576),
      buffersMiB:Math.round(heap.backingStorageSize/1048576)};
    console.log('STINT sample',JSON.stringify(sample));
    samples.push(sample);
    assert.ok(!stats.lost&&stats.canvases===1);
    assert.ok(seconds<760,'The continuous run did not finish');
    if(stats.finished)break;
    await page.waitForSelector('#measure.done',{timeout:30000}).catch(error=>{
      if(error.name!=='TimeoutError')throw error;
    });
  }while(true);
  await cdp.detach();
  const report=await page.locator('#measure').innerText();
  const rows=await page.locator('#measure tbody tr').evaluateAll(elements=>
    elements.map(tr=>Array.from(tr.cells,td=>td.textContent)));
  const title=await page.textContent('#measure-title');
  const summary=await page.textContent('#measure-info');
  const detail=await page.textContent('#measure-detail');
  console.log('STINT report',report);
  assert.match(title,/12 车座舱长测/);
  assert.match(detail,/浏览器调度 [0-9.]+ Hz/);
  assert.match(detail,/模拟 [0-9.]+%.*仪表 [0-9.]+%.*提交画面 [0-9.]+%/);
  assert.ok(parseFloat(detail.match(/主画面约 ([0-9.]+) 万三角形/)?.[1])>0);
  assert.ok(Date.now()-opened>=600000);
  assert.doesNotMatch(report,/NaN|Infinity/);
  assert.equal(rows.length,5);
  for(const [i,[span,fps,p95,stalls]] of rows.entries()){
    assert.equal(span,(i*2)+'–'+(i*2+2));
    assert.ok(+fps>0&&parseFloat(p95)>0&&Number.isInteger(+stalls));
  }
  const total=+summary.match(/超过 100 ms (\d+) 次/)?.[1];
  const split=detail.match(/有 (\d+) 次包含超过 100 ms 的浏览器回调间隔，(\d+) 次没有/);
  assert.ok(split);
  assert.equal(Number(split[1])+Number(split[2]),total);
  assert.match(detail,/队列已满时跳过 \d+ 次提交/);
  assert.equal(total,rows.reduce((sum,row)=>sum+Number(row[3]),0),'Each long interval belongs to one segment');
  assert.ok(+detail.match(/自动驾驶 ([\d.]+) km/)?.[1]>7,'Drive at least one lap');
  assert.ok(new Set(samples.map(s=>s.lap)).size>=2);
  assert.equal(await page.locator('#measure-use').isVisible(),false);
  console.log('STINT complete, full 10 minutes in the published WebGL cockpit on the CI software renderer');
}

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
    assert.match(desc,/其中回调间隔过长 \d+ 次 · 队列已满跳过 \d+ 次/);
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
  await openSite(page,'&benchmark=stint&mute=1&blur=off');
  await page.waitForSelector('#road[data-camera=cockpit][data-quality=fast][data-motion=off]',{timeout:70000});
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  await page.click('#measure-back');
  await page.waitForSelector('#graphics-check',{timeout:40000});
  assert.equal(new URL(page.url()).searchParams.has('blur'),false);
  await page.addInitScript(()=>{
    const gl=WebGL2RenderingContext.prototype;
    const sheets=new WeakSet(),ctx=CanvasRenderingContext2D.prototype;
    const paint=ctx.fillText,upload=gl.texSubImage2D;
    window.sheetUploads=0;
    ctx.fillText=function(value,...args){
      if(value==='KM/H'&&this.canvas.width===320&&this.canvas.height===180)sheets.add(this.canvas);
      return paint.call(this,value,...args);
    };
    gl.texSubImage2D=function(...args){
      if(sheets.has(args.at(-1)))window.sheetUploads++;
      return upload.apply(this,args);
    };
  });
  const opened=Date.now();
  await openSite(page,'&benchmark=stint&mute=1');
  await page.waitForSelector('#road[data-camera=cockpit][data-grid-models="11"][data-quality=fast]',{timeout:70000});
  await page.waitForSelector('#race-overlay[data-phase=running]',{timeout:55000});
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>12,null,{timeout:45000});
  assert.match(await page.textContent('#measure-title'),/12 车座舱/);
  if(process.env.APEX_STINT==='true')await checkStint(page,opened);
  assert.equal(await page.evaluate(()=>window.sheetUploads),1,'Upload just one wheel sheet for a smooth cockpit run');
  console.log('SMOOTH LCD uploads',await page.evaluate(()=>window.sheetUploads));
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  await page.click('#measure-back');
  await page.waitForSelector('#graphics-check',{timeout:40000});
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  assert.deepEqual(errors,[]);
  console.log('GRAPHICS 12-car stint launched, accelerated and exited without changing the profile');
} finally {await browser.close();}
