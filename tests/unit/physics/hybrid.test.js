import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT } from '../../../src/index.js';

function run(car, seconds, input = {}, road = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) car.step(input, road);
  return car.state;
}

function balance(s, initial) {
  const change = s.charge * 4e6 - initial * 4e6;
  const accounted = s.ersIn + s.ersExhaustLap - s.ersOut;
  assert.ok(Math.abs(change - accounted) < .001, '电池能量变化应等于实际回收减去放电');
  assert.ok(s.charge >= 0 && s.charge <= 1);
  assert.ok(s.ersIn <= 2e6 && s.ersOut <= 4e6);
  assert.ok(Math.abs(s.ersPower) <= 120000 + 1e-6);
}

test('电池不会在静止时自动补满，静止发车在 100 km/h 之前不部署', () => {
  const car = new FormulaCar({ charge:.4 });
  const s = run(car, 1);
  assert.equal(s.charge, .4);
  assert.equal(s.exhaustRecovery, 0);
  while (s.speed < 100 / 3.6 && s.time < 10) {
    car.step({ throttle:1, overtake:true });
    assert.equal(s.ersOut, 0);
  }
  run(car, .5, { throttle:1, overtake:true });
  assert.ok(s.ersOut > 0);
  balance(s, .4);
});

test('低电量自动保留储备，超车按键可调用；手动部署强度能改变加速', () => {
  function sprint(input, charge=.5) {
    const car = new FormulaCar({ speed:54, charge, assists:{ ers:true } });
    const s = run(car, .32, { throttle:1, ...input });
    assert.ok(s.ersExhaustLap > 0 && s.enginePower > 0);
    balance(s, charge);
    return s;
  }
  const reserve = sprint({}, .06), pass = sprint({ overtake:true, ers:'off' }, .06);
  assert.equal(reserve.ersOut, 0);
  assert.equal(pass.ersMode, 'overtake');
  assert.ok(pass.ersOut > 0 && pass.speed > reserve.speed);
  const off = sprint({ ers:'off' }), medium = sprint({ ers:'medium' }), hot = sprint({ ers:'hotlap' });
  assert.ok(off.speed < medium.speed && medium.speed < hot.speed);
  assert.ok(off.ersOut === 0 && hot.ersOut > medium.ersOut && medium.ersOut > 0);
});

test('长直道触发单圈放电上限，过线只重置额度，实际电量连续', () => {
  const car = new FormulaCar({ speed:85 });
  const input = { throttle:1, overtake:true };
  const s = run(car, 39, input);
  balance(s, 1);
  assert.ok(s.ersOut > 4e6 - 1 && s.charge > 0);
  const previous = s.charge;
  car.step(input, { lap:s.lap + 1 });
  assert.ok(s.ersOut > 0 && s.ersOut < 600);
  balance(s, previous);
});

test('后轴回收分担实际制动，满电时改由摩擦制动承担，前轮不回收', () => {
  const stop = charge => run(new FormulaCar({ speed:65, charge }), .35, { brake:.36 });
  const empty = stop(0), full = stop(1);
  balance(empty, 0);
  assert.equal(full.ersIn, 0);
  assert.ok(empty.ersIn > 0 && empty.ersPower < 0);
  assert.equal(empty.wheels[0].regenTorque, 0);
  const rear = empty.wheels[2];
  assert.ok(rear.regenTorque > 0 && rear.brakeTemp < full.wheels[2].brakeTemp);
  assert.ok(Math.abs(rear.regenTorque + rear.frictionTorque - rear.brakeTorque) < 1e-8);
  assert.ok(Math.abs(empty.speed - full.speed) < .05, '不能重复施加再生制动力');
});

test('持续带刹运行，排气回收不占用每圈 2 MJ 的制动回收额度', () => {
  const car = new FormulaCar({ speed:60, charge:0 });
  const s = run(car, 33, { throttle:1, brake:.1, ers:'off' });
  balance(s, 0);
  assert.ok(s.ersIn > 2e6 - 1 && s.ersExhaustLap > 0);
  assert.equal(s.wheels[2].regenTorque, 0);
  assert.ok(s.wheels[2].frictionTorque > 0);
});

test('燃油质量跟随实际流量减少，燃尽后不再输出驱动功率', () => {
  const car = new FormulaCar({ speed:48, fuel:.006 });
  let used = 0;
  for (let i=0; i<1/DT; i++) {
    const s = car.step({ throttle:1, overtake:true });
    used += s.fuelFlow * DT;
    assert.ok(s.fuelFlow * 3600 <= 100 + 1e-8);
    assert.ok(Math.abs(s.mass - (800.006 - used)) < 1e-8);
  }
  assert.equal(car.state.fuel, 0);
  assert.equal(car.state.ersPower, 0);
  assert.equal(car.state.enginePower, 0);
});

test('过热降低输出并累积损坏，跟车和小散热器减弱冷却', () => {
  const options = { speed:61, engineTemp:142 };
  const air = new FormulaCar(options);
  const tow = new FormulaCar(options);
  const small = new FormulaCar({ ...options, setup:{ radiator:.5 } });
  const input = { throttle:.72, ers:'off' };
  const normal = run(new FormulaCar({ speed:61 }), .25, input);
  const s = run(air, .25, input);
  assert.ok(s.enginePower < normal.enginePower && s.damage.engine > 0);
  run(tow, .25, input, { leader:{ gap:3, offset:0 } });
  run(small, .25, input);
  assert.ok(s.engineTemp < tow.state.engineTemp && s.engineTemp < small.state.engineTemp);
  const before = s.engineTemp, damage = s.damage.engine;
  run(air, 2, {}, { airTemp:12 });
  assert.ok(s.engineTemp < before && s.damage.engine >= damage);
});

test('差速器对分离路面重新分配扭矩，发动机制动改变松油门滑行', () => {
  const split = diffPower => run(new FormulaCar({
    speed:17, setup:{ diffPower }, assists:{ traction:'off' }
  }), .2, { throttle:.7 }, { grip:[1,1,.35,1] });
  const open = split(0), coupled = split(1.4);
  console.log('Split drive',open.diffTorque,coupled.diffTorque,open.rpm,coupled.rpm);
  assert.ok(Math.abs(open.diffTorque) === 0 && coupled.diffTorque > 0);
  assert.ok(coupled.wheels[3].driveTorque > coupled.wheels[2].driveTorque);
  const coast = engineBrake => run(new FormulaCar({ speed:48, setup:{ engineBrake } }), .5);
  assert.ok(coast(1.4).speed < coast(.5).speed);
});
