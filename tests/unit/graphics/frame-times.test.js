import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameTimes,FrameQueue,AdaptiveResolution,RefreshWatch,recommendQuality,insufficient} from '../../../src/graphics/frame-times.js';
import {renderScale,initialStep,openingStep,adaptiveSteps,detailFor} from '../../../src/graphics/graphics.js';

test('绘制队列 · 首帧等待完成，行驶中最多三帧在途，同一刷新确认多帧只计一次',()=>{
  let next=0,done=0;
  const disposed=[];
  const gl={
    TIMEOUT_EXPIRED:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,WAIT_FAILED:4,
    SYNC_GPU_COMMANDS_COMPLETE:5,
    flush(){},fenceSync(){return ++next;},
    clientWaitSync(id,flags,wait){
      assert.equal(flags,0);assert.equal(wait,0);
      return id===5?4:id>done?1:id%2?2:3;
    },
    deleteSync(id){disposed.push(id);}
  };
  const q=new FrameQueue(gl);
  q.submit();
  assert.equal(q.ready(),false);
  assert.equal(q.ready(true),true);
  assert.equal(q.completed,false);
  q.submit();q.submit();
  assert.equal(q.busy(),true);
  assert.equal(q.ready(true),false);
  done=2;
  assert.equal(q.ready(true),true);assert.equal(q.completed,true);
  assert.deepEqual(disposed,[1,2]);
  assert.equal(q.busy(),true);
  assert.equal(q.completed,true);
  assert.equal(q.ready(true),true);assert.equal(q.completed,false);
  q.submit();q.clear();
  assert.equal(q.busy(),false);
  assert.deepEqual(disposed,[1,2,3,4]);
  q.submit();assert.equal(q.ready(),true);assert.equal(q.completed,false);
  q.submit();done=6;assert.equal(q.ready(),true);assert.equal(q.completed,true);
  assert.deepEqual(disposed,[1,2,3,4,5,6]);
});

test('画质检测 · 窗口仍报告焦点时也能发现每秒一次调度，恢复后重测当前项',()=>{
  for(const focused of [true,false]){
    const w=new RefreshWatch();
    for(const now of [0,16,1016,1033,2033,3017])assert.equal(w.sample(now,focused),'run');
    assert.equal(w.sample(4033,focused),'hold');
    assert.equal(w.suspended,true);
    for(const now of [5033,5049,5066,5083,5100])assert.equal(w.sample(now,focused),'hold');
    assert.equal(w.sample(5116,focused),'restart');
    assert.equal(w.suspended,false);
    assert.equal(w.sample(5133,focused),'run');
  }
});

test('画质检测 · 前景持续忙碌的渲染队列不触发后台节流，空闲的一秒心跳仍暂停',()=>{
  const w=new RefreshWatch();
  for(let t=0;t<=12000;t+=1000)assert.equal(w.sample(t,true,true),'run');
  for(const t of [13000,14000])assert.equal(w.sample(t,true,false),'run');
  assert.equal(w.sample(15000,true,false),'hold');
  const blurred=new RefreshWatch();
  for(const t of [0,1000,2000])assert.equal(blurred.sample(t,false,true),'run');
  assert.equal(blurred.sample(3000,false,true),'hold');
});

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

test('自适应 · 高分屏首帧约 160 万像素，升降有界，低分屏不做额外超采样',()=>{
  for(const [w,h,dpr] of [[1440,900,2],[1920,1200,1.5],[2880,1800,1]]){
    const density=renderScale(w,h,dpr,'auto');
    assert.ok(Math.abs(w*density-1600)<.01&&Math.abs(h*density-1000)<.01);
    assert.ok(w*h*renderScale(w,h,dpr,'auto',adaptiveSteps.length-1)**2<2630000);
    assert.ok(w*h*renderScale(w,h,dpr,'auto',0)**2>650000);
  }
  for(const step of adaptiveSteps.keys()){
    assert.ok(renderScale(1280,720,1,'auto',step)<=1);
    assert.equal(renderScale(1440,900,2,'native',step),2);
  }
});

test('自适应 · 忽略单次卡顿和切后台，连续掉帧快速降档，恢复较慢，手动档固定',()=>{
  const control=new AdaptiveResolution();
  let now=0;
  function play(rate,seconds,auto=true){
    let changes=0;
    for(let i=0;i<rate*seconds;i++)if(control.complete(now+=1000/rate,auto))changes++;
    return changes;
  }
  play(60,1);now+=230;play(60,2);
  assert.equal(control.step,initialStep);
  control.suspend();now+=24000;
  play(30,.5);
  assert.equal(control.step,initialStep);
  assert.ok(play(30,2)>0);
  assert.ok(control.step<initialStep);
  play(25,5);assert.equal(control.step,0);
  assert.equal(play(60,4),0);
  assert.ok(play(60,8)>0);
  assert.ok(control.fps>59&&control.fps<61);
  play(120,65);
  assert.equal(control.step,adaptiveSteps.length-1);
  assert.equal(play(25,10,false),0);
  assert.equal(control.step,adaptiveSteps.length-1);
  assert.equal(control.complete(NaN),false);
  assert.equal(control.complete(now),false);
});

test('自适应 · 反复过载时限制回升频率，只有两个机位都流畅时才推荐',()=>{
  const control=new AdaptiveResolution();
  let now=0;
  for(let i=0;i<480;i++)control.complete(now+=1000/60);
  assert.equal(control.step,initialStep+1);
  for(let i=0;i<100;i++)control.complete(now+=1000/48);
  assert.equal(control.step,initialStep);
  for(let i=0;i<960;i++)control.complete(now+=1000/60);
  assert.equal(control.step,initialStep);
  const pair=(quality,fps)=>[0,2].map(camera=>({quality,camera,fps,p95:1000/fps,ms:8000,n:8*fps,stalls:0}));
  const rows=[...pair('native',41),...pair('auto',59),...pair('fast',60)];
  assert.deepEqual(recommendQuality(rows),{quality:'auto',target:60});
  rows[3].p95=38;
  assert.deepEqual(recommendQuality(rows),{quality:'fast',target:60});
});

test('流畅 · 高分屏不超过 115.2 万像素，持续慢帧降档且不放大低分辨率窗口',()=>{
  const detail=detailFor('fast');
  assert.equal(detail.antialias,false);
  assert.equal(detail.landscape,2);
  assert.equal(detail.asphalt,4);
  for(const mode of ['auto','native','fine']){
    assert.equal(detailFor(mode).asphalt,8);
    assert.equal(detailFor(mode).landscape,8);
  }
  assert.ok(detail.compact&&detail.displayWidth===320);
  assert.ok(!detailFor('auto').compact&&detailFor('auto').displayWidth===512);
  assert.ok(detail.mirrors%7===0&&detail.mirrors<detailFor('auto').mirrors);
  for(const mode of ['native','fine','auto'])assert.equal(detailFor(mode).antialias,true);
  for(const [w,h,dpr] of [[1440,900,2],[2560,1440,1],[3440,1440,1],[1920,1080,1.5]]){
    const area=step=>w*h*renderScale(w,h,dpr,'fast',step)**2;
    assert.ok(Math.abs(area(initialStep)-1152000)<.01);
    assert.ok(Math.abs(area(0)-518400)<.01);
    for(const i of adaptiveSteps.keys())assert.ok(area(i)<=1152000.01);
  }
  for(const i of adaptiveSteps.keys())assert.equal(renderScale(640,360,1,'fast',i),.75);
  const control=new AdaptiveResolution();
  let now=0;
  function play(rate,seconds){
    for(let i=0;i<rate*seconds;i++)control.complete(now+=1000/rate,true,initialStep);
  }
  play(60,10);
  assert.equal(control.step,initialStep);
  assert.equal(detailFor('fast',initialStep-1),detail);
  play(25,6);
  assert.equal(control.step,0);
  const busy=detailFor('fast',control.step);
  assert.ok(busy.full<detail.full&&busy.middle<detail.middle&&busy.rearMiddle<detail.rearMiddle);
  assert.ok(busy.mirrorInterval>detail.mirrorInterval&&busy.mirrorInterval<.1);
  assert.equal(busy.mirrors,detail.mirrors);
  assert.equal(busy.rearRange,detail.rearRange);
  assert.equal(detailFor('auto',control.step),detailFor('auto'));
  play(60,45);
  assert.equal(control.step,initialStep);
  assert.equal(detailFor('fast',control.step),detail);
});

test('流畅 · 从现有低负载档起步，慢帧不再触发连续重分配，稳定后恢复细节',()=>{
  const control=new AdaptiveResolution(openingStep('fast'));
  const scale=()=>renderScale(1440,900,2,'fast',control.step);
  const grid=scale();
  assert.equal(control.step,0);
  assert.equal(detailFor('fast',control.step),detailFor('fast',0));
  let now=0;
  for(let i=0;i<360;i++)assert.equal(control.complete(now+=1000/30,true,initialStep),false);
  assert.equal(scale(),grid);
  for(let i=0;i<1800;i++)control.complete(now+=1000/60,true,initialStep);
  assert.equal(control.step,initialStep);
  assert.ok(scale()>grid);
  for(const mode of ['auto','native','fine'])assert.equal(openingStep(mode),initialStep);
});
