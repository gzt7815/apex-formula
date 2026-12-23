import test from 'node:test';
import assert from 'node:assert/strict';
import {GamepadDriver,FormulaCar} from '../../../src/index.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {PhysicsClock} from '../../../src/physics/clock.js';
import {motorLevels} from '../../../src/controls/rumble.js';
import {SurfacePulse} from '../../../src/controls/surface-pulse.js';

const pad=motor=>({id:'test',index:0,mapping:'standard',connected:true,axes:[0],
  buttons:Array.from({length:8},()=>({value:0})),vibrationActuator:motor});
const rolling={gear:4,rpm:10500,speed:48,brake:0,throttle:.9,yawRate:0,haptics:{strong:0,weak:0},
  wheels:Array.from({length:4},()=>({grounded:true,material:'asphalt'}))};
const contact=(material,index=0,grounded=true)=>({...rolling,
  wheels:rolling.wheels.map((w,i)=>i===index?{material,grounded}:w)});
const kerb=contact('kerb'),grass=contact('grass',3),quiet={weak:0,strong:0};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('震动 · 低帧率下一轮只碰 1 个物理步仍启动，细草地不继承路肩重马达',()=>{
  const pulse=new SurfacePulse(),driver=new GamepadDriver(),requests=[];
  driver.read(pad({playEffect:(name,x)=>requests.push(x),reset:()=>requests.push('stop')}));
  const game={state:rolling,step(){this.state=++i===6?kerb:rolling;}};
  let i=0;
  const clock=new PhysicsClock(game);
  clock.onStep=g=>pulse.capture(g.state);
  assert.equal(clock.advance(.1),24);
  assert.equal(game.state,rolling);
  const poll=now=>driver.feedback(game.state,.8,now,pulse.sample(now));
  assert.ok(poll(10));assert.ok(requests[0].strongMagnitude>.5);
  assert.equal(poll(65),false);assert.equal(requests.length,1);
  pulse.capture(grass);assert.ok(poll(70));
  assert.ok(requests[1].strongMagnitude<requests[1].weakMagnitude);
  assert.equal(poll(115),false);assert.equal(requests.length,2);
  assert.equal(poll(136),false);assert.equal(requests[2],'stop');
  pulse.capture(contact('grass',2,false));assert.equal(poll(144),false);
  pulse.capture(grass);pulse.clear();assert.equal(poll(160),false);
  assert.equal(requests.length,3);
});

test('震动 · 连续压上路肩时短暂跳起不会反复启停，离开后脉冲及时截止',()=>{
  const pulse=new SurfacePulse(),driver=new GamepadDriver(),events=[];
  driver.read(pad({playEffect:(name,x)=>events.push(x.duration),reset:()=>events.push('stop')}));
  const tick=(now,s)=>{pulse.capture(s);driver.feedback(s,1,now,pulse.sample(now));};
  for(let t=0;t<=120;t+=12)tick(t,kerb);
  tick(132,rolling);tick(144,kerb);
  tick(156,rolling);tick(168,rolling);
  assert.deepEqual(events,[96,96,96]);
  tick(210,rolling);
  assert.equal(events.at(-1),'stop');
  tick(222,grass);
  assert.equal(events.at(-1),96);
});

test('震动 · 慢帧持续接地跨过下一次采样，已碾过的单条路肩只补短脉冲',()=>{
  const pulse=new SurfacePulse(),driver=new GamepadDriver(),events=[];
  driver.read(pad({playEffect:(name,x)=>events.push(x.duration),reset:()=>events.push('stop')}));
  const tick=(now,...states)=>{
    for(const s of states)pulse.capture(s);
    driver.feedback(states.at(-1),1,now,pulse.sample(now));
  };
  tick(0,rolling);tick(310,grass);tick(642,grass);tick(990,rolling);
  assert.ok(events[0]>332&&events[1]>348&&events[1]<=420);
  assert.equal(events[2],'stop');
  tick(1300,kerb,rolling);
  assert.equal(events[3],96);
  driver.stopFeedback();
  assert.equal(events.at(-1),'stop');
});

test('震动 · 草地接路肩不吞掉下一种马达，重复同一材质仍限频',()=>{
  for(const pair of [[kerb,grass],[grass,kerb]]){
    const pulse=new SurfacePulse(),driver=new GamepadDriver(),events=[];
    driver.read(pad({playEffect:(name,o)=>events.push(o.strongMagnitude>o.weakMagnitude),reset:()=>events.push('stop')}));
    const tick=(t,...states)=>{
      for(const s of states)pulse.capture(s);
      driver.feedback(states.at(-1),.72,t,pulse.sample(t));
    };
    tick(0,pair[0]);tick(12,pair[0]);
    tick(24,pair[1],rolling);tick(36,rolling);tick(48,rolling);
    assert.deepEqual(events,pair.map(s=>s===kerb));
    tick(95,rolling);assert.equal(events.at(-1),'stop');
  }
});

test('震动 · 极慢轮询时接地指令不断，已离开、停车或切换表面不延续旧指令',()=>{
  for(const surface of [grass,kerb]){
    const pulse=new SurfacePulse(),driver=new GamepadDriver(),events=[];
    driver.read(pad({playEffect:(name,x)=>events.push(x),reset:()=>events.push('stop')}));
    let now=0;
    const poll=(gap,...states)=>{
      now+=gap;
      for(const s of states)pulse.capture(s);
      driver.feedback(states.at(-1),.72,now,pulse.sample(now));
    };
    poll(0,rolling);
    for(const [interval,next] of [[514,490],[490,540],[540,614],[614,631],[631,653],[816,828]]){
      poll(interval,surface);
      const command=events.at(-1);
      assert.ok(command.duration>next&&command.duration<=1000);
      assert.equal(command.strongMagnitude>command.weakMagnitude,surface===kerb);
    }
    poll(2800,surface);
    assert.equal(events.at(-1).duration,1000);
    poll(12,surface===kerb?grass:kerb);
    assert.equal(events.at(-1).duration,96);
    poll(70,rolling);
    assert.equal(events.at(-1),'stop');
    poll(730,surface,rolling);
    assert.equal(events.at(-1).duration,96);
    poll(720,surface);
    assert.ok(events.at(-1).duration>720);
    poll(12,{...surface,speed:0});
    assert.equal(events.at(-1),'stop');
  }
});

test('震动 · 直道、转向、重刹、换挡、锁死、碰撞与砂石不触发，胎噪余量不串到手柄',()=>{
  const car=new FormulaCar({speed:40});
  for(let n=0;n<80;n++)car.step({throttle:.5});
  assert.deepEqual(motorLevels(car.state,.72),quiet);
  car.impact('frontWing',8);
  car.step({brake:1});
  assert.ok(car.state.haptics.strong>0);
  assert.deepEqual(motorLevels(car.state,1),quiet);
  const events={throttle:1,brake:1,rpm:14000,yawRate:2,shiftRemaining:.08,gear:5,
    impactPulse:1,floorContact:true,haptics:{strong:1,weak:1}};
  for(const material of ['asphalt','gravel','unknown',undefined]){
    const wheels=[{grounded:true,material,locked:true,spinning:true,absActive:true}];
    assert.deepEqual(motorLevels({...rolling,...events,wheels},1),quiet);
  }
  assert.deepEqual(motorLevels({...rolling,...events,wheels:undefined},1),quiet);
  assert.deepEqual(motorLevels({...grass,...events},1),motorLevels(grass,1));
});

test('震动 · 任意单轮接地就有对应震感，悬空、停车与强度为零时静默',()=>{
  for(let i=0;i<4;i++)for(const material of ['kerb','grass']){
    const s=contact(material,i),m=motorLevels(s,.72);
    assert.ok(m.weak>0&&m.strong>0&&Math.max(m.weak,m.strong)<=.72);
    assert.equal(m.strong>m.weak,material==='kerb');
    assert.deepEqual(motorLevels(contact(material,i,false),1),quiet);
    assert.deepEqual(motorLevels({...s,speed:0},1),quiet);
    assert.deepEqual(motorLevels(s,0),quiet);
  }
  const mixed=motorLevels({...rolling,wheels:[kerb.wheels[0],grass.wheels[3]]},1);
  assert.equal(mixed.strong,motorLevels(kerb,1).strong);
  assert.equal(mixed.weak,motorLevels(grass,1).weak);
});

test('震动 · 赛道按轮采样，离开立即停，限频间隔内再次压上也能触发',()=>{
  const game=new DrivingSession('standard'),d=new GamepadDriver(),requests=[];
  d.read(pad({playEffect:(name,x)=>requests.push(x),reset:()=>requests.push('stop')}));
  const sample=(distance,offset,now)=>{
    const q=game.track.at(distance,offset);
    const s=game.car.reset(40);
    Object.assign(s,{x:q.x,y:q.y,heading:q.heading});
    game.pose=game.track.project(q.x,q.y,distance);
    game.car.step({},game.sample());
    return d.feedback(s,.72,now);
  };
  const bend=game.track.bends[0].start+7,contactEdge=game.track.halfWidth(bend)-.08;
  assert.equal(sample(bend,0,0),false);
  assert.equal(sample(bend,contactEdge,10),true);
  assert.deepEqual(game.state.wheels.map(w=>w.material),['kerb','asphalt','kerb','asphalt']);
  assert.equal(sample(bend,contactEdge,16),false);
  assert.equal(sample(bend,0,22),false);
  assert.equal(sample(bend,0,28),false);
  assert.equal(requests.length,2);
  assert.equal(requests[1],'stop');
  assert.equal(sample(380,10.5,34),true);
  assert.ok(game.state.wheels.every(w=>w.material==='grass'));
  assert.ok(requests[0].strongMagnitude>requests[2].strongMagnitude);
  assert.ok(requests[0].weakMagnitude<requests[2].weakMagnitude);
  assert.equal(sample(game.track.turns[6].apex,15,40),false);
  assert.ok(game.state.wheels.every(w=>w.material==='gravel'));
  assert.equal(requests[3],'stop');
  assert.equal(d.feedback(rolling,1,200),false);
  assert.equal(requests.length,4);
  console.log('RUMBLE asphalt, kerb, asphalt, grass, gravel',requests);
});

test('震动 · 零强度、悬空、停车和断连立即停振',()=>{
  const d=new GamepadDriver(),calls=[];
  d.read({...pad(),hapticActuators:[{pulse:(v,ms)=>calls.push([v,ms])}]});
  for(const [s,gain] of [[grass,0],[contact('grass',3,false),1],[{...grass,speed:0},1]]){
    assert.equal(d.feedback(grass,1,0),true);
    assert.equal(d.feedback(s,gain,5),false);
    assert.deepEqual(calls.at(-1),[0,0]);
  }
  assert.equal(d.feedback(kerb,1,10),true);
  d.read(null);
  assert.deepEqual(calls.at(-1),[0,0]);
  assert.equal(calls.length,8);
  assert.equal(d.rumble.status,'disconnected');
});

test('震动 · 驶回柏油路后，即使双马达迟报失败也不能再发单马达脉冲',async()=>{
  const d=new GamepadDriver(),calls=[];
  d.read({...pad({playEffect:()=>Promise.reject(new Error('unsupported')),reset:()=>calls.push('stop')}),
    hapticActuators:[{pulse:()=>calls.push('pulse')}]});
  assert.equal(d.feedback(kerb,1,0),true);
  assert.equal(d.feedback(rolling,1,8),false);
  await settle();
  assert.deepEqual(calls,['stop']);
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
  assert.ok(d.feedback(grass,1,100));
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
  d.feedback(kerb,1,0);
  d.feedback(kerb,1,55);
  assert.equal(tries,1);
  assert.equal(d.rumble.status,'failed');
  d.feedback(kerb,1,2200);
  assert.equal(tries,2);
  d.read(null);
});
