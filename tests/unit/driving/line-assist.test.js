import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DrivingSession} from '../../../src/driving/session.js';
import {venues,venue} from '../../../src/circuits/venues.js';

// Sample the same stations as the renderer. Check approach, apex and exit
// separately so a good average on a long straight cannot mask a bad corner.
for(const config of venues)test(config.name+' · 辅助入弯与自动循线瞄准渲染的赛车线',()=>{
  for(const lesson of ['free','follow']){
    const sim=new DrivingSession('beginner',venue(config.id)),track=sim.track;
    sim.setLesson(lesson);
    sim.guide='off';
    const zones=['approach','apex','exit'];
    const stats=Object.fromEntries(zones.map(k=>[k,[]]));
    const gates=track.turns.flatMap(b=>[
      [b.start-27,'approach'],[b.apex??(b.start+b.end)/2,'apex'],[b.end+24,'exit']
    ]).filter(([d])=>d>=80&&d<track.length).sort((a,b)=>a[0]-b[0]);
    let peak=0,err=0,centre=0,n=0,worst=0;
    const take=()=>{
      const {d,offset}=sim.pose;
      if(d<80)return;
      const delta=Math.abs(offset-sim.line.at(d).offset);
      err+=delta;centre+=Math.abs(offset);n++;
      if(delta>peak){peak=delta;worst=d;}
      while(gates.length && d>=gates[0][0]){
        const [,name]=gates.shift();
        stats[name].push(delta);
      }
    };
    for(let i=0;i<60*265&&!sim.last&&!sim.hits;i++){
      const b=track.next(sim.pose.d);
      const axis=lesson==='free' && track.gap(sim.pose.d,b)<sim.state.speed*.65?b.side:0;
      for(let j=0;j<4;j++)sim.step({throttle:1,axis});
      take();
      if(lesson==='free' && sim.invalid)break;
    }
    const mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
    const report={at:Math.round(sim.distance),average:err/n,peak,worst,centre:centre/n,
      ...Object.fromEntries(zones.map(name=>[name,mean(stats[name])]))};
    const details=JSON.stringify(report,(_,x)=>typeof x==='number'?Number(x.toFixed(3)):x);
    console.log('LINE',config.id,lesson,details);
    assert.ok(sim.last && (lesson==='follow'?!sim.last.valid:sim.last.valid)&&!sim.hits,details);
    assert.ok(centre/n>1.5 && err/n<.8,details);
    for(const name of zones)assert.ok(report[name]<1.3,details);
  }
});

test('切换赛车线可见性不改写入门转向或辅助制动',()=>{
  const a=new DrivingSession(),b=new DrivingSession();
  b.guide='off';
  for(let i=0;i<240*23;i++){
    const axis=a.pose.d>750&&a.pose.d<a.track.turns[0].end?a.track.turns[0].side:0;
    a.step({throttle:1,axis});b.step({throttle:1,axis});
    if(i%83===0)assert.equal(a.pose.offset,b.pose.offset);
  }
  assert.equal(a.distance,b.distance);
  assert.equal(a.state.steerAngle,b.state.steerAngle);
});
