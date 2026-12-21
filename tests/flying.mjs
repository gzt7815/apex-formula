import assert from 'node:assert/strict';
import {RaceSession} from '../src/race.js';
import {garage} from '../src/garage.js';
import {venue,venues} from '../src/venues.js';
import {prepareCar,planFor} from '../src/setup.js';
import {DT} from '../src/spec.js';
import {angle} from '../src/circuit.js';
import {qualify} from '../src/timing.js';

const failures=[];
const kmh=v=>Math.round(v*3.6);
const round=v=>Math.round(v*100)/100;
const gas={throttle:1,axis:0};
const interference={axis:1,brake:1,downshift:true};
for(const {id} of venues){
  const track=venue(id),row=[];
  for(const base of garage){
    const vehicle=prepareCar(base,planFor(base,'qualifying'));
    const g=new RaceSession('beginner',track,vehicle,{solo:true});
    let requests=0;
    const watch=qualify(g,'',()=>{},{start:async()=>{requests++;}});
    g.ranked=true;
    assert.equal(g.startFlying(),true);
    const run=g.runIn;
    let min=Infinity;
    while(g.runIn?.automatic&&g.elapsed<22){
      g.step(interference);
      watch();
      min=Math.min(min,g.pose.edge-Math.abs(g.pose.offset));
    }
    const time=g.elapsed,v=g.state.speed,offset=g.pose.offset;
    const yaw=angle(g.state.heading-g.pose.heading);
    const autoInvalid=g.invalid;
    assert.equal(requests,0);
    assert.equal(g.gearbox,'auto');
    while(g.runIn&&g.elapsed<25){
      g.step(gas);
      watch();
    }
    const line=g.state.speed;
    row.push([base.id,round(time),kmh(v),kmh(line),round(offset),round(yaw*180/Math.PI),round(min)]);
    if(g.hits||g.invalid||g.runIn||g.lap!==1||g.last||g.best||g.lastData||g.assisted||
        !g.lapData.flying||g.distance<0||g.distance>.55||requests!==1||
        g.lapStart!==g.elapsed||!(line>27&&v>24&&time>2)){
      failures.push({id,car:base.id,autoInvalid,invalid:g.invalid,hits:g.hits,
        requests,line:kmh(line),handoff:kmh(v),yaw:round(yaw),from:round(run.from),
        handover:round(run.handover),distance:round(g.distance),time:round(time),end:round(g.elapsed)});
    }
  }
  console.log('FLYING',id,JSON.stringify(row));
}
console.log('Start checks',venues.length*garage.length,'failed',failures.length);
for(const error of failures)console.log('FAILED',JSON.stringify(error));
assert.deepEqual(failures,[]);

const testTrack=venue('bahrain');
const g=new RaceSession('standard',testTrack,garage.at(-1),{solo:true});
g.setGearbox('manual');
g.setLesson('coach');
const aids={...g.car.assists};
assert.ok(g.startFlying());
const spawn=g.distance;
for(let i=0;i<1/DT;i++)g.step(interference);
assert.ok(g.distance>spawn);
assert.ok(g.startFlying());
assert.equal(g.distance,spawn);
assert.equal(g.elapsed,0);
for(let i=0;i<20/DT&&g.runIn?.automatic;i++)g.step(interference);
assert.equal(g.assisted,false);
assert.equal(g.gearbox,'manual');
assert.deepEqual(g.car.assists,aids);
g.step({brake:1,axis:-1});
assert.ok(g.state.brake>0);
g.startFlying();
g.restart();
assert.equal(g.runIn,null);
assert.equal(g.gearbox,'manual');
assert.equal(g.state.speed,0);
assert.equal(g.started,false);
g.setLesson('demo');
assert.equal(g.startFlying(),false);
const r=new RaceSession('beginner',testTrack,garage[0],{size:4,grid:'front',distance:3});
assert.equal(r.startFlying(),false);
assert.equal(r.race.phase,'grid');
