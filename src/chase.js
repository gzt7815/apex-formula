import { angle } from './circuit.js';
import { DT, clamp, unit } from './spec.js';

// Two cascaded poles at physics frequency. Use one axis both to place the
// camera and to aim it. A yaw-rate change must never pan across the car.
export class ChaseRig {
  constructor(s,p) {
    this.target=this.yaw=s.heading;
    this.cross=p.cross||0;
    this.pitch=Math.atan(p.slope*Math.cos(s.heading-p.heading)+(p.cross||0)*Math.sin(s.heading-p.heading));
    this.speed=unit(s.speed/86);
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
  }
}

// Cap the backing store, not a percentage of the last frame rate. In
// particular, native 3440x1440 and 3840x2160 displays fit at 1:1.
export function renderScale(width,height,dpr,quality='native') {
  const scale=quality==='fine'?1.35:quality==='fast'?.75:1;
  const budget=quality==='fine'?10800000:quality==='fast'?2600000:8400000;
  return Math.min(Math.max(1,dpr)*scale,quality==='fast'?1:quality==='fine'?2.7:2,Math.sqrt(budget/(width*height)));
}
