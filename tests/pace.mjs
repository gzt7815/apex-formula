import assert from 'node:assert/strict';
import {DrivingSession} from '../src/driving/session.js';
import {venue} from '../src/circuits/venues.js';
import {FormulaCar} from '../src/physics/vehicle.js';
import {garage} from '../src/cars/garage.js';
import {prepareCar,planFor} from '../src/cars/setup.js';
import {DT} from '../src/physics/spec.js';

// Published physics, normal human inputs only. Separate driver policy from
// chassis performance. A run with an excursion must not count as a clean lap.
const track=venue('spa'),round=Math.round;
function report(label,results){
  console.log('PACE',label,JSON.stringify(results,(_,v)=>typeof v==='number'?Number(v.toFixed(3)):v));
}
function straight(){
  const car=new FormulaCar({assists:'beginner',fuel:24});
  const checkpoints=[100,200,300,320,338];
  const acceleration={};
  let power=0,ice=0;
  const s=car.state;
  while(s.time<42){
    car.step({throttle:1});
    power=Math.max(power,s.enginePower+s.ersPower);ice=Math.max(ice,s.enginePower);
    if(s.speed*3.6>=checkpoints[0])acceleration[checkpoints.shift()]=[s.time,s.distance];
  }
  report('straight',{acceleration,kph:s.speed*3.6,power:power*.001,ice:ice*.001,gear:s.gear});
  assert.ok(ice>550000&&ice<560000&&power<=ice+120001);
  car.reset(300/3.6);
  let peak=0;
  while(car.state.speed>100/3.6 && car.state.time<10){
    car.step({brake:1});peak=Math.max(peak,-car.state.ax);
  }
  report('300-100',{m:car.state.distance,s:car.state.time,g:peak/9.81});
}

// Samples always come from a normal demo session. In addition to the
// game's "assisted" bit, independently check contact patches, distance,
// sectors and the simulation clock so a cut or a reset cannot improve pace.
const failures=[];
function stint(name,vehicle,track,laps=2){
  const game=new DrivingSession('beginner',track,vehicle);
  game.setLesson('demo');
  const {line,state:s}=game;
  const results=[];
  let previous=0;
  for(let lap=1;lap<=laps;lap++){
    const gates=[...track.sectors.slice(1,3),track.length];
    const split=[],sectorSpeed=[],vmax=[],mins=track.turns.map(()=>Infinity);
    let grip=2,heat=0,wear=0,peak=0,worst=0,max=0,error=0,n=0,out=0,first=0;
    let gas=0,brake=0,lat=0,long=0;
    for(let i=0;i<180/DT && game.lap===lap && !game.hits;i++){
      game.step({throttle:i===0?1:0});
      const p=game.pose,v=s.speed*3.6;
      max=Math.max(max,v);
      if(i%4===0){
        for(const w of s.wheels){
          grip=Math.min(grip,w.tireGrip);
          heat=Math.max(heat,w.tireTemp);
          wear=Math.max(wear,w.wear);
        }
        lat=Math.max(lat,Math.abs(s.ay));
        long=Math.max(long,-s.ax);
        for(const [j,t] of track.turns.entries())
          if(p.d>=t.start-20&&p.d<t.end+10)mins[j]=Math.min(mins[j],round(v));
        if(s.throttle>.97)gas+=4*DT;
        if(s.brake>.1)brake+=4*DT;
      }
      if(Math.abs(p.offset)>track.halfWidth(p.d)||
          s.wheels.every(w=>Math.abs(w.trackOffset)>w.trackEdge+w.width*.5)){
        first||=round(p.d);out++;
      }
      if(lap>1||p.d>80){
        const e=Math.abs(p.offset-line.at(p.d).offset);
        if(e>peak){peak=e;worst=round(p.d);}
        error+=e;n++;
      }
      if(game.distance-(lap-1)*track.length>=gates[split.length]-1e-7){
        split.push(game.elapsed-previous);previous=game.elapsed;
        sectorSpeed.push(round(v));vmax.push(round(max));max=0;
      }
    }
    const complete=game.lap===lap+1;
    const time=complete?game.last.time:null;
    const trace=complete?game.lastData:game.lapData;
    const result={lap,time,split,sectorSpeed,vmax,mins,peak,worst,mean:error/n,
      fuel:s.fuel,used:s.ersOut*1e-6,charge:s.charge,shifts:trace.down.length,
      out,first,hits:game.hits,lat:lat/9.81,long:long/9.81,gas,brake,brakes:trace.brakes.length,grip,heat,wear};
    results.push(result);
    report(name,result);
    if(name==='instructor'&&lap<=2){
      const zones=lap===1?game.plan.launch:game.plan.zones;
      report('markers'+lap,zones.map(z=>[z.turn,round(z.start),round(z.approach*3.6),round(z.speed*3.6)]));
      report('pedals'+lap,trace.brakes.map(q=>[round(q.at),round(q.speed*3.6),q.gear]));
      report('shifts'+lap,trace.down.map(q=>[round(q.at),round(q.speed*3.6),q.gear]));
    }
    const clean=complete&&!out&&!game.hits&&!game.best&&!game.last.valid&&!trace.resets.length
      &&Math.abs(game.elapsed-s.time)<1e-6&&split.length===3&&trace.splits.length===3
      &&trace.splits.every((x,i)=>Math.abs(x.time-split[i])<1e-6)
      &&Math.abs(time-split.reduce((a,b)=>a+b,0))<1e-6;
    if(!clean||peak>3||error/n>.48)failures.push([name,lap,time,peak,out,game.hits]);
    if(!complete||game.hits||out)break;
  }
  return results;
}
straight();
const stock=garage.find(v=>v.model==='sf25'),qualifying=prepareCar(stock,planFor(stock,'qualifying'));
const demo=stint('instructor',stock,track,7);
const quali=stint('qualifying',qualifying,track,3);
for(const car of garage.filter(v=>v!==stock))stint(car.id,car,track,3);
for(const compound of ['medium','hard'])stint(compound,{...stock,compound,fuel:8},track);
for(const name of ['speed','grip','stable','kerbs'])
  stint(name,prepareCar(stock,planFor(stock,name)),track);
for(const id of ['monza','shanghai','bahrain','interlagos','spielberg','silverstone']){
  const other=venue(id);
  for(const car of garage)stint(id+'-'+car.id,car,other);
  stint(id+'-soft',qualifying,other);
}
assert.deepEqual(failures,[],'Incomplete, off-track or poorly controlled laps');
const flying=demo[1],attack=quali[1];
// Real reference is an external check, never an input to the simulation.
// https://www.formula1.com/en/results/2025/races/1265/belgium/qualifying
const pole=100.562;
report('compare',{pole,stock:flying.time,soft:attack.time,difference:attack.time-pole});
assert.ok(demo[0].time>flying.time && Math.abs(flying.time-pole)<5);
assert.ok(Math.abs(attack.time-pole)<2.5 && attack.time<flying.time);
assert.ok(attack.sectorSpeed[0]>325 && attack.sectorSpeed[0]<350);
assert.ok(flying.mins[2]>288 && attack.mins[9]>267);
assert.ok(demo.at(-1).time<flying.time+3 && demo.at(-1).wear<.4);
assert.ok(demo.every((lap,i)=>!i||lap.wear>demo[i-1].wear&&lap.fuel<demo[i-1].fuel));
