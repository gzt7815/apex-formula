import { clamp } from './spec.js';
import {openPit} from './pit-lane.js';
import {footprint} from './race-contact.js';

// Game calibration, not data from a homologation test. Normal restitution,
// friction per unit normal impulse, effective damage speed and visual stroke.
export const barriers={
  concrete:{name:'混凝土墙',bounce:.16,friction:.18,damage:1,stroke:0,color:'#d3d9dc'},
  rail:{name:'钢护栏',bounce:.12,friction:.13,damage:.85,stroke:.16,color:'#9eafba'},
  tyres:{name:'轮胎墙',bounce:.085,friction:.52,damage:.67,stroke:.54,color:'#43516a'},
  blocks:{name:'吸能模块',bounce:.038,friction:.35,damage:.56,stroke:.78,color:'#ef5036'}
};
// Choose a run-off treatment on the outside of selected braking zones.
// The remaining bends have belted tyres. The pit straight stays continuous.
const heavy={
  yunling:['01','05','08–09','11','17'],
  shanghai:['01–02','06','11','14–15'],
  monza:['01','04','08','11'],
  spielberg:['01','03','04','10'],
  silverstone:['03','04','06','15','16'],
  spa:['01','05','08','18'],
  interlagos:['01','04','08','10','12']
};

export function protection(track,d,side) {
  d=((d%track.length)+track.length)%track.length;
  const lane=openPit(track,d,side);
  if(lane)return {type:'concrete',width:lane.fast?lane.boundary:Math.max(12,lane.apron+.2)};
  const base=track.wall(d);
  const grid=Math.min(d,track.length-d);
  // A short run to T1 needs protection before the usual end of the pit
  // straight. Keep the transition on the approach, away from the apex.
  const first=track.turns[0],centre=(first.start+first.end)*.5;
  const apron=d<track.length*.5?Math.min(210,Math.max(50,centre-112)):210;
  if(grid<=apron) return {type:'concrete',width:base};
  let type='rail',extra=0;
  for(const t of track.turns) {
    if(side===t.side) continue;
    const gap=Math.max(0,t.start-d,d-t.end);
    if(gap>135) continue;
    const high=heavy[track.id]?.includes(t.label)??(t.radius<42||t.id===1);
    // Spielberg T4 has a wide bed but uses a deep tyre bundle.
    const tyreBed=track.id==='spielberg' && t.label==='04';
    if(gap<=36 && type!=='blocks') type=high && !tyreBed?'blocks':'tyres';
    // Ease the widening so a car running along the edge never hits a step.
    const f=clamp((135-gap)/120,0,1);
    const transition=t.id!==first.id&&side===first.side?clamp(Math.abs(d-centre)/91,0,1):1;
    extra=Math.max(extra,(high?18:9)*(1-.84*track.urbanWeight(d))*f*f*(3-2*f)*transition);
  }
  // The Shanghai event notes also locate a tyre barrier on the inside
  // (driver's left) at T7, separate from the outside run-off.
  if(track.id==='shanghai' && side>0 && track.turns.some(t=>t.label==='07' && d>=t.start && d<t.end))
    type='tyres';
  const ramp=clamp((grid-apron)/110,0,1);
  let width=base+extra*ramp*ramp*(3-2*ramp);
  if(track.clearance){
    const edge=side>0?track.clearance.left:track.clearance.right;
    width=Math.min(width,edge[Math.round(d/track.step)%edge.length]);
  }
  if(track.id==='bahrain' && side===first.side){
    // Sakhir T1 has only 12.46 m of centreline radius. The varying setback
    // for T2 used to push several inside panels beyond the bend centre.
    // The tightest individual chord turns about a point only 12.07 m
    // away. Limit the constant setback to that arc and retain both tapers.
    const t=clamp((Math.abs(d-first.apex)-5)/32,0,1);
    if(t<1)width=12+(width-12)*t*t*(3-2*t);
  }
  // Both legs face the Mugham median on their left. Independent verge
  // widths leave space behind both rails for the centre structure.
  if(track.id==='baku'&&side===1){
    const u=d-track.surveyShift;
    const gap=Math.min(Math.max(0,2020-u,u-2390),Math.max(0,4565-u,u-4940));
    const f=clamp(1-gap/56,0,1);
    width+=(10.25-width)*f*f*(3-2*f);
    if(f===1)type='rail';
  }
  if(track.id==='monaco'){
    // Follow the two inside kerbs with Armco. The broad default runoff
    // would put the BACK of a tyre pack beyond the local turning centre.
    const corner=track.turns[side>0?9:10];
    const reach=d-corner.apex;
    const u=clamp((Math.abs(reach)-(side>0?9:16))/38,0,1);
    if(u<1){
      const inside=track.halfWidth(d)+3.4;
      width=inside+(width-inside)*u*u*(3-2*u);
      if(u<.12||side>0&&reach<0||side<0&&reach>0&&reach<17)type='rail';
    }
  }
  if(track.tunnel){
    // Move the rails inside the covered arcade. The 90 m tapers let a
    // driver who is parallel with a rail approach either portal smoothly.
    const gap=Math.max(0,track.tunnel[0]-d,d-track.tunnel[1]);
    if(gap<90){
      const t=gap/90,local=track.halfWidth(d)+1.6;
      width=local+(width-local)*t*t*(3-2*t);
      if(gap<8)type='rail';
    }
  }
  return {type,width};
}

// Bend the steel sheet and its catch fence around the same tight return.
// Interpolate at shared endpoints so adjacent meshes stay welded.
export function railDepth(track,d,side){
  if(track.id!=='bahrain'||side!==track.turns[0].side)return .18;
  return .04+.14*clamp((Math.abs(d-track.turns[0].apex)-3)/5,0,1);
}

// Divider ends are open. Neither the mesh nor the contact solver should
// join the end of the divider diagonally across a live pit branch.
export function dividerGap(track,start,end,side){
  return track.pitLane && !!openPit(track,start,side)?.fast!==!!openPit(track,end,side)?.fast;
}

// Look up the two actual end points of a rendered, two-metre panel. On
// the inside of a hairpin its physical length can be only a few cm. Cache
// lazily because most laps only bring the car near a handful of panels.
const panels=new WeakMap();
function panel(track,index,side){
  const n=Math.ceil(track.length/2),step=track.length/n;
  let cache=panels.get(track);
  if(!cache||cache.pits!==!!track.pitLane){
    cache={pits:!!track.pitLane,faces:[]};panels.set(track,cache);
  }
  const i=(index+n)%n,key=side>0?i:i+n;
  if(cache.faces[key])return cache.faces[key];
  const start=i*step,end=start+step,d=start+step/2;
  const w=protection(track,start,side).width,v=protection(track,end,side).width;
  const a=track.at(start,side*w),b=track.at(end,side*v);
  const dx=(b.x-a.x)/2,dy=(b.y-a.y)/2,len=Math.hypot(dx,dy);
  const type=protection(track,d,side).type,scale=side/Math.max(len,1e-7);
  return cache.faces[key]={start,d,w,v,type,spec:barriers[type],
    open:len<1e-7||dividerGap(track,start,end,side),
    x:a.x+dx,y:a.y+dy,dx,dy,len,nx:-dy*scale,ny:dx*scale};
}

// Cross-section query for a specific station, not a collision plane.
export function contact(track,p,side){
  const step=track.length/Math.ceil(track.length/2);
  const face=panel(track,Math.floor(p.d/step),side);
  const width=face.w+(face.v-face.w)*(p.d-face.start)/step;
  const angle=Math.atan2(face.dy*p.c-face.dx*p.s,face.dx*p.c+face.dy*p.s);
  return {type:face.type,width,angle,spec:face.spec};
}

// Finite segment against the same oriented wing, tyre and body rectangles
// used for car-to-car contact. A plane extended past either end of a panel
// can cut straight across the racing surface on a tight inside line.
export function wallContact(track,p,car){
  const step=track.length/Math.ceil(track.length/2);
  const side=Math.sign(p.offset),i=Math.floor(p.d/step);
  const c=Math.cos(car.heading),s=Math.sin(car.heading);
  const reach=Math.ceil(28/step);
  let closest=null,gap=.55;
  for(let j=i-reach;j<=i+reach;j++){
    const face=panel(track,j,side);
    if(face.open)continue;
    const x=face.x-car.x,y=face.y-car.y;
    if(x*x+y*y>(face.len+4)**2)continue;
    // Separating axes: car length, car width, then the panel normal.
    const forward=x*c+y*s,left=y*c-x*s;
    const dx=Math.abs(face.dx*c+face.dy*s),dy=Math.abs(face.dy*c-face.dx*s);
    const nx=face.nx*c+face.ny*s,ny=face.ny*c-face.nx*s;
    for(const part of footprint){
      const u=forward-part.x,h=part.h+dx,w=part.w+dy;
      const normal=u*nx+left*ny;
      const r=part.h*Math.abs(nx)+part.w*Math.abs(ny);
      const separation=Math.max(Math.abs(u)-h,Math.abs(left)-w,Math.abs(normal)-r);
      if(separation>=.55)continue;
      let distance=separation;
      if(separation<=0){
        // Move only far enough along the inward normal for the first
        // separating axis to clear. This also clips a graze at an endpoint.
        distance=normal-r;
        if(Math.abs(nx)>1e-7)distance=Math.max(distance,(Math.sign(nx)*u-h)/Math.abs(nx));
        if(Math.abs(ny)>1e-7)distance=Math.max(distance,(Math.sign(ny)*left-w)/Math.abs(ny));
      }
      if(distance<gap){
        gap=distance;
        closest={face,side,gap,nx,ny};
      }
    }
  }
  return closest;
}

export function rebound(spec,normal,tangent) {
  const bounce=normal>1?spec.bounce:0;
  const impulse=normal*(1+bounce);
  return {
    normal:-bounce*normal,
    tangent:Math.sign(tangent)*Math.max(0,Math.abs(tangent)-spec.friction*impulse),
    severity:normal*spec.damage,
    stroke:spec.stroke*clamp(normal/12,0,1)
  };
}
