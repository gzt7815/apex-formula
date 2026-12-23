import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';

const tyres={dry:'soft',damp:'inter',light:'inter',heavy:'wet'};
const model='sf25';
const track='interlagos';

// All traffic uses the official service and a short-lived isolated partition.
// Collect unmodified, randomly issued responses before the UI exercise. The
// shipped game and the service have no way to request a chosen result.
export async function liveDraws(page,sequence){
  const {serviceOrigin}=await import('../src/service.js');
  const probe=randomBytes(16).toString('hex'),key=randomBytes(32).toString('hex');
  const endpoint=serviceOrigin+'/v1/'+track+'?probe='+probe;
  const headers={Origin:new URL(page.url()).origin,'Content-Type':'text/plain;charset=UTF-8'};
  await page.evaluate(k=>localStorage.setItem('apex.timing.key',k),key);
  const post=body=>page.request.post(endpoint,{headers,data:JSON.stringify({key,model,...body})});
  const pool=new Map(),actions=[],errors=[];
  const need=new Set(sequence);
  let dryOnly=false;
  for(let i=0;need.size&&i<240;i+=4){
    const batch=await Promise.all(Array.from({length:4},()=>post({action:'conditions'})));
    for(const response of batch){
      assert.equal(response.status(),200,'The deployed worker must issue a weather draw');
      const {weather,pass,rainEnabled,percent}=await response.json();
      assert.ok(Object.hasOwn(tyres,weather));
      if(weather==='dry')assert.equal(pass,null);
      else assert.equal(pass.length,36);
      if(rainEnabled===false){
        assert.deepEqual([weather,pass,percent],['dry',null,0]);
        // Wet passes are deliberately unavailable. Let every subsequent
        // departure through to the real dry-only service in this partition.
        dryOnly=true;
        need.clear();
      }
      if(need.delete(weather))pool.set(weather,{response,weather,pass});
      else await response.dispose();
    }
  }
  assert.equal(need.size,0,'Missing cases '+[...need].join(','));
  const queue=dryOnly?[]:sequence.map(weather=>pool.get(weather));
  let last=null;
  await page.route(serviceOrigin+'/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.searchParams.get('probe')===probe)return route.continue();
    if(url.pathname!=='/v1/'+track){errors.push('Unexpected circuit');return route.abort();}
    url.searchParams.set('probe',probe);
    if(req.method()==='POST'){
      const body=JSON.parse(req.postData());
      if(body.key!==key||body.model!==model){errors.push('Wrong driver or model');return route.abort();}
      actions.push({action:body.action,weather:body.weather,compound:body.compound});
      if(body.action==='conditions'){
        if(body.weather||body.pass||(body.previous??null)!==last||!dryOnly&&!queue.length){
          errors.push('Unexpected draw request');return route.abort();
        }
        if(dryOnly)return route.continue({url:url.href});
        const grant=queue.shift();
        last=grant.pass;
        return route.fulfill({response:grant.response});
      }
      if(body.action==='start'&&(body.pass??null)!==last){
        errors.push('Stale conditions on start');return route.abort();
      }
    }
    return route.continue({url:url.href});
  });
  return {probe,post,pool,actions,errors,dryOnly};
}

// Use a second, isolated board for strict timing checks. Check the HTTP
// contract separately from the real player-driven lap in the browser.
export async function timingRoundTrip(page,draws){
  const {post,pool,probe}=draws;
  const classes=Object.keys(tyres),assignments={};
  for(const [key,{weather,pass}] of pool)assignments[key]={weather,pass};
  const heavy=assignments.heavy;
  for(const [body,code] of [
    [{action:'conditions',weather:'heavy'},400],
    [{action:'start',weather:'wet'},400],
    [{action:'start',weather:'heavy'},409],
    [{action:'start',...heavy,model:'rb19'},409],
    [{action:'start',...heavy,weather:'light'},409]
  ])assert.equal((await post(body)).status(),code);

  const sha=process.env.GITHUB_SHA;
  const tickets=await page.evaluate(async({sha,probe,assignments})=>{
    const {timingService}=await import('./src/timing.js?revision='+sha);
    const start=async([weather,assignment])=>[weather,
      await timingService('interlagos',probe,assignment).start('sf25')];
    return Object.fromEntries(await Promise.all(Object.entries(assignments).map(start)));
  },{sha,probe,assignments});
  assert.equal(new Set(Object.values(tickets)).size,4);
  const finishAfter=Date.now()+65500;
  const submit=(weather,compound=tyres[weather],ticket=tickets[weather])=>{
    const ms=61000+classes.indexOf(weather)*1000;
    const s1=Math.round(ms*1236/4309),s2=Math.round(ms*3179/4309);
    return post({action:'finish',ticket,name:'分榜校验',compound,weather,ms,
      splits:Array.from({length:12},(_,i)=>Math.round(ms*(i+1)/12)),sectors:[s1,s2-s1,ms-s2]});
  };
  assert.equal((await submit('heavy','inter')).status(),400);
  assert.equal((await submit('light','wet')).status(),400);
  assert.equal((await submit('dry','wet')).status(),400);
  return async()=>{
    await wait(Math.max(0,finishAfter-Date.now()));
    assert.equal((await submit('dry','soft',tickets.heavy)).status(),409);
    for(const weather of classes){
      const response=await submit(weather);
      assert.equal(response.status(),200);
      const record=await response.json();
      assert.ok(record.improved);
      assert.equal(record.weather??'dry',weather);
      assert.equal(record.compound,tyres[weather]);
      if(weather!=='dry')assert.ok(!record.eventBest);
    }
    assert.equal((await submit('heavy')).status(),409);
    // Successive laps may start on the same pass until a fresh departure.
    assert.equal((await post({action:'start',...heavy})).status(),200);
    assert.equal((await post({action:'conditions',previous:heavy.pass})).status(),200);
    assert.equal((await post({action:'start',...heavy})).status(),409);
    const boards=await page.evaluate(async({sha,probe,classes})=>{
      const {timingService}=await import('./src/timing.js?revision='+sha);
      const c=timingService('interlagos',probe);
      return Promise.all([...classes.map(w=>c.board('lap','',0,w)),
        c.board('lap','',0,'wet'),c.board('s2','sf25',0,'heavy'),c.board('lap','rb19',0,'wet')]);
    },{sha,probe,classes});
    for(const [i,weather] of classes.entries()){
      const board=boards[i];
      assert.equal(board.rows.length,1);
      assert.equal(board.rows[0].ms,61000+i*1000);
      assert.equal(board.rows[0].compound,tyres[weather]);
      assert.ok(board.leaders.every(r=>(r.weather??'dry')===weather));
      assert.equal(board.leaders.slice(1).reduce((n,r)=>n+r.ms,0),board.rows[0].ms);
    }
    assert.deepEqual(boards[4].rows,boards[1].rows);
    assert.deepEqual(boards[5].rows,[boards[3].leaders[2]]);
    assert.deepEqual(boards[6].rows,[]);
    console.log('LIVE verified wet pass rotation, tyre restrictions, independent records, class and sector filters');
  };
}
