import { angle } from './circuit.js';
import { DT, clamp, unit } from './spec.js';

const ramp=value=>{const x=unit(value);return x*x*(3-2*x);};

// The mount is chosen on resize, with no access to telemetry or blur settings.
// Leave room for the rear tyres and HUD in portrait, even at full lock.
export function chaseFraming(view,aspect){
  const narrow=clamp((.93-aspect)*1.6,0,1),fit=clamp((1.32-aspect)*1.2,0,1);
  const close=view==='close',roof=view==='roof',high=view==='high';
  return {
    back:roof?-.24:close?5.38+1.93*fit:(high?11:8.38)+1.7*narrow,
    height:roof?1.16:close?1.56+.57*fit:(high?4.14:2.68)+narrow*.36,
    down:(roof?.076:high?.266:close?.196:.199)+.027*narrow,
    fov:(roof?69.4:high?55.4:close?52.5+fit*6:48.5)+9*narrow,
    narrow
  };
}

// Positive means the inside of a left turn. Ease the clear area across
// chicanes using lateral motion, independent of how fast the stick moves.
function turnBias(s){
  const lateral=s.speed*(s.yawRate??0);
  return Math.sign(lateral)*ramp((Math.abs(lateral)-4)/24);
}

// Two cascaded poles at physics frequency. Use one axis both to place the
// camera and to aim it. A yaw-rate change must never pan across the car.
export class ChaseRig {
  constructor(s,p) {
    this.target=this.yaw=s.heading;
    this.cross=p.cross||0;
    this.pitch=Math.atan(p.slope*Math.cos(s.heading-p.heading)+(p.cross||0)*Math.sin(s.heading-p.heading));
    this.turn=turnBias(s);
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
    this.turn+=(turnBias(s)-this.turn)*(1-Math.exp(-12*DT));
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
    turn:rig.turn+(turnBias(s)-rig.turn)*decay(12)
  };
  return {state:{...s,x,y,heading},pose:path,rig:camera,dt};
}

// Set the maximum streak length before applying the speed curve. Capping
// afterwards made medium and high speeds look identical on wide displays.
export function motionExposure(s,mode,service=false,width=1){
  if(mode==='off'||service||!(s.speed>25))return 0;
  // Most of a lap lies between 150 and 300 km/h. Keep building optical
  // flow on the longest straights, with a smooth onset at pit-lane speeds.
  const x=unit((s.speed-25)/70);
  const speed=.62*x+.38*ramp(x);
  const braking=1-ramp(((s.brake??0)-.10)/.55);
  const forward=1-ramp((Math.abs(s.sideslip??0)-.05)/.18);
  const limit=mode==='strong'?Math.min(.321,528/width):Math.min(.218,352/width);
  return speed*(1.29-.29*speed)*braking*forward*limit;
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
