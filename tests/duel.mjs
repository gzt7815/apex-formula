import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {openSite} from './live.mjs';

// Reuse the time it takes to complete the timing suite's real start tickets.
// The server runs the same validation and clock. Nothing can reach a public board.
export async function startDuel(browser,origin){
  const probe=randomBytes(16).toString('hex');
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const path=origin+'v1/bahrain';
  await p.route(origin+'**',route=>{
    const url=new URL(route.request().url());
    if(url.origin+url.pathname!==path){errors.push('Unexpected challenge destination');return route.abort();}
    url.searchParams.set('probe',probe);
    return route.continue({url:url.href});
  });
  await openSite(p,'&mute=1');
  await p.waitForSelector('#home:not([inert])');
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/code/duel-'))),false);
  await p.tap('#news-open');
  await p.waitForSelector('#news-duel');
  const note=await p.textContent('#bulletins aside');
  for(const label of ['决战巴林','MP4/4','北京时间','12月22日 12:00','12月29日 12:00'])assert.ok(note.includes(label),note);
  const board=()=>p.waitForResponse(r=>r.url().includes('event=bahrain-20261222')&&r.status()===200,{timeout:25000}).then(r=>r.json());
  const before=board();
  await p.tap('#news-duel');
  const initial=await before;
  assert.deepEqual(initial.rows,[]);
  assert.equal(initial.leader,null);
  assert.equal(initial.track,'bahrain');assert.equal(initial.model,'mp44');
  assert.equal(initial.start,'2026-12-22T12:00:00+08:00');assert.equal(initial.end,'2026-12-29T12:00:00+08:00');
  const phase=t=>t<Date.parse(initial.start)?'upcoming':t<Date.parse(initial.end)?'live':'ended';
  assert.equal(initial.phase,phase(initial.now));
  await p.waitForSelector('#duel-refresh:enabled');
  assert.ok(note.includes(await p.textContent('#duel-date')),'schedule in the bulletin and event board must agree');
  assert.ok(await p.locator('#dispatch').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await p.evaluate(async({probe,sha})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    window.duelClient=timingService('bahrain',probe);
    window.tickets=await Promise.all(['apex','mp44','mp44','mp44'].map(key=>duelClient.start(key)));
  },{probe,sha:process.env.GITHUB_SHA});
  const photo=async name=>{
    const shot=await p.screenshot({type:'jpeg',quality:83});
    console.log('DUEL_JPEG',name,shot.toString('base64'));
  };
  await photo('phone');
  if(initial.phase!=='ended'){
    await p.tap('#duel-join');
    await p.waitForSelector('#rank-driver');
    assert.match(await p.textContent('#rank-name'),/巴林/);
    assert.match(await p.textContent('#rank-car'),/MP4\/4/);
    assert.match(await p.textContent('#rank-scope'),/MP4\/4/);
    assert.equal(await p.getAttribute('#rank-parts [aria-pressed=true]','data-board'),'lap');
  }else{
    assert.ok(!await p.isVisible('#duel-join'));
    await p.tap('#duel-close');await p.tap('#rank-open');
  }
  await p.setViewportSize({width:1080,height:750});
  await p.waitForSelector('#rank-refresh:enabled');
  await photo('rank');
  return async()=>{
    const submit=(index,ms)=>p.evaluate(({index,ms})=>{
      const s=Array.from({length:12},(_,i)=>Math.round(ms*(i+1)/12));
      const first=Math.round(ms*1769.39/5412),second=Math.round(ms*3984.08/5412);
      return duelClient.finish(tickets[index],'活动车手',s,'medium',index?'mp44':'apex',[first,second-first,ms-second]);
    },{index,ms});
    const wrong=await submit(0,60000);
    assert.equal(wrong.eventBest,undefined);
    const first=await submit(1,62000),slower=await submit(2,63500),fast=await submit(3,61500);
    assert.equal(first.improved,true);assert.equal(slower.improved,false);assert.equal(fast.improved,true);
    assert.equal(slower.eventBest,undefined);
    await assert.rejects(submit(3,60500),/HTTP 409/);
    const after=board();
    await p.click('#rank-duel');
    const data=await after;
    assert.equal(data.phase,phase(data.now));
    await p.waitForSelector('#duel-refresh:enabled');
    if(data.phase===initial.phase){
      const active=data.phase==='live';
      assert.equal(first.eventBest,active?'决战巴林':undefined);
      assert.equal(fast.eventBest,first.eventBest);
      const expected=active?[{name:'活动车手',ms:61500}]:[];
      assert.deepEqual(data.rows,expected);
      assert.deepEqual(data.leader,expected[0]??null);
      assert.equal(await p.locator('#duel-list li').count(),expected.length);
      if(active)assert.match(await p.textContent('#duel-status'),/暂列第一.*1:01\.500/);
    }
    assert.deepEqual(errors,[]);
    console.log('DUEL VERIFIED',initial.phase,data.phase,'entries',data.rows.length,'server UTC',new Date(data.now).toISOString());
    await photo('event');
    await p.close();
  };
}
