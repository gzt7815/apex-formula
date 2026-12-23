import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, DT, CAR, PhysicsClock, PRESETS } from '../../../src/index.js';
import { peakForce, tireForces } from '../../../src/physics/tires.js';

function run(car, t, input = {}, road = {}) {
  for (let i=0; i<Math.round(t/DT); i++) car.step(input, road);
  return car.state;
}

test('轮胎合力受同一摩擦椭圆约束，过峰值后衰减，载荷越大每牛顿载荷的收益越小', () => {
  const w = { front:true, capacity: peakForce(3100,1) };
  tireForces(w, 0, .11);
  const peak = w.fy;
  tireForces(w, .112, .11);
  assert.ok(w.fy < peak && w.fx > 0);
  tireForces(w, 0, .34);
  assert.ok(w.fy < peak * .9);
  for (let i = -50; i <= 50; i++) for (let j = -35; j <= 35; j++) {
    tireForces(w, i / 50, j / 50);
    assert.ok(Math.hypot(w.fx, w.fy / 1.045) <= w.capacity + 1e-9);
    assert.ok(w.fx * i + w.fy * j >= 0);
  }
  assert.ok(peakForce(4400, 1) < 2 * peakForce(2200, 1));
});

test('下压力随速度平方增长，纵横向载荷转移保持四轮总载荷', () => {
  const a = new FormulaCar({ speed:30 }), b = new FormulaCar({ speed:60 });
  assert.equal(b.state.downforce, a.state.downforce * 4);
  const s = run(b, .25, { brake:.46, steer:.3 });
  const [fl,fr,rl,rr] = s.wheels.map(w => w.load);
  assert.ok(fr > fl && rr > rl);
  assert.ok(fr + fl > rr + rl);
  assert.ok(Math.abs(fl+fr+rl+rr-s.loadMass*9.81-s.downforce)<1e-8);
  const [f,,r] = run(a,.3,{throttle:1}).wheels;
  const driven=a.state;
  const rearStatic=driven.loadMass*9.81*(1-CAR.frontFraction)+driven.downforce*(1-driven.aeroFront);
  assert.ok(r.load*2 > rearStatic+100 && r.load>f.load);
});

test('刹车平衡改变先锁的车轴，松刹后车轮继续转动', () => {
  for (const bias of [.46,.69]) {
    const c = new FormulaCar({speed:45, assists:'manual', brakeBias:bias});
    for (let i=0; i<240 && !c.state.wheels.some(w=>w.locked); i++) c.step({brake:.78});
    const [front,,rear] = c.state.wheels;
    assert.equal(front.locked, bias > .5);
    assert.equal(rear.locked, bias < .5);
    assert.ok(run(c,.4).wheels.every(w=>w.omega>0));
  }
});

test('直线全油门自动连续升至 8 挡，刹停降至 1 挡，静止不倒溜', () => {
  const c = new FormulaCar();
  const gears = new Set();
  for (let i=0; i<30/DT; i++) gears.add(c.step({ throttle:1 }).gear);
  assert.deepEqual([...gears], [1,2,3,4,5,6,7,8]);
  assert.ok(c.state.speed*3.6 > 320 && c.state.speed*3.6 < 360);
  const s = run(c, 6, {brake:1});
  assert.equal(s.gear,1);
  assert.equal(s.speed,0);
  assert.equal(s.y,0);
  assert.equal(run(c,1).speed,0);
});

test('手动挡保留挡位，允许升挡，拒绝超转降挡', () => {
  const c = new FormulaCar({ assists:'manual', speed:CAR.gearKph[1]*.94/3.6 });
  assert.equal(c.state.gear, 2);
  assert.ok(c.step({ downshift:true }).shiftRejected);
  assert.equal(c.step({ upshift:true }).gear, 3);
  assert.equal(run(c,4,{ throttle:1 }).gear,3);
  assert.ok(c.state.speed < CAR.gearKph[2]*CAR.cutRPM/CAR.shiftRPM/3.6+1);
});

test('难度可分项切换，无辅助介入时各预设车身响应相同', () => {
  const c = new FormulaCar({ assists:'beginner' });
  c.setAssists({abs:false});
  assert.deepEqual(c.assists,{...PRESETS.beginner,abs:false});
  assert.throws(()=>c.setAssists({traction:'other'}));
  assert.throws(()=>c.setAssists({automatic:true}));
  c.setAssists('advanced');
  assert.equal(c.assists,PRESETS.advanced);
  const sample = preset => run(new FormulaCar({speed:26,assists:preset}),.25,{steer:.2,throttle:.18});
  const manual = sample('manual');
  for (const p of Object.keys(PRESETS)) assert.deepEqual(sample(p),manual);
});

test('30 / 60 / 144 帧下回放同一组逐步输入，结果完全一致', () => {
  function play(fps) {
    const clock = new PhysicsClock(new FormulaCar());
    const replay = t => ({throttle:t < 1125 ? .82 : 0, steer:t>600 ? Math.sin(t/105)*.23:0, brake:t>1350?.37:0});
    for (let i=0; i<6*fps; i++) clock.advance(1/fps,replay);
    assert.equal(clock.car.state.tick,6/DT);
    return clock.car.state;
  }
  const ref=play(60);
  assert.deepEqual(play(30),ref);
  assert.deepEqual(play(144),ref);
});

test('高刷新率短帧不丢拨片，长帧不重复换挡，断连取消未执行的拨片', () => {
  const c = new FormulaCar({assists:'manual'});
  const clock = new PhysicsClock(c);
  assert.equal(clock.advance(.001,{upshift:true}),0);
  assert.equal(clock.advance(.10),24);
  assert.equal(c.state.gear,2);
  clock.advance(.001,{upshift:true});
  clock.advance(3,{connected:false});
  assert.equal(c.state.gear,2);
  assert.equal(clock.dropped,2.9);
});

test('随机踏板、转向和分离路面压力测试，载荷守恒且状态有限', () => {
  let seed=391;
  function rand() { seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296; }
  for (const preset of Object.keys(PRESETS)) {
    const c=new FormulaCar({speed:90,assists:preset});
    for(let i=0;i<200;i++) {
      const s=run(c,.15,{steer:rand()*2-1,throttle:rand(),brake:rand()>.67?rand():0},
        {grip:[rand(),.95,rand(),1.2]});
      assert.ok(s.speed < 112 && Number.isFinite(s.heading) && Math.abs(s.yawRate)<15);
      assert.ok(Math.abs(s.wheels.reduce((sum,w)=>sum+w.load,0) - (s.downforce + s.loadMass*9.81)) < 1e-7);
      for(const w of s.wheels) assert.ok(w.load>=0 && Number.isFinite(w.omega) && w.usage<=1.000001);
    }
  }
});
