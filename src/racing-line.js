import { clamp } from './spec.js';
import { angle, wrap } from './circuit.js';
import { entrySpeed } from './assists.js';

// Fit an inside line near curvature peaks, opening the approach and exit.
// This reference is never used to teleport a wheel or apply steering.
export function racingLine(track) {
  const n=Math.ceil(track.length/2), step=track.length/n;
  const idx=i=>(i%n+n)%n;
  const samples=Array.from({length:n},(_,i)=>track.at(i*step));
  const offsets=samples.map((p,i)=>{
    const here=clamp(p.k*90,-1,1);
    const near=[-31,31].reduce((v,j)=>v+clamp(samples[idx(i+j)].k*85,-1,1),0);
    return clamp(here*5-near*2.1,-4.8,4.8);
  });
  const points=samples.map((p,i)=>{
    let sum=0;
    for(let j=-13;j<=13;j++) sum+=offsets[idx(i+j)]*(14-Math.abs(j));
    const offset=sum/196;
    const q=track.at(p.d,offset);
    return {...q,offset};
  });
  for(let i=0;i<n;i++) {
    const a=points[idx(i-3)],b=points[idx(i+3)];
    points[i].direction=Math.atan2(b.y-a.y,b.x-a.x);
  }
  for(let i=0;i<n;i++) {
    const a=points[idx(i-3)],b=points[idx(i+3)],p=points[i];
    const k=Math.abs(angle(b.direction-a.direction))/Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
    p.radius=(track.line?.74:.81)/Math.max(.00025,Math.min(k,Math.abs(p.k)*1.13+.0015),Math.abs(p.k));
    p.limit=entrySpeed(p.radius);
    p.target=p.limit;
  }
  // Backward braking envelope and forward acceleration bound across the seam.
  for(let i=2*n-1;i>=0;i--) {
    const p=points[idx(i)],next=points[idx(i+1)];
    p.target=Math.min(p.target,Math.sqrt(next.target**2+2*12*step));
  }
  for(let i=0;i<2*n;i++) {
    const p=points[idx(i)],prev=points[idx(i-1)];
    p.braking=p.target>points[idx(i+6)].target+1;
    p.target=Math.min(p.target,Math.sqrt(prev.target**2+2*7*step));
    p.corner=p.braking || Math.abs(p.k)>.0025 || Math.abs(points[idx(i+13)].k)>.0025;
  }
  return {points,step,at:d=>points[Math.floor(wrap(d,track.length)/step)%n]};
}

export function lineColor(point,speed,distance,autoBrake=0) {
  // Estimate speed on arrival if the driver continues to accelerate.
  const arrival=Math.sqrt(speed*speed+2*3*Math.min(95,Math.max(0,distance)));
  const excess=arrival-point.target;
  if(excess>3 || (point.braking && excess>-.75) || (autoBrake>.05 && distance<24)) return '#ff382c';
  if(excess>-3.5 || (point.braking && excess>-8)) return '#ffbd23';
  return '#3ce997';
}
