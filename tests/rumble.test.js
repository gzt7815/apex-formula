import test from 'node:test';
import assert from 'node:assert/strict';
import {GamepadDriver,FormulaCar} from '../src/index.js';
import {motorLevels} from '../src/rumble.js';

const pad=motor=>({id:'test',index:0,mapping:'standard',connected:true,axes:[0],
  buttons:Array.from({length:8},()=>({value:0})),vibrationActuator:motor});
const rolling={gear:4,rpm:10500,speed:48,brake:0,throttle:.9,yawRate:0,haptics:{strong:0,weak:0}};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('震动 · 正常直线也能感到动力，换挡、重刹、路肩、锁死有区别，停车安静',()=>{
  const car=new FormulaCar({speed:40});
  for(let n=0;n<80;n++)car.step({throttle:.5});
  const levels=motorLevels(car.state,.72);
  assert.ok(levels.weak>.07);
  console.log('RUMBLE straight at half throttle, contact only / mixed',car.state.haptics,levels);
  const mix=(overrides={},shift=false)=>motorLevels({...rolling,...overrides},.72,shift);
  const cruise=mix(),brake=mix({brake:1,throttle:0}),shift=mix({},true);
  assert.ok(cruise.weak>.15&&cruise.weak>cruise.strong);
  assert.ok(brake.strong>cruise.strong&&brake.strong<shift.strong);
  assert.ok(mix({haptics:{strong:.52,weak:0}}).strong>.46);
  assert.ok(mix({haptics:{strong:0,weak:.95}}).weak>shift.strong);
  assert.deepEqual(mix({speed:0}),{weak:0,strong:0});
  const stopped=new FormulaCar();
  stopped.impact('frontWing',8);
  stopped.step({});
  const crash=motorLevels(stopped.state,.72);
  assert.ok(crash.strong>.7&&crash.weak>.45);
  assert.deepEqual(mix({throttle:0}),{weak:0,strong:0});
  assert.deepEqual(motorLevels(rolling,0),{weak:0,strong:0});
});

test('震动 · 留住两次发送之间的短冲击，跨帧换挡、零强度和拔线停振',()=>{
  const requests=[];
  const d=new GamepadDriver();
  d.read(pad({playEffect:(name,x)=>requests.push(x),reset:()=>requests.push('stop')}));
  assert.equal(d.feedback(rolling,.72,0),true);
  assert.equal(d.feedback({...rolling,haptics:{strong:1}},.72,12),false);
  assert.equal(d.feedback(rolling,.72,48),true);
  assert.equal(requests[1].strongMagnitude,.72);
  assert.equal(d.feedback({...rolling,gear:5},.72,120),true);
  assert.ok(requests[2].strongMagnitude>.5);
  assert.equal(d.feedback(rolling,0,240),false);
  assert.equal(requests[3],'stop');
  d.read(null);
  assert.equal(requests.length,4);
  assert.equal(d.rumble.status,'disconnected');
});

test('震动 · 浏览器拒绝双马达后使用 pulse，断开后迟到的回应不能启动新手柄',async()=>{
  const calls=[];
  const d=new GamepadDriver();
  const hapticActuators=[{pulse:(v,ms)=>{calls.push([v,ms]);return Promise.resolve(true);}}];
  const rejected={playEffect(){return Promise.reject(new Error('unsupported'));}};
  d.read({...pad(rejected),hapticActuators});
  assert.ok(d.rumble.test(.72));
  await settle();
  assert.deepEqual(calls,[[.72,440]]);
  assert.equal(d.rumble.status,'complete');
  d.read(null);
  assert.deepEqual(calls.at(-1),[0,0]);
  d.read({...pad(),hapticActuators});
  assert.ok(d.feedback(rolling,1,100));
  assert.ok(calls.at(-1)[0]>.2);
  d.read(null);
  const before=calls.length;
  d.read({...pad(rejected),hapticActuators});
  d.rumble.test(1);
  d.read(null);d.read(pad());
  await settle();
  assert.equal(calls.length,before);
  assert.equal(d.rumble.status,'unsupported');
  assert.equal(d.rumble.test(0),false);
});

test('震动 · 不把被中断、无回执和拒绝当成已完成，错误时避免密集重试',async()=>{
  const d=new GamepadDriver();
  let tries=0;
  for(const [result,status] of [['preempted','interrupted'],[undefined,'sent'],['complete','complete']]){
    d.read(pad({playEffect:()=>Promise.resolve(result)}));
    d.rumble.test(1);
    await settle();
    assert.equal(d.rumble.status,status);
  }
  d.read(pad({playEffect:()=>{tries++;throw Error('failed');}}));
  d.feedback(rolling,1,0);
  d.feedback(rolling,1,55);
  assert.equal(tries,1);
  assert.equal(d.rumble.status,'failed');
  d.feedback(rolling,1,2200);
  assert.equal(tries,2);
  d.read(null);
});
