import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DT} from '../../../src/physics/spec.js';
import {ChaseRig,chaseFraming,displayPose,motionExposure} from '../../../src/graphics/chase.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {PhysicsClock} from '../../../src/physics/clock.js';
import {venue} from '../../../src/circuits/venues.js';

test('追尾 · 不同屏幕适配近景、远景、车顶和高位，距离与视野不随动态模糊切换',()=>{
  const close=chaseFraming('close',1.6),wide=chaseFraming('wide',1.6);
  assert.equal(close.back,5.38);
  assert.equal(close.fov,52.5);
  assert.ok(wide.back>close.back&&wide.height>close.height);
  assert.ok(chaseFraming('high',1.6).back>wide.back);
  assert.ok(chaseFraming('roof',1.6).back<0);
  for(const view of ['close','wide','roof','high']){
    const landscape=chaseFraming(view,16/9),portrait=chaseFraming(view,9/16);
    assert.deepEqual(chaseFraming(view,21/9),landscape);
    assert.ok(portrait.back>=landscape.back&&portrait.fov>landscape.fov);
  }
});

test('速度感 · 连续左右变向时清晰区平滑换侧，直线同速收油、换挡和超车不抽动',()=>{
  const p={heading:0,slope:0},s={heading:0,speed:65,sideslip:0,yawRate:0,ax:0,throttle:0,brake:0};
  const rig=new ChaseRig(s,p);
  const amount=motionExposure(s,'standard');
  assert.equal(rig.turn,0);
  for(const input of [{ax:10,throttle:1},{shiftRemaining:.08},{ersMode:'overtake',ersPower:120000},
      {ax:-4,throttle:0,ersPower:0}]){
    Object.assign(s,input);
    rig.step(s,p);
    assert.equal(motionExposure(s,'standard'),amount);
    assert.equal(rig.turn,0);
  }
  for(const sign of [1,-1,1,0]){
    s.yawRate=sign*.5;
    for(let n=0;n<125;n++){
      const prev=rig.turn;
      rig.step(s,p);
      assert.ok(Math.abs(rig.turn-prev)<.1&&Math.abs(rig.turn)<=1);
    }
    assert.ok(Math.abs(rig.turn-sign)<.005);
    assert.equal(motionExposure(s,'standard'),amount);
  }
  assert.equal(motionExposure({...s,brake:1},'strong'),0);
});

test('速度感 · 小屏和超宽屏都区分中速与高速，保留强度上限',()=>{
  for(const width of [720,960,1920,3440,3840]){
    for(const mode of ['standard','strong']){
      const values=[25,40,55,70,82,86,95].map(speed=>motionExposure({speed},mode,false,width));
      assert.equal(values[0],0);
      assert.ok(values.every((v,i)=>!i||v>values[i-1]));
      const maximum=Math.min(width*(mode==='strong'?.321:.218),mode==='strong'?528:352);
      assert.ok(Math.abs(values.at(-1)*width-maximum)<1e-8);
      const previous=Math.min(width*(mode==='strong'?.127:.089),mode==='strong'?154:110);
      assert.ok(values[2]*width>previous && values[4]*width>2*previous);
      assert.equal(motionExposure({speed:110},mode,false,width),values.at(-1));
    }
  }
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
      assert.ok(Math.abs(view.rig.turn)<=1);
      assert.ok(Math.abs(view.pose.d-session.pose.d)<.4);
      last={x:view.state.x,y:view.state.y};raw={x:s.x,y:s.y};
    }
    if(frame){
      console.log('MOTION',JSON.stringify({hz,bare,carried}));
      assert.ok(carried<.45 && carried<.1*bare);
    }
    const s=session.state;
    return [session.distance,s.heading,s.x,s.y,s.rpm,s.time,session.rig.yaw,session.rig.turn,...s.wheels.map(w=>w.rotation)];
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
