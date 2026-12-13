import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, CAR } from '../src/index.js';
import { garage,levels } from '../src/garage.js';
import { DrivingSession } from '../src/session.js';
import { venue,venues } from '../src/venues.js';
import { angle } from '../src/circuit.js';
import { racingLine,lineColor } from '../src/racing-line.js';

for(const config of venues) test(config.name+' · 封闭线路、轮距投影、弯道和跨线速度建议',()=>{
  const track=venue(config.id), guide=racingLine(track);
  assert.ok(Math.abs(track.length-config.length)<1);
  assert.ok(track.at(0).x**2+track.at(0).y**2<.001);
  assert.ok(Math.abs(track.at(0).heading)<.005);
  let minRadius=Infinity,maxAngle=0;
  for(let d=0;d<track.length;d+=3.75){
    const p=track.at(d,5),q=track.project(p.x,p.y,d);
    assert.ok(Math.abs(q.offset-5)<.09);
    assert.ok(Math.abs(guide.at(d).offset)<=4.81 && guide.at(d).target>4);
    minRadius=Math.min(minRadius,1/Math.abs(p.k));
    maxAngle=Math.max(maxAngle,Math.abs(angle(p.heading-track.at(d+.1).heading)));
  }
  console.log('Survey',config.id,minRadius,maxAngle,track.turns.map(t=>Math.round(t.radius)).join(','));
  assert.ok(minRadius>9 && maxAngle<.017);
  assert.ok(track.turns.every(t=>Number.isFinite(t.radius) && t.end>t.start && t.radius<2000));
  const p=guide.points.find(a=>a.target<40 && a.braking);
  assert.ok(p);
  assert.notEqual(lineColor(p,3,0),lineColor(p,82,0));
  const game=new DrivingSession('beginner',track);
  for(let i=0;i<480;i++) game.step({throttle:1,axis:0});
  assert.ok(game.distance>5 && !game.invalid);
});

for(const config of venues.slice(1)) test(config.name+' · 入门辅助按弯向提示完成有效圈',()=>{
  const game=new DrivingSession('beginner',venue(config.id));
  let maxOffset=0;
  for(let frame=0;frame<60*300 && !game.last && !game.invalid;frame++){
    const turn=game.track.next(game.pose.d);
    const axis=game.track.gap(game.pose.d,turn)<game.state.speed*.65?turn.side:0;
    for(let i=0;i<4;i++) game.step({throttle:1,axis});
    maxOffset=Math.max(maxOffset,Math.abs(game.pose.offset));
  }
  const {pose:p,state:s}=game;
  console.log('GP lap',config.id,JSON.stringify({d:p.d,maxOffset,offset:p.offset,v:s.speed,
    error:angle(s.heading-p.heading),yaw:s.yawRate,rack:game.rack,k:p.k,target:s.aids.targetSpeed,
    next:game.track.next(p.d),feedback:game.feedback.current,lap:game.last}));
  assert.ok(game.last?.valid);
});

test('白线、起步区涂装、路肩外铺装与草砂分界，轮胎都越界才取消计时',()=>{
  const game=new DrivingSession(), track=game.track,d=track.bends[0].start+20;
  for(const sign of [1,-1]){
    assert.equal(track.material(3,8.5*sign),'asphalt');
    assert.equal(track.material(d,8.6*sign),'kerb');
    assert.equal(track.material(d,9.7*sign),'asphalt');
    assert.equal(track.material(d,10.3*sign),'grass');
    assert.equal(track.material(d,13.1*sign),'gravel');
  }
  game.state.y=8.76;
  game.step({throttle:1});
  assert.ok(!game.invalid);
  game.state.y=9.23;
  game.step({throttle:1});
  assert.ok(game.invalid);
});

test('同初速、同刹车，两次连续降挡的转速与后轴反拖对照',()=>{
  function run(shift,brake){
    const car=new FormulaCar({speed:200/3.6,assists:'manual'});
    car.state.gear=6;
    let torque=0;
    for(let i=0;i<240;i++) {
      const s=car.step({brake,downshift:shift && (i===10 || i===60)});
      torque+=s.engineBrakeTorque/240;
    }
    const {gear,speed,rpm}=car.state;
    return {gear,kmh:speed*3.6,rpm,torque};
  }
  const coast=run(false,0),down=run(true,0),pedal=run(true,.35);
  console.log('Downshift comparison',JSON.stringify({coast,down,pedal}));
  assert.equal(down.gear,4);
  assert.ok(down.torque>coast.torque && down.kmh<coast.kmh && down.rpm>coast.rpm);
  assert.ok(pedal.kmh<down.kmh-15);
  assert.equal(CAR.gearKph.length,8);
});

test('五级辅助与独立开关，三辆车的气动及制动设定生效',()=>{
  for(const mode of Object.keys(levels)) {
    const game=new DrivingSession(mode);
    const value=!game.car.assists.abs;
    game.setAid('abs',value);
    game.restart();
    assert.equal(game.car.assists.abs,value);
  }
  const drag=garage.map(v=>{
    const game=new DrivingSession('standard',venue('yunling'),v);
    game.car.reset(55);
    return game.car.step().dragX;
  });
  assert.ok(drag[1]<drag[0] && drag[0]<drag[2]);
});

test('提前显示提示后，正常、延迟和持续按键都能回正通过一号弯',()=>{
  for(const delay of [0,.7,1.25]) {
    const game=new DrivingSession();
    const turn=game.track.turns[0];
    let start=Infinity, end=Infinity;
    for(let i=0;i<24*240 && game.pose.d<1100;i++){
      if(!Number.isFinite(start) && turn.start-game.pose.d<game.state.speed*1.38) start=game.elapsed+delay;
      if(!Number.isFinite(end) && game.pose.d>=turn.end) end=game.elapsed+delay;
      game.step({axis:game.elapsed>=start && game.elapsed<end?1:0,throttle:1});
    }
    assert.ok(game.pose.d>=1100 && !game.invalid,'T1 delay '+delay);
  }
});
