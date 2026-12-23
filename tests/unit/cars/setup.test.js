import test from 'node:test';
import assert from 'node:assert/strict';
import {garage,packages,blueFinish,hasBlueFinish,paintKey} from '../../../src/cars/garage.js';
import {presets,baseline,planFor,prepareCar,saveTune,loadTune,fields,groups} from '../../../src/cars/setup.js';
import {FormulaCar} from '../../../src/physics/vehicle.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {venue} from '../../../src/circuits/venues.js';

test('原厂值无损往返，八车各预设都改变实际气动力或机械响应',()=>{
  assert.equal(garage.length,8);
  assert.deepEqual(groups.flatMap(g=>g.keys).sort(),Object.keys(fields).sort());
  const aero=new Set();
  for(const car of garage){
    const stock=new FormulaCar({model:car.model,speed:58,setup:car.setup,brakeBias:car.bias});
    const s=stock.step();
    aero.add(s.dragX);
    for(const name of Object.keys(presets)){
      const variant=prepareCar(car,planFor(car,name));
      const model=new FormulaCar({model:car.model,speed:58,setup:variant.setup,brakeBias:variant.bias});
      const q=model.step();
      if(name==='stock'){
        assert.equal(variant,car);assert.deepEqual(model.setup,stock.setup);
      }else assert.equal(variant.custom,true);
      if(name==='grip')assert.ok(q.downforce>s.downforce);
      if(name==='speed')assert.ok(q.dragX<s.dragX);
      if(name==='stable')assert.ok(model.brakeBias>stock.brakeBias&&q.setup.engineBrake<s.setup.engineBrake);
      if(name==='kerbs')assert.ok(q.setup.rideFront>s.setup.rideFront&&q.setup.spring<s.setup.spring);
    }
  }
  assert.equal(aero.size,8);
});

test('27 号第二款涂装沿用旧车位，布局与调校保持一致',()=>{
  const [stock]=garage;
  const alternate={...stock,...blueFinish};
  assert.notEqual(stock.paint,alternate.paint);
  assert.equal(alternate.model,stock.model);
  assert.equal(alternate.setup,stock.setup);
  for(const [value,expected] of [['orange',true],['blue',true],['silver',false],[null,false]]){
    assert.equal(hasBlueFinish({getItem(key){assert.equal(key,paintKey);return value;}}),expected);
  }
  assert.equal(hasBlueFinish({getItem(){throw Error('no storage');}}),false);
});

test('GZone 快捷调校只改变设定，沿用冰川银和 SF-26 动力',()=>{
  const car=garage[0];
  assert.equal(car.model,'apex');assert.equal(car.titanium,true);
  assert.equal(packages.length,6);
  const set=new Set();
  for(const sheet of packages){
    const tuned=prepareCar(car,baseline(sheet));
    assert.equal(tuned.paint,car.paint);assert.equal(tuned.model,car.model);
    assert.equal(tuned.bias,sheet.bias);
    for(const [key,v] of Object.entries(sheet.setup))assert.equal(tuned.setup[key],v);
    set.add(JSON.stringify([tuned.setup,tuned.bias]));
  }
  assert.equal(set.size,6);
});

test('轻油软胎和长距离设置进入同一台车的质量、抓地与重开状态',()=>{
  const base=garage[0],t=venue('spa');
  const fast=prepareCar(base,planFor(base,'qualifying'));
  const race=prepareCar(base,{compound:2,fuel:62});
  const a=new DrivingSession('manual',t,fast),b=new DrivingSession('manual',t,race);
  assert.equal(a.state.mass,778);
  assert.equal(b.state.mass,832);
  assert.equal(a.state.compound,'soft');
  assert.equal(b.state.compound,'hard');
  assert.ok(a.state.wheels[0].tireGrip>b.state.wheels[0].tireGrip);
  a.step({throttle:1});a.restart();
  assert.equal(a.state.fuel,8);
  assert.equal(a.state.compound,'soft');
  assert.equal(fast.modifiedChassis,false);
});

test('调校随车和赛道读取，坏数据独立回退，重启与恢复不改变调校',()=>{
  const store=new Map();
  const db={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)};
  const car=garage[4],t=venue('spa');
  const plan={...planFor(car,'speed'),bias:57.4,rideFront:38,toeRear:.11,untrusted:true};
  saveTune(car,t,plan,db);
  assert.deepEqual(loadTune(garage[0],t,db),baseline(garage[0]));
  assert.deepEqual(loadTune(car,{id:'monza'},db),baseline(car));
  const v=prepareCar(car,loadTune(car,t,db));
  const g=new DrivingSession('standard',t,v);
  g.restart();g.recover();
  assert.equal(g.car.brakeBias,.574);assert.equal(g.state.setup.rideFront,.038);
  assert.equal(g.state.setup.toeRear,.11);
  assert.equal(g.state.setup.rearWing,plan.rearWing/100);
  assert.ok(!Object.hasOwn(v.setup,'untrusted'));
  const [id]=store.keys();
  db.setItem(id,'{"rearWing":-1,"bias":59.1}');
  assert.equal(loadTune(car,t,db).rearWing,baseline(car).rearWing);
  assert.equal(loadTune(car,t,db).bias,59.1);
  saveTune(car,t,baseline(car),db);
  assert.equal(store.size,0);
  assert.equal(saveTune(car,t,plan,{}),false);
});
