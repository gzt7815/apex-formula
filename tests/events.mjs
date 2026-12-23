import {openSite} from './live.mjs';
import {chromium} from 'playwright';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const {serviceOrigin}=await import('../src/service.js');
const {eventNotice,noticeKey,podiumText}=await import('../src/competition/event-notices.js');
const {formatLap}=await import('../src/timing.js');
const {generations}=await import('../src/cars/generations.js');
const {rounds}=await import('../src/circuits/venues.js');
const eventId='monza-20261223',feed=serviceOrigin+'/events/feed',desk=serviceOrigin+'/events';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
const errors=[];
const watch=page=>page.on('pageerror',e=>errors.push(e.message));
try{
  const probe=randomBytes(16).toString('hex');
  const player=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  watch(player);
  await player.route(serviceOrigin+'/**',route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()==='GET'&&url.pathname==='/events/feed')return route.continue();
    if(url.pathname!=='/v1/monza'&&!(req.method()==='GET'&&url.searchParams.has('event'))){
      errors.push('Unexpected timing request');return route.abort();
    }
    url.searchParams.set('probe',probe);
    return route.continue({url:url.href});
  });
  const schedule=player.waitForResponse(r=>r.url().startsWith(feed)&&r.ok());
  await openSite(player,'&rank=1&track=monza&car=rb19&event='+eventId);
  const calendar=await (await schedule).json();
  const event=calendar.events.find(e=>e.id===eventId);
  assert.equal(event.track,'monza');
  assert.equal(event.model,'');
  assert.ok(Date.parse(event.end)>=Date.parse('2026-12-28T00:00:00+08:00'));
  const end=Date.parse(event.end);
  // Deterministic boundary checks of modules fetched from Pages. Never
  // override the server clock or publish a fake result to the game.
  assert.equal(eventNotice(event,end-1).state,'live');
  assert.equal(eventNotice(event,end).final,true);
  assert.notEqual(noticeKey([event],end-1),noticeKey([event],end));
  assert.ok(eventNotice(event,end+86400000-1).pinned);
  assert.ok(!eventNotice(event,end+86400000).pinned);
  assert.equal(noticeKey([event],end),noticeKey([event],end+86400000));
  assert.match(podiumText([],formatLap),/未产生冠军/);
  await player.waitForSelector('#rank-duel[data-event="'+eventId+'"]');
  await player.tap('#rank-duel');
  await player.waitForSelector('#duel-refresh:enabled');
  assert.match(await player.textContent('#duel-cover'),/蒙扎国家赛车场.*不限车型/);
  if(event.end==='2026-12-28T00:00:00+08:00')assert.match(await player.textContent('#duel-date'),/12月27日 24:00/);
  const active=calendar.now>=Date.parse(event.start)&&end-calendar.now>140000;
  const models=Object.keys(generations);
  if(active){
    await player.tap('#duel-join');
    await player.waitForSelector('#rank-launch');
    assert.match(await player.textContent('#rank-car'),/RB19/);
    assert.equal(await player.textContent('#rank-scope'),'全部车型');
    await player.evaluate(async({models,probe,sha})=>{
      const {timingService}=await import('./src/timing.js?revision='+sha);
      window.monza=timingService('monza',probe);
      window.tickets=await Promise.all(models.map(key=>monza.start(key)));
    },{models,probe,sha:process.env.GITHUB_SHA});
  }else await player.tap('#duel-close');
  const wall=Date.now();
  const page=await browser.newPage({viewport:{width:1360,height:900},timezoneId:'America/New_York'});
  watch(page);
  await openSite(page);
  await page.click('#news-open');
  const manager=page.getByRole('link',{name:'管理员发布活动'});
  await manager.waitFor();
  assert.equal(await manager.getAttribute('href'),desk);
  const card=page.locator('#bulletins section').filter({has:page.locator('[data-event="'+eventId+'"]')});
  if(await card.count())assert.ok((await card.textContent()).includes(event.title));
  const response=await page.goto(desk);
  assert.equal(response.status(),200);
  assert.match(await response.headerValue('cache-control'),/no-store/);
  await page.waitForSelector('#editor');
  assert.equal(await page.locator('#track option').count(),rounds.length);
  assert.equal(await page.locator('#model option').count(),models.length+1);
  assert.deepEqual(await page.locator('#track option').evaluateAll(nodes=>nodes.map(o=>[o.value,o.textContent])),
    rounds.map(t=>[t.id,t.name]));
  assert.equal(await page.isVisible('#save'),false);
  assert.match(await page.getAttribute('#account','href'),/signin-with-chatgpt/);
  const link=await page.locator('a[href*="event='+eventId+'"]').first().getAttribute('href');
  assert.ok(link.includes('rank=1&track=monza')&&!link.includes('car='));
  await page.fill('#title','周末排位 <b>单圈</b>');
  await page.selectOption('#track','spa');
  await page.selectOption('#model','f2004');
  assert.match(await page.textContent('#spec'),/斯帕.*F2004/);
  assert.equal(await page.locator('#headline b').count(),0);
  await page.click('#sunday');
  const deadline=await page.inputValue('#end');
  assert.ok(deadline.endsWith('T00:00')&&new Date(deadline+'Z').getUTCDay()===1);
  if(calendar.now<Date.parse('2026-12-28T00:00:00+08:00'))assert.equal(deadline,'2026-12-28T00:00');
  assert.match(await page.textContent('#until'),/24:00/);
  await page.click('#review');await page.waitForSelector('#confirm[open]');
  assert.match(await page.textContent('#summary'),/24:00/);
  assert.ok(await page.isVisible('#login'));
  assert.ok(!await page.isVisible('#save'));
  await page.click('#back');await page.click('#later');
  await page.fill('#start',deadline);
  await page.click('#review');
  assert.ok(!await page.isVisible('#confirm'));
  await page.click('#week');await page.click('#review');
  await page.waitForSelector('#confirm[open]');
  assert.match(await page.textContent('#summary'),/开赛.*00:00/);
  await page.click('#back');
  for(const width of [1360,390,320]){
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width);
  }
  const denied=await page.evaluate(async()=>fetch('/events',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'check'})}).then(r=>r.status));
  assert.equal(denied,401);
  const external=await page.request.post(desk,{headers:{Origin:'https://gzt7815.github.io'},data:{action:'check'}});
  assert.equal(external.status(),403);
  console.log('Admin gate, layout, 24 tracks, 8 models, preview, Beijing Sunday and time validation verified');
  await page.close();
  await player.bringToFront();
  if(active){
    await wait(Math.max(0,68000-(Date.now()-wall)));
    const results=await player.evaluate(async models=>{
      const answers=[];
      for(const [i,model] of models.entries()){
        const ms=i===1?68000:67000-i*300;
        const splits=Array.from({length:12},(_,j)=>Math.round(ms*(j+1)/12));
        const a=Math.round(ms*1909/5793),b=Math.round(ms*3732/5793);
        answers.push(await monza.finish(tickets[i],'蒙扎车手',splits,'medium',model,[a,b-a,ms-b]));
      }
      return answers;
    },models);
    assert.ok(results.every(r=>r.segments.length===3));
    assert.equal(results[1].eventBest,undefined);
    assert.equal(results[0].eventBest,event.title);
    const board=player.waitForResponse(r=>r.url().includes('event='+eventId)&&r.url().includes('/v1/monza'));
    await player.tap('#rank-duel');
    const data=await (await board).json();
    await player.waitForSelector('#duel-refresh:enabled');
    assert.deepEqual(data.rows,[{name:'蒙扎车手',model:models.at(-1),ms:67000-(models.length-1)*300}]);
    assert.match(podiumText(data.rows,formatLap),/冠军.*蒙扎车手/);
    assert.equal(await player.textContent('#duel-list small'),generations[models.at(-1)].name);
    assert.ok(await player.locator('#dispatch').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    console.log('MONZA',models.length,'cars in one driver slot',data.rows[0],data.phase);
    await player.tap('#duel-close');
  }
  // Feed the actual announcement component its published event at the
  // closing boundary. Do not change the device clock, the live responses,
  // the player's seen state or the event. No generated standings go live.
  await player.waitForSelector('#dispatch:not([open])',{state:'attached'});
  const announcement=await player.evaluate(async({event,sha})=>{
    const {panels}=JSON.parse(document.getElementById('game-assets').textContent);
    const {show}=await import(panels.news);
    const {formatLap}=await import('./src/timing.js?revision='+sha);
    const box=document.getElementById('dispatch');
    const end=Date.parse(event.end);
    function read(time){
      const dispose=show(box,{items:[event],now:()=>time,event:()=>{},formatLap});
      const card=box.querySelector('#bulletins aside section');
      const button=card.querySelector('button');
      const view=[card.querySelector('small').textContent,button.dataset.event,button.textContent,card.style.order];
      dispose();box.replaceChildren();
      return view;
    }
    return [read(end-1),read(end),read(end+86400000)];
  },{event,sha:process.env.GITHUB_SHA});
  assert.deepEqual(announcement,[
    ['活动  /  进行中',eventId,'活动榜与参赛','0'],
    ['活动赛果  /  最终排名',eventId,'查看完整排行榜','-1'],
    ['活动赛果  /  最终排名',eventId,'查看完整排行榜','1']
  ]);
  console.log('Final standings notice, target, pin and archive verified with published components');
  assert.deepEqual(errors,[]);
  console.log('Monza confirmed at',new Date(calendar.now).toISOString(),event.start,event.end,'results pinned for first 24 hours');
}finally{await browser.close();}
