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
  // The production service checks the real interval since the start ticket.
  await a.waitForTimeout(66000);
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

