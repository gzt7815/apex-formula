import {Color} from 'three';
import {relief,sceneryHeight} from '../../src/circuits/relief.js';
import {unit} from '../../src/physics/spec.js';
import {roadCeiling} from '../../src/circuits/terrain.js';
import { along,within } from '../../src/circuits/surroundings.js';

export function seated(batch,point,rng) {
  const i=Math.floor(rng()*16);
  const h=1.13+rng()*.25;
  batch.quad(point(-.31,0),point(.31,0),point(.31,h),point(-.31,h),
    rng()>.45?'#fffdf4':'#d9dbe3',(i+1)/16,1,i/16,0);
}

// Cut a shallow shelf under each closed water polygon. Hold one common
// level across the lake and ease the bank into the existing terrain. Only
// lower the field, preserving the clearance below the racing surface.
function banks(plan,field,a,b,nx,ny,step){
  if(!plan)return;
  for(const lake of plan.water){
    const i1=Math.max(0,Math.floor((lake.west-a)/step)-2),i2=Math.min(nx-1,Math.ceil((lake.east-a)/step)+2);
    const j1=Math.max(0,Math.floor((lake.south-b)/step)-2),j2=Math.min(ny-1,Math.ceil((lake.north-b)/step)+2);
    const edge=new Set();
    let p=lake.pts.at(-1);
    for(const q of lake.pts){
      along(p,q,step/4,(x,y)=>{
        const i=Math.floor((x-a)/step),j=Math.floor((y-b)/step);
        for(let v=j-1;v<=j+2;v++)for(let u=i-1;u<=i+2;u++){
          if(u>=i1&&v>=j1&&u<=i2&&v<=j2)edge.add(field[v*nx+u]);
        }
      });
      p=q;
    }
    if(!edge.size)continue;
    const levels=[...edge].map(f=>f.pt[1]).sort((x,y)=>x-y);
    const z=lake.level??levels[Math.floor(levels.length*.3)]-.12;
    lake.level=z;
    for(let j=j1;j<=j2;j++)for(let i=i1;i<=i2;i++){
      const f=field[j*nx+i];
      if(edge.has(f)||within(f.x,f.y,lake))f.pt[1]=Math.min(f.pt[1],z-.14);
    }
  }
}

// Fill the terrain between stretches of track using the same sampled grades.
// Roadside geometry takes precedence within the paved and braking areas.
export async function ground(scene,track,Batch,material,plan,rest) {
  if(!track.line) return;
  const mountain=track.id==='spielberg',park=track.id==='monza',step=14,site=relief(track);
  const turf=new Color();
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
  const path=[];
  for(let i=0;i<track.length;i+=6){
    const p=track.at(i);
    path.push(p);a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x);d=Math.max(d,p.y);
  }
  const nx=Math.ceil((c-a+840)/step),ny=Math.ceil((d-b+840)/step);
  a-=420;b-=420;
  const field=Array.from({length:nx*ny},(_,i)=>({
    x:a+(i%nx)*step,y:b+Math.floor(i/nx)*step,top:Infinity,near:Infinity,z:0,weight:0
  }));
  for(const [n,p] of path.entries()){
    if(rest&&n%128===0)await rest();
    const ceiling=roadCeiling(p);
    const i=Math.floor((p.x-a)/step),j=Math.floor((p.y-b)/step);
    for(let x=i-12;x<=i+12;x++) for(let y=j-12;y<=j+12;y++){
      const point=field[x+y*nx],dx=point.x-p.x,dy=point.y-p.y;
      const r2=dx*dx+dy*dy;
      if(r2>165**2) continue;
      const weight=(1-r2/165**2)**2/(r2+700);
      point.z+=weight*p.z;point.weight+=weight;point.near=Math.min(point.near,r2);
      if(r2<56**2)point.top=Math.min(point.top,ceiling);
      if(track.id==='abudhabi'&&track.pitLane&&p.d>145&&p.d<440&&r2<49**2)
        point.top=Math.min(point.top,p.z-9);
    }
  }
  for(let n=0;n<field.length;n++){
    if(rest&&n%1024===0)await rest();
    const f=field[n];
    f.pt=[f.x,sceneryHeight(site,f),-f.y];
  }
  banks(plan,field,a,b,nx,ny,step);
  // Shared edge vertices keep the same elevation and UV phase. A single
  // circuit-wide mesh would submit the entire terrain even to a small mirror.
  const size=20;
  for(let y=0;y<ny-1;y+=size)for(let x=0;x<nx-1;x+=size){
    if(rest)await rest();
    const batch=new Batch(),endX=Math.min(x+size,nx-1),endY=Math.min(y+size,ny-1);
    for(let j=y;j<endY;j++)for(let i=x;i<endX;i++){
      const k=i+j*nx,pt=l=>field[k+l].pt;
      const grade=((pt(1)[1]-pt(0)[1])*.46+(pt(nx)[1]-pt(0)[1])*.54)/step;
      const slope=unit(.5-grade*1.35);
      const color=track.desert?'#ccb382':track.street?'#899489':park?'#537044':mountain?'#8ca052':track.id==='spa'?'#64834a':
        track.id==='silverstone'?'#97a75c':'#8fa962';
      turf.set(plan?.wooded(field[k].x,field[k].y)?'#495e39':color).multiplyScalar(.75+slope*.46+.047*Math.sin(i*.7+j*.11));
      batch.quad(pt(0),pt(1),pt(nx+1),pt(nx),turf,2,2);
    }
    batch.mesh(scene,material);
  }
  // Sample the submitted triangles, including their diagonal, to sink the
  // foundations of mapped structures and the base of every tree into ground.
  return (x,y)=>{
    const u=(x-a)/step,v=(y-b)/step,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx-1||j>=ny-1)return site.at(x,y);
    const at=k=>field[i+j*nx+k].pt[1],p=u-i,q=v-j;
    return p>q?(1-p)*at(0)+(p-q)*at(1)+q*at(nx+1):
      (1-q)*at(0)+(q-p)*at(nx)+p*at(nx+1);
  };
}
