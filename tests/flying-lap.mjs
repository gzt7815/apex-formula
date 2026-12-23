import assert from 'node:assert/strict';
import {DrivingSession} from '../src/driving/session.js';
import {garage} from '../src/cars/garage.js';
import {prepareCar,planFor} from '../src/cars/setup.js';
import {DT} from '../src/physics/spec.js';

// Second pass after the rendered lap. Fly a complete qualifying stint on the
// same published sources, saving speeds and heading without coarse HUD
// sampling. Do not use a recorded racing line to place or move the car.
export function flyingLap(track){
  const base=garage[0];
  const car=prepareCar(base,planFor(base,'qualifying'));
  const g=new DrivingSession('beginner',track,car);
  g.setLesson('demo');
  const v=g.state,times=[],round=Math.round;
  const points=[],turns=track.turns.map(t=>({label:t.label,v:Infinity,peak:0,margin:Infinity}));
  let excursion=0,start=0,peak=0;
  for(let i=0;i<360/DT&&g.lap<=2&&!g.hits;i++){
    const lap=g.lap;
    g.step({throttle:i===0?1:0});
    if(g.lap!==lap){times.push(g.last.time);start=g.elapsed;}
    if(g.lap!==2)continue;
    const p=g.pose,kph=v.speed*3.6;
    peak=Math.max(peak,kph);
    if(v.wheels.every(w=>Math.abs(w.trackOffset)>w.trackEdge+w.width*.5))excursion++;
    if(p.d>=points.length*10)points.push([round(kph),round(v.heading*180/Math.PI),
      round(p.heading*180/Math.PI),round(p.offset*10),round(p.z*10),round((g.elapsed-start)*100)]);
    if(i%3)continue;
    for(const [j,t] of track.turns.entries()){
      if(p.d<t.start||p.d>t.end)continue;
      const stats=turns[j];
      if(kph<stats.v){stats.v=kph;stats.d=round(p.d);}
      stats.peak=Math.max(stats.peak,kph);
      stats.margin=Math.min(stats.margin,p.edge-Math.abs(p.offset));
    }
  }
  const report={id:track.id,times,peak:round(peak),hits:g.hits,excursion,resets:g.lastData?.resets?.length,
    turns:turns.map(({label,d,v,peak,margin})=>[label,d,round(v),round(peak),round(margin*100)])};
  console.log('STINT',JSON.stringify(report));
  console.log('SPEED',track.id,JSON.stringify(points.map(p=>p[0])));
  console.log('DIRECTION',track.id,JSON.stringify(points.map(p=>p[1])));
  assert.equal(g.hits,0);
  assert.equal(g.lap,3);
  assert.equal(report.resets,0);
  assert.equal(excursion,0,track.id+' all four wheels off');
  assert.equal(points.length,Math.ceil(track.length/10));
  assert.ok(turns.every(t=>Number.isFinite(t.v)&&t.peak>0));
  return {...report,channels:['km/h','yaw deg','road deg','offset dm','height dm','time cs'],everyMetres:10,points};
}
