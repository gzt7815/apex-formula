import test from 'node:test';
import assert from 'node:assert/strict';
import { AcademyRivals } from '../../../src/academy/academy-rivals.js';
import { venue } from '../../../src/circuits/venues.js';
import { FormulaCar } from '../../../src/physics/vehicle.js';
import { DT } from '../../../src/physics/spec.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);

test('学堂：跨发车线按有符号距离选前车，车辆贴合赛道坐标并可重置',()=>{
  const track=venue(), start=track.length-18;
  const field=new AcademyRivals(track,{start,targetId:'lead',cars:[
    {id:'lead',gap:36,offset:1.3,pace:44},
    {id:'second',gap:19,offset:-3.1,pace:44},
    {id:'behind',gap:-11,offset:3.1,pace:44},
  ]});
  const cars=field.cars;
  assert.equal(field.leader.id,'second');
  near(field.leader.gap,19);
  near(field.leader.offset,-3.1);
  near(field.targetGap,36);
  near(field.targetOffset,1.3);
  const player=track.at(start,.8);
  field.step(0,player,{...player,heading:player.heading+Math.PI});
  assert.equal(field.leader,null);
  assert.equal(field.step(DT,player,player),field);
  near(field.targetOffset,.5);
  assert.ok(field.targetGap>36);
  for(const car of cars) {
    const q=track.at(car.d,car.offset);
    near(car.x,q.x);near(car.y,q.y);near(car.z,q.z);near(car.heading,q.heading);
  }
  field.reset();
  assert.equal(field.cars,cars);
  near(field.targetGap,36);
  assert.equal(field.passed,false);
});

test('学堂：弯中的练习车按道路坡度和横坡定位，压弯限速且不贴边',()=>{
  const track=venue('spielberg'), turn=track.turns[0], middle=(turn.start+turn.end)*.5;
  const field=new AcademyRivals(track,{start:middle-14,cars:[{gap:14,pace:78,speed:78,offset:20}]});
  const car=field.cars[0], road=track.at(car.d,car.offset);
  near(car.d,middle);
  // Spielberg T1 tightens to a measured 27 m radius on the centre line.
  near(car.speed,field.paceAt(middle));
  assert.ok(car.speed>=15 && car.speed<50,'T1 limit '+car.speed);
  assert.ok(car.offset>0 && car.offset+1.35<track.halfWidth(car.d));
  assert.ok(car.z>0 && car.cross!==0);
  near(car.z,road.z);near(car.slope,road.slope);near(car.cross,road.cross);
  const before=car.distance;
  field.step(DT,track.at(middle-14));
  assert.ok(car.distance>before);
});

test('学堂：同样输入时贴在前车后面有尾流，横移后阻力回升、脏空气减弱',()=>{
  const track=venue();
  const field=new AcademyRivals(track,{cars:[{id:'lead',gap:14,pace:0,speed:0}]});
  function read(offset) {
    const c=new FormulaCar({speed:65,assists:'manual'});
    field.step(0,track.at(0,offset));
    c.step({throttle:.7},{leader:field.leader});
    return c.state;
  }
  const aligned=read(0), displaced=read(-3.6);
  assert.ok(aligned.tow>.7 && aligned.tow>5*displaced.tow);
  assert.ok(aligned.dirtyAir>.6 && aligned.dirtyAir>3*displaced.dirtyAir);
  assert.ok(aligned.dragX<displaced.dragX);
  near(field.leader.offset,3.6);
});

test('学堂：车身相交只记一次接触，留出一条车道可安全并排，整车越过才算完成',()=>{
  const track=venue(), field=new AcademyRivals(track,{cars:[{gap:30,pace:0,speed:0}]});
  field.step(0,track.at(24.8));
  assert.equal(field.contact,true);
  assert.equal(field.newContact,true);
  field.step(0,track.at(25));
  assert.equal(field.contact,true);
  assert.equal(field.newContact,false);
  assert.equal(field.contacts,1);
  field.step(0,track.at(28,-3));
  assert.equal(field.contact,false);
  field.step(0,track.at(31.5,-3));
  assert.equal(field.contact,false);
  assert.equal(field.passed,false);
  field.step(0,track.at(37,-3));
  assert.equal(field.contact,false);
  assert.equal(field.passed,true);
  assert.equal(field.leader,null);
  assert.ok(field.targetGap<0);
  field.reset();
  assert.equal(field.contacts,0);
  assert.equal(field.passed,false);
});
