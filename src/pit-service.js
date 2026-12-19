import {activeLane,pitBox,pitPose} from './pit-lane.js';
import {CAR,approach,clamp} from './spec.js';
import {angle} from './circuit.js';

export const compounds=['soft','medium','hard'];
export const compoundLabel={soft:'软胎',medium:'中胎',hard:'硬胎'};
export const changeSeconds=2.7;

export function tyreWear(state) {
  return state.wheels.reduce((v,w)=>Math.max(v,w.wear),0);
}

// One speed envelope per stop. Plan backwards in metres of actual pit road,
// not the main straight station interval. This also slows before tight exits
// and before the lateral pull-in to the box.
function speedMap(track,box,offset) {
  const {entry,exit,limit,release,speedLimit}=activeLane(track);
  const rows=[];
  for(let x=entry;x<=exit;x++){
    const q=pitPose(track,x,box,offset);
    const previous=rows.at(-1);
    const ds=previous?Math.hypot(q.x-previous.x,q.y-previous.y,q.z-previous.z):1;
    const k=previous?angle(q.heading-previous.heading)/Math.max(.1,ds):q.k;
    // Finish braking ahead of the painted line. This leaves distance for
    // the acceleration ramp instead of losing speed abruptly at the limiter.
    const cap=x<limit-6?88:x<=release?speedLimit/3.6:46;
    rows.push({x:q.x,y:q.y,z:q.z,heading:q.heading,offset:q.offset,ds,k,v:Math.min(cap,Math.sqrt(8.2/Math.max(.0001,Math.abs(k))))});
  }
  // Never release at straight-line speed when the end of the pit exit
  // feeds directly into a tight bend. Allow room for the driver to react.
  for(let m=0;m<=82;m+=2){
    const k=Math.abs(track.at(exit+m).k);
    const cap=Math.sqrt(10/Math.max(.001,k)+17*Math.max(0,m-12));
    rows.at(-1).v=Math.min(rows.at(-1).v,cap);
  }
  for(let j=rows.length-2;j>=0;j--) {
    const next=rows[j+1],p=rows[j];
    const decel=j+entry<limit?12.7:8.5;
    p.v=Math.min(p.v,Math.sqrt(next.v**2+2*decel*next.ds));
  }
  return rows;
}

export class PitStop {
  constructor(track,car,crossing,compound,manual=false) {
    this.track=track;
    this.cfg=activeLane(track);
    this.box=pitBox(car.grid);
    this.crossing=crossing;
    this.oldCompound=car.compound;
    this.compound=compound;
    this.x=car.distance-crossing;
    const road=track.at(this.x),yaw=angle((car.heading??road.heading)-road.heading);
    const rate=Math.tan(yaw)*Math.max(.16,1-road.k*car.offset);
    // First follow the incoming tangent, then steer toward the fork. The
    // peak deflection of t*(1-t)^3*(1+3*t) is just under 0.20. Use the
    // remaining width on the driver's side to bound the capture length.
    const width=manual?18.2:track.halfWidth(this.x)-1;
    const room=Math.max(.1,width-Math.sign(rate)*car.offset);
    const capture=clamp(4.5*room/Math.max(.001,Math.abs(rate)),10,56);
    this.initial={x:this.x,y:car.offset,manual,rate,capture};
    this.speed=car.speed;
    this.phase='entry';
    this.map=speedMap(track,this.box,this.initial);
    this.wait=this.elapsed=0;
    this.steer=car.steer??0;
    this.fitted=this.departed=this.done=false;
    this.pose=pitPose(track,this.x,this.box,this.initial);
  }
  get distance(){return this.crossing+this.x;}
  get inBox(){return this.phase==='service';}
  // Use metres along the actual lane for a camera in a narrow underpass.
  // Extrapolating the car's current tangent can put a chase lens through
  // the outside wall while the car itself is still centred in the lane.
  behind(metres){
    const f=clamp(this.x-this.cfg.entry,0,this.map.length-1.000001);
    let i=Math.floor(f),remaining=metres-(f-i)*this.map[i+1].ds;
    if(remaining<0){
      i++;
      remaining+=this.map[i].ds;
    }
    while(i>0&&remaining>this.map[i].ds)remaining-=this.map[i--].ds;
    const a=this.map[i],b=this.map[Math.max(0,i-1)];
    const t=clamp(remaining/Math.max(.001,a.ds),0,1);
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
  }
  advance(dt,ceiling=Infinity) {
    const {entry,limit,release,exit,wallEnd}=this.cfg;
    this.elapsed+=dt;
    this.changed=false;
    if(this.inBox){
      this.wait+=dt;
      if(!this.fitted && this.wait>=changeSeconds*.62){
        this.changed=this.fitted=true;
      }
      if(this.wait+1e-8<changeSeconds||ceiling===0)return;
      this.departed=true;
    }
    const prior=this.speed;
    const f=clamp(this.x-entry,0,this.map.length-1.000001),i=Math.floor(f);
    const a=this.map[i],b=this.map[i+1];
    let target=Math.min(ceiling,a.v+(b.v-a.v)*(f-i));
    if(!this.departed){
      // At 8 m/s² the remaining distance gives the current speed. Command
      // the speed at the end of this tick, so the car stops on the marks.
      const left=Math.max(0,this.box-this.x);
      target=Math.min(target,Math.max(0,Math.sqrt(16*left)-8*dt));
    }
    // Avoid a step in longitudinal acceleration when taking control or
    // leaving the speed limiter. Retain a hard safety envelope for traffic.
    const desired=clamp((target-prior)/dt,-24,6.9);
    const ramp=this.x<this.box-32||this.departed;
    this.accel=ramp?approach(this.accel??0,desired,dt*62):desired;
    if(target<prior-1.5||ceiling<prior)this.accel=desired;
    this.speed=approach(prior,target,Math.max(0,this.accel*Math.sign(desired))*dt);
    const delta=(prior+this.speed)*.5*dt/this.pose.lengthScale;
    this.x=Math.min(exit,this.x+delta);
    if(this.x>=limit && this.x<=release)this.speed=Math.min(this.speed,this.cfg.speedLimit/3.6);
    this.phase=this.x<limit?'entry':this.x>wallEnd?'merge':this.x>release?'exit':
      this.departed?'out':'lane';
    if(!this.departed&&this.x>=this.box-4.5*dt*dt) {
      this.x=this.box;
      this.speed=this.accel=0;
      this.phase='service';
    }
    // Blend the 1 m curvature samples and centre both hubs for the crew,
    // even when the main straight has a slight bend at the garage.
    const k=a.k+(b.k-a.k)*(f-i);
    const u=clamp((Math.abs(this.x-this.box)-1.6)/2.4,0,1);
    const targetAngle=clamp(Math.atan(CAR.wheelbase*k),-.48,.48)*u*u*(3-2*u);
    this.steer=approach(this.steer,targetAngle,dt*2.5);
    this.pose=pitPose(this.track,this.x,this.box,this.initial);
    this.done=this.x>=exit;
  }
}
