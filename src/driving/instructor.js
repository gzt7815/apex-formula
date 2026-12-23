import {CAR,clamp,unit,rackTravel} from '../physics/spec.js';
import {angle,wrap} from '../circuits/circuit.js';
import {entrySpeed} from '../physics/assists.js';
import {specFor} from '../physics/formula-specs.js';
import {roadRPM,autoDownRPM} from '../physics/powertrain.js';
import {lineColor} from './racing-line.js';
import {paceSettings,paceCurve,demandAt,pacePedals,reachable} from './pace.js';

export {lessons,lessonNotes} from '../academy/lesson-catalogue.js';

// Preserve the larger margin of a learner on an unfamiliar approach.
function practiceSpeeds(points,ix) {
  const n=points.length;
  const speed=points.map(p=>Math.min(86,.9*p.limit,.97*entrySpeed(p.safeRadius)));
  for(let i=2*n-1;i>=0;i--){
    const k=ix(i),p=points[k];
    speed[k]=Math.min(speed[k],Math.sqrt(speed[ix(i+1)]**2+2*p.ds*(10.8+9.81*p.slope)));
  }
  for(let i=0;i<2*n;i++){
    const j=ix(i-1);
    speed[ix(i)]=Math.min(speed[ix(i)],Math.sqrt(speed[j]**2+2*points[j].ds*(6.2-9.81*points[j].slope)));
  }
  return speed;
}

export function lessonPlan(line,track,car=null) {
  // The Swimming Pool's two short changes of direction leave little time
  // to transfer load. Don't smooth away the inner kerbs for the instructor.
  const tune=car&&paceSettings(car);
  const speed=car?paceCurve(line,car,track.id==='monaco'?
    {...tune,lateral:Math.min(tune.lateral,.85),braking:1.08,smoothing:7}:tune):
    practiceSpeeds(line.points,i=>wrap(i,line.points.length));
  return markersFor(line,track,car,speed,!!car);
}

// Free driving uses the green / yellow / red line's own speeds. Do not
// install a qualifying pace plan on the physics driver just to draw a HUD.
const linePlans=new WeakMap();
function referencePlan(game){
  if(game.lesson!=='free')return game.plan;
  const {line,track,vehicle}=game;
  // Practice launches from the control line. A race begins from each
  // driver's own grid slot, sometimes several hundred metres further on.
  const start=game.race?.player?.start??0;
  let plan=linePlans.get(game);
  if(plan?.line!==line||plan?.start!==start){
    plan={line,start,markers:markersFor(line,track,vehicle,line.points.map(p=>p.target),false,start)};
    linePlans.set(game,plan);
  }
  return plan.markers;
}

function markersFor(line,track,car,speed,pace,grid=0){
  const {points,step}=line,n=points.length;
  const ix=i=>wrap(i,n);
  const at=d=>ix(Math.round(wrap(d,track.length)/step));
  function markers(standing) {
    const zones=[];
    // A launch from rest cannot reach the flying-lap approach speed.
    // Use the intersection of the launch and braking curves on lap one.
    const ref=car?reachable(line,track,speed,car,standing,grid):
      standing?speed.map((v,i)=>Math.min(v,Math.sqrt(2*10.4*i*step))):speed;
    for(let i=0;i<n;i++){
      if(ref[i]<ref[ix(i-1)] || ref[i]<=ref[ix(i+1)])continue;
      let end=i+1;
      while(end<i+n && ref[ix(end+1)]<=ref[ix(end)] && (!standing || end+1<n))end++;
      if(standing && end>=n || ref[i]-ref[ix(end)]<3.2)continue;
      // Account for pedal anticipation on heavy stops. A short balance
      // correction in a chicane should not inherit the straight-line lead.
      // Closing the flaps at the end of a straight can put a small local
      // speed maximum ahead of the pedal action. Follow the drag-limited
      // approach until it intersects the actual braking envelope.
      let pedal=i;
      if(pace&&specFor(car).wing==='active'){
        while(pedal+1<end&&ref[ix(pedal)]<speed[ix(pedal)]-.001&&
            ref[ix(pedal)]-ref[ix(pedal+1)]<.35)pedal++;
      }
      const lead=car?Math.round(ref[ix(pedal)]*(pace?.12:.20)*unit((ref[ix(pedal)]-ref[ix(end)]-10)/20)/step):0;
      const start=points[ix(Math.max(0,pedal-lead))],min=points[ix(end)];
      const turn=track.next(Math.max(0,min.d-8));
      const gears=[];
      for(let j=i;j<=end;j++){
        const gear=gearFor(ref[ix(j)],specFor(car));
        if(!gears.length || gear<gears.at(-1).gear)gears.push({d:points[ix(j)].d,gear});
      }
      zones.push({start:start.d,end:min.d,turn:turn.label,side:turn.side,speed:ref[ix(end)],gears,
        approach:ref[i]});
      i=end-1;
    }
    return zones;
  }
  const demand=car?d=>demandAt(line,speed,d):d=>speed[at(d)];
  return {zones:markers(false),launch:markers(true),speed,at,demand,pace};
}

export function lessonZones(game){
  if(game.challenge?.id==='brake'){
    const {brakeAt,turn}=game.training.plan;
    return [{start:brakeAt,end:turn.start,turn:turn.label,side:turn.side,speed:game.plan.demand(turn.start)}];
  }
  const control=game.challenge?.group==='controls'?game.training?.plan:null;
  if(control)return [{start:control.brakeAt,end:control.brakeAt+12,turn:'',side:1,speed:control.speed}];
  if(['upshift','follow','draft','pass'].includes(game.challenge?.id))return [];
  const plan=referencePlan(game);
  // Approaching the finish, the next board belongs to a flying lap.
  return game.lap===1 && !game.rolling && !game.challenge && (game.distance<0&&game.race||game.pose.d<game.track.length-300)
    ?plan.launch:plan.zones;
}

export function guideColor(game,p,distance) {
  const s=game.state;
  if(game.lesson==='free')return lineColor(p,s.speed,distance,s.aids.autoBrake);
  const n=game.track.length;
  const zone=lessonZones(game).find(z=>wrap(p.d-z.start,n)<=wrap(z.end-z.start,n));
  if(zone){
    // A slow learner needs a lift/balance cue, not a demand for more brake.
    const arrival=Math.sqrt(s.speed*s.speed+10*Math.max(0,distance));
    const approach=Math.min(zone.approach??Infinity,game.plan.demand(p.d));
    return arrival<approach-4 || arrival<=zone.speed+3?'#ffbd23':'#ff382c';
  }
  // Keep overspeed warnings outside the reference zones, even if the
  // player reached the straight faster than the demonstration car.
  const excess=s.speed-(game.plan.pace?game.plan.demand(p.d):p.target);
  return excess>4?'#ff382c':excess>1 || (distance<24 && s.aids.autoBrake>.05)?'#ffbd23':'#3ce997';
}

// Use the automatic gearbox's lower-gear rpm threshold for the lesson.
export function gearFor(speed,C=CAR) {
  let gear=1;
  while(gear<C.gearKph.length&&roadRPM(gear,speed,C)>=autoDownRPM(gear,C))gear++;
  return gear;
}

export function lessonAt(session){
  const {track,pose:p,state:s}=session,plan=referencePlan(session);
  const n=track.length,d=p.d;
  const zones=lessonZones(session);
  const z=zones.find(x=>wrap(d-x.start,n)<=wrap(x.end-x.start,n)) ??
    zones.find(x=>x.start>d) ?? (session.challenge?null:plan.zones[0]);
  if(!z)return null;
  const braking=wrap(d-z.start,n)<=wrap(z.end-z.start,n);
  const gap=braking?0:wrap(z.start-d,n);
  const wanted=gearFor(s.speed,s.spec),gear=gearFor(z.speed,s.spec);
  const ready=s.gear>gear && s.gear>wanted && s.shiftRemaining<=0;
  const turn=track.next(d);
  const lag=s.speed<Math.min(z.approach??Infinity,plan.demand(d))-4;
  const phase=braking?(lag && !(plan.pace&&s.brake>.1)?'balance':s.speed<=z.speed+3 || Math.abs(p.k)>.006?'release':'brake'):
    gap<Math.max(55,s.speed*2.7)?'prepare':
    track.inBend(d)?'turn':'exit';
  return {z,phase,gap,gear,wanted,ready,turn};
}

// Road-relative feedback on the selected racing line. Compute the change
// in tangent over a short preview in metres, with a longer damping horizon.
export function lineSteering(session,tune,rejoin=0){
  const {state:s,pose:p,track,line}=session;
  const speed=s.speed,look=clamp(speed*(tune?.preview??.215),3,tune?42:16);
  const {step}=line;
  const a=line.at(p.d),b=line.at(p.d+step);
  const f=(p.d-a.d)/step;
  const offset=a.offset+f*(b.offset-a.offset);
  const heading=a.direction+f*angle(b.direction-a.direction);
  const future=line.at(p.d+look+step*.5);
  const arc=Math.max(step,wrap(future.d-p.d,track.length)*(1-p.k*offset));
  const blend=tune?.blend??.5;
  const k=a.curvature*(1-blend)+blend*angle(future.direction-heading)/arc;
  const err=angle(s.heading-heading)+clamp(s.sideslip,-.14,.14);
  // On a quiet straight, give a displaced car space to return to the
  // groove. Restore the normal controller for a car pointing off course.
  const base=clamp(speed*(tune?.span??.44),7.5,31);
  const slack=rejoin*unit((Math.abs(p.offset-offset)-.08)/1.25)*unit(1-Math.abs(err)/.11);
  const span=base+Math.min(31,speed*.44)*slack;
  const desired=k+clamp(-2.1*err/span-1.7*(p.offset-offset)/(span*span),-.038,.038);
  // Extra front slip is needed under lateral load. Feed it in with the
  // curvature demand, before a position error builds up at the exit.
  const load=clamp(speed*speed*desired/(16+.0056*speed*speed),-.98,.98);
  const slip=(tune?.understeer??0)*load*Math.abs(load);
  const delta=Math.atan((s.spec??CAR).wheelbase*desired)+slip+.032*(speed*desired-s.yawRate);
  const range=rackTravel(s);
  return clamp(delta/range,-1,1);
}

export function instructor(session,input){
  const {state:s,pose:p,plan}=session;
  const speed=s.speed,steer=lineSteering(session,plan.pace?paceSettings(session.vehicle):null);
  const follow=session.lesson==='follow';
  if(follow && session.car.assists.braking!=='full')return {...input,axis:null,steer};
  if(plan.pace){
    const pedals=pacePedals(session,steer);
    if(!follow){
      if(s.spec?.economyPower)pedals.overtake=!session.race&&pedals.throttle>.88&&Math.abs(steer)<.13;
      return pedals;
    }
    // The learner always owns throttle and can add brake, even when
    // asking to follow the same line and brake schedule as the coach.
    return {...input,axis:null,steer,throttle:Math.min(input.throttle||0,pedals.throttle),
      brake:Math.max(input.brake||0,pedals.brake)};
  }
  const v=plan.demand(p.d),next=plan.demand(p.d+Math.max(3,speed*.16));
  const distance=Math.max(3,speed*.16);
  const slope=(next*next-v*v)/(2*distance);
  const demand=clamp(slope,-13,7)+3.6*(v-speed)+s.dragX/s.mass+9.81*p.slope+.45;
  const throttle=unit((demand+1.55)/Math.max(6,Math.min(16,740/speed)));
  const brake=unit((-demand-1.55)*s.mass/(s.spec??CAR).maxBrakeForce);
  return {steer,throttle:speed<2?1:throttle,brake};
}
