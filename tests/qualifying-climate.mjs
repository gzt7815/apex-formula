import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {publishedModule} from './live.mjs';

export async function checkClimate(page){
  const {calendar}=await import('../src/circuits/calendar.js');
  const {serviceOrigin}=await import('../src/service.js');
  const {baseline,normals,editRates,editClimate,drawWeather,classifyWeather,validPercent}=
    await publishedModule('timing/worker/climate.js');
  assert.deepEqual(Object.keys(baseline),calendar);
  assert.equal(calendar.length,24);
  assert.deepEqual(Object.values(baseline),[
    8.1,1.3,23.3,29.7,26.7,27.4,33.2,12.7,2.3,29,36.8,40,
    24.5,17.7,9.7,10.6,27.4,38.7,16.8,27.4,36.7,3.7,6.2,7.7
  ]);
  // Check the exact last wet and first dry integer for every venue. Never
  // depend on a sample of rare Jeddah draws reaching a statistical threshold.
  const span=2**32;
  for(const id of calendar){
    const p=baseline[id],cutoff=Math.ceil(p*span/100);
    const [month,wet]=normals[id],length=new Date(Date.UTC(2027,month,0)).getUTCDate();
    assert.ok(validPercent(p)&&wet>0&&wet<length);
    assert.equal(p,Math.round(wet/length*1000)/10);
    assert.equal(classifyWeather(p,cutoff,0),'dry');
    for(const [intensity,expected] of [[0,'damp'],[span/4-1,'damp'],[span/4,'light'],
      [span*3/4-1,'light'],[span*3/4,'heavy'],[span-1,'heavy']])
      assert.equal(classifyWeather(p,cutoff-1,intensity),expected,id);
  }
  const current={interlagos:50,spa:44.5};
  assert.deepEqual(editRates(current,{spa:null}),{interlagos:50});
  assert.deepEqual(editRates(current,{spa:baseline.spa,madrid:1,suzuka:99}),{interlagos:50,madrid:1,suzuka:99});
  for(const v of [0,-1,99.1,100,NaN,Infinity,'12',false,2.55,{},[]])
    assert.equal(editRates(current,{spa:33,jeddah:v}),null);
  for(const patch of [null,{},[],{zandvoort:20},{constructor:30},JSON.parse('{"__proto__":12}')])
    assert.equal(editRates(current,patch),null);
  assert.deepEqual(current,{interlagos:50,spa:44.5});

  // Exercise both modes with the exact deployed rules. Never flip the
  // live administrator switch or overwrite a real venue to obtain coverage.
  const mixed={rainEnabled:true,overrides:current};
  const dry=editClimate(mixed,{rainEnabled:false,changes:{}});
  assert.deepEqual(dry,{rainEnabled:false,overrides:current});
  assert.deepEqual(editClimate(dry,{rainEnabled:true}),mixed);
  const adjusted=editClimate(dry,{changes:{spa:null,interlagos:99}});
  assert.deepEqual(adjusted,{rainEnabled:false,overrides:{interlagos:99}});
  const restored=editClimate(adjusted,{rainEnabled:true,changes:{suzuka:25.5}});
  for(const id of calendar){
    assert.deepEqual(drawWeather(id,adjusted),{rainEnabled:false,percent:0,weather:'dry'},id);
    assert.equal(drawWeather(id,restored).percent,restored.overrides[id]??baseline[id],id);
  }
  for(const rainEnabled of [0,1,'false',null,{},[]])
    assert.equal(editClimate(mixed,{rainEnabled,changes:{spa:null}}),null);
  for(const changes of [null,[],2,{spa:0},{unknown:11}])
    assert.equal(editClimate(mixed,{rainEnabled:false,changes}),null);
  assert.deepEqual(mixed,{rainEnabled:true,overrides:{interlagos:50,spa:44.5}});

  const desk=serviceOrigin+'/events/climate',http=page.request;
  // Pages and the timing service publish independently. Wait for the new
  // read endpoint before checking the admin gate, without changing live data.
  for(let i=0;i<36;i++){
    const res=await http.get(desk,{headers:{Accept:'application/json'}});
    if(res.status()===401){
      assert.match(res.headers()['cache-control'],/no-store/);
      assert.deepEqual(Object.keys(await res.json()),['error']);
      break;
    }
    if(res.status()!==404||i===35)throw Error('Unexpected admin gate '+res.status());
    await wait(5000);
  }
  for(const [Origin,code] of [[serviceOrigin,401],[new URL(page.url()).origin,403]]){
    const res=await http.post(desk,{headers:{Origin},data:{rainEnabled:false,changes:{},revision:-1}});
    assert.equal(res.status(),code);
  }
  const probe=randomBytes(16).toString('hex'),key=randomBytes(32).toString('hex');
  const draw=(id,extra={})=>http.post(serviceOrigin+'/v1/'+id+'?probe='+probe,{
    headers:{Origin:new URL(page.url()).origin,'Content-Type':'text/plain;charset=UTF-8'},
    data:JSON.stringify({key,model:'sf25',action:'conditions',...extra})
  });
  assert.equal((await draw('interlagos',{percent:99})).status(),400);
  assert.equal((await draw('interlagos',{rainEnabled:false})).status(),400);
  // The timing worker and Pages roll out separately on a feature release.
  for(let i=0;i<36;i++){
    const res=await draw('interlagos');
    if(res.ok()&&typeof (await res.json()).rainEnabled==='boolean')break;
    if(i===35)throw Error('Timing service has not published the rain switch');
    await wait(5000);
  }
  const live={};
  for(let i=0;i<calendar.length;i+=4)await Promise.all(calendar.slice(i,i+4).map(async id=>{
    const res=await draw(id);
    assert.equal(res.status(),200,id);
    const grant=await res.json();
    assert.equal(grant.baseline,baseline[id],id);
    assert.equal(typeof grant.rainEnabled,'boolean',id);
    if(grant.rainEnabled)assert.ok(validPercent(grant.percent)&&['dry','damp','light','heavy'].includes(grant.weather),id);
    else assert.deepEqual([grant.percent,grant.weather,grant.pass],[0,'dry',null],id);
    live[id]=grant.percent;
  }));
  console.log('LIVE climate · 24 verified defaults, dry-only switch, restored rates, exact wet/dry boundaries, batch edits, reset, admin gate',
    JSON.stringify(live));
}
