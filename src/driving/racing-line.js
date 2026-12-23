import { clamp } from '../physics/spec.js';
import { angle, wrap } from '../circuits/circuit.js';
import {specFor} from '../physics/formula-specs.js';
import { entrySpeed } from '../physics/assists.js';
import { conditions } from '../cars/wet-setup.js';

// Optimise a closed chain in track-normal coordinates. Each knot can
// move only inside the white lines, leaving a car width plus a margin.
const penalty=track=>track.id==='spa'?150000:0;
export function fitCourse(track,emphasis=penalty(track)) {
  const n=Math.ceil(track.length/7),step=track.length/n;
  const nodes=Array.from({length:n},(_,i)=>{
    const p=track.at(i*step);
    // At the harbour, aiming straight from one inner paint strip to
    // the next would point the car across the raised island. Keep the
    // instructor and the race field turning around both tips of it.
    const q=track.quay;
    const junction=q&&p.d>q.start-18&&p.d<q.end;
    const blend=junction?clamp(Math.min(p.d-q.entry+36,q.last+27-p.d)/24,0,1):0;
    // Keep a wheel-clearance allowance at very short double kerbs.
    // This only constrains the line, never a human driver's controls.
    let clearance=1.12*blend*blend*(3-2*blend);
    for(const [d,reach,inset] of track.guidance??[]){
      const u=clamp((reach-Math.abs(p.d-d))/32,0,1);
      clearance=Math.max(clearance,inset*u*u*(3-2*u));
    }
    const room=track.halfWidth(p.d)-1.38-clearance;
    return {...p,room,weight:0,goal:0,value:0,trial:0};
  });
  // Soft targets establish a late apex. A very short link is shared by
  // both turns, so no outside target is forced between chicane apexes.
  function anchor(d,side,radius,strength) {
    const centre=Math.round(d/step),reach=Math.ceil(radius/step);
    for(let j=-reach;j<=reach;j++){
      const p=nodes[(centre+j+n)%n];
      const w=strength*Math.max(0,1-(j*step/radius)**2)**2;
      p.weight+=w;p.goal+=w*side*p.room;
    }
  }
  track.turns.forEach((b,i,all)=>{
    const before=wrap(b.start-all.at(i-1).end,track.length);
    const after=wrap(all[(i+1)%all.length].start-b.end,track.length);
    const span=b.end-b.start;
    const apex=b.apex??b.start+span*.55;
    anchor(apex,b.side,clamp(span*.22,12,36),.016);
    if(before>30) anchor(b.start-Math.min(before*.35,42),-b.side,40,.012);
    if(after>30) anchor(b.end+Math.min(after*.33,40),-b.side,38,.011);
  });
  // Join the outgoing and incoming sides across each straight. Start in
  // fractions of usable width so a narrowing never places a knot off-road.
  const seeds=nodes.flatMap((p,i)=>p.weight>0?[i]:[]);
  seeds.forEach((start,i)=>{
    const end=seeds[(i+1)%seeds.length],count=(end-start+n)%n||n;
    const a=nodes[start],b=nodes[end];
    const left=a.goal/a.weight/a.room,right=b.goal/b.weight/b.room;
    for(let j=0;j<count;j++){
      const p=nodes[(start+j)%n],t=j/count;
      p.value=p.trial=p.room*(left+(right-left)*t*t*(3-2*t));
    }
  });
  // Minimise integrated squared curvature. Each chord's gradient includes
  // both heading change and length, so shrinking a hairpin isn't rewarded.
  // Accelerated projected descent on the cyclic chain, no fixed first knot.
  // A higher-order curvature penalty trades isolated peaks for sustained
  // arcs in fast, wide corners. Warm start from the L2 solution, then
  // normalise the step by local stiffness (short radii would diverge).
  const passes=emphasis?2130:370;
  for(let pass=0;pass<passes;pass++){
    const weight=pass<370?0:emphasis;
    for(const p of nodes) {
      p.px=p.x-p.s*p.trial;p.py=p.y+p.c*p.trial;
      p.g=(p.weight*p.trial-p.goal)*(pass<55?.2:pass<105?.012:weight?.00001:.0003);
      p.stiffness=1;
    }
    for(let i=0;i<n;i++){
      const a=nodes[i],b=nodes[(i+1)%n];
      const x=b.px-a.px,y=b.py-a.py;
      a.length=Math.max(.5,Math.sqrt(x*x+y*y));
      a.u=x/a.length;a.v=y/a.length;
    }
    for(let i=0;i<n;i++){
      const a=nodes[(i+n-1)%n],b=nodes[i],c=nodes[(i+1)%n];
      const dot=a.u*b.u+a.v*b.v, span=a.length+b.length;
      const q=weight*8*Math.max(0,1-dot)/(span*span);
      const w=2*step/span*(1+q),shrink=(1-dot)/span*(1+1.5*q)/(1+q);
      if(weight){
        const stiffness=1+3*q;
        a.stiffness=Math.max(a.stiffness,stiffness);
        b.stiffness=Math.max(b.stiffness,stiffness);
        c.stiffness=Math.max(c.stiffness,stiffness);
      }
      const ux=w*((dot*a.u-b.u)/a.length-shrink*a.u);
      const uy=w*((dot*a.v-b.v)/a.length-shrink*a.v);
      const vx=w*((dot*b.u-a.u)/b.length-shrink*b.u);
      const vy=w*((dot*b.v-a.v)/b.length-shrink*b.v);
      a.g+=a.s*ux-a.c*uy;
      b.g+=b.c*(uy-vy)-b.s*(ux-vx);
      c.g+=c.c*vy-c.s*vx;
    }
    const k=weight?pass-370:pass;
    const momentum=(pass<340||weight&&pass<passes-45)?Math.min(.975,k/(k+4)):0;
    for(const p of nodes) {
      const x=clamp(p.trial-step*step*.026*p.g/p.stiffness,-p.room,p.room);
      p.trial=clamp(x+momentum*(x-p.value),-p.room,p.room);
      p.value=x;
    }
  }
  return {id:track.id,emphasis,knots:nodes.map(p=>p.value)};
}

// The knot positions depend on the circuit alone. Bake them with its survey
// so small devices do not solve several hundred passes on the starting grid.
function spline(track,{knots}){
  const n=knots.length,step=track.length/n;
  // Cubic B-spline reconstruction keeps both sides of the timing line smooth.
  return d=>{
    const t=d/step,i=Math.floor(t),f=t-i;
    const at=j=>knots[(i+j+n)%n];
    return clamp((at(-1)*(1-f)**3+at(0)*(4-6*f*f+3*f**3)
      +at(1)*(1+3*f+3*f*f-3*f**3)+at(2)*f**3)/6,
      -track.halfWidth(d)+1.25,track.halfWidth(d)-1.25);
  };
}

// Reuse the same geometry in the debrief, classroom and driving session.
// Vehicle setup affects the speed advice below, not the width of the road.
const fitted=new WeakMap();
export function prepareLine(track,profile){
  if(!profile||profile.id!==track.id||profile.emphasis!==penalty(track)||
    !Array.isArray(profile.knots)||profile.knots.length!==Math.ceil(track.length/7)||
    !profile.knots.every(Number.isFinite))return false;
  fitted.set(track,{emphasis:profile.emphasis,offset:spline(track,profile)});
  return true;
}

// Prepaint the same worn strips without sampling the car's speed profile,
// braking targets or elevations twice while browsing a circuit.
export function rubberLine(track){
  const {offset}=fitted.get(track);
  const n=Math.ceil(track.length/2),step=track.length/n,points=new Array(n);
  return {at(d){
    const i=Math.floor(wrap(d,track.length)/step)%n;
    return points[i]??={offset:offset(i*step)};
  }};
}

export function racingLine(track,vehicle,emphasis=penalty(track)) {
  const n=Math.ceil(track.length/2),step=track.length/n;
  const idx=i=>(i%n+n)%n;
  if(fitted.get(track)?.emphasis!==emphasis)
    fitted.set(track,{emphasis,offset:spline(track,fitCourse(track,emphasis))});
  const {offset}=fitted.get(track);
  const points=Array.from({length:n},(_,i)=>track.at(i*step,offset(i*step)));
  const C=specFor(vehicle);
  const grip=conditions[vehicle?.weather]?.grip??1;
  const aero=1+.095*((vehicle?.setup.rearWing??1)-1);
  for(let i=0;i<n;i++) {
    const a=points[idx(i-2)],b=points[idx(i+2)],p=points[i],q=points[idx(i+1)];
    p.direction=Math.atan2(b.y-a.y,b.x-a.x);
    p.ds=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
  }
  for(let i=0;i<n;i++){
    const a=points[idx(i-3)],b=points[idx(i+3)],p=points[i];
    let distance=0;
    for(let j=-3;j<3;j++) distance+=points[idx(i+j)].ds;
    p.curvature=angle(b.direction-a.direction)/distance;
    const k=Math.abs(p.curvature);
    const banking=1-.52*Math.sign(p.curvature)*(p.cross||0);
    p.radius=.88*banking/Math.max(.00025,k);
    p.limit=entrySpeed(p.radius,grip,track.density,C)*aero;
    p.target=p.limit;
    // When a driver is still on the centre path use the more conservative
    // of the two approach speeds until they have room to open the turn.
    p.safeRadius=Math.min(p.radius,.74/Math.max(.00025,Math.abs(p.k)));
  }
  for(let i=2*n-1;i>=0;i--){
    const p=points[idx(i)],next=points[idx(i+1)];
    const decel=12*grip+9.81*p.slope;
    p.target=Math.min(p.target,Math.sqrt(next.target**2+2*decel*p.ds));
  }
  for(let i=0;i<2*n;i++){
    const p=points[idx(i)],prev=points[idx(i-1)];
    p.target=Math.min(p.target,Math.sqrt(prev.target**2+2*(7*grip-9.81*prev.slope)*prev.ds));
  }
  for(let i=0;i<n;i++) {
    const p=points[i];
    p.braking=p.target>points[idx(i+6)].target+1;
    p.corner=p.braking || Math.abs(p.curvature)>.0025 || Math.abs(points[idx(i+13)].curvature)>.0025;
  }
  return {points,step,density:track.density??1,at:d=>points[Math.floor(wrap(d,track.length)/step)%n]};
}

export function lineColor(point,speed,distance,autoBrake=0) {
  // Estimate speed on arrival if the driver continues to accelerate.
  const arrival=Math.sqrt(speed*speed+2*3*Math.min(95,Math.max(0,distance)));
  const excess=arrival-point.target;
  if(excess>3 || (point.braking && excess>-.75) || (autoBrake>.05 && distance<24)) return '#ff382c';
  if(excess>-3.5 || (point.braking && excess>-8)) return '#ffbd23';
  return '#3ce997';
}
