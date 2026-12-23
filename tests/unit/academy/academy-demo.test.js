import test from 'node:test';
import assert from 'node:assert/strict';
import { academyDemoControls, academyDemoStatus } from '../../../src/academy/academy-demo.js';
import { challenges, challengeFor } from '../../../src/academy/academy.js';
import { PhysicsClock } from '../../../src/physics/clock.js';
import { DrivingSession } from '../../../src/driving/session.js';
import { garage } from '../../../src/cars/garage.js';
import { venue, venues } from '../../../src/circuits/venues.js';
import { evaluateRun,atDistance,techniqueTargets } from '../../../src/academy/coach-data.js';

function drive(c, place=c.venue??'monza', vehicle=garage[0]) {
  const game=new DrivingSession('beginner',venue(place),vehicle,c);
  game.demonstrating=true;
  const clock=new PhysicsClock(game);
  let status=academyDemoStatus(game);
  const start=game.pose.d;
  let actualBrake=0, brakeTime=0, left=0, right=0, gap=Infinity, boost=0, regen=0, wing=0;
  assert.equal(game.lesson,'coach','demonstration must drive the real challenge');
  assert.ok(!status.done && !status.ok && status.progress===0);
  assert.ok(status.cue.length>4);
  for(let f=0;f<60*44 && !status.done;f++){
    clock.advance(1/60,()=>{
      const { state:s, rivals:r }=game;
      actualBrake=Math.max(actualBrake,s.brake);
      if(s.brake>.06)brakeTime++;
      left=Math.max(left,s.steerAngle);right=Math.max(right,-s.steerAngle);
      gap=Math.min(gap,r?.targetGap??Infinity);
      boost=Math.max(boost,s.ersPower);regen=Math.max(regen,-s.ersPower);
      wing=Math.max(wing,s.drsOpening);
      return academyDemoControls(game);
    });
    status=academyDemoStatus(game);
  }
  const diagnostic=JSON.stringify({id:c.id,place,vehicle:vehicle.id,status,elapsed:game.elapsed,start,d:game.pose.d,
    score:game.training.result,stage:game.training.stage,trace:game.training.trace,gap,actualBrake,left,right});
  assert.ok(status.done && status.ok,diagnostic);
  assert.ok(game.distance>30,diagnostic);
  assert.equal(status.progress,1,diagnostic);
  assert.equal(game.hits,0,diagnostic);
  assert.equal(game.invalid,false,diagnostic);
  assert.equal(game.rivals?.contacts??0,0,diagnostic);
  assert.equal(game.best,null,diagnostic);
  assert.equal(game.last,null,diagnostic);
  if(status.clip){
    assert.equal(game.training.result,null,diagnostic);
    assert.ok(game.pose.d>game.track.turns[0].end,diagnostic);
    assert.ok(brakeTime>15 && Math.max(left,right)>.014,diagnostic);
    if(c.id==='race')assert.ok(game.rivals.cars.length===3 && gap>8,diagnostic);
  } else assert.equal(game.training.result?.ok,true,diagnostic);
  if(c.id==='brake')assert.ok(actualBrake>.20 && game.training.trace.down>=2,diagnostic);
  if(c.id==='upshift')assert.ok(game.training.trace.up>=2,diagnostic);
  if(c.id==='esses')assert.ok(left>.012 && right>.012,diagnostic);
  if(c.id==='energy-deploy')assert.ok(boost>2500 && regen>1500 && game.state.ersOut>0 && game.state.ersIn>0,diagnostic);
  if(c.id==='straight-mode'){
    assert.equal(game.spec.model,'apex');
    assert.ok(game.state.frontOpening<=.08&&game.training.trace.wingQualified,diagnostic);
  }
  if(c.id==='classic-drs'||c.id==='straight-mode')assert.ok(wing>.75 && game.state.drsOpening<=.08 && game.training.trace.denied,diagnostic);
  if(c.id==='pass')assert.ok(game.training.trace.drawn && game.training.trace.clear,diagnostic);
  const data=game.telemetry;
  assert.ok(data.samples.length>=25 && data.samples.length<=Math.ceil(data.length/data.spacing)+3);
  assert.ok(techniqueTargets(c).length>5);
  for(let i=1;i<data.samples.length;i++){
    assert.ok(data.samples[i].d>data.samples[i-1].d);
    assert.ok(data.samples[i].t>data.samples[i-1].t);
    const {hand,...telemetry}=data.samples[i];
    assert.ok(Object.values(telemetry).every(v=>typeof v==='boolean'||Number.isFinite(v)));
    assert.equal(hand.source,'coach');
    assert.ok([hand.x,hand.y,hand.rx,hand.ry].every(v=>Math.abs(v)<=1));
    assert.ok([hand.lt,hand.rt].every(v=>v>=0&&v<=1));
    assert.ok(Number.isInteger(hand.buttons)&&hand.buttons>=0&&hand.buttons<(1<<17));
    assert.notEqual(hand,data.samples[i-1].hand);
  }
  assert.equal(atDistance(data,data.path+5),null);
  if(!status.clip){
    const review=evaluateRun(game.training,data,data);
    console.log('DEBRIEF',c.id,vehicle.id,review.stars,JSON.stringify(review.rows.map(r=>[r.name,r.value,r.met])));
    assert.ok(review.stars>=1 && review.stars<=3 && review.rows.length>=3);
    assert.ok(!/undefined|NaN|Infinity/.test(JSON.stringify(review)));
    if(c.id==='brake')assert.ok(Math.abs(data.brakeAt-game.training.plan.brakeAt)<3);
  }
  return diagnostic;
}

for(const c of challenges) test(`正式站 · 教学示范 ${c.id} 完成实际车辆动作`,()=>console.log(drive(c)));

// Full-lap demonstrations are opening clips on each supported venue; this
// exercises the clipping rule without re-running long full-lap simulations.
for(const {id} of venues) test(`正式站 · ${id} 飞驰圈示范首弯`,()=>{
  console.log(drive(challengeFor('lap'),id));
});

for(const [id,car] of [['upshift',1],['brake',2],['stowe',1],['eau-rouge',2],['pass',1],['energy-deploy',2]]){
  const c=challengeFor(id);
  test(`正式站 · ${garage[car].name} 教学示范 ${id}`,()=>console.log(drive(c,c.venue,garage[car])));
}

test('正式站 · 示范输出控制信号，不把成功的教学状态带到重开的练习',()=>{
  const c=challengeFor('follow'),game=new DrivingSession('beginner',venue(c.venue),undefined,c);
  const snap=()=>[game.started,game.elapsed,game.distance,game.pose.offset,game.state.tick,game.state.charge,game.training.trace.follow];
  const initial=snap();
  assert.ok(academyDemoControls(game).throttle>0);
  assert.deepEqual(snap(),initial);
  const clock=new PhysicsClock(game);
  for(let f=0;f<600 && !academyDemoStatus(game).done;f++)clock.advance(1/60,()=>academyDemoControls(game));
  assert.equal(academyDemoStatus(game).ok,true);
  assert.equal(academyDemoControls(game).throttle,0);
  game.restart();clock.reset();
  assert.equal(game.training.result,null);
  assert.equal(academyDemoStatus(game).done,false);
  assert.deepEqual(snap(),initial);
});
