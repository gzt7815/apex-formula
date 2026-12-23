import test from 'node:test';
import assert from 'node:assert/strict';
import {venue,venues} from '../../../src/circuits/venues.js';
import {garage} from '../../../src/cars/garage.js';
import {DT} from '../../../src/physics/spec.js';
import {RaceSession} from '../../../src/race/race.js';
import {RaceTraffic,raceOptions,followingSpeed} from '../../../src/race/race-traffic.js';
import {planBraking} from '../../../src/physics/assists.js';
import {PIT_LIMIT,activeLane} from '../../../src/circuits/pit-lane.js';
import {changeSeconds,PitStop} from '../../../src/race/pit-service.js';
import {pitMotion} from '../../../src/race/pit-motion.js';
import {racingLine} from '../../../src/driving/racing-line.js';

test('人机发车 · 先点亮五盏灯，再启动计时、位移和能源消耗',()=>{
  const g=new RaceSession('standard',venue('spa'),garage[0],{level:'pro',distance:'50%',size:12,grid:'mid'});
  const r=g.race,d=g.distance,fuel=g.state.fuel;
  assert.equal(r.player.order,7);
  assert.equal(g.config.laps,22);
  assert.equal(r.cars.length,11);
  assert.equal(new Set(r.entries.map(c=>c.number)).size,12);
  assert.equal(r.player.number,garage[0].number);
  assert.equal(r.phase,'grid');
  g.step({brake:1});assert.equal(r.phase,'grid');
  for(let i=0;i<810;i++)g.step({throttle:1});
  assert.equal(r.lights,5);
  assert.equal(g.distance,d);
  assert.equal(g.elapsed,0);assert.equal(g.state.fuel,fuel);
  assert.ok(r.cars.every(c=>c.distance===c.start));
  for(let i=0;i<264;i++)g.step({throttle:1});
  assert.equal(r.phase,'running');assert.ok(g.distance>d+1);
  assert.ok(r.cars.every(c=>c.distance>c.start));
  g.state.wheels[0].wear=.371;g.state.fuel=27;g.state.charge=.32;
  const progress=g.distance;
  g.recover();
  assert.equal(g.state.fuel,27);assert.equal(g.state.charge,.32);
  assert.equal(g.state.wheels[0].wear,.371);assert.equal(g.distance,progress);
  g.restart();
  assert.equal(g.race.phase,'grid');assert.equal(g.lap,1);
  assert.equal(g.race.player.order,7);assert.equal(g.config.size,12);
  assert.equal(g.distance,d);assert.equal(g.state.wheels[0].wear,0);
});

test('每条通道均从入口到合流出口，限速且只在静止时换一次胎',()=>{
  for(const {id} of venues){
    const track=venue(id),cfg=activeLane(track);
    for(const grid of [0,11]){
      const c={grid,offset:-2.7,speed:67,distance:track.length+cfg.entry};
      const stop=new PitStop(track,c,track.length,'soft');
      let changes=0,waiting=0,limited=0,steps=0,prior=stop.distance;
      while(!stop.done&&steps++<DT**-1*105){
        stop.advance(DT);
        assert.ok(stop.distance>=prior&&stop.distance-prior<1.5,id);
        prior=stop.distance;
        if(stop.x>=cfg.limit&&stop.x<=cfg.release){
          limited++;
          assert.ok(stop.speed<=Math.min(PIT_LIMIT,cfg.speedLimit/3.6)+1e-6);
        }
        if(stop.inBox){waiting+=DT;assert.equal(stop.speed,0);}
        if(stop.changed){changes++;assert.ok(stop.inBox);}
      }
      assert.equal(changes,1);assert.ok(stop.done&&limited>2000,id);
      assert.ok(Math.abs(waiting-changeSeconds)<=DT*2);
      assert.equal(stop.distance,track.length+cfg.exit);
      console.log('PIT service',id,grid,stop.elapsed.toFixed(2),waiting.toFixed(2));
    }
  }
});

test('顶车、卸轮、上胎与等待安全放行共用一个物理时钟',()=>{
  const track=venue('monza'),c={grid:3,speed:6,offset:-16.6,distance:track.length-9,compound:'soft'};
  const stop=new PitStop(track,c,track.length,'hard');
  let lift=0,vacant=0,changed=0;
  for(let i=0;i<9/DT;i++){
    stop.advance(DT,stop.inBox?0:Infinity);
    const m=pitMotion(stop);
    lift=Math.max(lift,m.lift);
    assert.equal(m.oldVisible&&m.newVisible,m.vacant);
    assert.equal(m.wheels.length,4);
    for(const wheel of m.wheels){
      assert.equal(wheel.vacant,wheel.oldVisible&&wheel.newVisible);
      if(wheel.vacant){
        assert.ok(m.lift>.08&&stop.inBox&&stop.speed===0);
        assert.ok(wheel.newX-wheel.oldX>.724,'clearance between wheel handlers');
      }
      if(wheel.lock>0)assert.ok(stop.fitted&&!wheel.vacant);
      if(wheel.release>0)assert.equal(wheel.lock,1);
      if(m.clear>.85)assert.ok(wheel.release===1&&m.lift===0);
    }
    if(m.green)assert.ok(stop.departed&&m.clear===1);
    if(m.vacant){
      vacant++;assert.ok(stop.inBox&&m.lift>.08&&stop.speed===0&&!stop.fitted);
    }
    if(stop.changed){changed++;assert.ok(!m.vacant&&!m.newVisible&&m.oldVisible&&m.lift>.08);}
  }
  assert.equal(changed,1);
  assert.ok(vacant>120&&lift>.08);
  assert.ok(stop.inBox&&stop.fitted&&stop.wait>changeSeconds);
  assert.equal(pitMotion(stop).lift,0);
  assert.equal(stop.oldCompound,'soft');
  stop.advance(DT);
  assert.ok(stop.departed&&stop.speed>0);
});

test('维修策略 · 预约、更改配方、取消、错过入口与最后一圈',()=>{
  const g=new RaceSession('standard',venue('monza'),garage[1],{distance:3});
  const r=g.race,p=r.player,L=g.track.length;
  assert.ok(r.request());assert.equal(p.requested,L);
  const first=p.next;r.tyre();assert.notEqual(first,p.next);
  assert.equal(r.request(),false);assert.equal(p.requested,0);
  p.distance=L+r.layout.entry+22;
  assert.ok(r.request());assert.equal(p.requested,2*L);
  p.distance=2*L+r.layout.entry+3;
  assert.equal(r.enter(p),false);assert.equal(p.requested,0);
  assert.equal(r.request(),false);
});

test('进站预约 · 锁定指定圈次，经过较早入口不抢入，越过入口不能再往前调',()=>{
  const g=new RaceSession('standard',venue('austin'),garage[0],{distance:3});
  const r=g.race,p=r.player,L=g.track.length;
  r.shiftStop(1);assert.equal(p.requested,0);
  assert.ok(r.request());r.shiftStop(-1);assert.equal(p.requested,L);
  r.shiftStop(1);r.shiftStop(1);assert.equal(p.requested,2*L);
  const tyre=p.next;r.tyre(-1);assert.notEqual(p.next,tyre);r.tyre();assert.equal(p.next,tyre);
  p.distance=L+r.layout.entry+.5;
  assert.equal(r.enter(p),false);assert.equal(p.requested,2*L);
  r.shiftStop(-1);assert.equal(p.requested,2*L);
  p.distance=2*L+r.layout.entry+.12;
  const q=g.track.at(p.distance,2.5);
  Object.assign(p,{heading:q.heading+.14,roadHeading:q.heading,offset:2.5,speed:61});
  assert.ok(r.enter(p));assert.equal(p.requested,0);
  assert.ok(Math.abs(p.pit.pose.heading-p.heading)<.01);
  assert.ok(Math.abs(p.pit.pose.offset-p.offset)<1e-4);
  assert.equal(r.request(),false);
});

test('发车和冲线 · 反向跨线不加圈，落后一圈的车在领跑车之后才收旗',()=>{
  const t=venue('interlagos'),L=t.length;
  const r=new RaceTraffic(t,racingLine(t),raceOptions(t,{distance:'3',size:4,grid:'last'}),garage[0]);
  const [front,behind]=r.cars;
  assert.ok(r.player.distance>0);
  front.distance=-.3;r.crossed(front,1,DT);assert.equal(front.completed,0);
  for(let i=1;i<=2;i++){
    r.elapsed=82*i;front.distance=i*L+.1;r.crossed(front,i*L-.1,DT);
  }
  r.elapsed=86;behind.distance=L+.1;r.crossed(behind,L-.1,DT);
  assert.equal(behind.finished,null);
  r.elapsed=246;front.distance=3*L+.1;r.crossed(front,3*L-.1,DT);
  assert.equal(r.winner,front);
  r.elapsed=247;behind.distance=2*L+.1;r.crossed(behind,2*L-.1,DT);r.sort();
  assert.ok(behind.finished>front.finished);assert.equal(behind.completed,2);
  assert.equal(r.order[0],front);
});

test('实时差距在相邻计时点之间插值，出站圈不计对手最佳成绩',()=>{
  const g=new RaceSession('standard',venue('spa'),garage[0],{size:4,grid:'front'});
  const r=g.race,[a,b,c]=r.cars;
  a.distance=160;r.elapsed=3;r.crossed(a,159,DT);
  a.distance=176;r.elapsed=4;r.crossed(a,175,DT);
  r.elapsed=5;b.distance=172;c.distance=168;
  assert.equal(r.liveInterval(a,b),1.25);
  assert.equal(r.liveInterval(a,c),1.5);
  a.pit={};a.distance=r.length;r.elapsed=130;r.crossed(a,a.distance-.05,DT);
  a.pit=null;a.distance=r.length*2;r.elapsed=260;r.crossed(a,a.distance-.05,DT);
  assert.equal(a.best,null);
  a.distance=r.length*3;r.elapsed=370;r.crossed(a,a.distance-.05,DT);
  assert.equal(a.best,110);
});

test('进站走旁路的车不会在并回赛道时补记一次主路 DRS 检测',()=>{
  const g=new RaceSession('standard',venue('monza'),garage[0],{size:4});
  const r=g.race,p=r.player;
  r.gates=[80];
  Object.assign(p,{previous:76,distance:83,pit:{}});
  r.step(DT);
  assert.equal(r.detection,false);
  p.pit=null;p.distance=84;
  r.step(DT);
  assert.equal(r.detection,false);
  p.previous=79.99;p.distance=80.01;
  r.step(DT);
  assert.equal(r.detection,true);
});

test('被套圈车在直道让行，刹车辅助只对同一路径上的前车响应',()=>{
  const g=new RaceSession('standard',venue('monza'),garage[0],{size:4,grid:'front'});
  const r=g.race,p=r.player,c=r.cars[0];
  r.elapsed=60;
  Object.assign(p,{distance:r.length+128,offset:0,speed:67});
  Object.assign(c,{distance:199,offset:0,speed:49});
  r.plan(c);
  assert.equal(c.yieldTo,p);
  assert.ok(c.yieldSide*(c.line-p.offset)>2.6);
  assert.ok(c.yieldSide*(c.line-r.lineAt(c.distance+c.speed*.2))>3.1);
  p.distance=r.length+223;r.plan(c);
  assert.equal(c.yieldTo,null);
  const ref=r.lineAt.bind(r);
  r.lineAt=d=>d>=300?3.4:-2.9;
  assert.equal(r.passingRoom({distance:276,offset:-2.9,speed:53},
    {distance:307,offset:3.4,line:3.4,speed:28},31),0);
  r.lineAt=ref;
  const nose={distance:130,offset:5.9,speed:13,k:.043,heading:-.46,roadHeading:0};
  const tail={distance:140,offset:2,speed:12,k:.028,lateral:1};
  assert.equal(r.passingRoom(nose,tail,10),0,'front wing crossing into a turning queue');
  assert.ok(Math.abs(r.passingRoom({...nose,offset:6,heading:0},{...tail,offset:-1.2,lateral:0},4))>3,
    'wide, parallel lanes remain available at the apex');
  const v=followingSpeed(65,c,19,1.4);
  assert.ok(v<57);
  assert.equal(followingSpeed(65,c,19,3.2),Infinity);
  assert.equal(followingSpeed(65,c,-8,0),Infinity);
  const s={speed:65,u:65,aids:{}};
  planBraking(s,[],'off',1,v);
  assert.equal(s.aids.autoBrake,0);
  planBraking(s,[],'full',1,v);
  assert.ok(s.aids.traffic&&s.aids.autoBrake>0&&s.speed===65);
  planBraking(s,[],'full',1,Infinity);
  assert.equal(s.aids.autoBrake,0);assert.equal(s.aids.traffic,false);
});

test('发卡弯制动后放弃尚未并排的进攻，保留已经并排的车道',()=>{
  const g=new RaceSession('standard',venue('spa'),garage[0],{size:4,grid:'front'});
  const r=g.race,p=r.player,c=r.cars[0];
  r.elapsed=60;
  const bend=g.track.turns[0];
  Object.assign(c,{distance:bend.start-9,offset:1.8,speed:34,focus:p,side:-1,hold:62});
  Object.assign(p,{distance:bend.start+2,offset:3.2,speed:21});
  r.plan(c);
  assert.equal(c.focus,null);
  assert.ok(c.velocity<p.speed);
  Object.assign(c,{offset:-1.55,focus:p,side:-1});
  Object.assign(p,{distance:c.distance+1,offset:1.6});
  r.plan(c);
  assert.equal(c.focus,p);
  assert.ok(c.line<=p.offset-2.55);
});

test('同点计时和碰撞 · 前车挡路时改线，两车并排不作追尾',()=>{
  const g=new RaceSession('standard',venue('monza'),garage[0],{size:4,grid:'front'});
  const r=g.race,p=r.player,c=r.cars[0];
  p.distance=320.01;r.elapsed=1;r.crossed(p,319.99,DT);
  c.distance=320.01;r.elapsed=1.61;r.crossed(c,319.99,DT);
  assert.ok(Math.abs(r.interval(p,c)-.61)<.00001);
  Object.assign(p,{distance:351,speed:20,offset:0});
  Object.assign(c,{distance:330,speed:50,offset:0});
  r.plan(c);assert.equal(c.focus,p);assert.ok(Math.abs(c.line)>2.3);
  Object.assign(c,{distance:g.pose.d+.2,offset:g.pose.offset-2.55,z:g.pose.z});
  r.resolvePlayer(g);assert.equal(r.contacts,0);
  c.offset=g.pose.offset; c.distance=g.pose.d+4.95;
  g.state.u=g.state.speed=37;c.speed=30;
  r.resolvePlayer(g);assert.equal(r.contacts,1);assert.ok(g.state.speed<37);
  assert.equal(g.invalid,true);
});
