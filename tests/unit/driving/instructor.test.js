import test from 'node:test';
import assert from 'node:assert/strict';
import { DrivingSession } from '../../../src/driving/session.js';
import { venues,venue } from '../../../src/circuits/venues.js';
import { lessonAt,guideColor,lessonZones } from '../../../src/driving/instructor.js';
import { garage } from '../../../src/cars/garage.js';
import { PhysicsClock } from '../../../src/physics/clock.js';

for(const v of venues)test(v.name+' · 教练示范靠轮胎循线通过整圈，示范不写个人纪录',()=>{
  const game=new DrivingSession('beginner',venue(v.id));
  game.setLesson('demo');
  const {plan,track}=game;
  let error=0,peak=0,count=0,brakes=0,shifts=0,out=0,last=1,worst=0;
  console.log('Brake zones',v.id,plan.zones.map(z=>[z.turn,Math.round(z.start),z.gears.map(x=>x.gear).join('')]));
  assert.ok(plan.zones.length>=3 && plan.zones.some(z=>z.gears.length>1));
  // In Las Vegas the flying lap's first stop starts on the preceding
  // straight, before the timing line. Compare the same corner on both laps.
  const launch=plan.launch[0],flying=plan.zones.find(z=>z.turn===launch.turn);
  assert.ok(plan.launch.length>=3 && flying && launch.start>=flying.start-(flying.end<flying.start?track.length:0),
    JSON.stringify({id:v.id,launch,flying}));
  console.log('Teaching start',v.id,plan.launch[0].start,plan.zones[0].start);
  assert.ok(lessonAt(game));
  for(let i=0;i<240*235 && !game.last && !game.hits;i++){
    game.step({throttle:i===0?1:0,axis:0});
    const p=game.pose,s=game.state;
    if(s.gear<last)shifts++;
    last=s.gear;
    if(s.brake>.08)brakes++;
    if(Math.abs(p.offset)>track.halfWidth(p.d))out++;
    if(p.d>75){
      const e=Math.abs(p.offset-game.line.at(p.d).offset);
      error+=e;count++;
      if(e>peak){peak=e;worst=p.d;}
    }
  }
  console.log('Demo lap',v.id,JSON.stringify({distance:game.distance,mean:error/count,peak,worst,out,brakes,shifts,hits:game.hits,lap:game.last}));
  assert.ok(game.last && !game.last.valid && !game.best && !game.hits && !out);
  assert.ok(brakes>200 && shifts>=3 && error/count<.55 && peak<2.5);
});

test('示范在关闭牵引力辅助的手动档案里仍能起步，重开后接管恢复自定义设置',()=>{
  const g=new DrivingSession('manual',venue('spa'));
  g.setAid('stability','light');
  g.setAid('braking','medium');
  const student={...g.car.assists};
  for(const restart of [false,true]){
    g.setLesson('demo');
    if(restart)g.restart();
    assert.equal(g.gearbox,'auto');
    assert.equal(g.plan.pace,true);
    for(let i=0;i<5*240;i++)g.step({throttle:1});
    assert.ok(g.state.speed>45&&!g.hits);
    g.step({brake:.3});
    assert.equal(g.lesson,'coach');
    assert.equal(g.plan.pace,true,'接管后仍展示同一套赛车线参考刹车点');
    assert.equal(g.gearbox,'manual');
    assert.deepEqual(g.car.assists,student);
    assert.equal(g.best,null);
  }
});

test('红牛环 T1 的箭头、刹车牌与直线制动指令一致，低速通过时不再催刹车',()=>{
  const game=new DrivingSession('standard',venue('spielberg'));
  game.setLesson('coach');
  const {start}=lessonZones(game)[0];
  game.pose=game.track.at(start+4);
  const arrow=game.line.at(start+4);
  game.state.speed=game.plan.demand(game.pose.d);
  assert.equal(lessonAt(game).phase,'brake');
  assert.equal(guideColor(game,arrow,0),'#ff382c');
  game.state.speed-=8;
  assert.equal(lessonAt(game).phase,'balance');
  assert.equal(guideColor(game,arrow,0),'#ffbd23');
  game.pose=game.track.at(game.track.length-50);
  assert.equal(lessonZones(game)[0],game.plan.zones[0]);
});

test('循线保留踏板和拨片，转向立即接管，自动示范可以用制动退出',()=>{
  const game=new DrivingSession('standard',venue('monza'),garage[1]);
  game.setLesson('follow');
  for(let i=0;i<240*5;i++)game.step({axis:0,throttle:1});
  assert.ok(game.pose.offset>1 && game.invalid);
  game.step({brake:1,downshift:true});
  assert.ok(game.state.brake>0 && game.gearbox==='manual' && game.lesson==='follow');
  game.step({steer:.5});
  assert.equal(game.lesson,'coach');
  game.setLesson('demo');
  game.step({brake:.25});
  assert.equal(game.lesson,'coach');
  assert.equal(game.lastHandover?.reason,'制动');
  assert.match(game.feedback.current,/降挡会超转/,'换模式不应盖过仍有效的高优先级机械警告');
  assert.ok(Math.abs(game.elapsed-game.lastHandover.time-1/240)<1e-8);
  game.restart();
  assert.equal(game.lastHandover,null);
});

for(const [id,car,lesson] of [['shanghai',1,'demo'],['monza',2,'follow']]){
  test(garage[car].name+' · '+id+' · 同一帧多个物理步内持续循线',()=>{
    const game=new DrivingSession('beginner',venue(id),garage[car]);
    const clock=new PhysicsClock(game);
    game.setLesson(lesson);
    let peak=0;
    for(let frame=0;frame<60*210 && !game.last && !game.hits;frame++){
      clock.advance(1/60,{axis:0,steer:0,throttle:lesson==='follow'||frame<1?1:0,brake:0,upshift:false,downshift:false});
      if(game.pose.d>75)peak=Math.max(peak,Math.abs(game.pose.offset-game.line.at(game.pose.d).offset));
    }
    console.log('Assisted lap',id,game.vehicle.name,lesson,game.lesson,peak,game.hits,game.last);
    assert.equal(game.lesson,lesson);
    assert.ok(game.last && !game.last.valid && !game.best && !game.hits && peak<2.5);
  });
}
