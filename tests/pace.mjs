import assert from 'node:assert/strict';
import {DrivingSession} from '../src/session.js';
import {venue} from '../src/venues.js';
import {FormulaCar} from '../src/vehicle.js';
import {garage} from '../src/garage.js';
import {lineSteering} from '../src/instructor.js';
import {entrySpeed} from '../src/assists.js';
import {CAR,DT,unit} from '../src/spec.js';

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
  car.reset(300/3.6);
  let peak=0;
  while(car.state.speed>100/3.6 && car.state.time<10){
    car.step({brake:1});peak=Math.max(peak,-car.state.ax);
  }
  report('300-100',{m:car.state.distance,s:car.state.time,g:peak/9.81});
}

// Measured line radius only; remove the centre-line cap and vary just the
// demanded pedal/turn envelope. All grip, mass, gearing and drag stay fixed.
function experiment(game,lateral,longitudinal){
  const {points,step}=game.line,n=points.length,ix=i=>(i+n)%n;
  const demand=points.map(p=>Math.min(102,entrySpeed(1/Math.max(.0001,Math.abs(p.curvature)),lateral)));
  for(let i=2*n-1;i>=0;i--){
    const j=ix(i),p=points[j],w=demand[ix(i+1)];
    const decel=(11.6+.0025*w*w)*longitudinal+9.81*p.slope;
    demand[j]=Math.min(demand[j],Math.sqrt(w*w+2*decel*p.ds));
  }
  for(let i=0;i<2*n;i++){
    const j=ix(i-1),v=demand[j];
    demand[ix(i)]=Math.min(demand[ix(i)],Math.sqrt(v*v+2*points[j].ds*(13-9.81*points[j].slope)));
  }
  const at=d=>demand[round(d/step)%n];
  return ()=>{
    const {state:s,pose:p}=game;
    const look=Math.max(2,s.speed*.11),v=at(p.d),next=at(p.d+look);
    const request=(next*next-v*v)/(2*look)+5*(v-s.speed)+s.dragX/s.mass+9.81*p.slope+.4;
    const throttle=unit((request+1.7)/Math.max(6,Math.min(14,632/s.speed)));
    const brake=unit((-request-1.7)*s.mass/CAR.maxBrakeForce);
    return {throttle,brake,steer:lineSteering(game)};
  };
}

function stint(name,lateral=0,longitudinal=1,vehicle=garage[0]){
  const game=new DrivingSession('beginner',track,vehicle);
  const {line}=game;
  if(lateral)game.setAid('braking','off');
  else game.setLesson('demo');
  const drive=lateral?experiment(game,lateral,longitudinal):()=>({throttle:1});
  let previous=0;
  for(let lap=1;lap<=2;lap++){
    const grades=[],exit=[],vmax=[],split=[],sectorSpeed=[],mins=track.turns.map(()=>Infinity);
    let out=0,peak=0,max=0,error=0,first=0,worst=0,gas=0,brake=0,lat=0,long=0,drs=0;
    const gates=[...track.sectors.slice(1),track.length],s=game.state;
    for(let i=0;i<210/DT && game.lap===lap && !game.hits;i++){
      game.step(drive());
      const p=game.pose,v=s.speed*3.6,e=Math.abs(p.offset-line.at(p.d).offset);
      max=Math.max(max,v);
      if(i%4===0){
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
    const result={lap,time,split,sectorSpeed,vmax,mins,exit,peak,worst,mean:time?error*DT/time:null,
      out,first,hits:game.hits,stop:complete?0:round(game.pose.d),lat:lat/9.81,long:long/9.81,gas,brake,drs};
    report(name,result);
    if(!lateral&&lap===2)report('turns [apex,road R,line R,line kmh,plan kmh]',grades);
    if(!lateral)assert.ok(complete&&out===0&&!game.hits&&!game.last.valid);
    if(!complete||game.hits||out)break;
  }
}
report('sectors',track.sectors);
straight();
stint('instructor');
stint('path-only',.81,.92);
stint('late-brake',.95,1.17);
stint('attack',1.055,1.32);
stint('low-drag',.95,1.17,garage[1]);
