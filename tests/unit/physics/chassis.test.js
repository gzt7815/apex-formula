import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT } from '../../../src/index.js';

const car = (options = {}) => new FormulaCar({ speed: 60, ...options });
const zone = { drsZone: true, drsEligible: true };
function drive(c, ticks, input = {}, road = {}) {
  for (let i = 0; i < ticks; i++) c.step(input, road);
  return c.state;
}

test('手动 DRS 要有许可和开放区，按键切换，踩刹车收翼', () => {
  const press = { drs:true, throttle:1 };
  for (const road of [{drsZone:true}, {drsEligible:true}, {...zone, yellow:true},
    {...zone, safetyCar:true}, {...zone, drsEnabled:false}]) {
    assert.equal(car().step(press,road).drs,false);
  }
  const c = car();
  assert.equal(c.step(press,zone).drs,true);
  const open = drive(c,40,{throttle:1},zone);
  const closed = drive(car(),41,{throttle:1},zone);
  assert.ok(open.dragX < closed.dragX && open.downforce < closed.downforce);
  assert.ok(open.aeroFront > closed.aeroFront && open.speed > closed.speed);
  assert.equal(c.step(press,zone).drs,false);
  c.step({},zone);
  assert.equal(c.step(press,zone).drs,true);
  assert.equal(c.step({brake:.1},zone).drs,false);
  assert.equal(drive(c,18,{},zone).drsOpening,0);
});

test('自动 DRS 根据检测点而非实时车距开翼，驶出区域后许可失效', () => {
  const c = car({assists:{drs:true}});
  c.step({}, {lap:2, detection:true, gapSeconds:.86});
  assert.ok(c.step({throttle:1},{drsZone:true, gapSeconds:1.2}).drs);
  assert.equal(c.step({throttle:1}).drs,false);
  assert.equal(c.step({throttle:1},{drsZone:true}).drs,false);
  assert.equal(car({assists:{drs:true}, damage:{rearWing:1}}).step({throttle:1},zone).drs,false);
});

test('逆风同时增加阻力和下压力，横风改变侧向力和地板效率', () => {
  const still = car().step();
  const head = car().step({}, {windX:-12}), tail = car().step({}, {windX:12});
  assert.ok(head.dragX > still.dragX && still.dragX > tail.dragX);
  assert.ok(head.downforce > still.downforce && still.downforce > tail.downforce);
  const left = car().step({}, {windY:12}), right = car().step({}, {windY:-12});
  assert.ok(left.ay > 0 && left.ay === -right.ay);
  assert.ok(left.downforce < still.downforce && left.downforce === right.downforce);
  assert.ok(car().step({}, {airTemp:46}).downforce < still.downforce);
});

test('跟车减阻、损失前轴下压力并降低散热，横向错开可部分恢复', () => {
  const clean = car().step();
  const near = car().step({}, {leader:{gap:10, offset:0}});
  const offset = car().step({}, {leader:{gap:10, offset:2.5}});
  const far = car().step({}, {leader:{gap:65, offset:0}});
  assert.ok(near.dragX < offset.dragX && offset.dragX < clean.dragX);
  assert.ok(near.downforce < offset.downforce && offset.downforce < clean.downforce);
  assert.ok(near.aeroFront < clean.aeroFront && near.cooling < offset.cooling);
  assert.ok(far.tow < near.tow && far.dirtyAir < near.dirtyAir);
  assert.ok(far.tow / near.tow > far.dirtyAir / near.dirtyAir);
});

test('车高与翼片改变气动平衡，前后翼损伤分别使压力中心向后和向前移', () => {
  const stock = car().step();
  const high = car({setup:{rideFront:.06, rideRear:.08}}).step();
  const loaded = car({setup:{rearWing:1.3}}).step();
  assert.ok(high.downforce < stock.downforce);
  assert.ok(loaded.dragX > stock.dragX && loaded.aeroFront < stock.aeroFront);
  const front = car({damage:{frontWing:.7}}).step();
  const back = car({damage:{rearWing:.7}}).step();
  assert.ok(front.aeroFront < stock.aeroFront && back.aeroFront > stock.aeroFront);
  assert.ok(front.downforce < stock.downforce && back.downforce < stock.downforce);
  assert.ok(car({damage:{floor:.7}}).step().downforce < stock.downforce);
});

test('平路刹车点头、左转右倾，增大弹簧刚度减小压缩量', () => {
  const s = drive(car(),55,{brake:.38, steer:.25});
  assert.ok(s.pitch < 0 && s.roll > 0);
  assert.ok(s.wheels[1].travel > s.wheels[0].travel);
  const stiff = car({setup:{spring:1.6}}).state;
  const soft = car({setup:{spring:.76}}).state;
  assert.ok(soft.rideFront < stiff.rideFront && soft.rideRear < stiff.rideRear);
});

test('单轮路肩冲击先增载，离开边缘后轮胎可短暂离地，回弹后恢复接地', () => {
  const c = car({speed:22});
  const road = {height:[.048,0,0,0],material:['kerb','asphalt','asphalt','asphalt']};
  const [fl,fr] = c.step({},road).wheels;
  assert.ok(fl.load > 2 * fr.load);
  drive(c,12,{},road);
  assert.ok(fl.hubHeight > fr.hubHeight && c.state.suspension.roll > 0);
  let lost = false;
  for (let i=0;i<.2/DT;i++) {
    c.step();
    if (!fl.grounded) {
      lost = true;
      assert.equal(fl.load,0);
      assert.equal(fl.capacity,0);
      assert.equal(Math.hypot(fl.fx,fl.fy),0);
    }
  }
  assert.ok(lost);
  const s = drive(c,Math.round(2/DT));
  assert.ok(s.wheels.every(w=>w.grounded && Math.abs(w.hubHeight)<.001));
});

test('过高凸起托住底板，冲击后的阻尼响应可调，复位清空垂向运动', () => {
  function cross(damping) {
    const c = car({setup:{damping}});
    const strike = c.step({},{height:.063});
    assert.ok(strike.floorContact && strike.floorLoad > 0);
    const compression = drive(c,3,{},{height:.024}).wheels[0].travel;
    const s = c.reset(60);
    assert.equal(s.floorContact,false);
    assert.equal(s.suspension.heave,0);
    assert.ok(s.wheels.every(w=>w.hubVelocity === 0 && w.previousRoad === 0));
    return compression;
  }
  assert.ok(Math.abs(cross(.5)-cross(2)) > 1e-6);
});
