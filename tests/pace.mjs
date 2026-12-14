import assert from 'node:assert/strict';
import {DrivingSession} from '../src/session.js';
import {venue} from '../src/venues.js';
import {FormulaCar} from '../src/vehicle.js';
import {garage} from '../src/garage.js';
import {lineSteering} from '../src/instructor.js';
import {paceSettings} from '../src/pace.js';
import {prepareCar,planFor} from '../src/setup.js';
import {paceCurve,pacePedals,demandAt} from '../src/pace.js';
import {DT} from '../src/spec.js';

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

function stint(name,options=null,vehicle=garage[0],laps=2,track=venue('spa')){
  const game=new DrivingSession(options?.mode??'beginner',track,vehicle);

  const {line}=game;
  function drive(){
    if(!options)return {throttle:1};
    const cmd=pacePedals(game,lineSteering(game,options),options);
    if(options.deploy)cmd.ers=game.state.speed<options.deploy?'overtake':'off';
    return cmd;
  }
  if(options){
    game.setAid('braking','off');
    game.setGearbox('auto');
    const speed=paceCurve(line,vehicle,options);
    game.plan={demand:d=>demandAt(line,speed,d)};
  }else game.setLesson('demo');
  let previous=0;
  for(let lap=1;lap<=laps;lap++){
    let grip=1,heat=0,core=0,wear=0,slip=0,firstSlide,brakes=0,prev=false;
    const tyre=[],grades=[],exit=[],vmax=[],split=[],sectorSpeed=[],mins=track.turns.map(()=>Infinity);
    let out=0,peak=0,max=0,error=0,first=0,worst=0,gas=0,brake=0,lat=0,long=0,drs=0;
    const gates=[...track.sectors.slice(1),track.length],s=game.state;
    for(let i=0;i<210/DT && game.lap===lap && !game.hits;i++){
      game.step(drive());
      const p=game.pose,v=s.speed*3.6,e=Math.abs(p.offset-line.at(p.d).offset);
      max=Math.max(max,v);
      if(i%4===0){
        for(const w of s.wheels){
          grip=Math.min(grip,w.tireGrip);heat=Math.max(heat,w.tireTemp);
          wear=Math.max(wear,w.wear);core=Math.max(core,w.coreTemp);
        }
        slip=Math.max(slip,Math.abs(s.sideslip)*57.3);
        if(s.brake>.12&&!prev)brakes++;
        prev=s.brake>.12;
        if(Math.abs(s.sideslip)>.12&&!firstSlide)firstSlide=[round(p.d),round(v),round(s.brake*100),round(s.throttle*100),round(p.offset*10)];
        if(p.d>=(tyre.length+1)*500)tyre.push([round(v),round(Math.min(...s.wheels.map(w=>w.tireGrip))*100),round(Math.max(...s.wheels.map(w=>w.tireTemp)))]);
        lat=Math.max(lat,Math.abs(s.ay));long=Math.max(long,-s.ax);
        for(const [j,t] of track.turns.entries()){
          if(p.d>=t.start-20&&p.d<t.end+10)mins[j]=Math.min(mins[j],round(v));
          if(!exit[j]&&p.d>t.end)exit[j]=round(v);
        }
        if(s.throttle>.97)gas+=4*DT;
        if(s.brake>.1)brake+=4*DT;
        if(s.drs)drs+=4*DT;
      }
      if(game.lap===lap && (lap>1||p.d>80)){
        if(e>peak){peak=e;worst=round(p.d);}
        error+=e;
        if(Math.abs(p.offset)>track.halfWidth(p.d)||s.wheels.every(w=>Math.abs(w.trackOffset)>w.trackEdge+(w.front?.1525:.2025))){
          first||=round(p.d);out++;
        }
      }
      if(game.distance-(lap-1)*track.length>=gates[split.length]){
        split.push(game.elapsed-previous);previous=game.elapsed;
        sectorSpeed.push(round(v));vmax.push(round(max));max=0;
      }
    }
    for(const t of track.turns){
      const rows=line.points.filter(p=>p.d>=t.start&&p.d<t.end);
      grades.push([round(t.apex),round(t.radius),round(1/Math.max(...rows.map(p=>Math.abs(p.curvature)))),
        round(Math.min(...rows.map(p=>p.target))*3.6),game.plan?round(Math.min(...rows.map(p=>game.plan.demand(p.d)))*3.6):null]);
    }
    const complete=game.lap===lap+1;
    const time=complete?game.last.time:null;
    const result={lap,time,split,sectorSpeed,vmax,mins,peak,worst,mean:time?error*DT/time:null,
      fuel:s.fuel,used:s.ersOut*1e-6,charge:s.charge,shifts:game.lastData?.down.length,
      out,first,hits:game.hits,stop:complete?0:round(game.pose.d),lat:lat/9.81,long:long/9.81,gas,brake,drs,brakes,grip,heat,core,wear,slip,firstSlide};
    report(name,result);
    if(name==='instructor'&&lap===2)report('turns [apex,road R,line R,line kmh,plan kmh]',grades);
    if(name==='instructor'&&lap<=2){
      report('pedals'+lap,game.lastData?.brakes.map(q=>[round(q.at),round(q.speed*3.6),q.gear]));
      report('shifts'+lap,game.lastData?.down.map(q=>[round(q.at),round(q.speed*3.6),q.gear]));
    }
    if(name==='instructor'&&lap<=2)report('markers'+lap,(lap===1?game.plan.launch:game.plan.zones).map(z=>
      [z.turn,round(z.start),round(z.approach*3.6),round(z.speed*3.6)]));
    if(!options)assert.ok(complete&&out===0&&!game.hits&&!game.last.valid);
    if(!complete||game.hits||out)break;
  }
}
report('sectors',track.sectors);
straight();
stint('instructor',null,garage[0],7,track);
for(const car of garage.slice(1))stint(car.id,null,car,3,track);
const base=paceSettings(garage[0]);
const qualifying=prepareCar(garage[0],planFor(garage[0],'qualifying'));
stint('qualifying',null,qualifying,3,track);
for(const compound of ['medium','hard'])stint(compound,null,{...garage[0],compound,fuel:8},2,track);
for(const name of ['speed','grip','stable','kerbs'])
  stint(name,null,prepareCar(garage[0],planFor(garage[0],name)),2,track);
for(const [lateral,braking,understeer,span] of [
  [1.01,1.27,.026,.35],[1.02,1.3,.028,.33],[1.02,1.35,.032,.34],
  [1.025,1.29,.029,.36],[1.035,1.3,.031,.35],[1.045,1.28,.032,.32],
])for(const car of [garage[0],qualifying])
  stint([car.compound??'medium',lateral,braking,understeer,span].join('/'),
    {...base,lateral,braking,understeer,span},car,2,track);
for(const id of ['monza','shanghai','yunling','interlagos','spielberg','silverstone'])
  stint(id,base,qualifying,2,venue(id));
