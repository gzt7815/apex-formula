import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DT} from '../src/spec.js';
import {displayPose} from '../src/chase.js';
import {DrivingSession} from '../src/session.js';
import {PhysicsClock} from '../src/clock.js';
import {venue} from '../src/venues.js';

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
      assert.ok(Math.abs(view.pose.d-session.pose.d)<.4);
      last={x:view.state.x,y:view.state.y};raw={x:s.x,y:s.y};
    }
    if(frame){
      console.log('MOTION',JSON.stringify({hz,bare,carried}));
      assert.ok(carried<.45 && carried<.1*bare);
    }
    const s=session.state;
    return [session.distance,s.heading,s.x,s.y,s.rpm,s.time,session.rig.yaw,...s.wheels.map(w=>w.rotation)];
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
