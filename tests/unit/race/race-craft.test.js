import test from 'node:test';
import assert from 'node:assert/strict';
import {DT} from '../../../src/physics/spec.js';
import {garage} from '../../../src/cars/garage.js';
import {venue} from '../../../src/circuits/venues.js';
import {RaceTraffic,raceOptions} from '../../../src/race/race-traffic.js';
import {racingLine} from '../../../src/driving/racing-line.js';
import {passingLane,coverLane,hybridStep,harvest,energyPlan,pitDecision,detectionZones} from '../../../src/race/race-craft.js';

function field(level='pro'){
  const track=venue('monza');
  const f=new RaceTraffic(track,racingLine(track),raceOptions(track,{level,grid:'mid',distance:10,size:4}),garage.find(v=>v.model==='sf25'));
  f.elapsed=81;
  return f;
}

test('观察后视镜 · 快车封住内线时走另一侧，三车并排没有空间就放弃',()=>{
  const f=field(),[me,left,right]=f.cars,front=f.player;
  f.track.halfWidth=()=>7;f.lineAt=()=>0;
  Object.assign(me,{distance:310,offset:0,speed:60});
  Object.assign(front,{distance:334,offset:0,speed:53});
  Object.assign(left,{distance:297,offset:3.22,speed:72});
  // 166 m to entry is far enough to complete the pass, close enough
  // for the inside of the next turn to decide between two clear lanes.
  const choose=()=>passingLane(f,me,front,24,{radius:38,side:1},166,true,true);
  assert.equal(choose(),-1);
  Object.assign(right,{distance:304,offset:-3.25,speed:64});
  assert.equal(choose(),0);
  right.distance=left.distance=141;
  assert.equal(choose(),1);
  assert.equal(passingLane(f,me,front,24,{radius:38,side:1},45,true,true),0);
  f.track.halfWidth=d=>d>365?3.76:7;
  assert.equal(choose(),0);
});

test('连续高速换向 · 考虑横向惯性提前腾出位置，已经过车则释放车道',()=>{
  for(const side of [-1,1]){
    const f=field(),c=f.cars[0],p=f.player;
    f.track.halfWidth=()=>7;
    // Start past the standing-start corridor. Monza's first grid box
    // is 309 m after the timing line, not at distance zero.
    const station=c.start+167;
    f.lineAt=d=>side*(-4.6+Math.max(0,Math.min(7,(d-station-25)*.145)));
    Object.assign(c,{distance:station,offset:-side*.75,lateral:-side*4,speed:62});
    Object.assign(p,{distance:station,offset:-side*4.6,speed:62,heading:0,roadHeading:0});
    f.plan(c);
    const reserve=c.line*side;
    assert.ok(reserve>-.5,'steer out before the adjacent car turns');
    p.distance=station-22;
    f.plan(c);
    assert.ok(c.line*side<-2.6,'rejoin the line once clear');
  }
});

test('只防守一次 · 车身重叠时不横切，刹车前结束防守，不能连续封线',()=>{
  const f=field(),c=f.cars[0],p=f.player;
  Object.assign(c,{distance:558,speed:62,offset:0});
  Object.assign(p,{distance:532,speed:69,offset:0});
  const cover=(run,side)=>coverLane(f,c,p,c.distance-p.distance,{curvature:0},{radius:36,side},run,0,6);
  const offset=cover(200,-1);
  assert.ok(offset< -1.2);
  p.distance=554;
  assert.equal(cover(180,1),offset);
  assert.equal(cover(104,1),0);
  p.distance=540;
  assert.equal(cover(180,1),0);
  assert.equal(c.pressure,null);
});

test('尾翼计时 · 首圈禁用，检测点小于一秒才允许，超车后仍有效，刹车时关闭',()=>{
  const f=field(),c=f.cars[0],p=f.player;
  const L=f.length;
  const sample=(lap,gap)=>{
    const gate=f.gates[0]+lap*L;
    Object.assign(c,{completed:lap,distance:gate+.08,previous:gate-.08,speed:62,velocity:65});
    p.signals[0]=f.elapsed+DT*.5-gap;
    f.tick=2;f.step(DT);
  };
  sample(0,.34);assert.equal(c.drsTicket,false);
  sample(1,1.03);assert.equal(c.drsTicket,false);
  sample(2,.96);assert.equal(c.drsTicket,true);
  c.steer=0;c.distance=c.drsStart-.02;hybridStep(c,DT,true);assert.equal(c.drs,false);
  p.distance=c.drsStart-20;c.distance=c.drsStart+.01;
  for(let i=0;i<34;i++)hybridStep(c,DT,true);
  assert.ok(c.drs&&c.drsOpening>.99);
  for(let i=0;i<16;i++)hybridStep(c,DT,false);
  assert.equal(c.drsOpening,0);
  c.distance=c.drsEnd+.02;hybridStep(c,DT,true);assert.equal(c.drsTicket,false);
  assert.deepEqual(detectionZones({length:2500,zones:[[0,305],[1202,1685],[2230,2500]]}),
    [{gate:1107,length:483},{gate:2135,length:575}]);
});

test('电能部署 · 起步限速、进攻预留、单圈上限与刹车回收',()=>{
  const c=field().cars[0];
  c.speed=17;c.ersPlan=1;
  hybridStep(c,DT,true);assert.equal(c.energy,4e6);
  c.speed=58;c.energy=310000;
  assert.equal(energyPlan(c,false,1800),0);
  c.focus={};c.ersPlan=energyPlan(c,false,1800);
  assert.equal(c.ersPlan,1);
  for(let i=0;i<2400;i++)hybridStep(c,DT,true);
  assert.equal(c.energy,0);assert.equal(c.ersOut,310000);
  for(let i=0;i<6000;i++)harvest(c,c.speed+.11,DT);
  assert.equal(c.energy,2e6);assert.equal(c.ersIn,2e6);
  c.energy=4e6;c.ersOut=4e6;
  hybridStep(c,DT,true);assert.equal(c.ersPower,0);
  assert.equal(c.energy,4e6);
});

test('进站预测 · 利用身前旧胎的窗口，避开出站车群，冲线前不浪费停站',()=>{
  const f=field(),c=f.cars[0],front=f.player,L=f.length;
  const line=4*L;
  Object.assign(c,{distance:line+f.layout.entry-400,wear:.511,tread:31600});
  const call=()=>pitDecision(f,c,line,400);
  for(const o of f.entries)if(o!==c)o.distance=c.distance-600;
  assert.equal(call(),null);
  Object.assign(front,{distance:c.distance+66,wear:.52});
  assert.equal(call()?.reason,'undercut');
  const {release,limit,speedLimit}=f.layout;
  f.cars[1].distance=c.distance-((release-limit)*(3.6/speedLimit-1/53)+6.4)*53+17;
  assert.equal(call(),null);
  c.wear=.71;
  assert.equal(pitDecision(f,c,9*L,400),null);
  c.wear=.89;
  assert.equal(pitDecision(f,c,9*L,400)?.next,'soft');
});
