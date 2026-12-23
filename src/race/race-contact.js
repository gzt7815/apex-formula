import {footprintFor} from '../cars/footprint.js';
export {footprint,footprintFor} from '../cars/footprint.js';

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
