import test from 'node:test';
import assert from 'node:assert/strict';
import {TiltWheel,screenRoll} from '../../../src/controls/tilt.js';
import {driverProfile,readProfile,saveProfile} from '../../../src/controls/preferences.js';
import {DrivingSession} from '../../../src/driving/session.js';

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
  close(wheel.steer,12.5/15.5);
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

test('体感 · 默认死区 2.5°，转动 10° 约有 48% 输入，18° 满舵，镜头按实际角度补偿',()=>{
  const wheel=new TiltWheel();
  wheel.reset(0);
  for(const side of [-1,1]){
    for(const [degrees,expected] of [[2,0],[2.5,0],[3,.032],[5,.161],[10,.484],[15,.806],[18,1],[30,1]]){
      wheel.sample(side*degrees*rad);
      wheel.update(1);
      close(wheel.steer,side*expected,.001);
      if(degrees<22)close(wheel.roll,side*degrees*rad);
    }
  }
});

test('体感 · 暂停时修改灵敏度和死区互不干扰，保留握姿与镜头补偿',()=>{
  const wheel=new TiltWheel({tiltDeadZone:4,tiltSensitivity:100});
  wheel.sample(10*rad);
  wheel.sample(14*rad);wheel.update(1);
  close(wheel.steer,0);
  wheel.sample(19*rad);wheel.update(1);
  close(wheel.steer,5/15.5);
  wheel.configure({tiltDeadZone:4,tiltSensitivity:200});wheel.update(1);
  close(wheel.steer,10/15.5);
  wheel.configure({tiltDeadZone:6,tiltSensitivity:200});wheel.update(1);
  close(wheel.steer,6/15.5);
  close(wheel.roll,9*rad);close(wheel.center,10*rad);
  wheel.configure({tiltDeadZone:0,tiltSensitivity:50});wheel.update(1);
  close(wheel.steer,9/31);
  wheel.sample(-25*rad);wheel.update(1);
  close(wheel.steer,-1);
});

test('体感 · 单独保存手机设置，旧存档和损坏字段独立回退，保留手柄偏好',()=>{
  const storage={getItem(){return this.data;},setItem(_,v){this.data=v;}};
  const profile=driverProfile({deadzone:.12,steeringCurve:1.25});
  assert.equal(profile.tiltSensitivity,100);assert.equal(profile.tiltDeadZone,2.5);
  Object.assign(profile,{tiltSensitivity:145,tiltDeadZone:3.5});
  assert.ok(saveProfile(profile,storage));
  assert.deepEqual(readProfile(storage),profile);
  for(const value of [null,'100',0,101,205,Infinity]){
    const invalid=driverProfile({...profile,tiltSensitivity:value});
    assert.equal(invalid.tiltSensitivity,100);assert.equal(invalid.tiltDeadZone,3.5);
  }
  for(const value of [null,'2',-1,2.1,7,NaN]){
    const invalid=driverProfile({...profile,tiltDeadZone:value});
    assert.equal(invalid.tiltSensitivity,145);assert.equal(invalid.tiltDeadZone,2.5);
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
