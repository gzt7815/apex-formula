import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT } from '../../../src/index.js';
import { initTires } from '../../../src/physics/thermal.js';

function drive(car, seconds, input = {}, road = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) car.step(input, road);
  return car.state.wheels;
}

test('胎温、压力、磨损和配方改变实际轮胎力上限，路面系数保持不变', () => {
  const tire = options => new FormulaCar({speed: 40, ...options}).step().wheels[0];
  const fresh = tire({});
  assert.equal(fresh.tireGrip, 1);
  assert.ok(tire({compound:'soft'}).capacity > fresh.capacity);
  for (const options of [
    {compound:'hard'}, {compound:'wet'}, {tireTemp:32}, {tireTemp:160},
    {wear:.91}, {pressure:15}, {pressure:34},
  ]) {
    const w = tire(options);
    assert.equal(w.grip, fresh.grip);
    assert.ok(w.capacity < fresh.capacity);
  }
});

test('半雨胎擅长潮湿路面，全雨胎在高速深水里排水更好', () => {
  const tire = (compound, water, speed = 68) =>
    new FormulaCar({speed, compound}).step({}, {water}).wheels[0];
  const inter = tire('inter', .4);
  assert.ok(inter.capacity > tire('medium', .4).capacity);
  assert.ok(inter.capacity > tire('wet', .4).capacity);
  const wet = tire('wet', 1), slick = tire('medium', 1);
  assert.ok(wet.capacity > tire('inter', 1).capacity && wet.capacity > slick.capacity);
  assert.ok(wet.aquaplaning < slick.aquaplaning);
  assert.ok(slick.tireGrip < tire('medium', 1, 20).tireGrip);
});

test('转弯时四条轮胎独立升降温，胎肩和中部受热不同，胎压随胎体温度变化', () => {
  const car = new FormulaCar({speed:40, pressure:30});
  const start = car.state.wheels[1].pressure;
  const [fl,fr] = drive(car, .55, {steer:.72});
  assert.notEqual(fl.tireTemp, fr.tireTemp);
  assert.notEqual(fr.tempInner, fr.tempOuter);
  assert.ok(fr.tempMiddle > (fr.tempInner + fr.tempOuter) / 2);
  assert.notEqual(fr.coreTemp, fr.tireTemp);
  assert.ok(fr.pressure > start);
});

test('制动功加热刹车盘，锁死磨平胎面，停车后冷却仍保留损伤', () => {
  const abs = new FormulaCar({speed:45, assists:{abs:true}});
  const rolling = drive(abs, .6, {brake:1});
  assert.ok(rolling[0].brakeTemp > 480);
  assert.ok(rolling.every(w => w.flatSpot === 0));
  const car = new FormulaCar({speed:45, assists:{abs:false}});
  const skid = drive(car, .6, {brake:1});
  const wheel = skid.find(w => w.flatSpot > 0);
  assert.ok(wheel && wheel.wear > 0 && wheel.tireTemp > 95);
  drive(car, 5, {brake:1});
  const {flatSpot,brakeTemp} = wheel;
  drive(car, 1, {brake:1});
  assert.equal(wheel.flatSpot, flatSpot);
  assert.ok(wheel.brakeTemp < brakeTemp);
  const before = wheel.brakeTemp;
  initTires(car.state, {compound:'soft'});
  assert.equal(wheel.brakeTemp, before);
  assert.equal(wheel.flatSpot, 0);
  assert.equal(wheel.wear, 0);
});

test('过冷和过热制动盘在未达附着极限时都减少实际制动力矩', () => {
  const torque = brakeTemp => drive(new FormulaCar({speed:60, brakeTemp}), .1, {brake:.12})[0].brakeTorque;
  assert.ok(torque(40) < torque(480));
  assert.ok(torque(1350) < torque(480));
});

test('高温起泡与粗糙路面磨耗留在各自轮胎上，回到柏油后逐步甩掉草砂', () => {
  const hot = new FormulaCar({speed:32, tireTemp:156});
  const rough = drive(hot, .5, {}, {abrasion:2})[0];
  const smooth = drive(new FormulaCar({speed:32,tireTemp:156}), .5, {}, {abrasion:.5})[0];
  assert.ok(rough.blister > 0 && rough.wear > smooth.wear);
  for (const material of ['grass','gravel']) {
    const c = new FormulaCar({speed:34});
    const [w] = drive(c, .2, {}, {material});
    const dirt = w.dirt;
    assert.ok(dirt > 0);
    drive(c, .3, {}, {material:'asphalt'});
    assert.ok(w.dirt > 0 && w.dirt < dirt && w.tireGrip < 1);
  }
});
