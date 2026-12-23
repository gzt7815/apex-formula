import test from 'node:test';
import assert from 'node:assert/strict';
import {venue,venues,rounds} from '../../../src/circuits/venues.js';
import { angle } from '../../../src/circuits/circuit.js';
import { DrivingSession } from '../../../src/driving/session.js';
import { PhysicsClock, DT } from '../../../src/index.js';

test('24 站赛历与选单一致，默认蒙扎闭合，投影、坡度与开翼区可用',()=>{
  const track=venue();
  assert.equal(track.id,'monza');
  assert.equal(venue('retired').id,track.id);
  assert.equal(new Set(venues.map(c=>c.id)).size,24);
  assert.deepEqual(new Set(venues),new Set(rounds));
  console.log('Circuit metres',track.length,'bends',track.bends.length,'turns',track.turns.map(b=>[b.id,Math.round(b.start)]));
  assert.ok(track.length>5500);
  assert.equal(track.bends.length,11);
  assert.ok(track.inDRS(180) && !track.inDRS(790));
  assert.ok(track.zones.every(([a,b])=>b>a));
  for(let d=0;d<track.length;d+=4.7){
    const q=track.at(d,3);
    const p=track.project(q.x,q.y);
    assert.ok(Math.min(Math.abs(p.d-d),track.length-Math.abs(p.d-d))<.5,'projection at '+d);
    assert.ok(Math.abs(p.offset-3)<.03 && Math.abs(p.slope)<.06);
    const next=track.at(d+.01,3);
    assert.ok(Math.hypot(next.x-q.x,next.y-q.y)<.015);
    assert.ok(Math.abs(angle(next.heading-q.heading))<.0015);
  }
});

function drive(session,input,seconds) {
  for(let i=0;i<Math.round(seconds/DT);i++) session.step(input);
}

test('键盘直道小幅修正与制动，换帧率不改变结果',()=>{
  function run(fps){
    const session=new DrivingSession('standard'),clock=new PhysicsClock(session);
    session.setAid('drs',true);
    for(let i=0;i<fps*7;i++) clock.advance(1/fps,{throttle:1,axis:0});
    const speed=session.state.speed;
    assert.ok(speed>49 && session.state.drs);
    const y0=session.state.y;
    for(let i=0;i<fps/10;i++) clock.advance(1/fps,{throttle:1,axis:-1});
    for(let i=0;i<fps;i++) clock.advance(1/fps,{throttle:1,axis:0});
    const {offset}=session.pose;
    console.log('Tap 100 ms',{fps,kmh:speed*3.6,offset,heading:session.state.heading});
    // Compare the tap with the launch tangent before braking.
    const dy=session.state.y-y0;
    assert.ok(dy<-.02 && dy>-4 && Math.abs(offset)<session.pose.edge,'lateral movement '+dy);
    for(let i=0;i<fps;i++) clock.advance(1/fps,{brake:1,axis:0});
    assert.ok(session.state.speed<speed-10 && !session.state.drs);
    return session.state.x;
  }
  assert.ok(Math.abs(run(30)-run(120))<1e-6);
});

test('分轮路肩高度、护墙碰撞、复位和反向过线',()=>{
  const game=new DrivingSession('standard');
  drive(game,{throttle:1},3);
  const d0=game.track.bends[0].start+7;
  const q=game.track.at(d0,game.track.halfWidth(d0)-.08);
  Object.assign(game.state,{x:q.x,y:q.y,heading:q.heading});
  game.pose=game.track.project(q.x,q.y);
  const road=game.sample();
  assert.deepEqual(road.material,['kerb','asphalt','kerb','asphalt']);
  // The reference lane now includes sub-millimetre ripples. Measure the
  // kerb step against the opposite tyre on each axle, not an absolute zero.
  for(const i of [0,2]){
    assert.ok(Math.abs(road.height[i+1])<=.00014);
    assert.ok(road.height[i]-road.height[i+1]>.01 && road.height[i]<.03);
  }
  game.restart();
  drive(game,{throttle:1,axis:1},5);
  assert.ok(game.hits>0 && game.invalid);
  const d=game.pose.d;
  game.recover();
  assert.equal(game.state.speed,0);
  assert.ok(Math.abs(game.pose.d-d)<.001 && Math.abs(game.pose.offset)<1e-6);
  assert.equal(game.lap,1);
  game.restart();
  game.state.heading=game.pose.heading+Math.PI;
  drive(game,{throttle:1},1);
  assert.ok(game.distance<0 && game.lap===1);
  game.recover();
  drive(game,{throttle:1},2);
  assert.ok(game.distance>0 && game.lap===1 && game.last===null);
});

for(const [name,lead,late] of [['基准',.19,0],['提前转向',.65,.24],['延迟转向',-.12,.16]]) {
test('入门键盘整圈，检查每个弯道和计时 · '+name,()=>{
  const game=new DrivingSession();
  const track=game.track;
  let maxOffset=0,top=0,min=400,braking=0,turn=0;
  const throttle={throttle:1,axis:0};
  const rows=[];
  for(let frame=0;frame<60*260 && game.lap===1;frame++) {
    const d=game.pose.d, b=track.next(d);
    const gap=track.gap(d,b);
    const exiting=track.turns.find(t=>d>=t.end && d<t.end+late*game.state.speed);
    throttle.axis=exiting?.side ?? (gap<game.state.speed*lead ||
      (d>=b.start && d>=b.start-lead*game.state.speed && d<b.end)?b.side:0);
    for(let i=0;i<4;i++) game.step(throttle);
    const speed=game.state.speed*3.6;
    if(!exiting && throttle.axis && turn!==b.id) {
      turn=b.id;
      rows.push([turn,Math.round(speed),game.pose.offset.toFixed(2)]);
    }
    if(turn) min=Math.min(min,speed);
    maxOffset=Math.max(maxOffset,Math.abs(game.pose.offset));
    top=Math.max(top,speed);
    if(game.state.aids.autoBrake>.01) braking++;
    if(game.invalid || !Number.isFinite(speed)) {
      console.log('Loss of line',frame,d,game.pose,game.state.heading,game.state.yawRate,speed);
      break;
    }
  }
  console.log('Lap report',JSON.stringify({name,rows,top,min,maxOffset,braking,lap:game.last}));
  assert.equal(game.lap,2);
  assert.ok(game.last.valid && game.best>65 && game.best<260 && top>250 && braking>60);
});
}

test('入门模式仍需玩家转向，标准模式不在弯前自动刹车',()=>{
  for(const mode of ['beginner','standard']){
    const game=new DrivingSession(mode);
    let braking=false,drift=0,error=0,aligned=false;
    while(game.pose.d<810 && game.elapsed<25) {
      game.step({throttle:1,axis:0});
      braking ||= game.state.aids.autoBrake>0;
      if(game.pose.d<=game.track.turns[0].start){
        drift=Math.max(drift,Math.abs(game.state.y));
        if(game.pose.d>100 && game.pose.d<770){
          error=Math.max(error,Math.abs(game.pose.offset-game.line.at(game.pose.d).offset));
          aligned ||= Math.abs(game.pose.offset)>game.track.halfWidth(game.pose.d)*.42;
        }
      }
    }
    console.log('Straight reference',JSON.stringify({mode,drift,heading:game.state.heading,kmh:game.state.speed*3.6}));
    assert.ok(game.pose.d>=810);
    if(mode==='beginner')assert.ok(aligned&&error<1.2,'straight line deviation '+error);
    else assert.ok(drift<.2,'unassisted drift '+drift+' m');
    assert.equal(braking,mode==='beginner');
    if(mode==='standard')assert.ok(Math.abs(game.state.heading)<.02);
    assert.ok(!game.invalid && !game.hits,'Off the racing surface before the braking zone');
    // Give the car time to reach the actual apex after assisted braking.
    for(let i=0;i<10/DT && !game.invalid;i++)game.step({throttle:1,axis:0});
    assert.ok(game.invalid);
  }
});

test('蒙扎主直道 · 起步微小偏角不会在后轮打滑时放大，方向盘保持中立',()=>{
  const traces=[];
  for(const error of [0,1e-9,-1e-9,.0001,-.0001]){
    const g=new DrivingSession('standard'),s=g.state;
    s.heading=error;
    let peak=0,steer=0,delta=0;
    while(g.distance<810 && g.elapsed<20){
      g.step({axis:0,throttle:1});
      peak=Math.max(peak,Math.abs(g.pose.offset));
      steer=Math.max(steer,Math.abs(s.steerAngle));
      delta=Math.max(delta,Math.abs(s.wheels[2].omega-s.wheels[3].omega));
    }
    traces.push({error,peak,delta,steer,heading:s.heading,invalid:g.invalid,d:g.distance});
  }
  console.log('Monza launch',JSON.stringify(traces));
  for(const t of traces){
    assert.ok(t.peak<.2&&!t.invalid&&t.d>=810,JSON.stringify(t));
    assert.equal(t.steer,0);
    assert.ok(Math.abs(t.heading-t.error)<.0002,JSON.stringify(t));
  }
});

test('主直道接地分区对称，第三段粗糙路面保留独立起伏',()=>{
  const session=new DrivingSession('standard');
  const {surface,track}=session;
  assert.notEqual(surface.index(0,.795),surface.index(0,-.795));
  const straight=session.sample();
  for(let d=0;d<=840;d+=6){
    const q=track.at(d);
    assert.ok(Math.abs(q.y)<.025 && Math.abs(q.heading)<.0003,'Rettifilo at '+d);
  }
  for(const i of [0,2])assert.ok(Math.abs(straight.height[i]-straight.height[i+1])<.0000005);
  session.pose=track.at(track.sectors[2]+160);
  assert.ok(session.sample().roughness>.7);
});

test('连续两圈按屏幕时机操作，跨线后保留车况并刷新圈速',()=>{
  const game=new DrivingSession();
  const laps=[];
  for(let i=0;i<60*290 && game.lap<=2;i++){
    const before=game.lap,d=game.pose.d,track=game.track;
    const bend=track.next(d);
    const axis=track.gap(d,bend)<game.state.speed*.55?bend.side:0;
    for(let j=0;j<4;j++) game.step({throttle:1,axis});
    if(game.lap>before) laps.push({lap:before,...game.last,fuel:game.state.fuel});
  }
  console.log('Continuous laps',JSON.stringify(laps));
  assert.equal(laps.length,2);
  assert.ok(laps.every(l=>l.valid) && laps[1].fuel<laps[0].fuel);
  assert.equal(game.best,Math.min(...laps.map(l=>l.time)));
});

test('摇杆回中 · 起步后升挡减速、短暂松油再降挡，滑行仍在主直道',()=>{
  const trials=[];
  const course=venue('monza');
  for(const response of ['smooth','direct'])for(const kph of [37,42,48,52,61])for(const delay of [.14,.27,.48,.63]){
    const g=new DrivingSession('beginner',course);
    g.response=response;
    let peak=0,yaw=0,steer=0,off=0;
    const step=(throttle,brake,paddle=0)=>{
      g.step({axis:null,steer:0,hardware:{x:0,y:0,rx:0,ry:0,lt:brake,rt:throttle},
        throttle,brake,upshift:paddle===1,downshift:paddle===-1});
      peak=Math.max(peak,Math.abs(g.pose.offset));
      yaw=Math.max(yaw,Math.abs(g.state.heading));
      steer=Math.max(steer,Math.abs(g.state.steerAngle));
      if(g.state.wheels.some(w=>w.material!=='asphalt'))off++;
    };
    while(g.state.speed*3.6<kph&&g.elapsed<6)step(.67,0);
    assert.ok(g.state.speed*3.6>=kph);
    for(let n=0;n*DT<delay;n++)step(0,.32,n?0:1);
    for(let n=0;n*DT<.145;n++)step(0,0);
    for(let n=0;n*DT<.23;n++)step(0,.53,n?0:-1);
    for(let n=0;n*DT<6;n++)step(0,0);
    trials.push({response,kph,delay,peak,yaw,steer,off,hits:g.hits});
  }
  const worst=[...trials].sort((a,b)=>b.peak-a.peak)[0];
  console.log('Neutral paddle trials',trials.length,JSON.stringify(worst));
  for(const t of trials){
    assert.ok(!t.hits&&!t.off&&t.peak<2,JSON.stringify(t));
    if(t.kph<=52)assert.equal(t.steer,0,JSON.stringify(t));
  }
});
