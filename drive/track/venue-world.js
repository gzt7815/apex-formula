import * as T from 'three';
import { texture } from '../../model/parts/studio.js';
import { seated } from './landscape.js';
import { livery } from './landmarks.js';
import { along,plant,seatingBay } from '../../src/circuits/surroundings.js';
import { clamp } from '../../src/physics/spec.js';
import { raceLight } from '../../src/circuits/lighting.js';
import { waterMaterial,yacht } from './marina.js';
import { reservedShapes } from '../../src/circuits/venue-sites.js';

function frontage(track){
  const dark=raceLight(track.id)!=='day';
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
        if(dark){
          const k=(37*i+17*floor+i*floor)%13;
          g.fillStyle='#24324a';g.fillRect(x,y,64,128);
          g.fillStyle=k<3?'#101827':k<6?'#92abc7':k<10?'#ffcf8d':'#fff4cc';
          g.fillRect(x+5,y+28,54,72);
          g.fillStyle='#151d326e';g.fillRect(x+5,y+28,54,11+2*k);
          g.fillStyle='#303444';g.fillRect(x+33,y+28,3,73);
        }
      }
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

function lid(batch,shape,z,paint){
  const vertices=shape.pts.map(p=>new T.Vector2(p.x,p.y));
  const holes=shape.holes?.map(h=>h.pts.map(p=>new T.Vector2(p.x,p.y)))??[];
  const faces=T.ShapeUtils.triangulateShape(vertices,holes);
  const points=vertices.concat(...holes).map(p=>[p.x,z,-p.y]);
  for(const [a,b,c] of faces)
    batch.quad(points[a],points[b],points[c],points[c],paint);
}

const stone=['#dad1c8','#d5c8b4','#f9f4ec','#d8d2c9','#ccdadf','#efe8da'];
const tile=['#ab6645','#915f4d','#a7806a','#786861','#875749'];
const metal=['#8e9a9e','#a7acac','#8f9497','#9ba9ac','#97a7ad'];
const select=(palette,id)=>palette[id%palette.length];
const point=(p,z)=>[p.x,z,-p.y];

// Render a recessed grandstand inside a mapped building. Distant spectators
// share the same cutout sheet and district batches as the other seat rows.
function gallery(group,bay,base,top,floor,accent,rng) {
  const {lo,hi,depth,length,position}=bay,{solid,people}=group;
  const rise=top-base-3.24;
  const rows=Math.min(16,Math.floor((depth-.52)/.81),Math.floor(rise/.38));
  if(rows<3)return false;
  const at=(x,y,z)=>point(position(x,y),z);
  const ribbon=(x0,x1,y0,z0,y1,z1,col)=>solid.quad(
    at(x0,y0,z0),at(x1,y0,z0),at(x1,y1,z1),at(x0,y1,z1),col);
  const dark='#243443',steel='#95a7ae',cream='#ecede8';
  const step=Math.min(1.24,(depth-.42)/rows),lift=Math.min(.54,rise/rows);
  const apron=base+1.05,end=.24+rows*step;
  ribbon(0,length,0,floor,0,apron,'#677883');
  ribbon(0,length,-.012,apron-.31,-.012,apron,accent);
  ribbon(0,lo,0,apron,0,top-.6,steel);
  ribbon(hi,length,0,apron,0,top-.6,steel);
  ribbon(lo,hi,end,apron,end,top-.5,'#152431');
  ribbon(lo,hi,0,top-.6,end,top-.5,dark);
  ribbon(lo,hi,0,apron,.24,apron,steel);
  for(const x of [lo,hi]){
    solid.quad(at(x,0,apron),at(x,end,apron),at(x,end,top-.5),at(x,0,top-.6),dark);
  }
  for(let j=0;j<rows;j++){
    const z=apron+j*lift,y=.24+j*step;
    ribbon(lo,hi,y,z,y,z+lift,j%4===1?accent:dark);
    ribbon(lo,hi,y,z+lift,y+step,z+lift,j%4===1?steel:'#4e6578');
    for(let x=lo+.39;x<hi-.36;x+=.685){
      if((x-lo)%14.4<1.3||rng()<.165)continue;
      seated(people,(u,h)=>at(x+u,y+step*.54,z+lift+h),rng);
    }
  }
  ribbon(lo,hi,.08,apron+.74,.08,apron+.81,steel);
  for(let x=lo+.18;x<hi-.1;x+=2.4)
    ribbon(x-.037,x+.037,.08,apron,.08,apron+.8,cream);
  const bays=Math.max(1,Math.ceil((hi-lo)/13.5));
  for(let i=0;i<=bays;i++){
    const x=lo+(hi-lo)*i/bays;
    ribbon(x-.085,x+.085,.03,apron,.03,top-.6,cream);
    ribbon(x-.08,x+.08,.03,top-1.69,Math.min(end,2.4),top-.54,steel);
  }
  return true;
}

function shell(group,shape,elevation,track,rng){
  const {id,area,value,kind,pts}=shape;
  const {solid,walls}=group;
  const industrial=kind==='i',stand=kind==='g',local=kind==='h'||
    (track.id==='interlagos'||track.id==='monza')&&area<520;
  const foundation=pts.map(p=>elevation(p.x,p.y)).sort((a,b)=>a-b);
  const base=foundation[Math.floor(foundation.length*.64)];
  const estimate=stand?8.5:industrial?6.4:local?4.8+id%3*1.5:area>1200?10.8:5.5+id%3;
  const height=clamp(value>0?value:value<0?-value*3.1+.95:estimate,2.7,
    !stand&&track.street&&area>320?205:55);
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
      const section=seatingBay(track,shape,a,b);
      if(!section||!gallery(group,section,base,top,floor,livery(track.id),rng)){
        quad(solid,floor,top-.62,'#465765');
        for(let i=0;i<length;i+=6){
          const u=i/length,v=Math.min(1,(i+.29)/length);
          const post=(t,z)=>[a.x+t*dx+.06*dy/length,z,-a.y-t*dy+.06*dx/length];
          solid.quad(post(u,floor),post(v,floor),post(v,top),post(u,top),'#a6acae');
        }
      }
      quad(solid,top-.62,top-.34,livery(track.id));
      quad(solid,top-.34,top,roof);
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

function lake(batch,shape,water,tint){
  if(!Number.isFinite(shape.level))return;
  const z=shape.level;
  lid(water,shape,z,tint);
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

function jetty(batch,shape){
  const z=shape.level;
  lid(batch,shape,z,'#bfa589');
  for(const ring of [shape,...shape.holes]){
    let a=ring.pts.at(-1);
    for(const b of ring.pts){
      batch.quad(point(a,z-.85),point(b,z-.85),point(b,z),point(a,z),'#596774');
      batch.quad(point(a,z-.12),point(b,z-.12),point(b,z+.035),point(a,z+.035),'#e8e2d6');
      a=b;
    }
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
export async function drawSurroundings(scene,track,plan,elevation,Batch,mat,solid,leaves,rng,crowd,spectators,rest){
  if(!plan)return;
  const districts=new Map(),glass=mat(frontage(track));
  const group=(x,y)=>{
    const key=Math.floor(x/315)*32768+Math.floor(y/315);
    if(!districts.has(key))districts.set(key,{solid:new Batch(),walls:new Batch(),trees:new Batch(),people:new Batch()});
    return districts.get(key);
  };
  for(const [i,shape] of plan.built.entries()){
    if(rest&&i%48===0)await rest();
    if(!reservedShapes.has(shape.id))shell(group(shape.west,shape.south),shape,elevation,track,spectators);
  }
  if(rest)await rest();
  if(plan.water.length){
    const surface=new Batch();
    const tint=({monaco:'#166384',jeddah:'#093954',melbourne:'#396569',montreal:'#355c62',
      singapore:'#0f2540',abudhabi:'#164763',baku:'#327282'})[track.id]??'#477f8f';
    for(const shape of plan.water)lake(group(shape.west,shape.south).solid,shape,surface,tint);
    surface.mesh(scene,waterMaterial(track,mat));
  }
  for(const pier of plan.decks)jetty(group(pier.west,pier.south).solid,pier);
  for(const [i,boat] of plan.boats.entries())yacht(group(boat.x,boat.y).solid,boat,i);
  for(const shape of plan.lines)if(shape.kind==='s')stream(group,shape,elevation,plan);
  const tall=['monza','spa'].includes(track.id);
  if(rest)await rest();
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
  if(rest)await rest();
  for(const b of districts.values()){
    b.solid.mesh(scene,solid);b.walls.mesh(scene,glass);b.trees.mesh(scene,leaves);b.people.mesh(scene,crowd);
  }
}
