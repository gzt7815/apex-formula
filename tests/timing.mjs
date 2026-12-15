import {openSite} from './live.mjs';
import {chromium} from 'playwright';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const run=randomBytes(16).toString('hex');
  const origin='https://apex-formula-timing.gongzhentao7815.chatgpt.site/';
  const driver=async()=>{
    const p=await browser.newPage();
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
  const finish=(page,index,name,ms)=>page.evaluate(({index,name,ms})=>client.finish(starts[index],name,
    Array.from({length:12},(_,i)=>Math.round(ms*(i+1)/12))),{index,name,ms});
  assert.deepEqual(await a.evaluate(()=>client.page().then(p=>p.rows)),[]);
  await assert.rejects(finish(a,0,'计时甲',60000),/HTTP 409/);
  await assert.rejects(finish(b,0,'<tag>',65000),/HTTP 400/);
  await assert.rejects(finish(a,0,'计时甲',12000),/HTTP 400/);
  // Use the required wall-clock interval to check the real entry points.
  const driverTickets=await a.evaluate(()=>window.starts);
  const wait=new Promise(resolve=>setTimeout(resolve,66000));
  assert.deepEqual(await a.locator('#sections button').allTextContents(),['练习模式','排位赛','生涯模式','设置']);
  assert.equal(await a.textContent('#lesson-name'),'教程已关闭');
  await a.click('#lesson-open');await a.click('[data-lesson=coach]');
  assert.match(await a.textContent('#lesson-action'),/更换或关闭/);
  await a.click('#lesson-open');await a.click('[data-lesson=free]');
  assert.equal(await a.textContent('#lesson-name'),'教程已关闭');
  await a.click('#rank-open');await a.waitForSelector('#rank-updated:not(:empty)');
  await a.click('#rank-track');assert.equal(await a.locator('#tracks button:visible').count(),24);
  await a.click('[data-track=monaco]');
  assert.match(await a.textContent('#rank-name'),/摩纳哥/);
  await a.fill('#rank-driver','<test>');await a.click('#rank-launch');await a.waitForSelector('#rank-error');
  await a.fill('#rank-driver','计时甲');await a.click('#rank-launch');await a.waitForSelector('#rank-status');
  await a.click('#pause');assert.equal(await a.isVisible('#coach-open'),false);
  await a.click('#backHome');await a.waitForSelector('#rank-driver');
  assert.equal(await a.inputValue('#rank-driver'),'计时甲');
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
  assert.equal(await b.getAttribute('[data-track=bahrain]','data-finish'),'P2');
  await b.evaluate(()=>localStorage.removeItem('apex.career.2027'));
  await openSite(b);
  await b.setViewportSize({width:390,height:844});
  await b.click('#settings-open');assert.equal(await b.isVisible('#tilt-tab'),false);
  assert.equal(await b.isVisible('#controls-tab'),true);
  await b.click('#race-open');await b.waitForSelector('#career-progress');
  assert.match(await b.textContent('#career-progress'),/0 \/ 24/);
  await b.click('#rank-open');await b.waitForSelector('#rank-updated:not(:empty)');
  assert.ok(await b.evaluate(()=>document.querySelector('#home').scrollWidth<=innerWidth));
  // A return to the leaderboard performs a full navigation. Restore only
  // the isolated probe client, never pass the probe through the game URL.
  await a.evaluate(async({run,sha,ids})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    window.client=timingService('monaco',run);
    window.other=timingService('bahrain',run);
    window.starts=ids;
  },{run,sha:process.env.GITHUB_SHA,ids:driverTickets});
  await wait;
  assert.equal((await finish(a,0,'计时甲',60000)).improved,true);
  assert.equal((await finish(b,0,'计时乙',59000)).improved,true);
  await assert.rejects(finish(a,0,'计时甲',58000),/HTTP 409/);
  assert.equal((await finish(a,1,'计时甲',62000)).best,60000);
  assert.equal((await finish(b,1,'计时乙',57600)).best,57600);
  for(const p of [a,b]){
    assert.deepEqual(await p.evaluate(()=>client.page().then(r=>r.rows)),
      [{name:'计时乙',ms:57600},{name:'计时甲',ms:60000}]);
    assert.deepEqual(await p.evaluate(()=>other.page().then(r=>r.rows)),[]);
  }
  console.log('Two independent players saw the same ranked times. Circuit isolation, replay and PB checks passed.');
}finally{await browser.close();}

