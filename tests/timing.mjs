import {openSite} from './live.mjs';
import {rankedLap} from './ranked-lap.mjs';
import {startDuel} from './duel.mjs';
import {chromium} from 'playwright';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
try{
  const run=randomBytes(16).toString('hex');
  const origin='https://apex-formula-timing.gongzhentao7815.chatgpt.site/';
  const classes=randomBytes(16).toString('hex');
  const driver=async()=>{
    const p=await browser.newPage();
    p.on('pageerror',e=>console.error('Runtime error',e.message,e.stack?.slice(0,360)));
    p.on('response',res=>{if(res.url().startsWith(origin))console.log('Timing',res.status(),res.headers()['content-type']);});
    p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,220));});
    await openSite(p);
    await p.evaluate(async({run,sha})=>{
      const {timingService}=await import('./src/timing.js?revision='+sha);
      window.client=timingService('monaco',run);
      window.other=timingService('bahrain',run);
    },{run,sha:process.env.GITHUB_SHA});
    return p;
  };
  const [a,b]=await Promise.all([driver(),driver()]);
  await Promise.all([a,b].map(p=>p.evaluate(async()=>{
    window.starts=await Promise.all([client.start(),client.start()]);
  })));
  const entries=await Promise.all([a,b].map(p=>p.evaluate(async({run,sha})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    const timings=timingService('monaco',run);
    return Promise.all(['apex','apex','rb19'].map(car=>timings.start(car)));
  },{run:classes,sha:process.env.GITHUB_SHA})));
  const finish=(page,index,name,ms,tyre)=>page.evaluate(({index,name,ms,tyre})=>client.finish(starts[index],name,
    Array.from({length:12},(_,i)=>Math.round(ms*(i+1)/12)),tyre),{index,name,ms,tyre});
  assert.deepEqual(await a.evaluate(()=>client.page().then(p=>p.rows)),[]);
  await assert.rejects(finish(a,0,'计时甲',60000),/HTTP 409/);
  await assert.rejects(finish(b,0,'<tag>',65000),/HTTP 400/);
  await assert.rejects(finish(b,0,'计时乙',65000,'invalid'),/HTTP 400/);
  await assert.rejects(finish(a,0,'计时甲',12000),/HTTP 400/);
  // Use the required wall-clock interval to check the real entry points.
  const drivers=[a,b];
  const tickets=await Promise.all(drivers.map(p=>p.evaluate(()=>window.starts)));
  const finishDuel=await startDuel(browser,origin);
  const wait=new Promise(resolve=>setTimeout(resolve,66000));
  await a.bringToFront();
  await a.waitForSelector('#home:not([inert])[data-page=hub]');
  assert.deepEqual(await a.locator('#events button strong').allTextContents(),['车库','练习模式','排位赛','生涯模式','驾驶学院','设置']);
  await a.click('#driver-open');
  await a.fill('#driver-name','<test>');await a.click('#driver-save');await a.waitForSelector('#driver-error');
  await a.fill('#driver-name','计时甲');await a.click('#driver-save');
  assert.equal(await a.textContent('#driver-label'),'计时甲');
  await a.click('#drive-open');
  assert.equal(await a.textContent('#lesson-name'),'教程已关闭');
  await a.click('#lesson-open');await a.click('[data-lesson=coach]');
  assert.match(await a.textContent('#lesson-action'),/更换或关闭/);
  await a.click('#lesson-open');await a.click('[data-lesson=free]');
  assert.equal(await a.textContent('#lesson-name'),'教程已关闭');
  await a.click('#rank-open');await a.waitForSelector('#rank-updated:not(:empty)');
  assert.deepEqual(await a.locator('.rank-head span').allTextContents(),['名次','车手','轮胎','最快圈','差距']);
  await a.click('#rank-track');assert.equal(await a.locator('#tracks button:visible').count(),24);
  await a.click('#tracks button[data-track=monaco]');
  assert.match(await a.textContent('#rank-name'),/摩纳哥/);
  assert.equal(await a.locator('#qualifying input[type=text]').count(),0);
  await a.click('#rank-launch');
  try{
    await a.waitForSelector('#rank-status, #loading[data-scene=error]',{timeout:55000});
    assert.equal(await a.isVisible('#rank-status'),true);
  }catch(error){
    console.error('Ranked load failed',await a.evaluate(()=>({
      visible:document.visibilityState,heading:document.title,stage:document.querySelector('#loading')?.dataset.step,
      renderer:document.querySelector('#road')?.dataset.renderer,home:document.querySelector('#home')?.dataset.page,
      errorVisible:document.querySelector('#driver-error')?.hidden===false
    })));
    throw error;
  }
  await a.click('#pause');assert.equal(await a.isVisible('#coach-open'),false);
  await a.click('#backHome');await a.waitForSelector('#rank-launch');
  assert.equal(await a.evaluate(()=>localStorage.getItem('apex.timing.name')),'计时甲');
  assert.match(await a.textContent('#rank-name'),/摩纳哥/);
  await b.evaluate(()=>localStorage.setItem('apex.career.2027',JSON.stringify({
    bahrain:['bot0','player','bot2','bot1']
  })));
  await openSite(b,'&race=1');
  await b.waitForSelector('#career-progress');
  assert.equal(await b.locator('#race-map').getAttribute('data-track'),'jeddah');
  assert.match(await b.textContent('#career-progress'),/1 \/ 24 站.*18 分.*P2/);
  await b.click('#career-table summary');
  assert.match(await b.innerText('#career-table .my-rank'),/你[\s\S]*18 分/);
  await b.click('#race-track');
  assert.equal(await b.getAttribute('#tracks button[data-track=bahrain]','data-finish'),'P2');
  await b.evaluate(()=>localStorage.removeItem('apex.career.2027'));
  await openSite(b);
  await b.setViewportSize({width:390,height:844});
  await b.click('#settings-open');assert.equal(await b.isVisible('#tilt-tab'),false);
  assert.equal(await b.isVisible('#controls-tab'),true);
  await b.click('#race-open');await b.waitForSelector('#career-progress');
  assert.match(await b.textContent('#career-progress'),/0 \/ 24/);
  // Check the first frame and the whole panel transition even if the
  // leaderboard takes longer to return than the animation.
  await b.evaluate(()=>{
    window.rankWidth=new Promise(resolve=>{
      document.getElementById('rank-open').addEventListener('click',()=>{
        const home=document.getElementById('home'),start=performance.now();
        let count=0,max=0,widest='';
        function sample(){
          count++;
          if(home.scrollWidth>max){
            max=home.scrollWidth;
            if(max>innerWidth){
              widest=Array.from(document.querySelectorAll('#qualifying, #qualifying *'))
                .filter(el=>el.getBoundingClientRect().right>innerWidth)
                .map(el=>el.id||el.className).filter(x=>typeof x==='string').slice(0,5).join(',');
            }
          }
          if(performance.now()-start<480)requestAnimationFrame(sample);
          else resolve({count,max,widest,viewport:innerWidth});
        }
        sample();
      },{once:true});
    });
  });
  await b.click('#rank-open');await b.waitForSelector('#rank-updated:not(:empty)');
  const width=await b.evaluate(()=>window.rankWidth);
  console.log('QUALIFYING width',JSON.stringify(width));
  assert.ok(width.count>1&&width.max<=width.viewport);
  assert.ok(await b.evaluate(()=>document.querySelector('#home').scrollWidth<=innerWidth));
  // Both players have navigated since requesting their one-use tickets.
  // Restore the isolated API clients in their respective browser contexts.
  await Promise.all(drivers.map((page,i)=>page.evaluate(async({run,sha,ids})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    window.client=timingService('monaco',run);
    window.other=timingService('bahrain',run);
    window.starts=ids;
  },{run,sha:process.env.GITHUB_SHA,ids:tickets[i]})));
  await wait;
  const liveDuel=await finishDuel();
  assert.equal((await finish(a,0,'计时甲',60000,'soft')).improved,true);
  assert.equal((await finish(b,0,'计时乙',59000)).improved,true);
  assert.equal((await a.evaluate(()=>client.page())).rows[0].compound,null);
  await assert.rejects(finish(a,0,'计时甲',58000,'medium'),/HTTP 409/);
  assert.deepEqual(await finish(a,1,'计时甲',62000,'hard'),{improved:false,best:60000,compound:'soft'});
  assert.deepEqual(await finish(b,1,'计时乙',57600,'medium'),{improved:true,best:57600,compound:'medium'});
  for(const p of [a,b]){
    assert.deepEqual(await p.evaluate(()=>client.page().then(r=>r.rows)),
      [{name:'计时乙',ms:57600,compound:'medium'},{name:'计时甲',ms:60000,compound:'soft'}]);
    assert.deepEqual(await p.evaluate(()=>other.page().then(r=>r.rows)),[]);
  }
  // Direct only the board read to the live diagnostic partition. No result
  // is synthesised in the browser or written to the public ranking.
  for(const page of drivers){
    await page.route(origin+'v1/monaco**',route=>{
      if(route.request().method()!=='GET')return route.continue();
      const url=new URL(route.request().url());
      url.searchParams.set('probe',run);
      return route.continue({url:url.href});
    });
    await openSite(page,'&rank=1&track=monaco');
    await page.waitForSelector('#rank-list .rank-tyre');
    assert.deepEqual(await page.locator('#rank-list .rank-tyre').allTextContents(),['中胎','软胎']);
    assert.deepEqual(await page.locator('#rank-list strong').allTextContents(),['0:57.600','1:00.000']);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const widths=await page.locator('#rank-list li').evaluateAll(rows=>rows.map(el=>[el.clientWidth,el.scrollWidth,
      ...Array.from(el.children,x=>[x.clientWidth,x.scrollWidth])]));
    console.log('Leaderboard columns',page.viewportSize(),JSON.stringify(widths));
    assert.ok(widths.every(([client,scroll])=>scroll<=client+1));
  }
  console.log('Two players saw the same times and PB tyres on desktop and narrow screens. Circuit isolation and replay checks passed.');
  // Bind tickets to the car and reject partial, impossible or unsummed
  // sector times. Every write goes to a separate expiring partition.
  for(const p of drivers)await p.evaluate(async({run,sha})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    window.field=timingService('monaco',run);
  },{run:classes,sha:process.env.GITHUB_SHA});
  const split=(who,n,ms,tyre,model,sectors)=>drivers[who].evaluate(({key,who,ms,tyre,model,sectors})=>
    field.finish(key,who?'计时乙':'计时甲',Array.from({length:12},(_,i)=>Math.round(ms*(i+1)/12)),tyre,model,sectors),
    {key:entries[who][n],who,ms,tyre,model,sectors});
  await assert.rejects(split(0,0,60000,'soft','rb19',[19100,24900,16000]),/HTTP 409/);
  for(const invalid of [[1,39999,20000],[19100,24900],[19100,24900,16001],[10500,22500,27000]])
    await assert.rejects(split(0,0,60000,'soft','apex',invalid),/HTTP 400/);
  assert.deepEqual((await split(0,0,60000,'soft','apex',[19100,24900,16000])).segments,[true,true,true]);
  const slower=await split(0,1,62000,'hard','apex',[17900,27700,16400]);
  assert.deepEqual(slower.segments,[true,false,false]);
  assert.equal(slower.best,60000);assert.equal(slower.compound,'soft');
  await split(1,0,59000,'medium','apex',[18500,23750,16750]);
  await split(0,2,58000,'soft','rb19',[18600,24700,14700]);
  for(const page of drivers){
    await page.unroute(origin+'v1/monaco**');
    await page.route(origin+'v1/monaco**',route=>{
      if(route.request().method()!=='GET')return route.continue();
      const url=new URL(route.request().url());url.searchParams.set('probe',classes);
      return route.continue({url:url.href});
    });
    await page.click('#rank-refresh');
    await page.waitForFunction(()=>document.querySelector('#rank-parts b').textContent==='0:58.000');
    assert.deepEqual(await page.locator('#rank-parts em').allTextContents(),['计时甲','计时甲','计时乙','计时甲']);
    assert.equal(await page.locator('#rank-list li').count(),2);
    assert.match(await page.textContent('#rank-summary'),/0:56.350/);
    for(const [part,value] of [['s1','17.900'],['s2','23.750'],['s3','14.700']]){
      await page.click('[data-board='+part+']');
      await page.waitForFunction(v=>document.querySelector('#rank-list strong')?.textContent===v,value);
      if(part==='s1')assert.equal(await page.textContent('#rank-list li:first-child .rank-tyre'),'硬胎');
    }
    await page.click('#rank-scope');await page.click('#rank-models [data-model=apex]');
    await page.waitForFunction(()=>document.querySelector('#rank-list strong')?.textContent==='16.000');
    assert.deepEqual(await page.locator('#rank-parts b').allTextContents(),['0:59.000','17.900','23.750','16.000']);
    await page.click('#rank-scope');await page.click('#rank-models [data-model=rb19]');
    await page.waitForFunction(()=>document.querySelector('#rank-list strong')?.textContent==='14.700');
    assert.equal(await page.locator('#rank-list li').count(),1);
    assert.ok(await page.evaluate(()=>document.querySelector('#home').scrollWidth<=innerWidth));
    const panel=await page.locator('.rank-board').screenshot({type:'jpeg',quality:90,animations:'disabled'});
    console.log('RANK_PREVIEW',page.viewportSize().width,panel.toString('base64'));
  }
  console.log('New valid laps can set distinct sector records. Overall and filtered times verified by two drivers.');
  await Promise.all(drivers.map(p=>p.close()));
  if(liveDuel)await rankedLap(browser,origin,true);
  await rankedLap(browser,origin);
}finally{await browser.close();}

