import test from 'node:test';
import assert from 'node:assert/strict';
import {DrivingSession} from '../../../src/driving/session.js';
import {venue} from '../../../src/circuits/venues.js';
import {CAR} from '../../../src/physics/spec.js';
import {garage} from '../../../src/cars/garage.js';
import {challengeFor} from '../../../src/academy/academy.js';
import {academyDemoControls,academyDemoStatus} from '../../../src/academy/academy-demo.js';
import {lessonZones,gearFor} from '../../../src/driving/instructor.js';
import {brakeCue,brakeMarker} from '../../../src/driving/brake-cue.js';

function place(g,d,v){
  g.pose=g.track.at(d);
  Object.assign(g.state,{heading:g.pose.heading,speed:v,u:v});
  for(const w of g.state.wheels)w.omega=v/(w.radius??CAR.radius);
  g.started=true;
}

test('弯前投影 · 自由驾驶按赛车线取目标，示范按起步圈和飞驰圈取点，互不改写',()=>{
  const g=new DrivingSession('standard',venue('monza'),garage.find(v=>v.model==='sf25'));
  assert.equal(brakeCue(g),null);
  const free=lessonZones(g)[0];
  assert.ok(free);
  assert.equal(g.plan,undefined);
  assert.equal(g.line.points.find(p=>p.d===free.end).target,free.speed);
  for(const activity of ['free','demo','follow','coach']){
    g.setLesson(activity);
    g.lap=1;place(g,0,0);
    const z=lessonZones(g)[0];
    place(g,z.start-46,z.approach);
    const cue=brakeCue(g);
    assert.equal(cue.demo,activity==='demo');
    assert.equal(cue.phase,'prepare');
    assert.ok(Math.abs(cue.gap-46)<.01);
    assert.equal(cue.gear,gearFor(z.speed));
    assert.equal(brakeMarker(g),z);
    place(g,z.start+1,z.approach);
    assert.equal(brakeCue(g).phase,'brake');
    assert.equal(brakeCue(g).gap,0);
    place(g,z.start+19,z.speed);
    assert.equal(brakeMarker(g),null);
    g.state.brake=.5;assert.equal(brakeCue(g).phase,'release');
    g.state.brake=0;assert.equal(brakeCue(g).phase,'balance');
    place(g,z.start-20,8);
    assert.equal(brakeCue(g),null);
  }
  assert.ok(g.plan.launch[0].start>g.plan.zones[0].start+30);
  g.lap=2;
  const gears=new Set();
  for(const z of g.plan.zones){
    place(g,z.start-5,z.approach);
    const cue=brakeCue(g);
    if(cue?.z!==z)continue;
    gears.add(cue.gear);
    assert.equal(cue.gear,z.gears.at(-1).gear);
  }
  assert.ok(gears.size>=2);
  g.setLesson('free');g.lap=1;place(g,0,0);
  assert.equal(lessonZones(g)[0],free);
});

test('SF-26 · 第一制动区区分受限起步与飞驰进弯，两圈按实际变速箱给出挡位',()=>{
  const g=new DrivingSession('standard',venue('monza'),garage[0]);
  g.setLesson('demo');
  const a=g.plan.launch[0],b=g.plan.zones[0];
  console.log('ACTIVE LAUNCH',a.start,b.start,a.approach,b.approach);
  assert.equal(a.turn,b.turn);
  assert.ok(a.start>b.start && a.approach<b.approach);
  for(const [i,z] of [a,b].entries()){
    g.lap=i+1;place(g,z.start-36,z.approach);
    assert.equal(brakeCue(g).gear,gearFor(z.speed,g.spec));
    assert.equal(brakeMarker(g),z);
  }
});

test('弯前投影 · 下一次拨片和最终目标分开，换挡中、转速过高、车尾失控时不催降',()=>{
  const g=new DrivingSession('manual',venue('monza'),undefined,challengeFor('brake'));
  const {brakeAt}=g.training.plan;
  place(g,brakeAt+12,58);
  Object.assign(g.state,{gear:7,brake:.6,downshiftAge:.5});
  g.training.trace.brakeTime=.1;
  assert.equal(brakeCue(g).shift,0);
  g.training.trace.brakeTime=.35;
  const cue=brakeCue(g);
  assert.equal(cue.phase,'brake');assert.equal(cue.shift,6);assert.ok(cue.gear<cue.shift);
  g.state.downQueue.push(.2);assert.equal(brakeCue(g).shift,0);g.state.downQueue.length=0;
  g.state.shiftRemaining=.04;assert.equal(brakeCue(g).shift,0);g.state.shiftRemaining=0;
  g.state.wheels[2].omega=800;
  assert.equal(brakeCue(g).shift,0);
  g.state.gear=cue.gear;assert.equal(brakeCue(g).dropping,false);
  g.feedback.alert(g.state,'车尾侧滑',4);assert.equal(brakeCue(g),null);
  g.feedback.current='';g.state.heading+=Math.PI;assert.equal(brakeMarker(g),null);
  g.state.heading=g.pose.heading;g.projection=false;assert.equal(brakeCue(g),null);
});

test('弯前投影 · 学院按课程要求提示，直线操作不虚构弯道或建议挡位',()=>{
  for(const id of ['brake','classic-drs','straight-mode','energy-deploy','upshift','draft']){
    const course=challengeFor(id),g=new DrivingSession('beginner',venue(course.venue),undefined,course);
    g.demonstrating=true;
    const seen=new Set();
    for(let i=0;i<240*40&&!academyDemoStatus(g).done;i++){
      g.step(academyDemoControls(g));
      if(i%4)continue;
      const cue=brakeCue(g);
      if(!cue)continue;
      assert.ok(cue.demo);
      assert.equal(cue.shift,0);
      assert.ok(cue.remaining>=0&&cue.remaining<=1);
      if(course.group==='controls')assert.equal(cue.gear,null);
      seen.add(cue.phase);
    }
    if(id==='brake')assert.ok(seen.has('prepare')&&seen.has('brake'));
    else if(course.group==='controls')assert.ok(seen.has('brake'));
    else assert.equal(seen.size,0);
    console.log('Projected academy',id,[...seen]);
  }
});

test('弯前投影 · 实际教练跑过不同赛道的第一个减速区，记录投影时机与挡位',()=>{
  for(const id of ['spa','monza','spielberg','interlagos']){
    const g=new DrivingSession('beginner',venue(id));
    g.setLesson('demo');
    const z=g.plan.launch[0],phases={};
    for(let i=0;i<240*24&&g.pose.d<=z.end+5;i++){
      g.step({throttle:1});
      if(i%4)continue;
      const cue=brakeCue(g);
      if(cue?.z===z){
        assert.equal(cue.gear,z.gears.at(-1).gear);
        phases[cue.phase]??={d:Math.round(g.pose.d),v:Math.round(g.state.speed*3.6),target:cue.gear};
      }
    }
    console.log('Projected live lap',id,Math.round(z.start),phases);
    assert.ok(phases.prepare?.d<z.start&&phases.brake?.d>=z.start-1,id);
  }
});
