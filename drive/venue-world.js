import * as T from 'three';
import { texture } from '../model/parts/studio.js';
import { along,plant } from '../src/surroundings.js';
import { clamp } from '../src/spec.js';

function frontage(){
  const map=texture(512,512,g=>{
    g.fillStyle='#c9cfd1';g.fillRect(0,0,512,512);
    for(let floor=0;floor<4;floor++){
      const y=floor*128;
      g.fillStyle='#8a969e';g.fillRect(0,y,512,7);
      g.fillStyle='#f6f8f7';g.fillRect(0,y+7,512,8);
      for(let i=0;i<8;i++){
        const x=i*64;
        const glass=g.createLinearGradient(x,y+26,x+10,y+106);
        glass.addColorStop(0,'#324550');
        glass.addColorStop(.65,(i+2*floor)%5===0?'#99a2a3':'#678392');
        glass.addColorStop(1,'#365166');
        g.fillStyle=glass;g.fillRect(x+7,y+25,50,76);
        g.fillStyle='#38484e';g.fillRect(x+7,y+25,50,6);
        g.fillStyle='#aabad0';g.fillRect(x+31,y+31,2,70);
        g.fillStyle='#e4e5e2';g.fillRect(x+5,y+101,54,6);
      }
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

function lid(batch,shape,z,paint){
  const vertices=shape.pts.map(p=>new T.Vector2(p.x,p.y));
  const points=vertices.map(p=>[p.x,z,-p.y]);
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(vertices,[]))
    batch.quad(points[a],points[b],points[c],points[c],paint);
}

const stone=['#dad1c8','#d5c8b4','#f9f4ec','#d8d2c9','#ccdadf','#efe8da'];
const tile=['#ab6645','#915f4d','#a7806a','#786861','#875749'];
const metal=['#8e9a9e','#a7acac','#8f9497','#9ba9ac','#97a7ad'];
const select=(palette,id)=>palette[id%palette.length];
const point=(p,z)=>[p.x,z,-p.y];

function shell(group,shape,elevation,track){
  const {id,area,value,kind,pts}=shape;
  const {solid,walls}=group;
  const industrial=kind==='i',stand=kind==='g',local=kind==='h'||
    (track.id==='interlagos'||track.id==='monza')&&area<520;
  const foundation=pts.map(p=>elevation(p.x,p.y)).sort((a,b)=>a-b);
  const base=foundation[Math.floor(foundation.length*.64)];
  const estimate=stand?8.5:industrial?6.4:local?4.8+id%3*1.5:area>1200?10.8:5.5+id%3;
  const height=clamp(value>0?value:value<0?-value*3.1+.95:estimate,2.7,55);
  const top=Math.max(base+height,foundation.at(-1)+1.9);
  const roof=select(stand?['#bec8cb','#e5e8e7']:local?tile:metal,id);
  const body=new T.Color(select(stone,id));
  const floor=foundation[0]-1.7,levels=Math.max(1,Math.round(height/3.45));
  let a=pts.at(-1);
  for(const b of pts){
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    if(length<.02){a=b;continue;}
    const light=.82+.22*(dy*.74+dx*.67)/length*(shape.ccw?1:-1);
    const quad=(batch,z,end,tint,u,v)=>batch.quad(point(a,z),point(b,z),point(b,end),point(a,end),tint,u,v);
    if(stand){
      quad(solid,floor,top-.62,'#3e505e');
      quad(solid,top-.62,top,roof);
      for(let i=0;i<length;i+=6){
        const u=i/length,v=(i+.32)/length;
        const post=(t,z)=>[a.x+t*dx+.06*dy/length,z,-a.y-t*dy+.06*dx/length];
        solid.quad(post(u,floor),post(v,floor),post(v,top),post(u,top),'#a6acae');
      }
    }else{
      const sill=industrial?top-2:Math.min(top-.98,base+.32);
      quad(solid,floor,sill,body.clone().multiplyScalar(light*.69));
      quad(walls,sill,top-.23,body.clone().multiplyScalar(light*1.28),
        Math.max(1,Math.round(length/(industrial?3.2:2.1)))/8,industrial?.25:levels*.25);
      quad(solid,top-.23,top,roof);
    }
    a=b;
  }
  lid(solid,shape,top,roof);
}

function lake(batch,shape){
  if(!Number.isFinite(shape.level))return;
  const z=shape.level;
  lid(batch,shape,z,'#5895a3');
  let a=shape.pts.at(-1);
  for(const b of shape.pts){
    const p=(q,h)=>point(q,z+h);
    batch.quad(p(a,-2.5),p(b,-2.5),p(b,.08),p(a,.08),'#707e65');
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    if(length>.1){
      const k=(shape.ccw?1:-1)*.42/length;
      const inset=q=>[q.x-(b.y-a.y)*k,z+.016,-q.y-(b.x-a.x)*k];
      batch.quad(p(a,.016),p(b,.016),inset(b),inset(a),'#77a8aa');
    }
    a=b;
  }
}

function stream(groups,shape,elevation,plan){
  const width=clamp(shape.value/2,.8,7);
  for(let i=1;i<shape.pts.length;i++){
    const a=shape.pts[i-1],b=shape.pts[i],dx=b.x-a.x,dy=b.y-a.y;
    const k=width/Math.max(.01,Math.hypot(dx,dy));
    let last;
    along(a,b,6,(x,y)=>{
      const {west,east,north,south}=plan.window;
      if(x<west||x>east||y<south||y>north||plan.blocked(x,y,10)||plan.paved(x,y)){
        last=null;return;
      }
      const bank=s=>[x+s*dy*k,elevation(x+s*dy*k,y-s*dx*k)+.095,-y+s*dx*k];
      const pair=[bank(1),bank(-1)];
      if(last)groups(x,y).solid.quad(...last,pair[1],pair[0],'#568994');
      last=pair;
    });
  }
}

// One set of materials for the site. Split scenery into cullable districts,
// independent of the near-road lightmap and the moving car.
export function drawSurroundings(scene,track,plan,elevation,Batch,mat,solid,leaves,rng){
  if(!plan)return;
  const districts=new Map(),glass=mat(frontage());
  const group=(x,y)=>{
    const key=Math.floor(x/315)*32768+Math.floor(y/315);
    if(!districts.has(key))districts.set(key,{solid:new Batch(),walls:new Batch(),trees:new Batch()});
    return districts.get(key);
  };
  for(const shape of plan.built)shell(group(shape.west,shape.south),shape,elevation,track);
  for(const shape of plan.water)lake(group(shape.west,shape.south).solid,shape);
  for(const shape of plan.lines)if(shape.kind==='s')stream(group,shape,elevation,plan);
  const tall=['monza','spa'].includes(track.id);
  plant(plan,rng,(x,y)=>{
    const batch=group(x,y).trees,h=(tall?16:10)+rng()*11;
    const z=elevation(x,y)-1.45,t=Math.floor(rng()*4),angle=rng()*Math.PI;
    const shade=new T.Color(1,.98+.05*rng(),1.04).multiplyScalar(.58+rng()*.55);
    const radius=Math.min(10.6,h*(.44+.17*rng()));
    for(let i=0;i<2;i++){
      const u=angle+i*Math.PI*.5,dx=Math.cos(u)*radius,dy=Math.sin(u)*radius;
      const v=(s,k)=>[x+s*dx,z+k,-y-s*dy];
      batch.quad(v(-1,0),v(1,0),v(1,h),v(-1,h),shade,(t+1)/4,1,t/4,0);
    }
  });
  for(const b of districts.values()){
    b.solid.mesh(scene,solid);b.walls.mesh(scene,glass);b.trees.mesh(scene,leaves);
  }
}
