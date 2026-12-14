import assert from 'node:assert/strict';
import {venue} from '../src/venues.js';
import {raceOptions,RaceTraffic} from '../src/race-traffic.js';
import {RaceSession} from '../src/race.js';
import {racingLine} from '../src/racing-line.js';
import {garage} from '../src/garage.js';
import {DT} from '../src/spec.js';
import {lessonPlan,instructor} from '../src/instructor.js';
import {PIT_LIMIT} from '../src/pit-lane.js';

// Drive the player's normal physics and paddle/telemetry path, not a vehicle
// moved to checkpoints. A test instructor supplies only pedals and rack.
function sprint(id){
  const game=new RaceSession('standard',venue(id),garage[0],{distance:3,grid:'front',level:'club',size:8});
  const field=game.race;
  game.plan=lessonPlan(game.line,game.track,game.vehicle);
  game.car.setAssists({braking:'off',traction:'full',stability:'full',drs:true});
  let waiting=0,peak=0,tire=null,prior=game.distance,armed=false,stationary=0,past=null,maxWear=0;
  const laps=[];
  for(let i=0;i<205000 && field.phase!=='finished';i++){
    const control=field.phase==='running'&&!field.player.pit?instructor(game,{}):{throttle:1};
    game.step(control);
    if(!armed&&game.distance>game.track.length*.5){
      armed=field.request();
      tire=field.player.next;
    }
    const p=field.player;
    peak=Math.max(peak,game.state.speed);maxWear=Math.max(maxWear,p.wear);
    if(p.pit){
      if(p.pit.inBox){waiting+=DT;assert.equal(game.state.speed,0);}
      if(p.pit.phase==='lane'||p.pit.phase==='out')
        assert.ok(game.state.speed<=PIT_LIMIT+1e-4);
      assert.ok(game.distance-prior>=-.001&&game.distance-prior<1.55);
    }
    if(game.last&&game.last!==past) {
      past=game.last;
      laps.push([past.time.toFixed(2),p.wear.toFixed(3),game.state.fuel.toFixed(2),p.order]);
    }
    prior=game.distance;
    stationary=field.phase==='running'&&!p.pit&&game.state.speed<1?stationary+DT:0;
    if(stationary>12)break;
  }
  console.log('RACE dry run',id,JSON.stringify({laps,phase:field.phase,done:field.player.completed,
    metres:Math.floor(game.distance),lane:game.pose.offset.toFixed(1),rank:field.player.order,
    hits:game.hits,contacts:field.contacts,peak:Math.round(peak*3.6),maxWear:maxWear.toFixed(3),
    tyre:game.state.compound,waiting:waiting.toFixed(2),count:field.player.stops,
    pitSeconds:field.player.lastStop,remaining:game.state.fuel}));
  assert.ok(field.classified&&field.player.completed===3,id+' finish');
  assert.ok(peak>68&&field.player.stops===1&&waiting>2.65);
  assert.equal(game.state.compound,tire);
  assert.ok(game.lastData?.finished&&game.lastData.samples.length>100);
  assert.ok(game.state.fuel>0);
  assert.equal(game.race.order.length,8);
}
for(const id of ['monza','spielberg','spa','silverstone','shanghai','interlagos','yunling'])sprint(id);

// Stress a full field with a stationary player. The pack must be able to
// pass, lap a slower entry and finish after multiple independent strategies.
const track=venue('spielberg');
const race=new RaceTraffic(track,racingLine(track),raceOptions(track,{distance:'100%',grid:'front',size:12,level:'pro'}),garage[0]);
race.phase='running';
let sims=0,stale=0,prev=0,fast=0;
const start=performance.now();
while(race.cars.some(c=>c.finished==null)&&sims<8100/DT){
  race.step(DT);
  if(sims++%240===0) {
    const lead=Math.max(...race.cars.map(c=>c.distance));
    stale=lead<=prev+.1?stale+1:0;
    prev=lead;
    for(const c of race.cars){
      assert.ok(Number.isFinite(c.distance)&&Number.isFinite(c.offset)&&Number.isFinite(c.speed));
      if(c.finished==null && c.speed>fast)fast=c.speed;
    }
    if(stale>25&&!race.winner) {
      console.log('Traffic stopped',race.cars.map(c=>[c.name,c.line,c.velocity,c.speed,c.evading]));
      break;
    }
  }
}
race.sort();
console.log('RACE endurance',JSON.stringify({id:track.id,seconds:race.elapsed,peak:fast*3.6,
  wallSeconds:(performance.now()-start)/1000,record:race.order.map(c=>[c.name,c.completed,
    c.stops,c.finished?.toFixed(1),Math.round(c.distance),c.fuel.toFixed(1),c.offset.toFixed(2)])}));
assert.equal(race.winner?.completed,71);
assert.ok(race.cars.every(c=>c.finished!=null&&c.stops>=1&&c.completed>50));
assert.equal(race.order.at(-1),race.player);
