import test from 'node:test';
import assert from 'node:assert/strict';
import { AcademyRun, groups, challenges, challengeFor, nextChallenge, trainingPlan } from '../../../src/academy/academy.js';
import { DrivingSession } from '../../../src/driving/session.js';
import { venue,venues } from '../../../src/circuits/venues.js';
import { CAR, DT, clamp, rackTravel } from '../../../src/physics/spec.js';
import { angle } from '../../../src/circuits/circuit.js';
import { instructor } from '../../../src/driving/instructor.js';

const sample=(run,extra={})=>run.step({state:{speed:62,gear:3,tow:.5},input:{throttle:.4},priorGear:3,priorRPM:12600,
  pose:{d:0},distance:20,elapsed:1,dt:.1,invalid:false,hits:0,...extra});

test('分组、滚动起点、长度及适用赛道合理',()=>{
  assert.equal(challenges.filter(c=>c.group==='solo').length,5);
  assert.equal(challenges.filter(c=>c.group==='controls').length,3);
  const courses=challenges.filter(c=>c.group==='iconic');
  assert.equal(courses.length,24);
  assert.deepEqual(courses.map(c=>c.venue).sort(),venues.map(t=>t.id).sort());
  assert.equal(challenges.length,36);
  assert.ok(groups.every(g=>challenges.some(c=>c.group===g.id)));
  assert.equal(new Set(challenges.map(c=>c.id)).size,challenges.length);
  assert.equal(challenges.filter(c=>c.group==='race').length,4);
  const tracks=new Map([...new Set(challenges.map(c=>c.venue??'monza'))].map(id=>[id,venue(id)]));
  for(const c of challenges){
    const track=tracks.get(c.venue??'monza'),s=new DrivingSession('beginner',track,undefined,c);
    const p=s.training.plan;
    assert.ok(p.length>85 && p.length<=track.length && p.start+p.length<track.length+1e-6,c.id);
    if(c.group==='iconic'){
      const {gates}=p.iconic;
      assert.ok(gates.length>=3&&gates.every((g,i)=>g.from>=p.start&&g.to>g.from&&
        g.to<=p.start+p.length+.01&&(!i||g.to>gates[i-1].to)),c.id);
    }
    assert.ok(s.state.speed>24 && !s.started,c.id);
    assert.equal(s.state.x,s.pose.x);
    assert.equal(s.state.y,s.pose.y);
    assert.equal(Boolean(s.rivals),c.group==='race');
    assert.equal(s.gearbox,'auto');
    if(c.id==='esses')assert.notEqual(p.turn.side,p.second.side);
    if(c.group==='iconic')for(const g of p.iconic.gates)assert.ok(g.from>=p.start && g.to>g.from && g.to<=p.start+p.length+1e-6,c.id+' '+g.stage);
    assert.equal(s.car.assists.braking,'full');
    assert.equal(s.car.assists.drs,true);
    assert.equal(s.car.assists.ers,true);
    s.setMode('training');assert.equal(s.car.assists.braking,'medium');
    s.setMode('beginner');
    const before=s.elapsed;
    s.step({});
    assert.equal(s.elapsed,before);
    s.step({throttle:.2,axis:0});
    assert.ok(s.started && s.elapsed===DT,c.id);
    if(c.group==='race'){
      assert.ok(s.state.tow>.2 && s.rivals.leader.gap>0);
      s.recover();
      assert.equal(s.training.result,null);
      assert.equal(s.elapsed,0);
      assert.equal(s.started,false);
      assert.equal(s.rivals.contacts,0);
    }
  }
});
test('升挡判定必须真正进挡、油门保持且转速处于窗口',()=>{
  const r=new AcademyRun(challengeFor('upshift'),{start:0,length:450,timeLimit:30});
  for (const pre of [9000,9900]) sample(r,{priorRPM:pre,state:{speed:59,gear:4}});
  assert.equal(r.trace.up,0);
  sample(r,{priorRPM:CAR.shiftRPM-700,state:{speed:61,gear:4}});
  sample(r,{priorRPM:CAR.shiftRPM-680,state:{speed:67,gear:5},priorGear:4});
  assert.equal(r.trace.up,2);
  sample(r,{distance:456,elapsed:9});
  assert.equal(r.result.ok,true);
});
test('不能用倒车或只过左弯代替一次完整的 S 弯',()=>{
  const a={start:100,end:155,side:1},b={start:175,end:230,side:-1};
  const run=()=>new AcademyRun(challengeFor('esses'),{start:0,length:258,timeLimit:35,turn:a,second:b});
  const r=run();
  sample(r,{distance:-27,elapsed:2});
  assert.equal(r.result.ok,false);
  const missing=run();
  sample(missing,{distance:109,input:{steer:.36},dt:.2});
  sample(missing,{distance:265,input:{throttle:.6},dt:.2});
  assert.equal(missing.result.ok,false);
  const clean=run();
  sample(clean,{distance:106,input:{steer:.37},dt:.2});
  sample(clean,{distance:185,input:{steer:-.41},dt:.2});
  sample(clean,{distance:259,input:{throttle:.4},dt:.2});
  assert.equal(clean.result.ok,true);
});
test('降挡必须发生在实际制动之后，提前拨挡不能计分',()=>{
  const r=new AcademyRun(challengeFor('brake'),{start:0,length:270,timeLimit:35,turn:{start:130,end:190}});
  sample(r,{priorGear:5,state:{speed:64,gear:4,brake:0}});
  assert.equal(r.trace.down,0);
  sample(r,{input:{brake:.6},distance:65,dt:.3,priorGear:5,state:{speed:54,gear:4,brake:.4}});
  sample(r,{input:{brake:.7},distance:90,dt:.2,priorGear:4,state:{speed:49,gear:3,brake:.56}});
  sample(r,{distance:275,elapsed:7});
  assert.equal(r.result.ok,true);
});
test('超车必须先有尾流、再并排留距离、最后整车超过；接触不计成绩',()=>{
  const run=()=>new AcademyRun(challengeFor('pass'),{start:0,length:520,timeLimit:30});
  const r=run();
  for(let i=0;i<7;i++)sample(r,{field:{leader:{gap:27,offset:.15},targetGap:27,targetOffset:.15}});
  sample(r,{field:{targetGap:-9,targetOffset:0}});
  assert.equal(r.result,null);
  sample(r,{field:{targetGap:2,targetOffset:-3}});
  sample(r,{field:{targetGap:-9,targetOffset:-3}});
  assert.equal(r.result.ok,true);
  const dirty=run();
  sample(dirty,{field:{targetGap:2,targetOffset:.1,contact:true}});
  assert.equal(dirty.result.ok,false);
});

test('正式站物理 · 先吸尾流，再平顺变道，带着侧向安全距离超过实际练习车',()=>{
  const game=new DrivingSession('beginner',venue('monza'),undefined,challengeFor('pass'));
  let smallestGap=Infinity,maxOffset=0;
  for(let i=0;i<15*240&&!game.training.result;i++){
    const {pose:p,state:s,rivals:f,training}=game;
    const pulled=training.trace.draft>.58;
    const offset=pulled?3.75:0, horizon=clamp(s.speed*.47,13,28);
    const heading=angle(s.heading-p.heading)+.7*s.sideslip;
    const curvature=-2.25*heading/horizon-1.72*(p.offset-offset)/horizon**2;
    const turn=Math.atan(CAR.wheelbase*curvature)+.028*(curvature*s.speed-s.yawRate);
    const target=pulled?56:47;
    const throttle=clamp(.16+(target-s.speed)*.055,.035,.63);
    const brake=f.targetGap>0 && f.targetGap<12 && p.offset<2.8?.30:0;
    game.step({axis:null,steer:clamp(turn/rackTravel(s),-.75,.75),throttle,brake});
    smallestGap=Math.min(smallestGap,f.targetGap);
    maxOffset=Math.max(maxOffset,Math.abs(p.offset));
  }
  console.log('Academy real pass', {result:game.training.result,targets:game.training.trace,smallestGap,maxOffset,cars:game.rivals.cars.length});
  assert.equal(game.rivals.contacts,0);
  assert.ok(game.training.trace.draft>.58 && game.training.trace.drawn && maxOffset>2.35);
  assert.equal(game.training.result?.ok,true);
});

test('飞驰圈可一键转入首场竞赛，但各项练习仍可独立选择',()=>{
  assert.equal(nextChallenge('upshift').id,'fast');
  assert.equal(nextChallenge('lap').id,'race');
  assert.equal(nextChallenge('follow').id,'draft');
  assert.equal(nextChallenge('race'),null);
  assert.equal(nextChallenge('classic-drs').id,'energy-deploy');
  assert.equal(nextChallenge('energy-deploy').id,'straight-mode');
  assert.equal(nextChallenge('straight-mode'),null);
  assert.equal(nextChallenge('stowe').id,'senna-s');
  assert.equal(nextChallenge('shanghai-spiral').id,'sakhir-ten');
  assert.equal(nextChallenge('north-hairpin'),null);
  assert.equal(nextChallenge('not-a-lesson'),null);
});

test('正式站车辆物理 · DRS 区外不预开、区内手动开翼、制动时实际合翼',()=>{
  const c=challengeFor('classic-drs'),game=new DrivingSession('beginner',venue(c.venue),undefined,c);
  const p=game.training.plan,t=game.training.trace;
  const go=(until, input={throttle:.65})=>{
    for(let i=0;i<1800&&!until()&&!game.training.result;i++)game.step({axis:0,...input});
    assert.ok(until(),JSON.stringify({station:game.pose.d,phase:game.training.stage,trace:t}));
  };
  game.step({axis:0,throttle:.6,drs:true});
  assert.equal(t.denied,true);
  assert.equal(game.state.drs,false);
  go(()=>game.state.drsAvailable);
  assert.equal(game.state.drs,false,'区外按键不会跨区生效');
  game.step({axis:0,throttle:.6,drs:true});
  assert.equal(game.state.drs,true);
  go(()=>t.wingQualified && game.pose.d>=p.brakeAt-3);
  go(()=>game.training.result?.ok===true,{brake:.6});
  assert.ok(game.state.drsOpening<=.08 && game.state.inZone);
  assert.equal(t.closedByBrake,true);
  game.restart();
  assert.equal(game.training.trace.denied,false);
  assert.equal(game.state.drsOpening,0);
});

test('正式站车辆物理 · 电能释放与回收均要求实际电机功率',()=>{
  const c=challengeFor('energy-deploy'),game=new DrivingSession('beginner',venue(c.venue),undefined,c);
  const p=game.training.plan,t=game.training.trace;
  for(let i=0;i<150;i++)game.step({axis:0,throttle:.72,drs:i===0});
  assert.equal(t.boostTime,0);
  assert.equal(game.state.drs,false);
  for(let i=0;i<320&&!t.boostQualified;i++)game.step({axis:0,throttle:.72,overtake:true});
  assert.ok(t.boostQualified && game.state.ersOut>0,'必须输出真实电能');
  for(let i=0;i<1200 && game.pose.d<p.brakeAt;i++)game.step({axis:0,throttle:.3});
  for(let i=0;i<16;i++)game.step({axis:0,brake:.45,overtake:true});
  assert.equal(t.regenTime,0,'Boost 未松手，回收动作不计分，即使车辆已开始回收');
  for(let i=0;i<220&&!game.training.result;i++)game.step({axis:0,brake:.45});
  assert.equal(game.training.result?.ok,true,JSON.stringify(t));
  assert.ok(game.state.ersPower<0 && game.state.ersIn>0,'必须回收真实电能');
});

test('踩错或省略关键动作不会被当作通过经典弯角',()=>{
  const game=new DrivingSession('beginner',venue('silverstone'),undefined,challengeFor('stowe'));
  const p=game.training.plan, at=(r,i,input)=>sample(r,{distance:(p.iconic.gates[i].from+p.iconic.gates[i].to)/2-p.start,input,dt:.2});
  const drive=(braked=true)=>{
    const r=new AcademyRun(game.challenge,p);
    if(braked)at(r,0,{brake:.45});
    at(r,1,{steer:-.28,throttle:.2});
    at(r,2,{steer:0,throttle:.35});
    sample(r,{distance:p.length+.1});
    return r.result;
  };
  assert.equal(drive().ok,true);
  assert.match(drive(false).reason,/入弯前少了制动/);
});

test('正式站车辆物理 · 全赛历经典弯角在合法滚动起点可完成',()=>{
  const summary=[];
  for(const c of challenges.filter(c=>c.group==='iconic')){
    const game=new DrivingSession('beginner',venue(c.venue),undefined,c);
    const p=game.training.plan;
    for(let i=0;i<9800&&!game.training.result;i++){
      // A rolling start still waits for the first player throttle input.
      // A controller whose speed target is already lower must release the grid first.
      if(!game.started){game.step({axis:0,throttle:.3});continue;}
      const {state:s,pose:q}=game,base=instructor(game,{throttle:1});
      const target=Math.min(game.plan.demand(q.d)*.84,56);
      const error=target-s.speed;
      let throttle=clamp(.30+error*.10,.04,.65),brake=clamp(-error*.095-.08,0,.48);
      if(brake>.10)throttle=0;
      const first=p.iconic.gates[0];
      if(first.practiceBrake && q.d>=first.from && q.d<=first.to &&
          (game.training.trace.gateTimes?.[0]??0)<.18){throttle=0;brake=Math.max(.29,brake);}
      game.step({axis:null,steer:base.steer,throttle,brake});
    }
    summary.push({id:c.id,result:game.training.result,hits:game.hits,invalid:game.invalid,
      gates:game.training.trace.gateTimes?.map(x=>Math.round(x*1000)),station:Math.round(game.pose.d)});
  }
  console.log('Official physical iconic sessions',JSON.stringify(summary));
  assert.ok(summary.every(x=>x.result?.ok && !x.hits && !x.invalid),JSON.stringify(summary));
});
