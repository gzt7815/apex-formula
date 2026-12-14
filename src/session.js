import { FormulaCar, steerRack } from './vehicle.js';
import { CAR, DT, clamp, unit, approach, PRESETS, rackTravel } from './spec.js';
import { garage } from './garage.js';
import { racingLine } from './racing-line.js';
import { Circuit, angle, wrap, HALF } from './circuit.js';
import { TrackSurface } from './track.js';
import { ChaseRig } from './chase.js';
import { Spray } from './spray.js';
import { DriverFeedback } from './feedback.js';
import { selectGear } from './powertrain.js';
import { contact, rebound } from './barriers.js';
import { instructor, lessons, lessonPlan } from './instructor.js';
import { AcademyRun, trainingPlan } from './academy.js';
import { AcademyRivals } from './academy-rivals.js';
import { DrivingData } from './coach-data.js';

// Allow enough time to read the exit cue even at low frame rates. A new
// approaching turn takes priority on short links between bends.
export const RELEASE_SECONDS=1.45;

// A key is an on/off switch. Limit the rack rate for taps, and give a
// sustained press progressively more lock. Analogue input bypasses this.
export function keySteer(session,axis) {
  const {state:s, pose:p, track, mode} = session;
  const speed=s.speed;
  const rack=.083+.375/(1+(speed/13)**2);
  const lock=clamp((3.58*16/(speed*speed+128)+.024)/rack,.19,1);
  const beginner=mode==='beginner';
  let demand=axis*lock;
  const heading=angle(s.heading-p.heading);
  if(beginner && speed>5 && Math.abs(heading)<.53 && Math.abs(p.offset)<(p.edge??HALF)+2) {
    const real=!!track.line;
    const look=real?clamp(speed*.31,4.5,19):clamp(speed*.42,6,31);
    const ahead=track.at(p.d+look);
    const turn=angle(ahead.heading-p.heading);
    const k=turn/look;
    // Driver must select and hold the bend. A matching key requests a
    // radius, with feedback for line error and tyre slip, through the rack.
    // No steering into a bend from neutral, no edits to position or velocity.
    const upcoming=track.next(p.d);
    // A key springs straight back to zero. Allow the driver to start
    // unwinding just before the exit cue, only on the turn they selected.
    if(axis) {
      session.exitHold=real && axis===upcoming.side && p.d>=(upcoming.start+upcoming.end)/2 &&
        upcoming.end-p.d<Math.min(32,speed*.87) ? upcoming : null;
      session.holdUntil=s.time+.88;
    } else if(session.exitHold===upcoming && s.time<session.holdUntil) {
      axis=upcoming.side;
    }
    const early=axis===upcoming.side && track.gap(p.d,upcoming)<speed*1.72;
    const releasing=axis && !track.inBend(p.d) && track.turns.some(b=>b.side===axis &&
      p.d>=b.end && p.d-b.end<speed*RELEASE_SECONDS);
    if(axis && (axis*turn>.003 || axis*p.k>0 || early || releasing)) {
      const target=session.line.at(p.d),future=session.line.at(p.d+look);
      const margin=track.halfWidth(p.d)-Math.abs(p.offset);
      const fraction=session.guide==='off'?0:(real?.66:.38)*clamp(margin/3.7,0,1);
      const curvature=angle(future.direction-target.direction)/look;
      const centre=.38*p.k+.62*(k*axis>0?k:0);
      const curve=centre+fraction*(.38*target.curvature+.62*curvature-centre);
      const error=heading+clamp(s.sideslip,-.12,.12)-fraction*angle(target.direction-target.heading);
      const span=real?clamp(speed*.54,8,27):Math.max(12,speed*.61);
      const correction=-1.9*error/span-1.6*(p.offset-fraction*target.offset)/(span*span);
      const desired=curve+clamp(correction,-.013,.013);
      const geometric=CAR.wheelbase*desired;
      demand=clamp(((real?Math.atan(geometric):geometric)+.023*(speed*desired-s.yawRate))/rackTravel(s),-1,1);
    } else if(!axis && !track.inBend(p.d) && Math.abs(heading)<.21) {
      const span=Math.max(16,speed*.72);
      demand=clamp(-CAR.wheelbase*(2.1*(heading+s.sideslip)/span+1.65*p.offset/span**2)/rackTravel(s),-.31,.31);
    }
  }
  const rate=(!axis || demand*session.rack<0) ? 6 : (1.15+1.6*lock);
  session.rack=approach(session.rack,demand,DT*rate);
  return session.rack;
}

export class DrivingSession {
  constructor(mode='beginner',track=new Circuit(),vehicle=garage[0],challenge=null) {
    this.track=track;
    this.line=racingLine(track,vehicle);
    this.challenge=challenge;
    this.lesson=challenge?'coach':'free';
    if(challenge)this.plan=lessonPlan(this.line,track);
    this.rackScale=1.1;
    this.guide='full';
    this.vehicle=vehicle;
    this.mode=mode;
    this.gearbox=challenge?.manual?'manual':PRESETS[mode].gearbox;
    this.overrides={};
    this.best=null;
    this.restart();
  }
  get state() { return this.car.state; }
  setSteering(value) {
    if(![1,1.1,1.2].includes(value))throw RangeError('Steering range');
    this.rackScale=this.state.rackScale=value;
  }
  get assisted(){return this.lesson==='demo' || this.lesson==='follow';}
  setLesson(lesson) {
    if(!Object.hasOwn(lessons,lesson))throw RangeError('Unknown lesson');
    if(lesson!=='free')this.plan??=lessonPlan(this.line,this.track);
    if(this.started && lesson!==this.lesson)this.invalid=true;
    this.exitHold=null;
    this.rack=0;
    this.lesson=lesson;
    this.lastHandover=null;
    if(!this.started)this.invalid=this.assisted;
    if(this.assisted) {
      this.guide='full';
      this.invalid=true;
      if(lesson==='demo')this.setGearbox('auto');
    }
  }
  configureChallengeControls() {
    if(this.challenge?.id==='brake')this.car.setAssists({braking:'off'});
    if(this.challenge?.group==='controls')this.car.setAssists({braking:'off',drs:false,ers:false});
  }
  restart() {
    const drill=this.challenge?trainingPlan(this.track,this.line,this.challenge):null;
    this.training=drill?new AcademyRun(this.challenge,drill):null;
    this.car=new FormulaCar({speed:drill?.speed??0,assists:this.mode, fuel:24,setup:this.vehicle.setup,brakeBias:this.vehicle.bias});
    this.telemetry=drill?new DrivingData(this):null;
    this.car.setAssists(this.overrides);
    this.state.rackScale=this.rackScale;
    this.setGearbox(this.gearbox);
    // Separate the two tyre paths. In a wide central strip, the second
    // tyre would see the rubber deposited by the first in this same tick.
    const fullWidth=this.track.sections?Math.max(...this.track.sections.map(section=>section.edge*2)):2*HALF;
    this.surface=new TrackSurface({length:this.track.length,width:fullWidth,strips:Math.ceil(fullWidth*.75),rubber:.18});
    this.road={surface:this.surface,session:drill?.field?'race':'qualifying',
      drsEnabled:this.challenge?.id!=='energy-deploy',height:[],material:[],corners:[]};
    this.distance=this.lapStart=this.rack=this.elapsed=0;
    this.lap=1;
    this.last=null;
    this.invalid=this.assisted;
    this.started=false;
    this.hits=0;
    this.pose=this.track.at(drill?.start??0);
    if(drill){
      Object.assign(this.state,{x:this.pose.x,y:this.pose.y,heading:this.pose.heading});
      if(this.challenge.manual)this.setGearbox('manual');
      if(this.challenge.id==='energy-deploy')this.state.charge=.65;
      this.configureChallengeControls();
    }
    this.rivals=drill?.field?new AcademyRivals(this.track,{start:drill.start,speed:drill.leadSpeed,line:this.line,cars:[
      {id:'lead',gap:drill.leadGap,offset:0,pace:drill.leadSpeed,color:'#6ee7d1'},
      {id:'pace',gap:drill.leadGap+(this.challenge.id==='race'?18:52),offset:-1.8,pace:drill.leadSpeed+2,color:'#819bff'},
      ...(this.challenge.id==='race'?[{id:'front',gap:drill.leadGap+34,offset:1.6,pace:drill.leadSpeed+4,color:'#ffd27f'}]:[]),
    ]}):null;
    this.rivals?.step(0,this.pose,this.state);
    this.resetPresentation();
  }
  resetPresentation() {
    this.exitHold=null;
    this.nearWall=false;
    this.impact=null;
    this.rig=new ChaseRig(this.state,this.pose);
    this.spray=new Spray();
    this.feedback=new DriverFeedback();
    this.lastHandover=null;
  }
  setGearbox(gearbox) {
    this.state.downQueue.length=0;
    this.car.setAssists({gearbox});
    this.gearbox=gearbox;
  }
  setMode(mode) {
    this.car.setAssists(mode);
    this.overrides={};
    if(this.challenge?.manual)this.gearbox='manual';
    else if(this.lesson==='demo')this.gearbox='auto';
    else if(!this.gearChosen) this.gearbox=PRESETS[mode].gearbox;
    this.setGearbox(this.gearbox);
    this.configureChallengeControls();
    this.mode=mode;
    this.rack=0;
    this.exitHold=null;
  }
  setAid(name,value) {
    if(this.challenge?.id==='brake' && name==='braking')return;
    if(this.challenge?.group==='controls' && ['braking','drs','ers'].includes(name))return;
    this.car.setAssists({[name]:value});
    this.overrides[name]=value;
    if(this.started) this.invalid=true;
  }
  recover() {
    if(this.challenge){this.restart();return;}
    const q=this.pose;
    this.car.reset();
    this.state.rackScale=this.rackScale;
    Object.assign(this.state,{x:q.x,y:q.y,heading:q.heading,lap:this.lap});
    this.rack=0;
    this.pose=this.track.at(q.d);
    this.resetPresentation();
    this.invalid ||= this.started;
  }
  sample() {
    const {track,road,pose:p,state:s}=this;
    const a=s.heading-p.heading, c=Math.cos(a), sn=Math.sin(a);
    road.distance=p.d;
    road.offset=p.offset;
    road.leader=this.rivals?.leader??null;
    road.drsZone=track.inDRS(p.d);
    road.lap=this.lap;
    const cross=p.cross??0;
    road.grade=Math.atan(p.slope*c+cross*sn);
    road.bank=Math.atan(p.slope*sn-cross*c);
    // A neutral acceleration reference on the main straight: bumps span
    // the full lane. Fade back into independent left/right roughness around
    // the first and last corners. No special forces or heading correction.
    const ends=Math.min(p.d-track.turns[0].start,track.turns.at(-1).end-p.d);
    const smooth=1-unit(ends/50);
    road.roughness=p.d>track.sectors[2]+100 && p.d<track.sectors[2]+290 ? .78 : .065*(1-smooth);
    for(const [i,w] of s.wheels.entries()) {
      const x=w.x*c-w.y*sn;
      let y=p.offset+w.x*sn+w.y*c, d=p.d+x/Math.max(.2,1-p.k*y);
      if(Math.abs(y)>(p.edge??HALF)-1) {
        const wheel=track.project(s.x+w.x*Math.cos(s.heading)-w.y*Math.sin(s.heading),
          s.y+w.x*Math.sin(s.heading)+w.y*Math.cos(s.heading),p.d);
        y=wheel.offset;d=wheel.d;
      }
      w.trackOffset=y;
      w.trackEdge=track.halfWidth(d);
      const mat=road.material[i]=track.material(d,y);
      const crown=smooth*.00014*Math.sin(d*2*Math.PI*480/track.length);
      road.height[i]=crown+(mat==='kerb'?track.kerbHeight(d,y):0);
    }
    road.corners.length=0;
    if(this.lesson==='demo' || this.lesson==='follow' && this.car.assists.braking==='full')return road;
    if(c>.5 && this.car.assists.braking!=='off' && track.line) {
      // A tightening spiral can have several distinct braking references.
      // Sample the same geometry used by the line, including the next bend.
      let previous=Infinity;
      for(let gap=0;gap<Math.max(80,s.speed*s.speed/17+55);gap+=gap<56?4:9){
        const r=this.line.at(p.d+gap).safeRadius;
        if(r<previous && r<460) {
          road.corners.push({distance:gap,radius:r});
          previous=r;
        }
      }
    } else if(c>.5 && this.car.assists.braking!=='off') {
      for(const bend of track.turns) {
        const distance=track.gap(p.d,bend);
        if(distance<460) road.corners.push({distance,radius:bend.radius*.81});
      }
    }
    return road;
  }
  collide() {
    const {pose:p,state:s}=this;
    if(Math.abs(p.offset)<7) {this.nearWall=false;return;}
    const side=Math.sign(p.offset);
    const wall=contact(this.track,p,side);
    const a=s.heading-p.heading-wall.angle, sn=Math.sin(a), c=Math.cos(a);
    const limit=wall.width-(1.02*Math.abs(c)+3.28*Math.abs(sn)+.12)/Math.cos(wall.angle);
    this.nearWall=limit-Math.abs(p.offset)<.55;
    if(Math.abs(p.offset)<=limit) return;
    p.offset=side*limit;
    s.x=p.x-p.s*p.offset;
    s.y=p.y+p.c*p.offset;
    const normal=(sn*s.u+c*s.v)*side;
    if(normal<=0) return;
    const hit=rebound(wall.spec,normal,c*s.u-sn*s.v);
    if(normal>1) {
      this.hits++;
      this.car.impact(sn*side>=0?'frontWing':'rearWing',hit.severity);
      this.impact={d:p.d,side,type:wall.type,time:s.time,stroke:hit.stroke};
    }
    s.u=hit.tangent*c+side*hit.normal*sn;
    s.v=-hit.tangent*sn+side*hit.normal*c;
    s.speed=Math.hypot(s.u,s.v);
    s.yawRate*=1-.45*unit(normal/4);
    this.invalid=true;
  }
  step(input={}) {
    if(this.training?.result)return;
    const paddle=!!input.upshift!==!!input.downshift;
    if(this.assisted) {
      const turning=Math.abs(input.axis||0)>.08 || Math.abs(input.steer||0)>.08;
      const reason=turning?'转向':this.lesson!=='demo'?'':paddle?'拨片':input.brake>.06?'制动':'';
      if(reason) {
        this.setLesson('coach');
        this.lastHandover={reason,time:this.elapsed};
      }
      else if(this.started || input.throttle>0)input=instructor(this,input);
    }
    if(paddle) this.gearChosen=true;
    if(paddle && this.gearbox!=='manual') this.setGearbox('manual');
    if(input.axis==null) this.exitHold=null;
    const steer=input.axis!=null ? keySteer(this,input.axis) : input.steer;
    if(!this.started && !(input.throttle>0)) {
      steerRack(this.state,steer);
      if(paddle && !this.challenge) {
        selectGear(this.state,input.upshift,input.downshift,0,true);
        this.feedback.current=this.state.shiftRejected?(input.upshift?'已在最高挡':'已在最低挡'):'';
      }
      return;
    }
    this.started=true;
    const state=this.state, track=this.track;
    const old=this.pose.d,priorGear=state.gear,priorRPM=state.rpm;
    const priorDrs=state.drs,drsPressed=!!input.drs&&!state.drsButton;
    this.rivals?.step(DT,this.pose,state);
    this.surface.advance();
    this.car.step({...input,steer},this.sample());
    this.elapsed+=DT;
    this.pose=track.project(state.x,state.y,old);
    this.collide();
    this.rig.step(state,this.pose);
    this.spray.step(state,this.pose);
    this.feedback.step(state,this.pose,input,this.gearbox==='manual',this.nearWall,this.impact);
    const d=this.pose.d;
    const delta=wrap(d-old+track.length/2,track.length)-track.length/2;
    this.distance+=delta;
    // Keep a lap legal while any tread still overlaps the painted track.
    if(state.wheels.every(w=>Math.abs(w.trackOffset)>w.trackEdge+(w.front?.1525:.2025))) this.invalid=true;
    this.training?.step({pose:this.pose,state,input,elapsed:this.elapsed,distance:this.distance,
      dt:DT,priorGear,priorRPM,priorDrs,drsPressed,invalid:this.invalid,hits:this.hits,field:this.rivals});
    this.telemetry?.capture(this,input,priorGear,priorRPM,DT);
    // Unwrapped signed travel prevents reverse crossings or repeated resets
    // near the timing line from granting a lap or refreshing energy quotas.
    if(this.distance>=this.lap*track.length-1e-7 && delta>0) {
      this.last={time:this.elapsed-this.lapStart,valid:!this.invalid};
      if(!this.invalid) this.best=Math.min(this.best ?? Infinity,this.last.time);
      this.lapStart=this.elapsed;
      this.invalid=this.assisted;
      this.lap++;
    }
  }
}
