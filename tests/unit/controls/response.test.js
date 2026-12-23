import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DrivingSession} from '../../../src/driving/session.js';
import {DT,rackTravel} from '../../../src/physics/spec.js';
import {PhysicsClock} from '../../../src/physics/clock.js';
import {GamepadDriver} from '../../../src/controls/gamepad.js';
import {driverProfile,setDriver} from '../../../src/controls/preferences.js';
import {venue} from '../../../src/circuits/venues.js';

function controller() {
  const driver=new GamepadDriver();
  const pad={id:'Standard',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({value:0}))};
  return (x,rt=0,lt=0)=>{
    pad.axes[0]=-x;
    pad.buttons[7].value=rt;
    pad.buttons[6].value=lt;
    return {...driver.read(pad),axis:null,hardware:driver.visual};
  };
}

function start(speed,response,mode='standard',track) {
  const game=new DrivingSession(mode,track);
  game.car.reset(speed);
  setDriver(game,driverProfile({mode,response}));
  game.started=true;
  return game;
}

test('控制响应 · 同车同速左右换向，比较前轮转角、横向加速度与反打时延',()=>{
  for(const speed of [18,40,62,82]){
    function sample(response){
      const g=start(speed,response),pad=controller();
      let first=0,cross=0,peak=0,onset=0,release=0,deflection=0;
      for(let i=0;i<136;i++){
        const x=i<36?.38:i<76?-.38:0;
        const before=g.state.steerAngle,ay=g.state.ay;
        g.step(pad(x,.22));
        assert.equal(g.lastCommand.x,-x);
        assert.equal(g.lastCommand.rt,.22);
        const s=g.state,turn=s.steerAngle;
        const rate=Math.abs(turn-before)/DT;
        if(i===0)first=rate;
        if(i<26)onset=Math.max(onset,Math.abs(s.ay-ay)/DT);
        if(i===35)deflection=turn;
        if(i>=36 && turn<0 && !cross)cross=(i-35)*DT;
        if(i>=76 && Math.abs(turn)<.0001 && !release)release=(i-75)*DT;
        peak=Math.max(peak,rate);
      }
      assert.ok(!g.hits && !g.invalid && Math.abs(g.state.steerAngle)<.0001);
      return {first,peak,onset,crossMs:cross*1000,releaseMs:release*1000,angleDeg:deflection*180/Math.PI};
    }
    const direct=sample('direct'),smooth=sample('smooth');
    const row=JSON.stringify({kmh:Math.round(speed*3.6),direct,smooth},(_,v)=>typeof v==='number'?+v.toFixed(3):v);
    console.log('RESPONSE',row);
    assert.ok(smooth.first>0 && smooth.first<direct.first*.7,row);
    assert.ok(smooth.onset<direct.onset*.85,row);
    assert.ok(smooth.angleDeg>direct.angleDeg*.7 && smooth.angleDeg<=direct.angleDeg*1.02,row);
    assert.ok(smooth.crossMs>0 && smooth.crossMs<75 && smooth.releaseMs>0 && smooth.releaseMs<165,row);
  }
});

test('控制响应 · 满舵与转向幅度、松手回中、快速制动、复位清除残留',()=>{
  for(const response of ['direct','smooth']){
    const g=new DrivingSession('manual'),pad=controller();
    g.response=response;g.setSteering(1.2);
    for(let i=0;i<120;i++)g.step(pad(1));
    assert.equal(g.state.steerAngle,rackTravel(g.state));
    for(let i=0;i<80;i++)g.step(pad(0));
    assert.equal(g.state.steerAngle,0);
    for(let i=0;i<40;i++)g.step(pad(.25,1));
    const gas=g.state.throttle;
    assert.ok(gas>.97);
    for(let i=0;i<20;i++)g.step(pad(0,0,1));
    assert.ok(g.state.brake>.98 && g.state.throttle<.11);
    g.recover();
    assert.equal(g.rack,0);assert.equal(g.rackRate,0);
    assert.equal(g.state.steerAngle,0);
    assert.equal(g.response,response);
  }
});

test('控制响应 · 同样的按键时长在 30/60/120 Hz 下得到相同轨迹',()=>{
  function drive(hz){
    const g=start(47,'smooth'),clock=new PhysicsClock(g);
    for(const axis of [1,0,-1,0,0])for(let i=0;i<hz/10;i++)clock.advance(1/hz,{axis,throttle:.4});
    return [g.pose.offset,g.state.steerAngle,g.state.heading,g.state.yawRate,g.state.rpm];
  }
  assert.deepEqual(drive(30),drive(120));
  assert.deepEqual(drive(60),drive(120));
});

test('控制响应 · 摇杆死区边界不切换到键盘，不因轻微漂移丢掉直道辅助',()=>{
  const a=start(44,'smooth','beginner'),b=start(44,'smooth','beginner');
  const left=controller(),right=controller();
  for(let i=0;i<780;i++){
    a.step(left(i%2?.084:-.079,.63));
    b.step(right(0,.63));
  }
  assert.ok(Math.abs(a.pose.offset-b.pose.offset)<.035);
  assert.ok(Math.abs(a.pose.offset)>1);
  assert.ok(Math.abs(a.pose.offset-a.line.at(a.pose.d).offset)<.8);
});

test('控制响应 · 松开方向后在长直道柔和回线，制动点前完成修正',()=>{
  const track=venue('monza');
  for(const speed of [39,62,78])for(const keys of [false,true]){
    function sample(response) {
      const g=start(speed,response,'beginner',track),pad=controller(),d=136;
      // A parallel car 2.6 m to the inside of the intended approach.
      const ref=g.line.at(d),p=track.at(d,ref.offset-2.6);
      Object.assign(g.state,{x:p.x,y:p.y,heading:ref.direction});
      g.pose=p;g.resetPresentation();
      let lateral=0,jerk=0,peak=0;
      for(let i=0;i<660;i++){
        const ay=g.state.ay;
        g.step(keys?{axis:0,throttle:.45}:pad(0,.45));
        if(i<135){
          lateral=Math.max(lateral,Math.abs(g.state.ay));
          jerk=Math.max(jerk,Math.abs(g.state.ay-ay)/DT);
        }
        peak=Math.max(peak,g.pose.offset-g.line.at(g.pose.d).offset);
      }
      assert.ok(!g.hits && !g.invalid);
      return {lateral,jerk,peak,error:Math.abs(g.pose.offset-g.line.at(g.pose.d).offset)};
    }
    const direct=sample('direct'),smooth=sample('smooth');
    const report=JSON.stringify({speed,keys,direct,smooth},(_,v)=>typeof v==='number'?+v.toFixed(3):v);
    console.log('REJOIN',report);
    assert.ok(smooth.lateral<direct.lateral*.8 && smooth.jerk<direct.jerk*.8,report);
    assert.ok(smooth.peak<.65 && smooth.error<.36,report);
  }
});

test('控制响应 · 红牛环、斯帕和蒙扎入门，用半幅模拟摇杆跑完整圈',()=>{
  for(const id of ['spielberg','spa','monza']){
    const g=new DrivingSession('beginner',venue(id)),pad=controller();
    let n=0,err=0,peak=0;
    while(!g.last && !g.hits && !g.invalid && g.elapsed<230){
      const turn=g.track.next(g.pose.d),gap=g.track.gap(g.pose.d,turn);
      const x=gap<g.state.speed*.7?turn.side*.5:0;
      const cmd=pad(x,1);
      for(let j=0;j<4;j++)g.step(cmd);
      if(g.pose.d<80)continue;
      const delta=Math.abs(g.pose.offset-g.line.at(g.pose.d).offset);
      peak=Math.max(peak,delta);err+=delta;n++;
    }
    const report={id,lap:g.last,hit:g.hits,d:g.pose.d,peak,mean:err/n};
    console.log('STICK',JSON.stringify(report));
    assert.ok(g.last?.valid && !g.hits && err/n<1.1,JSON.stringify(report));
  }
});
