import test from 'node:test';
import assert from 'node:assert/strict';
import { DrivingSession } from '../../../src/driving/session.js';
import { analyseEvents } from '../../../src/academy/review-events.js';
import { atDistance } from '../../../src/academy/coach-data.js';
import { venue } from '../../../src/circuits/venues.js';

function run(){
  const samples=Array.from({length:221},(_,d)=>({d,v:155,b:0,t:d/43}));
  return {samples,bends:[{apex:240,label:3,side:-1}],start:40,path:220,spacing:1,
    presses:[],down:[],up:[],autoStops:[],resets:[],brakes:[]};
}
test('同弯制动早晚与车速分开判定，参考位置为赛道里程',()=>{
  const m=run(),ref=run();
  ref.brakes.push({at:100,speed:45});
  const brake={at:80,speed:44,hand:{lt:.56,source:'pad'}};
  m.brakes.push(brake);
  let [e]=analyseEvents(m,ref);
  assert.equal(e.delta,-20);assert.equal(e.target,100);
  assert.match(e.title,/早了 20 m/);assert.match(e.body,/稍晚/);
  assert.equal(e.hand.lt,.56);
  brake.at=113;
  [e]=analyseEvents(m,ref);
  assert.match(e.title,/晚了 13 m/);assert.match(e.body,/往前移/);
  brake.speed=23;
  assert.match(analyseEvents(m,ref)[0].body,/接近速度更低/);
  brake.speed=64;
  assert.match(analyseEvents(m,ref)[0].body,/更快/);
  brake.at=104;brake.speed=45;
  assert.match(analyseEvents(m,ref)[0].title,/接近/);
});

test('只把相同目标挡的拨片配对，提前降挡建议有转速限制',()=>{
  const m=run(),ref=run();
  ref.down=[{at:90,gear:4},{at:113,gear:3},{at:138,gear:2}];
  ref.presses=[{at:109,status:'engaged',target:3,engaged:113}];
  const q={at:133,status:'engaged',target:3,hand:{buttons:16},engaged:134,
    speed:39,estimated:8800,delay:.03};
  m.presses.push(q);
  let [e]=analyseEvents(m,ref);
  assert.equal(e.target,109);assert.equal(e.delta,24);
  assert.match(e.title,/晚了 24 m/);assert.match(e.body,/稍早拨/);
  assert.match(e.detail,/30 ms/);
  m.samples[69].v=217;
  assert.match(analyseEvents(m,ref)[0].body,/先提前刹车/);
  q.at=86;q.estimated=13600;q.delay=.185;
  assert.match(analyseEvents(m,ref)[0].body,/185 ms/);
  q.status='rejected';q.engaged=undefined;
  [e]=analyseEvents(m,ref);
  assert.match(e.title,/未接合/);assert.doesNotMatch(e.body,/稍早拨/);
  q.status='bottom';
  assert.match(analyseEvents(m,ref)[0].title,/已在 1 挡/);
});

test('不把自动制动、自动换挡、恢复车辆及示范片段以外的动作当作错过时机',()=>{
  const m=run(),ref=run();
  ref.brakes=[{at:90,speed:43}];
  assert.match(analyseEvents(m,ref)[0].title,/未检测/);
  m.autoStops=[{at:88,speed:44}];
  m.brakes=[{at:92,speed:43}];
  m.down=[{at:130,manual:false,speed:39,rpm:9100,gear:3}];
  let a=analyseEvents(m,ref);
  assert.equal(a.length,3);assert.ok(a.every(e=>e.auto));
  assert.match(a[1].title,/接管/);
  m.autoStops=[];m.resets.push(81);
  assert.ok(analyseEvents(m,ref).every(e=>e.target==null));
  m.resets=[];ref.path=40;ref.brakes=[];
  assert.match(analyseEvents(m,ref)[0].body,/不判断早晚/);
  assert.equal(atDistance(m,99).d,99);
  assert.equal(atDistance(m,221),null);
});

test('自由练习按下、接合与拒绝都保留原始按键，静止时不堆积距离记录',()=>{
  const g=new DrivingSession('standard');
  for(let i=0;i<10;i++)g.step({brake:1});
  assert.equal(g.lapData.samples.length,0);
  for(let i=0;i<5;i++)g.step({throttle:.9});
  g.step({upshift:true,throttle:.9});
  assert.equal(g.state.gear,2);
  const hardware={x:.01,y:0,rx:0,ry:0,lt:.64,rt:0,buttons:16};
  g.step({brake:.64,downshift:true,hardware});
  hardware.buttons=0;hardware.lt=0;
  for(let i=0;i<46;i++)g.step({});
  const m=g.lapData;
  assert.equal(m.brakes[0].hand.lt,.64);assert.equal(m.presses[0].hand.buttons,16);
  assert.equal(m.presses[0].target,1);assert.equal(m.presses[0].status,'engaged');
  assert.ok(m.presses[0].delay>.04);
  g.step({downshift:true});
  assert.equal(m.presses.at(-1).status,'bottom');
  g.recover();assert.equal(m.resets.length,1);
  g.restart();assert.equal(g.lapData.samples.length,0);
});

test('计时线分开保存上一整圈和当前圈，参考车的油门、制动、弯心与降挡实测可读',()=>{
  const g=new DrivingSession('beginner',venue('monza'));
  g.setLesson('demo');
  while(!g.lastData&&g.elapsed<220)g.step({throttle:1});
  const m=g.lastData;
  assert.ok(m?.finished && !m.valid && m.tracedAssists);
  assert.equal(m.lapNumber,1);
  assert.equal(m.splits.length,3);
  assert.ok(m.splits.every((p,i)=>p.from===g.track.sectors[i]&&p.time>1));
  assert.ok(Math.abs(m.splits.reduce((sum,p)=>sum+p.time,0)-g.last.time)<1e-8);
  assert.equal(g.lapData.splits.length,0);
  assert.equal(m.brakes[0].sample.v,m.brakes[0].speed*3.6);
  assert.equal(m.down[0].sample.t,m.down[0].t);
  assert.ok(m.brakes.length>2&&m.down.length>3);
  assert.ok(m.bends.some(b=>b.apexSpeed>0));
  assert.ok(m.samples.length<=Math.ceil(g.track.length/2)+1);
  assert.ok(m.samples.at(-1).d>g.track.length-3);
  for(let i=0;i<120;i++)g.step({throttle:1});
  assert.ok(g.lapData.samples.length>2);
  assert.equal(g.lapData.lapNumber,2);
  assert.ok(g.lapData.samples[0].t<.01 && g.lapData.samples[0].d<1);
  assert.ok(g.lapData.samples.at(-1).t<.51);
  assert.equal(g.hits,0);
  assert.equal(g.best,null);
  console.log('DEBRIEF Monza',m.brakes.length,'brake onsets',m.down.length,'downshifts',m.samples.length,'samples');
});
