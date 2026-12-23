import * as T from 'three';
import {texture,title,gZone} from '../../model/parts/studio.js';
import {gantry,livery,venueName} from './landmarks.js';
import {straightFor} from '../../src/circuits/start-straight.js';
import {protection} from '../../src/circuits/barriers.js';
import {pitHall} from './pit-hall.js';
import {mainStand} from './main-stand.js';
import {raceLight} from '../../src/circuits/lighting.js';
import {starterPosition,gridSlot,activeLane} from '../../src/circuits/pit-lane.js';

const ink='#182332',white='#f4f5ef',metal='#afbcc7';

function facade(accent,rng,id){
  // The glazing, the shutters, the bay numbers and the starter lenses
  // share an atlas. Panels use inset texture coordinates at the edges.
  return texture(2048,1024,(g,w,h)=>{
    const rect=(x,y,l,d,c)=>{g.fillStyle=c;g.fillRect(x,y,l,d);};
    function grade(y,h,colors){
      const t=g.createLinearGradient(0,y,0,y+h);
      colors.forEach((c,i)=>t.addColorStop(i/(colors.length-1),c));
      return t;
    }
    rect(0,0,w,h,'#222c39');
    const lit=raceLight(id)!=='day';
    rect(0,0,w,254,grade(0,242,lit?
      ['#162330','#2b3c4b','#a29176','#756650','#28363c']:
      ['#192633','#486270','#94aab1','#657c86','#38474c']));
    for(let x=0;x<w;x+=32){
      const y=86+10*Math.sin(x*.024)+rng()*4;
      rect(x,y,32,83,'#354d655f');
      rect(x,y,32,4,'#c0d0db9d');
      for(let j=0;j<5;j++)rect(x+rng()*26,y+10+rng()*28,6,6,rng()<.6?'#48627abc':'#b9d6e780');
      rect(x,176,32,15,'#5d7b94');rect(x,195,32,3,'#cbdfef99');
    }
    for(let x=0;x<w;x+=128){
      rect(x,0,124,253,rng()<.5?'#1832483a':'#95c4e718');
      rect(x,0,6,253,'#172535');rect(x+6,0,2,253,metal);
      rect(x+20,16,80,lit?8:3,lit?'#fff1be':'#e8f8ffb0');
      if(lit){
        rect(x+10,28,108,68,grade(28,68,['#ffe1a14f','#b8915600']));
        rect(x+10,146,108,45,rng()>.4?'#c7b78042':'#1526355e');
      }
      if(rng()<.45){
        g.fillStyle='#293d50b0';g.beginPath();g.arc(x+42,149,10,0,Math.PI*2);g.fill();
        g.beginPath();g.roundRect(x+25,160,34,75,13);g.fill();
      }
    }
    rect(0,44,w,3,'#132331');rect(0,48,w,2,'#758c9e');
    rect(0,211,w,5,'#132331');rect(0,216,w,2,'#879ba9');
    for(let bay=0;bay<4;bay++){
      const x=bay*512;
      rect(x,256,512,316,grade(256,296,['#0b1723','#26313a','#394451','#161d23']));
      if(bay===1){
        for(let i=0;i<24;i++){
          rect(x,258+i*13,512,12,'#667582');
          rect(x,258+i*13,512,2,'#91a1a9');
        }
      }else{
        for(let j=0;j<4;j++){
          const p=x+31+j*119;
          rect(p,282,77,3,'#f8ffff');rect(p+15,311,50,2,'#c8ddde');
          rect(p+27,341,63,95,'#8fa0af');
          rect(p+29,346,59,85,'#0f202e');rect(p+29,359,58,5,accent);
          rect(p,390,55,114,'#172533');rect(p+3,401,47,24,'#6b889f');
          rect(p+5,404,41,17,'#263748');
          for(let m=0;m<4;m++)rect(p+4,434+m*14,47,2,'#8194a1');
          if(j%2===0){
            g.fillStyle='#101519';g.beginPath();g.arc(p+60,492,29,0,Math.PI*2);g.fill();
            g.strokeStyle='#dfb944';g.lineWidth=3;g.stroke();
          }
        }
      }
      rect(x+3,259,15,313,'#445363');rect(x+17,259,5,313,'#bdc4cb');
      rect(x,257,512,8,'#142532');
    }
    for(let i=0;i<60;i++){
      const x=i%30*68,y=584+Math.floor(i/30)*68;
      rect(x,y,68,68,ink);rect(x,y,6,68,accent);
      title(g,String(i+1).padStart(2,'0'),x+36,y+34,52,43,white,false);
    }
    for(let i=0;i<3;i++){
      const x=116,y=782+i*91;
      const bulb=(r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();};
      bulb(44,'#101419');bulb(39,'#48515d');bulb(36,'#060b10');
      bulb(31,'#371f26');
      for(let k=-22;k<24;k+=7)for(let j=-22;j<24;j+=7)
        if(k*k+j*j<770)rect(x+k,y+j,4,4,'#672432');
      rect(x-40,y-43,80,6,'#0a0d11');
    }
    rect(260,745,1750,248,grade(745,248,['#102d57','#04112b']));
    rect(260,982,1750,9,'#177eff');
    gZone(g,698,865,790,116,white,true);
    title(g,venueName(id),1531,868,680,94,'#d7e3ef',false);
    rect(1150,790,9,152,'#46bfff');
  });
}

function block(batch,grid,x,y,z,l,w,h,color) {
  const a=x-l/2,b=x+l/2,c=y-w/2,d=y+w/2;
  const wall=(x0,y0,x1,y1,tint)=>batch.quad(grid(x0,y0,z),grid(x1,y1,z),
    grid(x1,y1,z+h),grid(x0,y0,z+h),new T.Color(color).multiplyScalar(tint));
  wall(a,c,b,c,.85);wall(a,d,b,d,.69);wall(a,c,a,d,.59);wall(b,c,b,d,.74);
  batch.quad(grid(a,c,z+h),grid(b,c,z+h),grid(b,d,z+h),grid(a,d,z+h),color);
  batch.quad(grid(a,c,z),grid(b,c,z),grid(b,d,z),grid(a,d,z),new T.Color(color).multiplyScalar(.41));
}

export function paddock(scene,solid,ads,rng,track,fans,light,marking,Batch,mat,loc,flags) {
  const b=new Batch(),ad=new Batch(),tiles=new Batch();
  const {id}=track,accent=livery(id),flip=-activeLane(track).side;
  const {trim}=straightFor(track);
  const stations=new Map();
  const road=x=>{
    let q=stations.get(x);
    if(!q){q=track.at(x);stations.set(x,q);}
    return q;
  };
  const starter=starterPosition(track);
  const grid=(x,y,z)=>loc(road(x),flip*y,z);
  const box=(...args)=>block(b,grid,...args);
  const face=(a,c,d,e,color)=>b.quad(grid(...a),grid(...c),grid(...d),grid(...e),color);
  // Fabric roof with a high mast, four low corners and a visibly drooping
  // edge. The seam between adjacent panels follows the grade of the track.
  function canopy(x,y,z,w,lift){
    const peak=[x,y,z+lift];
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+w*u,y+8*v,z+.42]);
    for(let i=0;i<4;i++){
      const a=corners[i],c=corners[(i+1)%4];
      const mid=[(a[0]+c[0])/2,(a[1]+c[1])/2,z-.38];
      face(a,mid,peak,peak,i%2?'#f6f4ea':'#c5d1dd');
      face(mid,c,peak,peak,i%2?'#e0e4e7':'#bbc7d3');
      face(a,mid,[mid[0],mid[1],mid[2]-.18],[a[0],a[1],a[2]-.18],trim);
      face(mid,c,[c[0],c[1],c[2]-.18],[mid[0],mid[1],mid[2]-.18],trim);
    }
    box(x,y,z-.8,.19,.19,lift+1.7,metal);
  }
  const sheet=(a,c,d,e,u,v,w,h)=>tiles.quad(a,c,d,e,white,
    (u+w-2)/2048,1-(v+2)/1024,(u+2)/2048,1-(v+h-2)/1024);
  const panel=(x,y,z,l,h,...coords)=>{
    const a=x+flip*l/2,c=x-flip*l/2;
    sheet(grid(a,y,z),grid(c,y,z),grid(c,y,z+h),grid(a,y,z+h),...coords);
  };
  // Crossed webs read both in side elevation and looking down the pit
  // straight. At least one face has area, including a perfectly upright rod.
  const tie=(a,c,t,color)=>{
    const offset=(p,axis,n)=>p.map((x,i)=>i===axis?x+n:x);
    const vertical=Math.abs(c[2]-a[2])>Math.hypot(c[0]-a[0],c[1]-a[1]);
    const cross=Math.abs(c[0]-a[0])>Math.abs(c[1]-a[1])?1:0;
    for(const i of vertical?[0,1]:[2,cross])
      face(offset(a,i,-t*.5),offset(c,i,-t*.5),offset(c,i,t*.5),offset(a,i,t*.5),color);
  };
  const advert=(x,y,z,l,h)=>{
    const left=x+flip*l/2,right=x-flip*l/2;
    ad.quad(grid(left,y,z),grid(right,y,z),grid(right,y,z+h),grid(left,y,z+h));
  };
  pitHall(track,{box,face,tie,panel,canopy,advert});
  mainStand(track,{grid,face,box,panel,tie,flags,fans,rng});

  const sign=new Batch();
  const point=(y,z,along=0)=>loc(road(starter),y,z,along);
  for(const s of [-1,1]){
    const span=protection(track,starter,flip*s).width+.67;
    box(starter,span*s,0,1.6,.97,8,ink);
    box(starter-1,span*s,0,.43,.91,8,trim);
    box(starter-1.22,span*s,.08,.1,.5,7.69,metal);
    if(span>12.9){
      const y=s*(span+12.68)/2,d=span-12.65;
      box(starter,y,6.03,1.58,d,2.24,ink);
      box(starter,y,8.27,1.66,d,.13,trim);
      tie([starter-.86,12.8*s,6.1],[starter-.86,span*s,8.18],.17,metal);
    }
  }
  box(starter,0,5.98,1.66,26,2.43,ink);
  box(starter,0,8.42,1.88,26,.15,accent);
  box(starter,0,5.81,1.82,26,.17,'#617184');
  sign.quad(point(12.9,6,-.87),point(-12.9,6,-.87),point(-12.9,8.4,-.87),point(12.9,8.4,-.87));
  box(starter,0,5.47,.64,4.65,.19,'#363e48');
  for(let j=-2;j<=2;j++){
    box(starter-.37,j*.85,4.31,.55,.76,1.43,'#111a20');
    const lens=(y,z)=>point(j*.85+y,z,-.69);
    sheet(lens(.31,4.36),lens(-.31,4.36),lens(-.31,5.65),lens(.31,5.65),53,734,126,283);
  }
  // Lay each grid mark on the actual grade, including the last corner.
  const gridPaint=new Batch(light);
  function stripe(x,y,l,w,color=white){
    const q=track.at(x-l*.5),r=track.at(x+l*.5),a=y-w*.5,c=y+w*.5;
    gridPaint.quad(loc(q,a,.017),loc(q,c,.017),loc(r,c,.017),loc(r,a,.017),color);
  }
  for(let i=0;i<20;i++){
    const {mark:x,offset:y}=gridSlot(track,i);
    stripe(x,y,.12,2.7);stripe(x-.73,y+1.34,1.48,.10);stripe(x-.73,y-1.34,1.48,.10);
    stripe(x+.47,y,.12,.84,'#f2c939');
  }
  // Old grids on the National and Endurance straights. Faded short
  // boxes, separate from the checkered control line and race grid.
  const historic={silverstone:[2885,19],spa:[869,17]}[track.id];
  if(historic)for(let i=0;i<historic[1];i++){
    const x=historic[0]-i*8,y=i%2?-3:3;
    stripe(x,y,.109,2.6,'#b8b9b5');
    for(const k of [-1,1])stripe(x-.51,y+k*1.25,1.04,.085,'#b4b7b2');
  }
  const start=activeLane(track).start;
  if(start>1)stripe(start,0,.22,2*track.halfWidth(start));
  for(const d of track.sectors.slice(1,3)){
    stripe(d,0,.105,2*track.halfWidth(d),'#d6dae0');
    for(const side of [-1,1])stripe(d,side*(track.halfWidth(d)-.32),.32,.64,'#9ce6ff');
  }
  const tileWidth=track.halfWidth(0)/20;
  for(let i=0;i<40;i++)for(let j=0;j<2;j++)
    stripe(tileWidth*j,(i-19.5)*tileWidth,tileWidth,tileWidth,(i+j)%2?ink:white);
  gridPaint.mesh(scene,marking);
  b.mesh(scene,solid);ad.mesh(scene,ads);
  tiles.mesh(scene,mat(facade(accent,rng,track.id)));
  sign.mesh(scene,track.line?mat(gantry(track.id)):ads);
}
