import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT } from '../../../src/index.js';

// 只通过踏板、转向和路面制造失稳，不改写车速、轮速或偏航角速度。
function carAt(speed, overrides = {}) {
  return new FormulaCar({
    speed,
    assists: { abs: false, traction: 'off', gearbox: 'auto', braking: 'off', ...overrides },
  });
}

function drive(car, seconds, input, grip = 1) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) car.step(input, { grip });
  return car.state;
}

const sideslip = s => Math.atan2(s.v, s.u);

test('同一左弯，前轮失去抓地会往外推，后轮失去抓地会甩尾', () => {
  function corner(grip) {
    const car = carAt(34);
    const input = { steer: 0.62 };
    const s = drive(car, 0.5, input);
    const { x, y, heading } = s;
    drive(car, 0.3, input, grip);
    return {
      turn: s.heading - heading,
      // 相对进入低抓地路段时的行驶轴，向弯心横移了多少米。
      inward: (s.y - y) * Math.cos(heading) - (s.x - x) * Math.sin(heading),
      slip: sideslip(s),
    };
  }
  const dry = corner(1);
  const front = corner([0.45, 0.45, 1, 1]);
  const rear = corner([1, 1, 0.45, 0.45]);
  assert.ok(dry.turn > 0.04 && dry.inward > 0, '对照车必须确实在转弯');
  assert.ok(front.turn < 0.9 * dry.turn && front.inward < dry.inward, '前轮低抓地应扩大转弯半径');
  assert.ok(rear.turn > 1.1 * dry.turn && rear.slip < dry.slip - 0.01, '后轮低抓地应使车身向弯内转、车尾向外滑');
});

test('同样一脚刹车，高速能保持滚动，降速后会锁轮，松开能恢复', () => {
  const car = carAt(85);
  const s = car.state;
  let lockedAt = 0;
  for (let i = 0; i < 6 / DT && s.speed > 10; i++) {
    car.step({ brake: 0.65 });
    if (s.wheels.some(w => w.locked)) {
      lockedAt = s.speed;
      break;
    }
  }
  assert.ok(lockedAt > 10 && lockedAt < 70, `首次锁轮速度异常 ${lockedAt} m/s`);
  assert.ok(s.wheels.some(w => w.slip < -0.7), '锁死时轮胎圆周速度应明显低于车速');
  drive(car, 0.3, { brake: 0 });
  assert.ok(s.speed > 5 && s.wheels.every(w => Math.abs(w.slip) < 0.15), '应在车辆停下之前恢复滚动');
});

test('ABS 在全力制动时抑制锁死，保留转向能力', () => {
  const input = { brake: 1, steer: 0.45 };
  const skid = drive(carAt(32), 0.4, input);
  const rolling = drive(carAt(32, { abs: true }), 0.4, input);
  assert.ok(skid.wheels.some(w => w.locked));
  assert.ok(rolling.wheels.every(w => !w.locked));
  assert.ok(rolling.speed < 30, 'ABS 介入时仍需减速');
  assert.ok(rolling.y > skid.y + 0.05, '防抱死应让车更能跟随驾驶员向左转');
});

test('低速全油门由后轮率先空转，强牵引力控制降低持续打滑', () => {
  function accelerate(traction) {
    const car = carAt(12, { traction });
    let front = 0, rear = 0;
    for (let i = 0; i < 0.6 / DT; i++) {
      car.step({ throttle: 1 });
      const [fl, fr, rl, rr] = car.state.wheels;
      front += (Math.abs(fl.slip) + Math.abs(fr.slip)) * DT / 2;
      rear += (Math.max(0, rl.slip) + Math.max(0, rr.slip)) * DT / 2;
    }
    return { front, rear, speed: car.state.speed };
  }
  const off = accelerate('off');
  const full = accelerate('full');
  assert.ok(off.rear > 0.1 && off.rear > 2 * off.front, '应当是后轮驱动车辆');
  assert.ok(full.rear < off.rear * 0.7, '应比较整个加速过程，避免只观察某一次转速尖峰');
  assert.ok(full.speed > 14, '开辅助后车辆仍应有效加速');
});

test('出弯油门过大导致甩尾时，收油反打比继续顶油更容易恢复', () => {
  function exit(recover) {
    const car = carAt(24);
    drive(car, 0.45, { steer: 0.55 });
    const s = drive(car, 0.25, { steer: 0.55, throttle: 1 });
    const before = sideslip(s);
    const input = recover ? { steer: -0.3, throttle: 0 } : { steer: 0.55, throttle: 1 };
    drive(car, 0.28, input);
    return { before, after: sideslip(s), yaw: s.yawRate };
  }
  const push = exit(false);
  const save = exit(true);
  assert.ok(push.before < -0.025 && push.after < push.before, '持续加油应使车尾进一步往外滑');
  assert.ok(Math.abs(save.after) < Math.abs(push.after) * 0.8, '反打后车身与速度方向应更接近');
  assert.ok(Math.abs(save.yaw) < Math.abs(push.yaw), '不能以向反方向打转的方式通过测试');
});

test('左右路面抓地不同，直线刹车向抓地强的一侧偏转，换边时轨迹镜像', () => {
  const input = { brake: 0.7 };
  const left = drive(carAt(50, { abs: true }), 0.25, input, [1, 0.35, 1, 0.35]);
  const right = drive(carAt(50, { abs: true }), 0.25, input, [0.35, 1, 0.35, 1]);
  assert.ok(left.heading > 0.005 && right.heading < -0.005);
  for (const key of ['x', 'speed', 'y', 'heading', 'yawRate']) {
    const sign = key === 'x' || key === 'speed' ? 1 : -1;
    assert.ok(Math.abs(left[key] - sign * right[key]) < 1e-6, `左右互换后 ${key} 不对称`);
  }
});
