import { FormulaCar, steerRack } from '../physics/vehicle.js';
import { DT, clamp, unit, PRESETS } from '../physics/spec.js';
import {specFor} from '../physics/formula-specs.js';
import {garage,lessonCar} from '../cars/garage.js';
import { racingLine } from './racing-line.js';
import { venue } from '../circuits/venues.js';
import { wrap, HALF } from '../circuits/circuit.js';
import { TrackSurface } from '../physics/track.js';
import { conditions } from '../cars/wet-setup.js';
import { ChaseRig } from '../graphics/chase.js';
import { Spray } from '../graphics/spray.js';
import {energyMap} from '../physics/energy-2026.js';
import { DriverFeedback } from './feedback.js';
import { selectGear } from '../physics/powertrain.js';
import { wallContact, rebound } from '../circuits/barriers.js';
import { instructor, lessons, lessonPlan } from './instructor.js';
import { AcademyRun, trainingPlan } from '../academy/academy.js';
import { AcademyRivals } from '../academy/academy-rivals.js';
import { controlFrame, emptyPad } from '../controls/control-trace.js';
import { DrivingData } from '../academy/coach-data.js';

import {keySteer, padSteer, resetSteering} from './steering.js';
export {keySteer, RELEASE_SECONDS} from './steering.js';

import {offTrack,touchesEdge} from '../circuits/track-limits.js';
export {offTrack};

export class DrivingSession {
  constructor(mode='beginner',track=venue(),vehicle=garage[0],challenge=null) {
    this.track=track;
    vehicle=lessonCar(vehicle,challenge);
    this.spec=specFor(vehicle);
    this.line=racingLine(track,vehicle);
    this.challenge=challenge;
    this.lesson=challenge?'coach':'free';
    if(challenge)this.plan=lessonPlan(this.line,track);
    this.rackScale=1.1;
    this.response='smooth';
    this.guide='full';
    this.vehicle=vehicle;
    this.weather=vehicle.weather??'dry';
    this.wet=Object.hasOwn(conditions,this.weather);
    this.mode=mode;
    this.gearbox=PRESETS[mode].gearbox;
    this.overrides={};
    this.best=null;
    this.restart();
  }
  get state() { return this.car.state; }
  setSteering(value) {
    if(![1,1.1,1.2].includes(value))throw RangeError('Steering range');
    this.rackScale=this.state.rackScale=value;
  }
  get assisted(){return this.lesson==='demo'||this.lesson==='follow'||!!this.runIn?.automatic;}
  setLesson(lesson) {
    if(!Object.hasOwn(lessons,lesson))throw RangeError('Unknown lesson');
    // Full-lap instruction, marker boards and debrief share one reference.
    // Short academy exercises still keep their own learning targets.
    if(lesson!=='free')this.plan??=lessonPlan(this.line,this.track,this.challenge?null:this.vehicle);
    if(this.started&&lesson!==this.lesson)this.invalidate('lesson');
    resetSteering(this);
    if(this.lesson==='demo' && lesson!=='demo' && this.studentGear){
      this.car.setAssists(this.studentAids);
      this.setGearbox(this.studentGear);
      this.studentGear=this.studentAids=null;
    }
    this.lesson=lesson;
    this.lastHandover=null;
    if(!this.started)this.invalid=this.assisted;
    if(this.assisted) {
      this.invalid=true;
      if(lesson==='demo'){
        // The demonstration is a separate driver. Do not silently turn off
        // its clutch/traction help when the student normally drives unaided.
        this.studentAids??=this.car.assists;
        this.studentGear??=this.gearbox;
        this.car.setAssists('beginner');
        this.setGearbox('auto');
      }
    }
  }
  restart() {
    const drill=this.challenge?trainingPlan(this.track,this.line,this.challenge,this.spec):null;
    this.training=drill?new AcademyRun(this.challenge,drill):null;
    const {fuel=24,compound='medium',setup,bias}=this.vehicle;
    this.car=new FormulaCar({model:this.spec.model,speed:drill?.speed??0,assists:this.mode,fuel,compound,setup,brakeBias:bias});
    this.telemetry=drill?new DrivingData(this):null;
    this.car.setAssists(this.lesson==='demo'?'beginner':this.overrides);
    this.state.rackScale=this.rackScale;
    this.setGearbox(this.gearbox);
    // Separate the two tyre paths. In a wide central strip, the second
    // tyre would see the rubber deposited by the first in this same tick.
    const fullWidth=this.track.sections?Math.max(...this.track.sections.map(section=>section.edge*2)):2*HALF;
    this.surface=new TrackSurface({length:this.track.length,width:fullWidth,strips:Math.ceil(fullWidth*.75),rubber:.18,
      ...conditions[this.weather]});
    this.road={surface:this.surface,pressureKPa:this.track.pressureKPa,session:drill?.field?'race':'qualifying',
      energyMap:this.spec.hybrid==='electric'?energyMap(this.track):null,
      drsEnabled:!this.wet&&this.challenge?.id!=='energy-deploy',height:[],material:[],corners:[]};
    this.distance=this.lapStart=this.rack=this.elapsed=0;
    this.lap=1;
    this.runIn=null;
    this.rolling=false;
    this.last=null;
    this.invalid=this.assisted;
    this.invalidReason=null;
    this.trackExit=null;
    this.started=false;
    this.hits=0;
    this.pose=this.track.at(drill?.start??0);
    this.lapData=drill?null:new DrivingData(this);
    this.lastData=null;
    if(drill){
      Object.assign(this.state,{x:this.pose.x,y:this.pose.y,heading:this.pose.heading});
      if(this.challenge.id==='energy-deploy')this.state.charge=.65;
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
    resetSteering(this);
    // The first cockpit frame precedes the first physics tick.
    if(this.wet){
      this.state.drsBlocked=true;
      this.state.rain=this.surface.rain;
      this.state.trackTemp=this.surface.trackTemp;
      this.state.airTemp=this.surface.airTemp;
    }
    this.nearWall=false;
    this.autoShiftTime=-1;
    this.lastCommand={...emptyPad};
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
    if(this.lesson==='demo')this.gearbox='auto';
    else if(!this.gearChosen) this.gearbox=PRESETS[mode].gearbox;
    this.setGearbox(this.gearbox);
    this.mode=mode;
    resetSteering(this);
  }
  setAid(name,value) {
    this.car.setAssists({[name]:value});
    this.overrides[name]=value;
    if(this.started)this.invalidate('aid');
  }
  invalidate(reason){
    if(!this.invalidReason)this.invalidReason=reason;
    this.invalid=true;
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
    if(this.started)this.invalidate('reset');
    if(this.started&&this.lapData){
      this.lapData.resets.push(this.pose.d);
      this.lapData.invalid=true;
    }
  }
  sample() {
    const {track,road,pose:p,state:s}=this;
    const a=s.heading-p.heading, c=Math.cos(a), sn=Math.sin(a);
    road.distance=p.d;
    road.offset=p.offset;
    road.leader=this.rivals?.leader??null;
    road.practice=!this.ranked;
    road.drsZone=road.drsEnabled&&!road.energyMap?.fixedWing&&track.inDRS(p.d);
    road.lap=this.runIn?0:this.lap;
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
      w.onPaint=false;
      if(Math.abs(y)>(p.edge??HALF)-1) {
        const wx=s.x+w.x*Math.cos(s.heading)-w.y*Math.sin(s.heading);
        const wy=s.y+w.x*Math.sin(s.heading)+w.y*Math.cos(s.heading);
        const wheel=track.project(wx,wy,p.d);
        y=wheel.offset;d=wheel.d;
        w.trackEdge=wheel.edge??track.halfWidth(d);
        const outside=Math.abs(y)-w.trackEdge;
        if(outside>w.width*.5&&outside<w.width*.5+.25)
          w.onPaint=touchesEdge(track,w,d,wx,wy,s.heading+w.steer,Math.sign(y));
      }else w.trackEdge=track.halfWidth(d);
      w.trackOffset=y;
      const mat=road.material[i]=track.material(d,y);
      const crown=smooth*.00014*Math.sin(d*2*Math.PI*480/track.length);
      road.height[i]=crown+(mat==='kerb'?track.kerbHeight(d,y):0);
    }
    road.corners.length=0;
    if(this.runIn?.automatic || this.lesson==='demo' || this.lesson==='follow' && this.car.assists.braking==='full')return road;
    if(c>.5 && this.car.assists.braking!=='off' && track.line) {
      // A tightening spiral can have several distinct braking references.
      // Sample the same geometry used by the line, including the next bend.
      let previous=Infinity;
      const sight=17*(conditions[this.weather]?.grip??1);
      for(let gap=0;gap<Math.max(80,s.speed*s.speed/sight+55);gap+=gap<56?4:9){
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
    const {pose:p,state:s,track}=this;
    // On Monaco's streets the front wing can reach a rail long before
    // the centre of mass is seven metres away from the centreline.
    if(Math.abs(p.offset)<(track.quay?2:7)) {this.nearWall=false;return;}
    const collision=wallContact(track,p,s);
    this.nearWall=!!collision;
    if(!collision||collision.gap>=0)return;
    const {gap}=collision;
    const {face,side,nx,ny}=collision.strike??collision;
    // Separate in world space. On a hairpin the panel normal may differ
    // considerably from the track normal at the centre of the car.
    s.x+=collision.face.nx*(gap-.001);
    s.y+=collision.face.ny*(gap-.001);
    this.pose=track.project(s.x,s.y,p.d);
    const normal=s.u*nx+s.v*ny;
    if(normal<=0)return;
    const hit=rebound(face.spec,normal,s.u*ny-s.v*nx);
    if(normal>1) {
      this.hits++;
      this.car.impact(nx>=0?'frontWing':'rearWing',hit.severity);
      this.impact={d:face.d,side,type:face.type,time:s.time,stroke:hit.stroke};
    }
    s.u=hit.normal*nx+hit.tangent*ny;
    s.v=hit.normal*ny-hit.tangent*nx;
    s.speed=Math.hypot(s.u,s.v);
    s.yawRate*=1-.45*unit(normal/4);
    this.invalidate('wall');
  }
  step(input={}) {
    if(this.training?.result)return;
    // A held paddle or steering key during the countdown cannot interrupt
    // the pilot or leak into the first control sample after the handover.
    if(this.runIn?.automatic)input={throttle:1};
    const raw=input;
    const paddle=!!input.upshift!==!!input.downshift;
    if(this.assisted&&!this.guided) {
      const turning=Math.abs(input.axis||0)>.08 || Math.abs(input.steer||0)>.08;
      const reason=turning?'转向':this.lesson!=='demo'?'':paddle?'拨片':input.brake>.06?'制动':'';
      if(reason) {
        this.setLesson('coach');
        this.lastHandover={reason,time:this.elapsed};
      }
      else if(this.started || input.throttle>0)input=instructor(this,input);
    }
    const coach=this.demonstrating||this.lesson==='demo'||this.runIn?.automatic;
    controlFrame(coach?input:raw,coach,this.lastCommand);
    if(paddle) this.gearChosen=true;
    if(paddle && this.gearbox!=='manual') this.setGearbox('manual');
    // Physical commands pass through the driver response once. Replays,
    // the instructor and explicit steering targets already provide rack inputs.
    const pad=!this.assisted && !coach && (input.hardware || input.tilt) && input.axis==null;
    const keys=!this.assisted && !coach && input.axis!=null;
    const steer=pad?padSteer(this,input.steer):keys?keySteer(this,input.axis):input.steer;
    if(!keys && !pad)this.exitHold=null;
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
    const smooth=this.response==='smooth' && (keys||pad);
    this.car.step({...input,steer,smooth},this.sample());
    this.elapsed+=DT;
    if(state.gear!==priorGear && this.gearbox==='auto'){
      this.autoShiftTime=this.elapsed;this.autoShiftUp=state.gear>priorGear;
    }
    this.pose=track.project(state.x,state.y,old);
    this.collide();
    this.rig.step(state,this.pose);
    this.spray.step(state,this.pose);
    this.feedback.step(state,this.pose,input,this.gearbox==='manual',this.nearWall,this.impact);
    const d=this.pose.d;
    const delta=wrap(d-old+track.length/2,track.length)-track.length/2;
    this.distance+=delta;
    // Keep a lap legal while any tread still overlaps the painted track.
    if(!this.guided&&offTrack(state)){
      this.invalidate('limits');
      if(!this.trackExit?.outside)this.trackExit={outside:true,time:this.elapsed,lap:this.lap};
    }else if(this.trackExit?.outside)this.trackExit.outside=false;
    this.training?.step({pose:this.pose,state,input,elapsed:this.elapsed,distance:this.distance,
      dt:DT,priorGear,priorRPM,priorDrs,drsPressed,manual:this.gearbox==='manual',autoWing:this.car.assists.drs,invalid:this.invalid,hits:this.hits,field:this.rivals});
    if(this.runIn){
      if(this.distance>=0&&delta>0){
        // The approach has no scored sectors. Preserve any cut or reset
        // made by the driver after taking over, and start a clean recorder.
        this.runIn=null;
        this.lapStart=this.elapsed;
        this.lapData=new DrivingData(this);
      }
      return;
    }
    (this.telemetry??this.lapData).capture(this,input,priorGear,priorRPM,DT);
    // Unwrapped signed travel prevents reverse crossings or repeated resets
    // near the timing line from granting a lap or refreshing energy quotas.
    if(this.distance>=this.lap*track.length-1e-7 && delta>0) {
      this.last={time:this.elapsed-this.lapStart,valid:!this.invalid};
      if(!this.invalid) this.best=Math.min(this.best ?? Infinity,this.last.time);
      this.lapStart=this.elapsed;
      this.invalid=this.assisted;
      this.invalidReason=null;
      this.lap++;
      if(!this.training){
        this.lastData=this.lapData;
        this.lastData.finished=true;
        this.lastData.valid=this.last.valid;
        this.lapData=new DrivingData(this);
      }
    }
  }
}
