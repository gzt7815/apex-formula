import {CAR} from '../physics/spec.js';
import {carLayout} from '../cars/car-layout.js';

// Plan-view surfaces in metres about the centre of mass. The rear wing
// is narrower than the exposed tyres. Do not fill the air around it with
// a full-width bumper. The front wing and front wheels form one envelope.
const front=CAR.wheelbase*(1-CAR.frontFraction),rear=front-CAR.wheelbase;
const zone=(min,max,w)=>({x:(min+max)/2,h:(max-min)/2,w});
export const footprint=[
  zone(-2.42,rear-CAR.radius,.647),
  zone(rear-CAR.radius,rear+CAR.radius,1),
  zone(rear+CAR.radius,front-CAR.radius,.84),
  zone(front-CAR.radius,2.98,1)
];

// Cache only the fixed chassis dimensions. Some track tools supply just
// poses, in which case keep the original generic 5.4 m reference car.
const envelopes=new Map();
export function footprintFor(spec){
  if(!spec?.model)return footprint;
  if(envelopes.has(spec.model))return envelopes.get(spec.model);
  const l=carLayout(spec),[f,r]=l.axles;
  const F=f.x+l.shift,R=r.x+l.shift;
  const parts=[
    zone(l.rearEdge+l.shift,R-r.radius,l.tailSpan),
    zone(R-r.radius,R+r.radius,r.centre+r.half),
    zone(R+r.radius,F-f.radius,l.low?.795:l.modern?.82:.78),
    zone(F-f.radius,F+f.radius,f.centre+f.half)
  ];
  const tip=l.tip+l.shift;
  if(l.active){
    // SF-26 main plane leads the nose by 39 mm at the centre but the
    // outer footplates sit behind it. Approximate the sweep with slices.
    // Nest the slices back to the same chord so an impact deeper than a
    // single 30 mm step cannot pass through its leading edge in one tick.
    const start=F+f.radius;
    for(const [offset,width] of [[-.132,l.span+.004],[-.098,.56],[-.05,.395],[.009,.245],[.039,.124]]){
      parts.push(zone(start,tip+offset,width));
    }
  }else parts.push(zone(F+f.radius,tip,l.span));
  envelopes.set(spec.model,parts);
  return parts;
}

// Separating-axis test in the local road frame. Check BOTH cars' yaw.
// Return the actual translations to separate all intersecting sections
// along or across the road, without inflating the car when turning.
export function raceContact(a,b,road=a.heading,clearance=0) {
  const dx=b.x-a.x,dy=b.y-a.y;
  if(dx*dx+dy*dy>(6.33+clearance)**2 || Math.abs(b.z-a.z)>2)return null;
  const sn=Math.sin(road),cs=Math.cos(road);
  const x=cs*dx+sn*dy,y=cs*dy-sn*dx;
  const ac=Math.cos(a.heading-road),as=Math.sin(a.heading-road);
  const bc=Math.cos(b.heading-road),bs=Math.sin(b.heading-road);
  const cx=Math.abs(ac*bc+as*bs),cy=Math.abs(ac*bs-as*bc);
  const forward=x>=0,sign=y>0?-1:1;
  const along=forward?1:-1;
  let back=0,across=0,f=0,l=0;
  function overlap(pos,r,nx,ny){
    r+=clearance;
    if(Math.abs(pos)>=r)return false;
    if(Math.abs(nx)>1e-7)f=Math.min(f,(r-Math.sign(along*nx)*pos)/Math.abs(nx));
    if(Math.abs(ny)>1e-7)l=Math.min(l,(r+Math.sign(sign*ny)*pos)/Math.abs(ny));
    return true;
  }
  const sections=footprintFor(a.spec),other=footprintFor(b.spec);
  for(const p of sections)for(const q of other){
    const u=x+q.x*bc-p.x*ac,v=y+q.x*bs-p.x*as;
    f=l=Infinity;
    if(!overlap(ac*u+as*v,p.h+cx*q.h+cy*q.w,ac,as)||
       !overlap(ac*v-as*u,p.w+cx*q.w+cy*q.h,-as,ac)||
       !overlap(bc*u+bs*v,q.h+cx*p.h+cy*p.w,bc,bs)||
       !overlap(bc*v-bs*u,q.w+cx*p.w+cy*p.h,-bs,bc))continue;
    back=Math.max(back,f);
    across=Math.max(across,l);
  }
  return back>0?{forward,sign,back,across,side:across<back}:null;
}
