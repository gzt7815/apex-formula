import {specFor} from '../physics/formula-specs.js';
import {deploymentCap,energyMap,launchSpeed} from '../physics/energy-2026.js';
import {entrySpeed} from '../physics/assists.js';
import {CAR,clamp,unit} from '../physics/spec.js';
import {conditions} from '../cars/wet-setup.js';

const attack=Object.freeze({lateral:1.02,braking:1.28,smoothing:19,preview:.26,blend:.55,span:.33,understeer:.028});
const reserve=Object.freeze({...attack,lateral:.88,braking:1.12,understeer:.021});
// The lower-drag 2026 platform carries less downforce into a turn. Keep
// the final braking phase progressive while the two flaps return to load.
const active=Object.freeze({...attack,lateral:.994,braking:1.155,understeer:.024,smoothing:15});
const turbo88=Object.freeze({...reserve,lateral:.84,braking:.98,smoothing:10});
const classic=Object.freeze({...attack,lateral:.955,braking:1.17,understeer:.022});
export function paceSettings(vehicle){
  const s=vehicle.setup;
  const extreme=vehicle.modifiedChassis&&(Math.abs(s.frontWing-s.rearWing)>.22||
    s.rearWing<.76||s.rollFront>.53||vehicle.bias<.54||s.spring>1.21);
  if(extreme||vehicle.fuel>40)return reserve;
  const C=specFor(vehicle);
  if(C.wing==='active')return active;
  if(C.model==='mp44')return turbo88;
  if(C.rim===13)return classic;
  return attack;
}

// Build a closed-loop velocity envelope from the drivable line, in metres.
// The centre-line fallback for a novice who misses an apex is inappropriate
// for a driver tracking the line to centimetres. Slope is signed uphill.
// Nothing here modifies the pose, clock, tyre forces or engine output.
export function paceCurve(line,vehicle,{lateral=.76,braking=1.02,smoothing=0,release=1}={}){
  const {points,step}=line,n=points.length;
  const C=specFor(vehicle);
  const ix=i=>(i+n)%n;
  const wet=conditions[vehicle?.weather];
  const tyre=wet?wet.grip:vehicle?.compound==='soft'?1.036:vehicle?.compound==='hard'?.969:1;
  if(wet){
    lateral=Math.min(.89,lateral);
    braking=Math.min(braking,1.05)*wet.grip;
  }
  const setup=vehicle?.setup??{};
  const brakeScale=Math.min(1,setup.brakePressure??1);
  const aero=Math.min(1,Math.sqrt(Math.min(setup.frontWing??1,setup.rearWing??1)*.36+.64));
  const curve=points.map((p,i)=>{
    let sum=0,total=0;
    const span=Math.round(smoothing*clamp(1-.74*Math.abs(p.curvature)*45,.25,1)/step);
    for(let j=-span;j<=span;j++){
      const weight=span+1-Math.abs(j);
      sum+=Math.abs(points[ix(i+j)].curvature)*weight;total+=weight;
    }
    return sum/total;
  });
  const speed=points.map((p,i)=>{
    const bank=clamp(1-.47*Math.sign(p.curvature)*(p.cross??0),.964,1.036);
    const radius=bank/Math.max(.00015,curve[i]);
    return Math.min(102,entrySpeed(radius,lateral*tyre,line.density,C)*aero);
  });
  // A fast car has substantially more downforce and drag when braking.
  // Reserve lateral force as steering builds, and for the reverse direction
  // at the entry of a chicane. Brake pressure and tyres are not instantaneous.
  for(let i=2*n-1;i>=0;i--){
    const j=ix(i),p=points[j],v=speed[ix(i+1)];
    const density=line.density??1;
    const lateralLoad=curve[j]*v*v/(14+.0049*density*v*v);
    const budget=Math.sqrt(1-Math.min(.82,lateralLoad*lateralLoad*release));
    const decel=(12.1+.003*density*v*v)*braking*budget*brakeScale+9.81*p.slope;
    speed[j]=Math.min(speed[j],Math.sqrt(v*v+2*decel*p.ds));
  }
  for(let i=0;i<2*n;i++){
    const j=ix(i-1),v=speed[j],p=points[j];
    speed[ix(i)]=Math.min(speed[ix(i)],Math.sqrt(v*v+2*p.ds*(14-9.81*p.slope)));
  }
  return speed;
}

// A braking envelope can be far above the speed the car can actually
// reach on a short straight. Project a full-throttle approach for boards
// only. The driver still follows the unconstrained envelope on the pedals.
export function reachable(line,track,speed,vehicle,standing,start=0){
  const ref=speed.slice(),n=ref.length;
  const C=specFor(vehicle);
  const electric=C.hybrid==='electric',map=electric?energyMap(track):null;
  const mass=C.dryMass+(vehicle.fuel??24);
  const drag=C.drag*(1+.16*((vehicle.setup?.rearWing??1)-1));
  const launch=standing?Math.max(0,Math.round(start/line.step)):0;
  if(standing){
    ref.fill(0,0,launch);
    ref[launch]=Math.min(ref[launch],Math.sqrt(2*11.8*Math.max(0,launch*line.step-start)));
  }
  let unlocked=!standing;
  for(let i=launch+1;i<(standing?n:2*n);i++){
    const j=(i-1)%n,p=line.points[j],v=ref[j];
    const flow=C.hybrid==='ers'?542000:electric?389000:.975*(C.power-C.motor);
    const assist=electric?.95*.76*deploymentCap(map,v*3.6)*unit((94-v)/34):
      C.hybrid==='ers'?97000*unit((88.5-v)/16):.72*C.motor*unit((93-v)/29);
    const flat=!vehicle.weather&&C.wing&&!map?.fixedWing&&track.inDRS(p.d);
    const friction=(flat?electric?.77:.84:1)*drag*v*v+320;
    const load=Math.min(.97,Math.abs(p.curvature)*v*v/(15+.0055*v*v));
    const traction=(electric?9.7+2.1*unit((v-23)/20):11.8)*(conditions[vehicle.weather]?.grip??1);
    if(v>=launchSpeed(C))unlocked=true;
    const available=unlocked?assist:0;
    const axle=(flow+available)*(electric?.965:1);
    const drive=Math.min(traction,(axle/Math.max(v,1)-friction)/mass);
    const accel=drive*Math.sqrt(1-load*load)-9.81*p.slope;
    ref[i%n]=Math.min(speed[i%n],Math.sqrt(Math.max(0,v*v+2*p.ds*accel)));
  }
  return ref;
}

export function demandAt(line,speed,d){
  const t=d/line.step,n=speed.length,i=Math.floor(t),j=((i%n)+n)%n;
  return speed[j]+(t-i)*(speed[(j+1)%n]-speed[j]);
}

export function pacePedals(game,steer,options={}){
  const {pose:p,state:s,plan}=game;
  const {response=5.2,lead=.105,reserve=1}=options;
  const speed=s.speed;
  const look=Math.max(2,speed*lead);
  let grip=1;
  for(const w of s.wheels)grip=Math.min(grip,w.tireGrip);
  // The wet pace curve already accounts for the film. Allow separately
  // for changes in tyre temperature, wear and standing water at speed.
  const nominal=conditions[game.weather]?.grip??.974;
  const factor=1-reserve*clamp((nominal-grip)*.83,0,.32);
  const v=plan.demand(p.d)*factor,next=plan.demand(p.d+look)*factor;
  const target=(next*next-v*v)/(2*look);
  // A demonstration driver still has to lift behind a slower car. Use
  // ordinary brake and accelerator commands, with no steering or speed snap.
  const request=Math.min(target+response*(v-speed),
    response*((game.race?.safeSpeed??Infinity)-speed))+s.dragX/s.mass+9.81*p.slope+.4;
  const throttle=unit((request+1.7)/Math.max(6,Math.min(14,632/Math.max(1,speed))));
  const brake=unit((-request-1.7)*s.mass/(s.spec??CAR).maxBrakeForce);
  return {throttle:speed<2?1:throttle,brake,steer};
}
