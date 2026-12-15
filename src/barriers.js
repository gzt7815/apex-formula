import { clamp } from './spec.js';
import {openPit} from './pit-lane.js';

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
    extra=Math.max(extra,(high?18:9)*(track.street?.16:1)*f*f*(3-2*f)*transition);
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

// Resolve in the local wall frame, including width changes along the road.
// A grazing scrape takes only a small amount of speed down the wall.
export function contact(track,p,side) {
  const step=track.length/Math.ceil(track.length/2);
  const start=Math.floor(p.d/step)*step;
  const a=protection(track,start,side), b=protection(track,start+step,side);
  const width=a.width+(b.width-a.width)*(p.d-start)/step;
  const slope=side*(b.width-a.width)/step;
  const tangent=Math.max(.25,1-side*width*p.k);
  const type=protection(track,start+step*.5,side).type;
  return {type,width,angle:Math.atan2(slope,tangent),spec:barriers[type]};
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
