import { angle } from './circuit.js';
import { DT, clamp, unit } from './spec.js';

const ramp=value=>{const x=unit(value);return x*x*(3-2*x);};

// Keep the speed cue through a short gear cut. Opening the lens depends
// on delivered acceleration and electric power, not a button press.
function pullTarget(s){
  const coast=.58*ramp((s.speed-20)/60);
  const thrust=.44*ramp(((s.ax??0)-.55)/10)*unit(s.throttle??0);
  const pass=s.ersMode==='overtake'?.34*unit((s.ersPower??0)/120000):0;
  const corner=1-.88*ramp((Math.abs(s.speed*(s.yawRate??0))-4)/22);
  return unit(coast+thrust+pass)*ramp((s.speed-4)/23)*corner*
    (1-ramp((s.brake??0)/.60))*(1-ramp((Math.abs(s.sideslip??0)-.05)/.15));
}

function followPull(value,s,dt){
  if(s.shiftRemaining>0&&s.throttle>.35&&s.brake<.02)return value;
  const target=pullTarget(s);
  const rate=target>value?5.8:s.brake>.1?5:3.4;
  return value+(target-value)*(1-Math.exp(-rate*dt));
}

// Only the external chase view travels. Inside the car the eye position
// and the focal length remain fixed relative to the cockpit.
export function chaseFraming(rig,motion,service=false){
  const scale=service||motion==='off'?0:motion==='strong'?1.45:1;
  const pull=rig.pull*scale;
  return {back:.25*pull,fov:4*pull};
}

// Two cascaded poles at physics frequency. Use one axis both to place the
// camera and to aim it. A yaw-rate change must never pan across the car.
export class ChaseRig {
  constructor(s,p) {
    this.target=this.yaw=s.heading;
    this.cross=p.cross||0;
    this.pitch=Math.atan(p.slope*Math.cos(s.heading-p.heading)+(p.cross||0)*Math.sin(s.heading-p.heading));
    this.speed=unit(s.speed/86);
    this.pull=pullTarget(s);
  }
  step(s,p) {
    const filter=1-Math.exp(-30*DT);
    const slip=clamp(s.sideslip,-.17,.17)*.24*unit(s.speed/16);
    this.target+=angle(s.heading+slip-this.target)*filter;
    this.yaw+=angle(this.target-this.yaw)*filter;
    // Only terrain roll reaches the lens. Spring motion and steering remain isolated.
    const delta=s.heading-p.heading;
    const bank=Math.atan((p.cross||0)*Math.cos(delta)-p.slope*Math.sin(delta));
    this.cross+=(bank-this.cross)*(1-Math.exp(-6.5*DT));
    this.pitch+=(Math.atan(p.slope*Math.cos(s.heading-p.heading)+(p.cross||0)*Math.sin(s.heading-p.heading))-this.pitch)*(1-Math.exp(-13*DT));
    this.speed+=(unit(s.speed/86)-this.speed)*(1-Math.exp(-4*DT));
    this.pull=followPull(this.pull,s,DT);
  }
}

// Render the small interval left in the fixed-tick clock. At 300 km/h
// a whole 240 Hz tick spans 35 cm. Carry the body, camera and the rotating
// tyres forward together without moving a contact point in the simulation.
export function displayPose(session,remainder=0) {
  const {state:s,pose:p,rig,track}=session;
  const dt=Number.isFinite(remainder)?clamp(remainder,0,DT):0;
  // Reprojecting the pit pilot on the main road puts the camera back on
  // the bridge for the fractional tick between two updates in the tunnel.
  if(!dt||!session.started||session.guided||session.nearWall||session.training?.result||
     session.impact && s.time-session.impact.time<DT*2)
    return {state:s,pose:p,rig,dt:0};

  const c=Math.cos(s.heading),sn=Math.sin(s.heading);
  const x=s.x+(s.u*c-s.v*sn)*dt,y=s.y+(s.u*sn+s.v*c)*dt;
  const heading=s.heading+s.yawRate*dt;
  const path=track.project(x,y,p.d);
  const delta=heading-path.heading;
  const bank=Math.atan((path.cross||0)*Math.cos(delta)-path.slope*Math.sin(delta));
  const slope=Math.atan(path.slope*Math.cos(delta)+(path.cross||0)*Math.sin(delta));
  const decay=f=>1-Math.exp(-f*dt);
  const camera={
    yaw:rig.yaw+angle(rig.target-rig.yaw)*decay(30),
    pitch:rig.pitch+(slope-rig.pitch)*decay(13),
    cross:rig.cross+(bank-rig.cross)*decay(6.5),
    speed:rig.speed+(unit(s.speed/86)-rig.speed)*decay(4),
    pull:followPull(rig.pull,s,dt)
  };
  return {state:{...s,x,y,heading},pose:path,rig:camera,dt};
}

// Exposure is a fraction of the distance to the vanishing point. It is
// independent of frame time, so a late frame cannot create a long smear.
export function motionExposure(s,mode,service=false,pull=0){
  if(mode==='off'||service||!(s.speed>25))return 0;
  const speed=ramp((s.speed-25)/52);
  const braking=1-ramp(s.brake/.63);
  const turn=1-.86*ramp((Math.abs(s.speed*s.yawRate)-5)/21);
  const forward=1-ramp((Math.abs(s.sideslip)-.05)/.18);
  return speed*braking*turn*forward*(1+.26*unit(pull))*(mode==='strong'?.095:.061);
}

// Cap the backing store, not a percentage of the last frame rate. In
// particular, native 3440x1440 and 3840x2160 displays fit at 1:1.
export const adaptiveSteps=[.64,.75,.87,1,1.14,1.28];
export const initialStep=adaptiveSteps.indexOf(1);
export function renderScale(width,height,dpr,quality='native',step=initialStep) {
  if(quality==='auto'){
    const native=Math.min(2,Math.max(1,dpr));
    const start=Math.min(native,Math.sqrt(1600000/(width*height)));
    return Math.min(native,start*adaptiveSteps[step]);
  }
  const scale=quality==='fine'?1.35:quality==='fast'?.75:1;
  const budget=quality==='fine'?10800000:quality==='fast'?2600000:8400000;
  return Math.min(Math.max(1,dpr)*scale,quality==='fast'?1:quality==='fine'?2.7:2,Math.sqrt(budget/(width*height)));
}
