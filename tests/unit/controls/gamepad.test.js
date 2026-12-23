import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GamepadDriver,stickDefaults,stickCurves,stickDeadzones,stickOutput } from '../../../src/controls/gamepad.js';

const neutral = {
  drs:false, overtake:false,
  steer: 0, throttle: 0, brake: 0, upshift: false, downshift: false, connected: false,
};

function pad({ axis = 0, lt = 0, rt = 0, lb = 0, rb = 0, ...overrides } = {}) {
  return {
    index: 0, id: 'simulated', connected: true, mapping: 'standard',
    axes: [axis, 0, 0, 0],
    buttons: [0, 0, 0, 0, lb, rb, lt, rt, ...Array(9).fill(0)]
      .map(value => ({ pressed: value >= 0.5, value })),
    ...overrides,
  };
}

test('手柄 · 漂移死区内完全归零，左右对称，方向与车体坐标一致', () => {
  const driver = new GamepadDriver();
  for (const axis of [-.08,-.079,-.05,0,.05,.079,.08]) {
    assert.deepEqual(driver.read(pad({ axis, lt: 0.01, rt: 0.001 })), { ...neutral, connected: true });
  }
  const steer = axis => driver.read(pad({ axis })).steer;
  assert.equal(steer(-1), 1);
  assert.equal(steer(1), -1);
  for (let i = 9; i <= 100; i++) {
    const u = i / 100;
    assert.equal(steer(u), -steer(-u));
    assert.ok(steer(-u) > steer(-(i - 1) / 100));
  }
});

test('手柄 · 轻推放缓，满舵、原始摇杆和踏板不变，推荐值与全部预览一致',()=>{
  const driver=new GamepadDriver(),old=new GamepadDriver({steerDeadzone:.05,steerExponent:1.4});
  assert.deepEqual(stickDefaults,{deadzone:.08,steeringCurve:1.65});
  for(const axis of [.07,.1,.2,.25,.38,.5,.75,1]){
    const sample=pad({axis,lt:.38,rt:.62});
    const a=old.read(sample),b=driver.read(sample);
    console.log('PAD input curve',axis,Math.abs(a.steer).toFixed(4),Math.abs(b.steer).toFixed(4));
    if(axis<1)assert.ok(Math.abs(b.steer)<Math.abs(a.steer));
    else assert.equal(b.steer,a.steer);
    assert.equal(a.throttle,b.throttle);assert.equal(a.brake,b.brake);
    assert.deepEqual(driver.visual,old.visual);
  }
  for(const deadzone of stickDeadzones)for(const steeringCurve of Object.keys(stickCurves).map(Number)){
    const profile={deadzone,steeringCurve};
    driver.configure(profile);
    for(const axis of [-1,-.5,-deadzone,0,deadzone,.25,.5,1]){
      const sample=driver.read(pad({axis}));
      assert.equal(Math.abs(-sample.steer-stickOutput(axis,profile)),0);
    }
  }
});

test('手柄 · 两支扳机独立保留模拟量，并支持自定义响应曲线', () => {
  const linear = new GamepadDriver({ triggerDeadzone: 0, steerDeadzone: 0, steerExponent: 1 });
  for (let i = 0; i <= 255; i++) {
    const x = i / 255;
    const sample = linear.read(pad({ axis: -x, lt: x, rt: 1 - x }));
    assert.equal(sample.steer, x);
    assert.equal(sample.brake, x);
    assert.equal(sample.throttle, 1 - x);
  }
  const custom = new GamepadDriver({
    steerDeadzone: 0.125, triggerDeadzone: 0.125, steerExponent: 2, throttleExponent: 3,
  });
  assert.deepEqual(custom.read(pad({ axis: 0.5625, lt: 0.5625, rt: 0.5625 })), {
    ...neutral, connected: true, steer: -0.25, brake: 0.5, throttle: 0.125,
  });
});

test('手柄 · 菜单与可视化保留左右摇杆、扳机原始量和肩键状态，断开时清空',()=>{
  const driver=new GamepadDriver();
  const p=pad({axes:[.45,-.88,.2,.73],rt:.35,lt:.5,lb:1});
  const controls=driver.read(p);
  assert.ok(Math.abs(controls.steer)<.45);
  assert.deepEqual(driver.visual,{x:.45,y:-.88,rx:.2,ry:.73,lt:.5,rt:.35,buttons:16});
  assert.equal(driver.fresh,true);
  assert.equal(driver.read(p).downshift,false);
  assert.equal(driver.fresh,false);
  driver.read(null);
  assert.equal(driver.visual,null);
});

test('手柄 · 换挡只在按下时触发，按住、临界抖动或双肩键冲突均不重复触发', () => {
  const driver = new GamepadDriver();
  driver.read(pad());
  const sequence = [0.6, 1, 1, 0.49, 0.6, 0.37, 0.32, 0.48, 0.9];
  assert.deepEqual(sequence.map(rb => driver.read(pad({ rb })).upshift),
    [true, false, false, false, false, false, false, false, true]);
  driver.read(pad());
  assert.deepEqual(driver.read(pad({ rb: 1, lb: 1 })), { ...neutral, connected: true });
  assert.equal(driver.read(pad({ lb: 1 })).downshift, false);
  driver.read(pad());
  assert.equal(driver.read(pad({ lb: 1 })).downshift, true);
});

test('手柄 · 失联或映射不受支持时释放油门，重连时忽略已按住的肩键', () => {
  const driver = new GamepadDriver();
  for (const invalid of [null, undefined, pad({ connected: false }), pad({ mapping: '' }), pad({ buttons: [] })]) {
    assert.equal(driver.read(pad({ rt: 1 })).throttle, 1);
    assert.deepEqual(driver.read(invalid), neutral);
    assert.equal(driver.read(pad({ rb: 1 })).upshift, false);
    driver.read(pad());
    assert.equal(driver.read(pad({ rb: 1 })).upshift, true);
  }
  driver.read(pad());
  assert.equal(driver.read(pad({ rb: 1, id: 'replacement' })).upshift, false);
});

test('手柄 · 异常读数不会传递到车身，非法调校会被拒绝', () => {
  const driver = new GamepadDriver();
  assert.deepEqual(driver.read(pad({ axis: NaN, lt: -0.1, rt: Infinity })), { ...neutral, connected: true });
  assert.equal(driver.read(pad({ rt: 1.02 })).throttle, 1);
  for (const settings of [
    { steerDeadzone: 1 }, { triggerDeadzone: -0.01 }, { steerExponent: 0 },
    { brakeExponent: NaN }, { throttleExponent: Infinity },
  ]) assert.throws(() => new GamepadDriver(settings), RangeError);
});

test('手柄 · 轮询能识别空槽和指定手柄，权限受限或 API 缺失时安全归零', () => {
  const driver = new GamepadDriver();
  const pads = [null, pad({ index: 1, rt: 1 })];
  const source = { getGamepads: () => pads };
  assert.equal(driver.poll(undefined, source).throttle, 1);
  pads[0] = pad({ lt: 1 });
  assert.equal(driver.poll(undefined, source).throttle, 1);
  assert.equal(driver.poll(0, source).brake, 1);
  pads[0] = null;
  assert.deepEqual(driver.poll(0, source), neutral);
  assert.deepEqual(driver.poll(0, {}), neutral);
  assert.deepEqual(driver.poll(0, { getGamepads() { throw new DOMException('', 'SecurityError'); } }), neutral);
});
