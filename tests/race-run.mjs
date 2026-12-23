import assert from 'node:assert/strict';
import {venue,rounds} from '../src/circuits/venues.js';
import {raceOptions,RaceTraffic} from '../src/race/race-traffic.js';
import {RaceSession} from '../src/race/race.js';
import {racingLine} from '../src/driving/racing-line.js';
import {garage} from '../src/cars/garage.js';
import {DT} from '../src/physics/spec.js';
import {lessonPlan,instructor} from '../src/driving/instructor.js';
import {activeLane} from '../src/circuits/pit-lane.js';

// Drive the player's normal physics and paddle/telemetry path, not a vehicle
// moved to checkpoints. A test instructor supplies only pedals and rack.
function sprint(id){
  const game=new RaceSession('standard',venue(id),garage[0],{distance:3,grid:'front',level:'club',size:8});
  const field=game.race;
  game.plan=lessonPlan(game.line,game.track,game.vehicle);
  game.car.setAssists({braking:'off',traction:'full',stability:'full',drs:true});
  let waiting=0,peak=0,tire=null,prior=game.distance,armed=false,stationary=0,past=null,maxWear=0;
  const laps=[];
  const approach=[];
  for(let i=0;i<205000 && field.phase!=='finished';i++){
    const control=field.phase==='running'&&!field.player.pit?instructor(game,{}):{throttle:1};
    const contacts=field.contacts,hits=game.hits,inLane=field.player.pit;
    game.step(control);
    if(i%24===0){
      if(approach.length===16)approach.shift();
      approach.push([Math.round(game.distance),+game.pose.offset.toFixed(1),+game.state.speed.toFixed(1),
        field.cars.filter(c=>Math.abs(c.distance-game.distance)<29).map(c=>[
          c.id,Math.round(c.distance-game.distance),+c.offset.toFixed(1),Math.round(c.speed),c.intent,Math.round(c.velocity),+c.lateral.toFixed(1)])]);
    }
    if((contacts!==field.contacts||hits!==game.hits)&&contacts<10&&hits<5){
      if(!contacts&&!hits)console.log('Approach',id,JSON.stringify(approach));
      const v=game.state,p=game.pose;
      console.log('Race event',id,JSON.stringify({d:game.distance,offset:p.offset,target:game.line.at(p.d).offset,
        heading:v.heading-p.heading,yaw:v.yawRate,speed:v.speed,gear:v.gear,safe:field.safeSpeed,damage:v.damage,
        contacts:field.contacts,hits:game.hits,exit:!!inLane,
        near:field.cars.filter(c=>Math.abs(c.distance-game.distance)<16).map(c=>[c.id,c.distance,c.offset,c.speed])}));
    }
    if(!armed&&game.distance>game.track.length*.5){
      armed=field.request();
      tire=field.player.next;
    }
    const p=field.player;
    peak=Math.max(peak,game.state.speed);maxWear=Math.max(maxWear,p.wear);
    if(p.pit){
      if(p.pit.inBox){waiting+=DT;assert.equal(game.state.speed,0);}
      if(p.pit.phase==='lane'||p.pit.phase==='out')
        assert.ok(game.state.speed<=activeLane(game.track).speedLimit/3.6+1e-4);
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
  assert.equal(game.hits,0,id+' wall strikes from the front row');
  assert.equal(field.contacts,0,id+' opening stint with a clear road');
}
const failures=[];
for(const id of rounds.map(v=>v.id)){
  try{sprint(id);}catch(error){console.error('Sprint failure',id,error);failures.push(id);}
}
// Preserve every failed circuit through the final assertion. Still exercise
// the long races so an unrelated short-race incident cannot mask a deadlock.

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

// A full race with the actual player car, energy stores, thermal model,
// a lap recorder, 11 opponents, and two calls issued through the same
// controls as the HUD. Do not teleport, top up fuel or skip any physics.
function fullRace(id,distance,grid,level,calls){
  const start=performance.now();
  const track=venue(id);
  const game=new RaceSession('standard',track,{...garage[0],compound:'medium'},
    {distance,grid,size:12,level});
  const field=game.race,p=field.player;
  game.plan=lessonPlan(game.line,track,game.vehicle);
  game.car.setAssists({braking:'off',traction:'full',stability:'full',drs:true});
  const laps=[],stints=[];
  let priorFuel=p.fuel,spent=0,high=0,lastLap=0,past=0,count=0,stall=0;
  let maxTemp=0,close=0,contacts=0,hits=0,waves=0;
  const incidents=[],recent=[];
  for(let i=0;i<8500/DT&&field.phase!=='finished';i++){
    if(!p.pit&&!p.requested&&p.completed+1===calls[count]&&game.pose.d>track.length*.5){
      assert.ok(field.request());
      count++;
    }
    game.step(field.phase==='running'&&!p.pit?instructor(game,{}):{throttle:1});
    if(p.pit?.inBox)spent+=DT;
    maxTemp=Math.max(maxTemp,game.state.engineTemp);
    if(field.safeSpeed<game.state.speed)close+=DT;
    if(i%240===0&&field.cars.some(c=>c.yieldTo))waves++;
    if(i%24===0){
      if(recent.length===21)recent.shift();
      recent.push([Math.round(p.d),+p.offset.toFixed(1),+p.speed.toFixed(1),
        field.cars.filter(c=>Math.abs(c.distance-p.distance)<30).map(c=>[c.id,+(c.distance-p.distance).toFixed(1),
          +c.offset.toFixed(1),+c.speed.toFixed(1),c.intent,+c.velocity.toFixed(1),+c.lateral.toFixed(1),+c.line.toFixed(1)])]);
    }
    if(game.hits!==hits||field.contacts!==contacts){
      if(incidents.length<2)console.log('Endurance approach',id,JSON.stringify(recent));
      const other=field.cars.find(c=>c.contact);
      if(incidents.length<8)incidents.push([p.completed,Math.round(p.d),p.speed.toFixed(2),p.offset.toFixed(2),
        other?[Math.round(other.d),other.offset.toFixed(2),other.speed.toFixed(1),other.yieldSide,other.focus?.id,other.pit?.x,other.requested,field.safeSpeed]:null,
        p.wear.toFixed(2),game.hits,field.contacts,game.state.damage.frontWing.toFixed(2)]);
      hits=game.hits;contacts=field.contacts;
    }
    if(p.stops!==past){
      // Pit boxes are on both sides of the timing line. The in-lap
      // is fixed on entry, while completed laps change at the line.
      const stop=p.pit,inLap=stop.crossing/track.length;
      assert.equal(inLap,calls[past]);
      assert.equal(p.completed,inLap-(stop.box<0?1:0));
      assert.ok(Math.abs(stop.x-stop.box)<.01);
      stints.push([inLap,p.compound,high.toFixed(3),p.fuel.toFixed(1),p.completed+1]);
      assert.ok(p.wear<.002&&p.pit.inBox);
      past=p.stops;high=0;
    }
    high=Math.max(high,p.wear);
    if(lastLap!==p.completed){
      assert.equal(p.completed,lastLap+1);
      assert.ok(p.fuel<game.config.fuel&&game.lastData?.finished);
      lastLap=p.completed;
      laps.push([p.completed,Math.round(p.last*100)/100,p.order]);
    }
    stall=!p.pit&&field.phase==='running'&&game.state.speed<.8?stall+DT:0;
    if(stall>10)break;
    assert.ok(Number.isFinite(p.distance+p.wear+p.fuel+game.state.speed)&&p.fuel<=priorFuel);
    priorFuel=p.fuel;
  }
  console.log(distance==='100%'?'RACE full-distance player':'RACE mixed-grid player',
    JSON.stringify({id,grid,level,seconds:field.elapsed,rank:p.order,
    metres:Math.round(game.distance-p.start),laps:p.completed,stints,finalWear:high,fuel:p.fuel,
    service:spent,first:laps[0],last:laps.at(-1),hits:game.hits,contacts:field.contacts,
    maxTemp,incidents,close,waves,damage:game.state.damage,offset:p.offset,d:p.d,
    speed:p.speed,yaw:Math.sin(p.heading-p.roadHeading),leader:field.leader,
    passes:field.passes,pace:laps.slice(1).reduce((v,l)=>Math.min(l[1],v),Infinity),
    opponentLaps:field.cars.map(c=>c.completed),opponentStops:field.cars.map(c=>c.stops),
    decisions:field.cars.map(c=>[c.number,c.style.label,...[c.attackSeconds,c.defenceSeconds,c.drsSeconds].map(Math.round),c.stopReason]),
    elapsedCPU:(performance.now()-start)/1000}));
  assert.ok(field.classified&&p.finished>0&&!field.retired);
  assert.equal(p.completed,game.config.laps);
  // Deterministic instructor baselines. Allow an occasional harmless rub
  // when being lapped or racing two wide, never a wall strike or damage.
  assert.equal(game.hits,0,id+' wall strikes');
  assert.ok(field.contacts<=Math.ceil(p.completed/30),id+' repeated contact: '+field.contacts);
  for(const [part,value] of Object.entries(game.state.damage))
    assert.equal(value,0,id+' damage to '+part);
  assert.equal(p.stops,calls.length);
  assert.ok(Math.abs(spent-2.7*calls.length)<.012);
  assert.deepEqual(stints.map(stint=>stint[0]),calls);
  assert.deepEqual(stints.map(stint=>stint[1]),calls.map((_,i)=>i%2?'medium':'hard'));
  assert.ok(p.fuel>0&&p.best>1&&field.order.length===12);
  assert.ok(field.cars.every(c=>c.completed>=Math.floor(game.config.laps*.6)));
  if(distance==='100%')assert.ok(field.cars.every(c=>c.stops&&c.completed>42));
  if(grid==='mid')assert.ok(field.passes>0);
}
for(const params of [
  ['spielberg','100%','front','sport',[24,49]],['spa','25%','mid','sport',[5]],
  // The last row has to clear the entire queue. Include the slowest
  // street hairpin, the narrowing spiral and the braking run in Baku.
  ['monaco','3','last','sport',[2]],['shanghai','3','mid','club',[2]],['baku','3','last','pro',[2]]
]){
  try{fullRace(...params);}
  catch(error){console.error('Race failure',params[0],error);failures.push(params[0]);}
}
assert.deepEqual(failures,[],'Every sprint, traffic scenario and endurance drive must pass');
