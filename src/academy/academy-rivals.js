import { approach, clamp } from '../physics/spec.js';
import { wrap } from '../circuits/circuit.js';

export const RIVAL_LIMIT=4;
const HALF_LENGTH=2.7, HALF_WIDTH=1.025, CLEAR=6.15, WAKE_RANGE=180;
const colors=['#ff914d','#58d9ed','#ebc66a','#bb9eff'];
const signed=(distance,length)=>wrap(distance+length*.5,length)-length*.5;

function setting(value,fallback,min,max) {
  if(value==null)return fallback;
  if(!Number.isFinite(value) || value<min || value>max)throw RangeError('Invalid training-rival setting');
  return value;
}

// The slow-down schedule is prepared once, not solved on every physics tick.
// It uses the surveyed centre path even when a session has disabled its guide.
function paceMap(track) {
  const count=Math.ceil(track.length/5), step=track.length/count;
  const limits=Float64Array.from({length:count},(_,i)=>{
    const p=track.at(i*step);
    const k=Math.abs(p.k||0);
    return clamp(Math.sqrt(16*(1-.45*Math.sign(p.k||0)*(p.cross||0))/Math.max(.0001,k)),9,94);
  });
  for(let i=2*count-1;i>=0;i--) {
    const j=i%count, ahead=limits[(j+1)%count];
    limits[j]=Math.min(limits[j],Math.sqrt(ahead*ahead+2*12*step));
  }
  return distance=>{
    const f=wrap(distance,track.length)/step, i=Math.floor(f)%count;
    return limits[i]+(f-Math.floor(f))*(limits[(i+1)%count]-limits[i]);
  };
}

function touches(car,x,y,z,heading) {
  const dx=car.x-x, dy=car.y-y;
  if(dx*dx+dy*dy>36 || Math.abs(car.z-z)>1.8)return false;
  // Four separating axes in the road plane, rather than a circle that would
  // penalize two drivers who leave each other a genuine side-by-side lane.
  const cs=Math.cos(heading), sn=Math.sin(heading);
  const cr=Math.cos(car.heading), sr=Math.sin(car.heading);
  const along=Math.abs(cs*cr+sn*sr), across=Math.abs(cs*sr-sn*cr);
  const length=HALF_LENGTH*(1+along)+HALF_WIDTH*across;
  const width=HALF_WIDTH*(1+along)+HALF_LENGTH*across;
  return Math.abs(dx*cs+dy*sn)<length && Math.abs(dy*cs-dx*sn)<width &&
    Math.abs(dx*cr+dy*sr)<length && Math.abs(dy*cr-dx*sr)<width;
}

// Replayable training opposition. Speeds/lanes come from the scenario and
// road geometry; rivals never read the player's controls or choose tactics.
// The player remains the only simulated FormulaCar. Traffic reports contact
// to the lesson scorer rather than injecting impulses into the physics state.
export class AcademyRivals {
  constructor(track,{start=0,speed=48,line,cars=[{id:'lead',gap:34}],targetId}={}) {
    if(!Array.isArray(cars) || !cars.length || cars.length>RIVAL_LIMIT)
      throw RangeError('Expected one to four training rivals');
    this.track=track;
    this.start=setting(start,0,-1e9,1e9);
    speed=setting(speed,48,0,94);
    this.line=line;
    this.paceAt=paceMap(track);
    this.specs=cars.map((car,i)=>{
      const id=car.id??`rival${i+1}`;
      const color=car.color??colors[i];
      if(typeof id!=='string' || !id || !/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(color))
        throw RangeError('Expected a training rival id and a hex paint colour');
      const pace=setting(car.pace,49,0,94);
      return {id,color,pace,speed:setting(car.speed,speed,0,94),
        gap:setting(car.gap,34+i*16,-track.length*.49,track.length*.49),
        offset:setting(car.offset,0,-20,20),lineWeight:setting(car.lineWeight,0,0,1)};
    });
    const ids=new Set(this.specs.map(spec=>spec.id));
    this.targetId=targetId??this.specs[0].id;
    if(ids.size!==cars.length || !ids.has(this.targetId))throw RangeError('Expected unique training rival ids and a valid target');
    this.cars=this.specs.map(({id,color})=>({id,color}));
    this.target=this.cars.find(car=>car.id===this.targetId);
    this.wake={id:null,gap:0,offset:0,speed:0};
    this.reset();
  }

  lane(distance,spec) {
    let offset=spec.offset;
    if(this.line && spec.lineWeight) {
      const a=this.line.at(distance), b=this.line.at(distance+this.line.step);
      const f=wrap(distance-a.d,this.track.length)/this.line.step;
      offset+=spec.lineWeight*(a.offset+clamp(f,0,1)*(b.offset-a.offset));
    }
    const room=Math.max(0,this.track.halfWidth(distance)-HALF_WIDTH-.38);
    return clamp(offset,-room,room);
  }

  locate(car,spec) {
    const {distance}=car;
    const q=this.track.at(distance,this.lane(distance,spec));
    const change=spec.lineWeight || Math.abs(q.offset-spec.offset)>.001
      ?(this.lane(distance+2,spec)-this.lane(distance-2,spec))*.25:0;
    const heading=q.heading+Math.atan2(change,Math.max(.35,1-q.k*q.offset));
    Object.assign(car,{x:q.x,y:q.y,z:q.z,d:q.d,k:q.k,heading,roadHeading:q.heading,
      slope:q.slope,cross:q.cross??0,offset:q.offset});
  }

  reset() {
    this.contact=this.newContact=this.passed=this.armed=false;
    this.contacts=0;
    this.leader=null;
    this.targetGap=this.targetOffset=null;
    for(let i=0;i<this.cars.length;i++) {
      const car=this.cars[i],spec=this.specs[i];
      car.distance=this.start+spec.gap;
      car.speed=clamp(spec.speed,0,Math.min(spec.pace,this.paceAt(car.distance)));
      car.braking=car.inContact=false;
      this.locate(car,spec);
    }
    return this.step(0,this.track.at(this.start));
  }

  // Drives the kinematic scripts for one fixed step. A zero step can sample
  // a newly positioned player, or report the opening gap before any motion.
  step(dt,playerPose,playerState) {
    if(!Number.isFinite(dt) || dt<0 || dt>1)throw RangeError('Invalid training-rival step');
    const length=this.track.length;
    const position=playerPose.d, lateral=playerPose.offset??0;
    const actual=playerState??this.track.at(position,lateral);
    const x=actual.x, y=actual.y, yaw=actual.heading, z=playerPose.z??0;
    const forward=Math.cos(yaw-playerPose.heading)>.5;
    const previousGap=this.targetGap;
    let nearest=WAKE_RANGE;
    this.leader=null;
    this.contact=this.newContact=false;
    for(let i=0;i<this.cars.length;i++) {
      const car=this.cars[i],spec=this.specs[i];
      if(dt>0) {
        const target=Math.min(spec.pace,this.paceAt(car.distance+Math.max(2,car.speed*.12)));
        const speed=approach(car.speed,target,(target<car.speed?13.5:5.5)*dt);
        car.braking=target<car.speed-.8;
        car.distance+=(car.speed+speed)*.5*dt/Math.max(.55,1-car.k*car.offset);
        car.speed=speed;
        this.locate(car,spec);
      }

      const gap=signed(car.d-position,length), offset=car.offset-lateral;
      if(car===this.target) {
        this.targetGap=gap;
        this.targetOffset=offset;
        if(gap>0 && gap<WAKE_RANGE && forward)this.armed=true;
        if(this.armed && forward && previousGap>-CLEAR && gap<=-CLEAR && gap>-25)this.passed=true;
      }
      if(forward && gap>0 && gap<nearest && Math.abs(offset)<8) {
        nearest=gap;
        this.wake.id=car.id; this.wake.gap=gap; this.wake.offset=offset; this.wake.speed=car.speed;
        this.leader=this.wake;
      }
      const touching=touches(car,x,y,z,yaw);
      if(touching && !car.inContact) {this.contacts++;this.newContact=true;}
      car.inContact=touching;
      this.contact ||= touching;
    }
    return this;
  }
}
