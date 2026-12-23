import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT } from '../../../src/index.js';

function straightStop(abs, grip = 1, pressure = 1) {
  const car = new FormulaCar({speed:85, assists:{abs}});
  const s = car.state;
  let firstLock = null, peakG = 0;
  for (let i = 0; i < 15 / DT && s.speed > 0; i++) {
    car.step({brake:pressure}, {grip});
    if (!firstLock && s.wheels.some(w => w.locked)) firstLock = 3.6 * s.speed;
    peakG = Math.max(peakG, -s.ax / 9.81);
    assert.ok(s.u >= 0, '制动过程不应倒车');
    assert.ok(s.wheels.every(w => w.omega >= 0), '离合器应在后轮停转时分离');
  }
  assert.equal(s.speed, 0);
  return {firstLock, peakG, distance:s.distance};
}

test('相同干地 306 km/h 全刹，ABS 减少滑行距离，避免持续锁轮', () => {
  const without = straightStop(false), withABS = straightStop(true);
  console.log('306 km/h 全力制动，关闭和开启 ABS 的实测数据', without, withABS);
  assert.ok(without.firstLock && without.firstLock < 270);
  assert.equal(withABS.firstLock, null);
  assert.ok(withABS.distance < without.distance);
  assert.ok(withABS.peakG > 3.5 && withABS.peakG < 6.5);
});

test('低抓地全刹，含发动机制动的后轮保持滚动，停车距离增大', () => {
  const dry = straightStop(true), slick = straightStop(true, .45);
  assert.equal(slick.firstLock,null);
  assert.ok(slick.distance > 1.3 * dry.distance);
});

test('制动力不变时出现锁死，随速度减小刹车力度可延迟或避免锁死', () => {
  const constant = straightStop(false,1,.65);
  const car = new FormulaCar({speed:85, assists:{abs:false}});
  const s = car.state;
  let firstLock = 0;
  while(s.speed > 9 && s.time < 8) {
    const brake = Math.min(.65, .225 + .000115 * s.speed ** 2);
    car.step({brake});
    if (s.wheels.some(w=>w.locked)) { firstLock = s.speed*3.6; break; }
  }
  console.log('保持 65% 制动力时首次锁轮速度 km/h',constant.firstLock);
  assert.ok(constant.firstLock > 50);
  assert.ok(firstLock < constant.firstLock * .8);
});