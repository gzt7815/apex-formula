import test from 'node:test';
import assert from 'node:assert/strict';
import { AcademyRun, challenges, challengeFor, nextChallenge, trainingPlan } from '../src/academy.js';
import { DrivingSession } from '../src/session.js';
import { venue } from '../src/venues.js';
import { CAR, DT, clamp, rackTravel } from '../src/spec.js';
import { angle } from '../src/circuit.js';

const sample=(run,extra={})=>run.step({state:{speed:62,gear:3,tow:.5},input:{throttle:.4},priorGear:3,priorRPM:12600,
  pose:{d:0},distance:20,elapsed:1,dt:.1,invalid:false,hits:0,...extra});

test('九个关卡分成单车和多车，滚动起点、长度及适用赛道合理',()=>{
  assert.equal(challenges.length,9);
  assert.equal(new Set(challenges.map(c=>c.id)).size,challenges.length);
  assert.equal(challenges.filter(c=>c.group==='race').length,4);
  const tracks=new Map(['yunling','monza','spielberg'].map(id=>[id,venue(id)]));
  for(const c of challenges){
    const track=tracks.get(c.venue??'yunling'),s=new DrivingSession('beginner',track,undefined,c);
    const p=s.training.plan;
    assert.ok(p.length>85 && p.length<=track.length && p.start+p.length<track.length+1e-6,c.id);
    assert.ok(s.state.speed>24 && !s.started,c.id);
    assert.equal(s.state.x,s.pose.x);
    assert.equal(s.state.y,s.pose.y);
    assert.equal(Boolean(s.rivals),c.group==='race');
    if(c.manual)assert.equal(s.gearbox,'manual');
    if(c.id==='esses')assert.notEqual(p.turn.side,p.second.side);
    if(c.id==='brake')assert.equal(s.car.assists.braking,'off');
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
  const game=new DrivingSession('beginner',venue('yunling'),undefined,challengeFor('pass'));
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
  assert.equal(nextChallenge('not-a-lesson'),null);
});
