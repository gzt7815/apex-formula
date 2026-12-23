import {clamp} from '../physics/spec.js';
import {lessonPlan} from './instructor.js';
import {reachable} from './pace.js';
import {angle} from '../circuits/circuit.js';
import {resetSteering} from './steering.js';

// Pick a straight exit on the fitted trajectory, not a fixed distance from
// a painted line. The last bend can be a chicane or a long open arc. Leave
// less room on a short straight rather than hand over at the apex.
export function flyingApproach(game){
  const {track,line,vehicle}=game,L=track.length;
  const last=track.turns.at(-1);
  const apex=last.apex??(last.start+last.end)*.5;
  const plan=lessonPlan(line,track,vehicle);
  const speed=reachable(line,track,plan.speed,vehicle,false);
  const {points,step}=line;
  const n=points.length;
  const lead=clamp(speed[0]*1.35,56,125);
  let handover=L-Math.min(lead,Math.max(22,(L-apex)*.48));
  for(let d=handover;d<L-18;d+=step){
    const p=line.at(d);
    handover=d;
    if(Math.abs(p.curvature)<.00085&&Math.abs(angle(p.direction,p.heading))<.035)break;
  }
  // Work backwards in seconds so even a short home straight provides
  // adequate warning. Start before the apex with the wheels already turning.
  let i=Math.min(n-1,Math.floor(handover/step)),time=0;
  while(i>1&&(time<4.6||points[i].d>apex-32)){
    i--;
    time+=points[i].ds/Math.max(5,speed[i]);
  }
  const point=points[i];
  return {plan,point,speed:speed[i]*.975,handover,estimate:time};
}

export function placeFlyingCar(game,approach){
  const {point:p,speed,handover,estimate,plan}=approach;
  const {track,car}=game;
  const s=car.reset(speed);
  Object.assign(s,{x:p.x,y:p.y,heading:p.direction,
    yawRate:p.curvature*speed,rackScale:game.rackScale});
  game.pose=track.project(s.x,s.y,p.d);
  game.distance=game.pose.d-track.length;
  game.resetPresentation();
  game.rolling=true;
  game.plan=plan;
  game.started=true;
  // Meter the approach separately. Use a normal lap reset in the power
  // unit when the car crosses the control line. Never refill the battery.
  s.lap=s.ersLap=0;
  game.runIn={automatic:true,handover:handover-track.length,from:game.distance,
    estimate,gearbox:game.gearbox,aids:car.assists};
  car.setAssists('beginner');
  game.setGearbox('auto');
}

export function takeWheel(game){
  const run=game.runIn;
  if(!run?.automatic)return;
  run.automatic=false;
  game.car.setAssists(run.aids);
  game.setGearbox(run.gearbox);
  resetSteering(game);
  game.feedback.current='';
  game.autoShiftTime=-1;
}
