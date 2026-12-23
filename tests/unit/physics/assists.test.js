import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, entrySpeed } from '../../../src/index.js';

function approachCorner(braking, { speed=65, distance=210, radius=45, grip=1, abs=true }={}) {
  const car=new FormulaCar({speed, assists:{braking,abs,traction:'full'}});
  const s=car.state;
  let firstBrake=0;
  while (s.distance < distance && s.time < 20) {
    car.step({throttle:1}, {grip, corners:[{radius, distance:distance-s.distance}]});
    if (s.aids.autoBrake && !firstBrake) firstBrake=distance-s.distance;
  }
  assert.ok(s.distance>=distance);
  assert.equal(s.heading,0);
  return { speed:s.speed, firstBrake, target:entrySpeed(radius,grip) };
}

test('单开 ABS 不替驾驶员刹车，三档弯前辅助产生不同的入弯速度', () => {
  const off=approachCorner('off'), medium=approachCorner('medium'), full=approachCorner('full');
  console.log('弯前辅助实测 | 起点 234 km/h，前方 210 m，弯道半径 45 m。关闭 / 中等 / 强，入弯 km/h',
    [off,medium,full].map(result=>(3.6*result.speed).toFixed(1)));
  assert.equal(off.firstBrake,0);
  assert.ok(off.speed>65 && full.firstBrake>0 && full.firstBrake<210);
  assert.ok(off.speed > medium.speed && medium.speed > full.speed);
  assert.ok(Math.abs(full.speed-full.target)<1);
  assert.ok(approachCorner('full',{abs:false}).speed < 32);
});

test('较急的弯提前减速，低抓地入弯更慢，路段太短时不会强制修改车速', () => {
  const tight=approachCorner('full',{radius:30}), wide=approachCorner('full',{radius:90});
  assert.ok(tight.firstBrake>wide.firstBrake && tight.speed<wide.speed);
  const wet=approachCorner('full',{grip:.65,distance:350});
  assert.ok(wet.speed<approachCorner('full').speed && Math.abs(wet.speed-wet.target)<1);
  const late=approachCorner('full',{distance:12});
  assert.ok(late.speed>50 && late.speed>late.target);
});

test('连续弯选最受限的速度，忽略已通过的弯；驾驶员可以踩得更重', () => {
  const c=new FormulaCar({speed:50,assists:'beginner'});
  const corners=[{distance:10,radius:180},{distance:38,radius:32},{distance:-1,radius:3}];
  const target=c.step({}, {corners}).aids.targetSpeed;
  assert.ok(target<40 && target>entrySpeed(32));
  for(let i=0;i<20;i++) c.step({brake:1},{corners:[{distance:75,radius:32}]});
  assert.equal(c.state.brake,1);
  assert.ok(c.state.aids.autoBrake<1);
  const {aids}=c.step({throttle:.5});
  assert.equal(aids.autoBrake,0);
  assert.equal(aids.throttleLimit,1);
  assert.equal(aids.targetSpeed,null);
});

test('牵引力控制有三种强度，辅助减小后轮驱动扭矩而不提高轮胎抓地系数', () => {
  const data=['off','medium','full'].map(traction=>{
    const car=new FormulaCar({speed:10,assists:{traction}});
    let slip=0,active=false;
    for(let i=0;i<160;i++) {
      const s=car.step({throttle:1});
      slip+=s.wheels[2].slip;
      active ||= s.aids.tcActive;
      assert.equal(s.wheels[2].grip,1);
    }
    return {slip,active};
  });
  assert.deepEqual(data.map(x=>x.active),[false,true,true]);
  assert.ok(data[0].slip>data[1].slip && data[1].slip>data[2].slip);
});