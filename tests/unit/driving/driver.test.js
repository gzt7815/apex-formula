import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, PhysicsClock, DT, CAR } from '../../../src/index.js';
import { DrivingSession } from '../../../src/driving/session.js';
import { angle } from '../../../src/circuits/circuit.js';
import { ChaseRig, motionExposure } from '../../../src/graphics/chase.js';
import { renderScale } from '../../../src/graphics/graphics.js';
import { DriverFeedback } from '../../../src/driving/feedback.js';

test('速度感 · 近景模糊随车速增强，进站、重刹和失控时恢复清晰',()=>{
  const car={speed:82,brake:0,yawRate:0,sideslip:0};
  const amount=(values={})=>motionExposure({...car,...values},'standard');
  assert.equal(amount({speed:25}),0);
  assert.ok(amount({speed:35})>0);
  assert.ok(amount({speed:35})<amount({speed:60})&&amount({speed:60})<amount());
  assert.equal(amount({brake:.65}),0);
  assert.ok(amount({brake:.35})<amount());
  assert.equal(amount({yawRate:.37}),amount());
  assert.equal(amount({yawRate:-.31}),amount({yawRate:.31}));
  assert.equal(amount({sideslip:.28}),0);
  assert.ok(motionExposure(car,'strong')>amount());
  assert.equal(motionExposure(car,'off'),0);
  assert.equal(motionExposure(car,'strong',true),0);
});

test('追尾视角跨越 ±π 和左右反打时连续，瞬时横摆与载荷不改变视线',()=>{
  const p={heading:0,slope:0};
  const s={heading:Math.PI-.03,speed:55,sideslip:0,yawRate:8};
  const cam=new ChaseRig(s,p);
  cam.step(s,p);
  assert.equal(cam.yaw,s.heading);
  let peak=0;
  for(let i=0;i<480;i++) {
    const last=cam.yaw;
    s.heading=angle(s.heading+DT*(i<120?.8:i<240?-.8:0));
    s.transferY=i%2?35:-35;
    s.yawRate=i%2?-2:2;
    cam.step(s,p);
    peak=Math.max(peak,Math.abs(angle(s.heading-cam.yaw)));
    assert.ok(Math.abs(cam.yaw-last)<=.801*DT);
  }
  console.log('Chase peak lag (degrees)',peak*180/Math.PI);
  assert.ok(peak<.06 && peak>.01 && Math.abs(angle(s.heading-cam.yaw))<.0001);
  for(const [w,h] of [[3438,1304],[3440,1440],[3840,2160]]) {
    assert.equal(renderScale(w,h,1),1);
    assert.ok(renderScale(w,h,1,'fine')>1);
    assert.ok(renderScale(w,h,1,'fast')<1);
  }
});

test('手动换挡接管与复位保留设置，过高转速拒绝降挡并提示',()=>{
  const game=new DrivingSession(),clock=new PhysicsClock(game);
  clock.advance(DT*.5,{upshift:true});
  clock.advance(DT*.5);
  assert.equal(game.gearbox,'manual');
  assert.equal(game.state.gear,2);
  assert.equal(game.elapsed,0);
  game.setMode('standard');
  game.restart();
  assert.equal(game.car.assists.gearbox,'manual');
  game.car.reset(CAR.gearKph[1]*.97/3.6);
  assert.equal(game.state.gear,2);
  clock.advance(.1,{throttle:1,downshift:true});
  assert.equal(game.state.gear,2);
  assert.match(game.feedback.current,/超转/);
  clock.advance(.1,{upshift:true});
  assert.equal(game.state.gear,3);
  game.recover();
  assert.equal(game.feedback.current,'');
  assert.equal(game.state.gear,1);
  game.setGearbox('auto');
  assert.equal(game.car.assists.gearbox,'auto');
});

test('自动变速箱在砂石上拒绝降挡时保留路面提示',()=>{
  const s=new FormulaCar({speed:28}).state;
  s.shiftRejected=true;
  s.gear=2;
  for(const wheel of s.wheels) Object.assign(wheel,{grounded:true,material:'gravel'});
  const feedback=new DriverFeedback();
  feedback.step(s,{heading:0},{},false);
  assert.match(feedback.current,/砂石/);
});

test('相同初速松油滑行，砂石比草地减速多，单侧压砂产生对应方向力矩',()=>{
  function coast(material,n=240) {
    const car=new FormulaCar({speed:36});
    for(let i=0;i<n;i++) car.step({},{material});
    return car.state;
  }
  const speeds=['asphalt','grass','gravel'].map(m=>coast(m).speed*3.6);
  console.log('Coast asphalt grass gravel km/h after 1s',speeds);
  assert.ok(speeds[0]>speeds[1]+.8 && speeds[1]>speeds[2]+3);
  const a='asphalt',g='gravel';
  assert.ok(coast([g,a,g,a],3).yawRate>0);
  assert.ok(coast([a,g,a,g],3).yawRate<0);
});

test('分轮压草、压砂、沾泥与颗粒寿命，复位清除飞溅',()=>{
  for(const [offset,material] of [[8.25,'grass'],[14.8,'gravel']]){
    const game=new DrivingSession('standard');
    const q=game.track.at(material==='grass'?450:game.track.turns[6].apex,offset);
    game.car.reset(26);
    Object.assign(game.state,{x:q.x,y:q.y,heading:q.heading});
    game.pose=game.track.project(q.x,q.y);
    for(let i=0;i<18;i++) game.step({throttle:.15});
    const s=game.state;
    assert.equal(s.wheels[0].material,material);
    assert.ok(s.wheels[0].dirt>0);
    assert.match(game.feedback.current,material==='grass'?/草地/:/砂石/);
    let n=0;
    game.spray.sample(s.time,(a,x,y,z)=>{
      assert.equal(a.gravel,material==='gravel');
      assert.ok(Number.isFinite(x+y+z));
      if(material==='grass') assert.ok(game.track.project(x,y,q.d).offset>game.track.halfWidth(q.d));
      n++;
    });
    assert.ok(n>0);
    game.spray.sample(s.time+1,()=>assert.fail('expired'));
    game.recover();
    game.spray.sample(s.time,()=>assert.fail('stale spray after recover'));
  }
});

test('车轮转角、独立轮速和持续推头、甩尾提示',()=>{
  const game=new DrivingSession();
  for(let i=0;i<110;i++) game.step({axis:1});
  assert.ok(game.state.wheels[0].steer>.39 && game.state.wheels[1].steer>.39);
  assert.equal(game.elapsed,0);
  assert.equal(game.state.tick,0);
  for(let i=0;i<65;i++) game.step({axis:0});
  assert.equal(game.state.steerAngle,0);
  const car=new FormulaCar({speed:24});
  for(let i=0;i<60;i++) car.step({steer:.5,throttle:.4});
  const s=car.state,[fl,fr,rl,rr]=s.wheels;
  assert.ok(fl.steer>0 && fr.steer>0 && Math.abs(fl.steer-rl.steer)>.025);
  assert.ok(fl.rotation>1 && rr.rotation>1 && Math.abs(fl.rotation-fr.rotation)>.01);
  const feedback=new DriverFeedback();
  Object.assign(s,{sideslip:0,yawRate:0,steerAngle:.12,throttle:0});
  Object.assign(fl,{angle:.19,demand:1.5});
  const tick=()=>{s.time+=DT;feedback.step(s,{heading:s.heading},{},false);};
  tick();
  assert.equal(feedback.current,'');
  for(let i=0;i<30;i++) tick();
  assert.match(feedback.current,/推头/);
  s.sideslip=.21;
  for(let i=0;i<30;i++) tick();
  assert.match(feedback.current,/侧滑/);
});

test('贴墙停住时提示复位，恢复后不再沿用旧原因',()=>{
  const game=new DrivingSession();
  game.step({throttle:1});
  game.state.y=game.track.wall(0)-1.15;
  game.step({});
  assert.match(game.feedback.current,/贴墙受困/);
  game.recover();
  game.step({});
  assert.equal(game.feedback.current,'');
});
