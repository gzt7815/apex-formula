import {DrivingSession} from '../driving/session.js';
import {Paddock} from './paddock.js';
import {DT,clamp,rackTravel} from '../physics/spec.js';
import {initialGear,roadRPM} from '../physics/powertrain.js';
import {resetSteering} from '../driving/steering.js';
import {angle} from '../circuits/circuit.js';
import {flyingApproach,placeFlyingCar,takeWheel} from '../driving/flying-start.js';

// All full circuits use the same pit pilot. Solo sessions keep a single
// service record without a race start, classification or opponents.
export class CircuitSession extends DrivingSession {
  constructor(mode,track,vehicle,config,Field=Paddock) {
    config??={solo:true,laps:Infinity,slot:0,size:1,level:'club',fuel:vehicle.fuel??24,wearScale:1};
    track.pitLane=true;
    super(mode,track,{...vehicle,fuel:config.fuel});
    this.config=config;
    this.Field=Field;
    this.formGrid();
  }
  startFlying(){
    if(!this.config.solo||this.lesson!=='free'&&this.lesson!=='coach')return false;
    this.approach??=flyingApproach(this);
    this.restart();
    placeFlyingCar(this,this.approach);
    this.paddock.syncPlayer(this,0);
    return true;
  }
  restart(){
    takeWheel(this);
    super.restart();
    if(this.config)this.formGrid();
  }
  formGrid() {
    this.guided=null;
    // Solo retries share the same driver profile and personal record.
    if(!this.config.solo)this.best=null;
    const field=this.paddock=new this.Field(this.track,this.line,this.config,this.vehicle);
    const p=field.player;
    if(this.config.solo){
      field.phase='running';
      field.syncPlayer(this,0);
      return;
    }
    this.race=this.rivals=field;
    this.road.session='race';
    this.distance=p.distance;
    Object.assign(this.state,{x:p.x,y:p.y,heading:p.heading,wearScale:this.config.wearScale});
    this.pose=this.track.project(p.x,p.y,p.d);
    this.resetPresentation();
    field.syncPlayer(this,0);
  }
  recover() {
    if(this.config.solo){
      takeWheel(this);
      if(!this.guided){
        super.recover();
        this.paddock.syncPlayer(this,0);
      }
      return;
    }
    const {race,pose:q,state:s}=this;
    if(race.phase!=='running'||this.guided||race.player.pit)return;
    // Preserve the power unit and wheels. A track reset must not become a
    // free set of tyres, a fuel refill, a repair or an energy quota reset.
    const safe=this.track.at(q.d);
    Object.assign(s,{x:safe.x,y:safe.y,heading:safe.heading,gear:1,speed:0,u:0,v:0,
      yawRate:0,ax:0,ay:0,sideslip:0,rpm:this.spec.idle,shiftRemaining:0,steerAngle:0,
      drs:false,drsOpening:0,frontOpening:0,throttle:0,brake:0,transferX:0,transferY:0,roll:0,pitch:0});
    s.downQueue.length=0;
    for(const w of s.wheels)Object.assign(w,{omega:0,slip:0,angle:0,steer:0});
    this.invalidate('reset');
    this.lapData.invalid=true;
    this.lapData.resets.push(safe.d);
    this.pose=safe;
    this.resetPresentation();
    race.ghostUntil=race.elapsed+1.75;
    race.syncPlayer(this,0);
  }
  sample() {
    if(this.guided) {
      const r=this.road;
      r.distance=this.pose.d;r.offset=this.pose.offset;r.lap=this.lap;
      r.leader=null;r.drsZone=r.detection=r.overtakeActive=false;r.gapSeconds=r.trafficSpeed=Infinity;
      r.grade=Math.atan(this.pose.slope);r.bank=0;
      r.corners.length=0;r.roughness=0;
      for(let i=0;i<4;i++) {
        r.height[i]=0;r.material[i]='asphalt';
        this.state.wheels[i].trackOffset=this.pose.offset;
        this.state.wheels[i].trackEdge=this.track.halfWidth(this.pose.d);
      }
      return r;
    }
    const road=super.sample();
    if(!this.race)return road;
    road.detection=this.race.detection;road.gapSeconds=this.race.gapSeconds;
    road.overtakeActive=this.race.player.overtakeActive;
    road.trafficSpeed=this.race.safeSpeed;
    return road;
  }
  collide(){
    const {race,guided:stop,state:s}=this;
    if(!stop){
      super.collide();
      race?.resolvePlayer(this);
      return;
    }
    const q=stop.pose;
    this.pose=this.track.at(q.d);
    Object.assign(this.pose,{offset:q.offset,z:q.z,slope:q.slope,cross:q.cross});
    const rate=angle(q.heading-this.lastPitYaw)/DT;
    this.lastPitYaw=q.heading;
    Object.assign(s,{x:q.x,y:q.y,heading:q.heading,u:stop.speed,v:0,speed:stop.speed,
      yawRate:clamp(rate,-2,2),sideslip:0,steerAngle:stop.steer,drs:false,drsOpening:0,frontOpening:0,drsTicket:false});
    s.gear=initialGear(s.speed,s.spec);
    s.rpm=Math.max(s.spec.idle,roadRPM(s.gear,s.speed,s.spec));
    for(const w of s.wheels){
      w.omega=s.speed/w.radius;
      w.steer=w.front?stop.steer:0;
    }
    // The speed interlock in changeTires is active even for the pit pilot.
    if(stop.changed)this.car.changeTires(this.wet?{compound:this.vehicle.compound}:{compound:stop.compound,tireTemp:78});
    this.invalidate('pit');
  }
  step(input={}) {
    const field=this.paddock,p=field.player,s=this.state;
    if(field.phase==='finished')return;
    if(field.phase==='grid') {
      if(!(input.throttle>.055))return;
      field.phase='lights';
      this.started=true;
    }
    if(field.phase==='lights'){
      field.countdown+=DT;
      field.lights=Math.min(5,1+Math.floor(field.countdown/.54));
      if(field.countdown<3.46)return;
      field.phase='running';field.lights=0;
    }
    // A driver can also turn into the marked branch without booking a stop.
    // Capture before the divider starts and blend from the actual entry pose.
    const {side,split,limit}=field.layout;
    const x=this.distance-this.lap*this.track.length;
    const entering=!p.pit&&!p.requested&&x>split&&x<limit-26&&
      p.offset*side>this.track.halfWidth(p.distance)+.45&&p.speed>1&&
      Math.abs(angle(p.heading-p.roadHeading))<.65;
    if(entering)p.requested=this.lap*this.track.length;
    if(field.enter(p,entering)){
      // Keep the selected driving mode. Its controller is suspended while
      // on the pit pilot and resumes only after the merge.
      this.pitLesson=this.lesson;
      this.lastPitYaw=s.heading;
      this.nearWall=false;
      this.impact=null;
      s.downQueue.length=0;
      resetSteering(this);
    }
    const stop=this.guided=p.pit;
    if(stop) {
      field.service(p,DT);
      const delta=stop.speed-s.speed;
      const brake=stop.inBox?1:clamp(-delta/(DT*20),0,1);
      const throttle=stop.inBox?0:clamp(.07+delta/(DT*13),0,.72);
      input={steer:stop.steer/rackTravel(s),throttle,brake};
    }
    super.step(input);
    if(this.runIn?.automatic&&this.distance>=this.runIn.handover)takeWheel(this);
    if(stop?.done){
      this.guided=null;
      this.feedback.current='';
      this.state.downQueue.length=0;
      if(this.pitLesson==='follow')field.tell('已出站 · 恢复循线',1.7);
      resetSteering(this);
    }
    if(this.config.solo)field.elapsed=this.elapsed;
    field.syncPlayer(this,this.config.solo?0:DT);
  }
}
