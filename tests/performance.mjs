import './live.mjs'; // 只在 main 正式部署完成、在线模块内容与提交一致后继续。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const site = 'https://gzt7815.github.io/apex-formula/';
const source = site + 'src/index.js?revision=' + process.env.GITHUB_SHA;
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true,
});

try {
  // 正式站的源码页与游戏同源，且不会加载展厅、贴图或 WebGL 上下文。
  const page = await browser.newPage();
  const response = await page.goto(source);
  assert.equal(response.status(), 200);
  assert.equal(page.url(), source);
  assert.equal(await response.text(), await readFile(new URL('../src/index.js', import.meta.url), 'utf8'));
  const session = await page.context().newCDPSession(page);
  async function usedHeap() {
    await session.send('HeapProfiler.collectGarbage');
    const { usedSize } = await session.send('Runtime.getHeapUsage');
    assert.ok(Number.isFinite(usedSize) && usedSize > 0);
    return usedSize;
  }

  const info = await page.evaluate(async () => {
    const { FormulaCar, TrackSurface, RaceField, DT } = await import(location.href);
    const surface = new TrackSurface();
    const controls = { throttle: .7, brake: 0, steer: 0 };
    let cars = [], field, inputs;
    function populate(n) {
      cars = Array.from({length:n}, (_, i) => new FormulaCar({speed: 38 + i % 20}));
      inputs=Array(n).fill(controls);
      field=n ? new RaceField(cars,{surface,starts:cars.map((_,i)=>-18*i),
        zones:[{detection:100,start:125,end:800},{detection:990,start:1040,end:1640}]}) : null;
      // 首次迭代触发延迟初始化，测量时只保留车队，不保留遥测快照。
      if (n) tick(0);
      return cars.length;
    }
    function tick(t) {
      const braking = t % 1200 >= 1080;
      controls.brake = braking ? .45 : 0;
      controls.throttle = braking ? 0 : .7;
      controls.steer = Math.sin(t / 112) * .125;
      field.step(inputs);
    }
    function run(frames) {
      const times = new Float64Array(frames);
      const initial = cars[0].state.tick;
      let elapsed = 0;
      for (let frame = 0; frame < frames; frame++) {
        const start = performance.now();
        for (let i = 0; i < 4; i++) tick(initial + frame * 4 + i);
        elapsed += times[frame] = performance.now() - start;
      }
      const valid = cars.every(({state:s}) => s.tick === initial + 4 * frames &&
        Number.isFinite(s.speed) && Number.isFinite(s.distance) &&
        s.wheels.every(w => Number.isFinite(w.omega) && Number.isFinite(w.tireTemp)));
      times.sort();
      return {
        valid, cars: cars.length, frames, mean: elapsed / frames,
        p50: times[Math.ceil(frames * .5) - 1], p95: times[Math.ceil(frames * .95) - 1],
      };
    }
    window.benchmark = { populate, run };
    // 预热构造器、数值路径和统计逻辑，释放临时车队后建立空基准。
    populate(20);
    run(180);
    populate(0);
    return { hz: 1 / DT, length: surface.length, strips: surface.strips,
      bytes: surface.water.byteLength + surface.rubber.byteLength };
  });
  assert.equal(info.hz, 240);
  assert.equal(info.bytes, 500 * 9 * 2 * Float32Array.BYTES_PER_ELEMENT);
  const empty = await usedHeap();
  const count = await page.evaluate(() => window.benchmark.populate(256));
  const retained = await usedHeap();
  const perCar = (retained - empty) / count;
  assert.equal(count, 256);
  assert.ok(Number.isFinite(perCar) && perCar > 0, '应能测出保留车队的 JS 堆增量');

  await page.evaluate(() => {
    window.benchmark.populate(20);
    window.benchmark.run(180);
  });
  const before = await usedHeap();
  const result = await page.evaluate(() => window.benchmark.run(1200));
  const after = await usedHeap();
  const growth = after - before;
  console.log('正式站 Chrome 物理基准（不含渲染、等待刷新或整进程内存）', {
    'Chrome 版本': browser.version(),
    '空车队 GC 后 JS 堆 (B)': empty,
    '保留 256 辆 GC 后 JS 堆 (B)': retained,
    '单车增量估算（含车流状态） (KiB)': (perCar / 1024).toFixed(2),
    '共享赛道长度 (m)': info.length,
    '横向分区数': info.strips,
    '积水及橡胶数组合计 (B)': info.bytes,
    '车数': result.cars, '每车物理频率 (Hz)': info.hz,
    '模拟帧数（每帧 4 步，60 帧/秒）': result.frames,
    '平均每帧 (ms)': result.mean.toFixed(3),
    '每帧 p50 (ms)': result.p50.toFixed(3),
    '每帧 p95 (ms)': result.p95.toFixed(3),
    '20 辆预热后 GC 后 JS 堆 (B)': before,
    '20 辆运行后 GC 后 JS 堆 (B)': after,
    '20 辆运行 20 模拟秒后 JS 堆净变化 (B)': growth,
  });
  assert.equal(result.cars, 20);
  assert.ok(result.valid, '每辆车都应完成所有物理步并保持数值有效');
  assert.ok([result.mean, result.p50, result.p95, growth].every(Number.isFinite));
  assert.ok(result.mean > 0 && result.p95 >= result.p50 && result.p50 >= 0);
  // 共享执行器可能被抢占。只检查有效性与异常堆增长，不将实时时间设为发版门槛。
  assert.ok(growth < 16 * 1024 * 1024, '短时基准的 GC 后 JS 堆增长超过 16 MiB');
} finally {
  await browser.close();
}
