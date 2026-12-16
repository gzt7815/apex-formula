import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DT} from '../src/spec.js';
import {ChaseRig,chaseFraming,displayPose,motionExposure} from '../src/chase.js';
import {DrivingSession} from '../src/session.js';
import {PhysicsClock} from '../src/clock.js';
import {venue} from '../src/venues.js';

test('速度感 · 同速加速、收油、超车与换挡有各自的节奏，重刹时平顺恢复',()=>{
  const p={heading:0,slope:0},s={heading:0,speed:56,sideslip:0,yawRate:0,ax:0,throttle:0,brake:0};
  const rig=new ChaseRig(s,p);
  const advance=n=>{for(let i=0;i<n;i++)rig.step(s,p);};
  const coast=rig.pull;
  s.throttle=1;s.ax=10;
  advance(1);
  assert.ok(rig.pull>coast&&rig.pull-coast<.02);
  advance(110);
  const driving=rig.pull;
  assert.ok(driving>coast+.3);
  s.ax=0;s.shiftRemaining=.08;
  advance(19);
  assert.equal(rig.pull,driving);
  s.shiftRemaining=0;s.ersMode='overtake';s.ersPower=0;
  advance(340);
  assert.ok(Math.abs(rig.pull-coast)<.01);
  s.ersPower=120000;
  advance(150);
  assert.ok(rig.pull>coast+.3);
  const pushed=rig.pull;
  assert.ok(motionExposure(s,'standard',false,pushed)>motionExposure(s,'standard',false,coast));
  const normal=chaseFraming(rig,'standard'),enhanced=chaseFraming(rig,'strong');
  assert.ok(normal.fov>0&&normal.fov<enhanced.fov&&enhanced.fov<=5.8);
  assert.ok(normal.back>0&&normal.back<enhanced.back&&enhanced.back<.37);
  assert.deepEqual(chaseFraming(rig,'off'),{back:0,fov:0});
  assert.deepEqual(chaseFraming(rig,'strong',true),{back:0,fov:0});
  s.brake=1;s.ax=-35;s.throttle=0;
  advance(1);
  assert.ok(rig.pull<pushed&&rig.pull>pushed*.96);
  assert.equal(motionExposure(s,'strong',false,rig.pull),0);
  advance(230);
  assert.ok(rig.pull<.01);
  const still=new ChaseRig({...s,speed:0,ax:15,brake:0,throttle:1},p);
  assert.equal(still.pull,0);
});

test('追尾与座舱 · 帧间位移跟随实际显示间隔，绝不反写驾驶轨迹',()=>{
  const track=venue('monza');
  const simulate=(hz,frame)=>{
    const session=new DrivingSession('standard',track),clock=new PhysicsClock(session);
    session.car.reset(72);
    session.started=true;
    session.resetPresentation();
    let last=null,raw=null,bare=0,carried=0,view;
    for(let i=0;i<80;i++){
      // Even a 60 Hz panel has variable JS dispatch latency.
      const seconds=1/hz+[.0004,-.0007,.0013,-.001][i%4];
      clock.advance(seconds,{axis:0,throttle:.39});
      if(!frame)continue;
      const s=session.state;
      view=displayPose(session,clock.remainder);
      if(last) {
        const error=(x,y,z,w)=>Math.abs(Math.hypot(x-z,y-w)/seconds-s.speed);
        carried=Math.max(carried,error(view.state.x,view.state.y,last.x,last.y));
        bare=Math.max(bare,error(s.x,s.y,raw.x,raw.y));
      }
      assert.ok(view.dt>=0 && view.dt<=DT && Math.abs(view.rig.yaw-s.heading)<.03);
      assert.ok(view.rig.pull>=0&&view.rig.pull<=1);
      assert.ok(Math.abs(view.pose.d-session.pose.d)<.4);
      last={x:view.state.x,y:view.state.y};raw={x:s.x,y:s.y};
    }
    if(frame){
      console.log('MOTION',JSON.stringify({hz,bare,carried}));
      assert.ok(carried<.45 && carried<.1*bare);
    }
    const s=session.state;
    return [session.distance,s.heading,s.x,s.y,s.rpm,s.time,session.rig.yaw,session.rig.pull,...s.wheels.map(w=>w.rotation)];
  };
  for(const hz of [30,60,90,144]) assert.deepEqual(simulate(hz,true),simulate(hz,false));
});

test('显示位置 · 静止、暂停后重绘、墙面接触、跨圈与超长帧',()=>{
  const session=new DrivingSession('standard',venue('monza'));
  assert.equal(displayPose(session,1).state,session.state);
  session.car.reset(66);
  session.started=true;
  session.resetPresentation();
  const p=session.track.at(-.12);
  session.pose=p;
  Object.assign(session.state,{x:p.x,y:p.y,heading:p.heading});
  const view=displayPose(session,.5);
  assert.equal(view.dt,DT);
  assert.ok(view.pose.d>=0 && view.pose.d<.3);
  assert.equal(displayPose(session,0).state,session.state);
  session.nearWall=true;
  assert.equal(displayPose(session,DT).pose,p);
  session.nearWall=false;
  session.impact={time:session.state.time};
  assert.equal(displayPose(session,DT).dt,0);
});
