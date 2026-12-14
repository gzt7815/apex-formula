import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameTimes,recommendQuality,insufficient} from '../src/frame-times.js';
import {renderScale} from '../src/chase.js';

test('画质检测 · 只用完成帧的间隔算吞吐、慢帧和 95 分位',()=>{
  const sample=new FrameTimes();
  assert.deepEqual(sample.result(),{n:0,ms:0,fps:0,p95:0,stalls:0});
  sample.complete(500);
  for(const n of [NaN,500,450])sample.complete(n);
  for(let i=1;i<=19;i++)sample.complete(500+16*i);
  sample.complete(884);
  assert.deepEqual(sample.result(),{n:20,ms:384,fps:20000/384,p95:16,stalls:1});
  sample.complete(964);
  assert.equal(sample.result().p95,80);
});

test('画质检测 · 两个机位都达标才推荐，画质让位于帧率稳定',()=>{
  const rows=[];
  const pair=(quality,hz,p95)=>[0,2].map(camera=>({quality,camera,fps:hz,n:hz*8,ms:8000,p95,stalls:0}));
  rows.push(...pair('fast',59.9,16.7),...pair('native',59,17),...pair('fine',43,33.3));
  assert.deepEqual(recommendQuality(rows),{quality:'native',target:60});
  rows[3].p95=33;
  assert.deepEqual(recommendQuality(rows),{quality:'fast',target:60});
  rows[0].stalls=18;
  assert.deepEqual(recommendQuality(rows),{quality:'native',target:30});
  assert.equal(recommendQuality(rows.slice(1,3)),null);
  assert.equal(recommendQuality(pair('fast',24,50)),null);
  assert.equal(insufficient({n:8,ms:8010}),true);
  assert.deepEqual(recommendQuality([...pair('native',31,33.4),...pair('fine',30,33.4)]),
    {quality:'fine',target:30});
});

test('高分屏画质 · 2 倍像素密度下三档对应不同负载，超采样保留像素预算',()=>{
  const [fast,native,fine]=['fast','native','fine'].map(q=>renderScale(1440,900,2,q));
  assert.ok(fast<native && native<fine);
  assert.equal(native,2);
  assert.ok(1440*900*fine**2<=10800001);
});
