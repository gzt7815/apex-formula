import test from 'node:test';
import assert from 'node:assert/strict';
import {TiltWheel,screenRoll} from '../src/tilt.js';
import {DrivingSession} from '../src/session.js';

const rad=Math.PI/180;
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);

test('体感 · 正反横屏、竖屏和翻转后方向一致，抬高屏幕不转向',()=>{
  for(const orientation of [0,90,-90,180,270]){
    for(const pitch of [31,65,89]){
      for(const left of [-24,0,12,26]){
        const up=Math.sin(pitch*rad);
        const x=up*Math.sin((orientation+left)*rad),y=up*Math.cos((orientation+left)*rad);
        const beta=Math.asin(y),gamma=Math.asin(-x/Math.cos(beta));
        close(screenRoll(beta/rad,gamma/rad,orientation),left*rad);
      }
    }
  }
  assert.equal(screenRoll(null,0),null);
  assert.equal(screenRoll(0,NaN),null);
  assert.equal(screenRoll(2,1),null);
});

test('体感 · 回正消除握姿偏差，抑制小晃动，正常幅度保持地平线，极限时限制画面旋转',()=>{
  const wheel=new TiltWheel();
  wheel.sample(175*rad);
  wheel.sample(176*rad);wheel.update(1);
  assert.equal(wheel.steer,0);
  wheel.sample(-170*rad);wheel.update(1);
  close(wheel.roll,15*rad);
  assert.ok(wheel.steer>.3&&wheel.steer<.6);
  wheel.sample(126*rad);wheel.update(.01);
  assert.ok(wheel.roll<15*rad&&wheel.roll>0);
  wheel.update(1);
  assert.equal(wheel.steer,-1);
  assert.ok(wheel.roll>=-31*rad&&wheel.roll<-25*rad);
  wheel.reset(126*rad);
  assert.equal(wheel.roll,0);
  assert.equal(wheel.steer,0);
  wheel.sample(145*rad);wheel.update(.1);
  wheel.sample(null);wheel.update(1);
  assert.equal(wheel.steer,0);
  assert.equal(wheel.roll,0);
});

test('体感 · 轻转 10° 约有 27% 输入，25° 满舵，灵敏度不放大镜头补偿',()=>{
  const wheel=new TiltWheel();
  wheel.reset(0);
  for(const side of [-1,1]){
    for(const [degrees,expected] of [[1.5,0],[10,.274],[25,1],[30,1]]){
      wheel.sample(side*degrees*rad);
      wheel.update(1);
      close(wheel.steer,side*expected,.001);
      if(degrees<22)close(wheel.roll,side*degrees*rad);
    }
  }
});

test('体感 · 双向连续输入驱动真实前轮，采样速率不改变响应',()=>{
  const game=new DrivingSession('standard');
  for(const direction of [1,-1]){
    const wheel=new TiltWheel(),slow=new TiltWheel();
    for(const w of [wheel,slow]){w.reset(0);w.sample(direction*14*rad);}
    for(let i=0;i<10;i++)wheel.update(.01);
    slow.update(.1);
    close(wheel.roll,slow.roll);close(wheel.steer,slow.steer);
    for(let i=0;i<96;i++)game.step({axis:null,steer:wheel.steer,tilt:true});
    assert.ok(game.state.steerAngle*direction>.09);
    assert.ok(game.state.wheels.slice(0,2).every(w=>w.steer*direction>.07));
    close(game.lastCommand.x,-wheel.steer);
  }
  assert.equal(game.started,false);
});
