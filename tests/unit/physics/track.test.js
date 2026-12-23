import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, FormulaCar, GamepadDriver, PhysicsClock, TrackSurface } from '../../../src/index.js';

function run(car,seconds,input={},road={}) {
  for (let i=0;i<Math.round(seconds/DT);i++) car.step(input,road);
  return car.state;
}

test('天气独立于车数推进，交通擦出干线，赛道分区跨起点且横向独立',()=>{
  const road=new TrackSurface({length:100,water:.1,rubber:.2});
  const twin=new TrackSurface({length:100,water:.1,rubber:.2});
  road.advance(60,{rain:1});
  for (let i=0;i<60/DT;i++) twin.advance(DT,{rain:1});
  assert.deepEqual(road.water,twin.water);
  assert.ok(road.trackTemp<32 && road.water[0]>.5 && road.rubber[0]<.2);
  const line=road.index(0,.84), outer=road.index(0,5);
  assert.equal(road.index(-1,5),road.index(99,5));
  const cars=Array.from({length:6},()=>new FormulaCar({speed:35,compound:'wet'}));
  for (let i=0;i<240;i++) {
    road.advance();
    for (const car of cars) car.step({throttle:.25},{surface:road});
  }
  assert.ok(road.water[line]<road.water[outer] && road.rubber[line]>road.rubber[outer]);
  const wet=road.water[outer];
  road.advance(120,{rain:0,sun:1});
  assert.ok(road.water[outer]<wet);
});

test('路温独立改变轮胎升温，橡胶在干地和积水中作用方向相反',()=>{
  const warmed=trackTemp=>run(new FormulaCar({speed:30,tireTemp:36}),2,{throttle:.2},{trackTemp}).wheels[0];
  const cold=warmed(10),hot=warmed(56);
  assert.ok(hot.tireTemp>cold.tireTemp && hot.tireGrip>cold.tireGrip);
  const grip=(rubber,water)=>new FormulaCar({speed:25}).step({},{rubber,water}).wheels[0].capacity;
  assert.ok(grip(1,0)>grip(0,0) && grip(1,.8)<grip(0,.8));
});

test('相同直道全刹，对比干地、积水光头胎和全雨胎的实际刹停距离',()=>{
  function stop(compound,water){
    const c=new FormulaCar({speed:64,compound});
    for(let i=0;i<20/DT && c.state.speed>0;i++) c.step({brake:1},{water});
    assert.equal(c.state.speed,0);
    return c.state.distance;
  }
  const dry=stop('medium',0), slick=stop('medium',.95), wet=stop('wet',.95);
  console.log('230.4 km/h 刹停距离 m',{dry,slick,wet});
  assert.ok(slick>wet*1.25 && wet>dry);
});

test('路肩与粗糙起伏激发悬挂，坡度与横坡作用于车身，砂石减速',()=>{
  const drive=road=>run(new FormulaCar({speed:45}),.55,{},road);
  const flat=drive({});
  assert.ok(drive({grade:.08}).speed<flat.speed && drive({grade:-.08}).speed>flat.speed);
  assert.ok(drive({bank:.07}).y>0 && drive({bank:-.07}).y<0);
  assert.ok(drive({material:'gravel'}).speed<flat.speed);
  const kerb=drive({kerb:{start:2,end:40,side:1,height:.035}});
  assert.ok(kerb.wheels[0].roadHeight>0 && kerb.wheels[1].roadHeight===0);
  assert.ok(kerb.haptics.strong>0 && Math.abs(kerb.roll)>.001);
  assert.ok(drive({roughness:.9}).wheels.some(w=>Math.abs(w.hubVelocity)>.001));
});

test('正赛检测点记录时间差，进区后不刷新，黄旗、安全车与出区撤销资格',()=>{
  const car=new FormulaCar({speed:50,assists:{drs:true}});
  function step(road){return car.step({throttle:1},road).drs;}
  const detect=(lap,gapSeconds)=>step({detection:true,lap,gapSeconds});
  const zone={drsZone:true,gapSeconds:1.2};
  detect(1,.5);
  assert.equal(step(zone),false);
  detect(2,1);
  assert.equal(step(zone),false);
  detect(2,.99);
  assert.equal(step(zone),true);
  assert.equal(step({...zone,yellow:true}),false);
  assert.equal(step(zone),false);
  step({safetyCar:true});
  detect(2,.5);
  assert.equal(step(zone),false);
  detect(3,.5);
  assert.equal(step(zone),true);
  step({});
  assert.equal(step(zone),false);
  assert.equal(step({...zone,session:'qualifying'}),true);
  assert.equal(step({...zone,drsEnabled:false,drsEligible:true}),false);
});

test('撞击损伤持续影响机翼、底板、变速箱和轮胎，换胎不能修好车身',()=>{
  const car=new FormulaCar({speed:50});
  const normal=new FormulaCar({speed:50}).step({throttle:.4});
  car.impact('frontWing',9);
  car.impact('floor',7);
  car.impact('gearbox',21);
  car.impact(0,9);
  const s=car.step({throttle:.4});
  assert.ok(s.downforce<normal.downforce && s.aeroFront<normal.aeroFront);
  assert.ok(s.enginePower===0 && s.wheels[0].tireGrip<s.wheels[1].tireGrip);
  assert.throws(()=>car.changeTires());
  run(car,7,{brake:1});
  car.changeTires({compound:'hard'});
  assert.equal(s.compound,'hard');
  assert.equal(s.wheels[0].damage,0);
  assert.ok(s.damage.floor>0 && s.damage.frontWing>0);
  assert.throws(()=>car.impact('foo',10));
  assert.throws(()=>new FormulaCar({setup:{damping:NaN}}));
});

test('手柄开翼边沿跨帧保留，超车键按住部署，振动限频且断连清除',()=>{
  const driver=new GamepadDriver();
  const car=new FormulaCar({speed:44,assists:'manual'});
  const clock=new PhysicsClock(car);
  const calls=[];
  const pad={id:'pad',index:0,mapping:'standard',axes:[0],buttons:Array.from({length:8},()=>({value:0})),
    vibrationActuator:{playEffect:(effect,args)=>calls.push([effect,args])&&Promise.resolve(),reset:()=>{calls.push('stop');}}};
  driver.read(pad);
  pad.buttons[0].value=pad.buttons[1].value=pad.buttons[7].value=1;
  clock.advance(.001,driver.read(pad));
  const sample=driver.read(pad);
  assert.equal(sample.drs,false);
  assert.equal(sample.overtake,true);
  clock.advance(.08,sample,{drsZone:true,drsEligible:true});
  assert.ok(car.state.drs && car.state.ersOut>0);
  run(car,.25,{brake:1});
  assert.ok(car.state.haptics.weak>0);
  assert.equal(driver.feedback(car.state,1,90),false);
  assert.deepEqual(calls,[]);
  car.step({}, {material:'kerb'});
  assert.equal(driver.feedback(car.state,1,100),true);
  assert.equal(driver.feedback(car.state,1,110),false);
  assert.equal(calls[0][0],'dual-rumble');
  assert.ok(calls[0][1].weakMagnitude>0 && calls[0][1].weakMagnitude<=1);
  driver.read(null);
  assert.equal(calls[1],'stop');
  assert.equal(driver.read(pad).overtake,false);
  assert.equal(driver.read(pad).drs,false);
});
