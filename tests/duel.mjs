import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {openSite} from './live.mjs';

// Reuse the time it takes to complete the timing suite's real start tickets.
// The server runs the same validation and clock. Nothing can reach a public board.
export async function startDuel(browser,origin){
  const probe=randomBytes(16).toString('hex');
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const peer=await browser.newPage({viewport:{width:1280,height:780}});
  const errors=[];
  const path=origin+'v1/bahrain';
  for(const page of [p,peer]){
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(origin+'**',route=>{
      const url=new URL(route.request().url());
      if(route.request().method()==='GET'&&url.pathname==='/events/feed')return route.continue();
      if(route.request().method()==='GET'&&url.searchParams.has('event')&&url.pathname!== '/v1/bahrain'){
        url.searchParams.set('probe',probe);
        return route.continue({url:url.href});
      }
      if(url.origin+url.pathname!==path){errors.push('Unexpected challenge destination');return route.abort();}
      url.searchParams.set('probe',probe);
      return route.continue({url:url.href});
    });
  }
  await Promise.all([openSite(p,'&mute=1&event=bahrain-20261222'),openSite(peer,'&rank=1&track=bahrain&car=mp44')]);
  await peer.waitForSelector('#rank-launch');
  assert.match(await peer.textContent('#rank-car'),/MP4\/4/);
  assert.match(await peer.textContent('#rank-name'),/巴林/);
  await p.bringToFront();
  await p.waitForSelector('#home:not([inert])');
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/code/duel-'))),false);
  await p.tap('#news-open');
  const invite='#bulletins [data-event="bahrain-20261222"]';
  await p.waitForSelector(invite);
  assert.ok(await p.locator('#bulletins [data-event]').first().evaluate(b=>b.getBoundingClientRect().bottom<innerHeight));
  const note=await p.textContent('#bulletins aside');
  for(const label of ['MP4/4','北京时间','12月22日 12:00'])assert.ok(note.includes(label),note);
  const board=()=>p.waitForResponse(r=>{
    const url=new URL(r.url());
    return url.origin+url.pathname===path&&url.searchParams.get('event')==='bahrain-20261222'&&r.status()===200;
  },{timeout:25000}).then(r=>r.json());
  const before=board();
  await p.tap(invite);
  const initial=await before;
  assert.deepEqual(initial.rows,[]);
  assert.equal(initial.leader,null);
  assert.equal(initial.track,'bahrain');assert.equal(initial.model,'mp44');
  assert.equal(initial.start,'2026-12-22T12:00:00+08:00');
  if(initial.revision===1)assert.equal(initial.end,'2026-12-29T12:00:00+08:00');
  const phase=t=>t<Date.parse(initial.start)?'upcoming':t<Date.parse(initial.end)?'live':'ended';
  assert.equal(initial.phase,phase(initial.now));
  await p.waitForSelector('#duel-refresh:enabled');
  assert.ok(note.includes(await p.textContent('#duel-date')),'schedule in the bulletin and event board must agree');
  assert.ok(await p.locator('#dispatch').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  const clock=await p.textContent('#duel-clock');
  if(initial.phase==='ended')assert.equal(clock,'');
  else if(Math.min(Math.abs(Date.parse(initial.start)-initial.now),Math.abs(Date.parse(initial.end)-initial.now))>4000){
    assert.ok(clock.startsWith(initial.phase==='live'?'距截止':'距开赛'),clock);
    await p.waitForFunction(previous=>document.getElementById('duel-clock').textContent!==previous,clock,{timeout:6000});
  }
  await Promise.all([p,peer].map((page,i)=>page.evaluate(async({probe,sha,models})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    window.duelClient=timingService('bahrain',probe);
    window.tickets=await Promise.all(models.map(key=>duelClient.start(key)));
  },{probe,sha:process.env.GITHUB_SHA,models:i?['mp44','mp44']:['apex','mp44','mp44','mp44']})));
  const photo=async name=>{
    const shot=await p.screenshot({type:'jpeg',quality:83});
    console.log('DUEL_JPEG',name,shot.toString('base64'));
  };
  await photo('phone');
  if(initial.phase!=='ended'){
    await p.tap('#duel-join');
    await p.waitForSelector('#rank-launch');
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
    const submit=(index,ms,page=p)=>page.evaluate(({index,ms,name,model})=>{
      const s=Array.from({length:12},(_,i)=>Math.round(ms*(i+1)/12));
      const first=Math.round(ms*1769.39/5412),second=Math.round(ms*3984.08/5412);
      return duelClient.finish(tickets[index],name,s,'medium',model,[first,second-first,ms-second]);
    },{index,ms,name:page===p?'活动车手':'挑战车手',model:page===p&&!index?'apex':'mp44'});
    const wrong=await submit(0,60000);
    assert.equal(wrong.eventBest,undefined);
    const first=await submit(1,62000),slower=await submit(2,63500),fast=await submit(3,61500);
    assert.equal(first.improved,true);assert.equal(slower.improved,false);assert.equal(fast.improved,true);
    assert.equal(slower.eventBest,undefined);
    await assert.rejects(submit(3,60500),/HTTP 409/);
    const tied=await submit(0,61500,peer);
    const after=board();
    await p.click('#rank-duel');
    const data=await after;
    assert.equal(data.phase,phase(data.now));
    await p.waitForSelector('#duel-refresh:enabled');
    if(data.phase===initial.phase){
      const active=data.phase==='live';
      assert.equal(first.eventBest,active?initial.title:undefined);
      assert.equal(fast.eventBest,first.eventBest);
      assert.equal(tied.eventBest,first.eventBest);
      const expected=active?[{name:'活动车手',ms:61500},{name:'挑战车手',ms:61500}]:[];
      assert.deepEqual(data.rows,expected);
      assert.deepEqual(data.leader,expected[0]??null);
      assert.equal(await p.locator('#duel-list li').count(),expected.length);
      if(active)assert.match(await p.textContent('#duel-status'),/暂列第一.*1:01\.500/);
      // A valid faster time in a different car leads the all-time board only.
      assert.equal((await p.evaluate(()=>duelClient.page())).rows[0].ms,60000);
      if(active&&Date.parse(initial.end)-data.now>15000){
        assert.equal((await submit(1,61000,peer)).eventBest,initial.title);
        const updated=board();
        await p.click('#duel-refresh');
        const overtaken=await updated;
        assert.deepEqual(overtaken.rows,[{name:'挑战车手',ms:61000},expected[0]]);
        assert.deepEqual(overtaken.leader,overtaken.rows[0]);
        await p.waitForSelector('#duel-refresh:enabled');
        assert.match(await p.textContent('#duel-status'),/挑战车手.*1:01\.000/);
        console.log('DUEL order verified with two independent drivers, equal times and a faster replacement');
      }
    }
    assert.deepEqual(errors,[]);
    console.log('DUEL VERIFIED',initial.phase,data.phase,'entries',data.rows.length,'server UTC',new Date(data.now).toISOString());
    await photo('event');
    await Promise.all([p.close(),peer.close()]);
    return data.phase==='live'&&Date.parse(data.end)-data.now>420000;
  };
}
