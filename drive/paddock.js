import * as T from 'three';
import {texture,title,apex} from '../model/parts/studio.js';
import {gantry,livery,venueName} from './landmarks.js';
import {seated} from './landscape.js';
import {starterPosition,gridSlot,activeLane} from '../src/pit-lane.js';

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
    rect(0,0,w,254,grade(0,242,['#152130','#3a576c','#89abc4','#657f96','#384b56']));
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
      rect(x+20,16,80,3,'#e8f8ffb0');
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
    for(let i=0;i<34;i++){
      const x=i%17*120,y=584+Math.floor(i/17)*68;
      rect(x,y,120,68,ink);rect(x,y,8,68,accent);
      title(g,String(i+1).padStart(2,'0'),x+64,y+34,70,43,white,false);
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
    rect(260,745,1750,248,ink);
    apex(g,691,863,718,166,white);
    title(g,venueName(id),1531,868,680,94,'#d7e3ef',false);
    rect(1150,775,12,190,accent);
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
  const shade=['bahrain','lusail','abudhabi'].includes(id);
  const park=['montreal','melbourne'].includes(id);
  const ribbon=['singapore','vegas','jeddah','miami'].includes(id);
  const trim=({miami:'#ff917b',vegas:'#ff56b6',singapore:'#66edfa',jeddah:'#39dfc0'})[id]??accent;
  const pitched=['monza','suzuka','hungary','portimao','mexico'].includes(id);
  const stations=new Map();
  const road=x=>{
    let q=stations.get(x);
    if(!q){q=track.at(x);stations.set(x,q);}
    return q;
  };
  const starter=starterPosition(track);
  let setback=0;
  const grid=(x,y,z)=>loc(road(x),flip*(y-setback),z);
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
  // Separate bays let both the gallery and the lane follow the grade.
  // Interlagos has its garages on the left when racing anti-clockwise.
  for(let i=0;i<34;i++){
    const x=-96+8*i;
    setback=8.8;
    box(x,-22.9,-1,8,11.3,10.72,'#838e99');
    box(x,-14.9,-.08,8,5.76,.078,'#696f76');
    box(x,-22,4.48,8,14.5,.4,white);
    box(x,-22,8.67,8,14.8,.24,metal);
    box(x,-22,10.16,8,15.16,.39,white);
    box(x,-14.4,9.82,8,.23,.39,accent);
    if(track.id==='hungary'){
      // Recessed hospitality floors and projecting silver fins above the
      // open garage gallery. Step back at the end of the pit building.
      for(let level=0;level<3;level++){
        const y=-22.6-.7*level,z=10.5+3.2*level;
        box(x,y,z,8,13.5,3.1,'#274558');
        box(x,y+.52,z+2.91,8.04,15.1,.29,'#cbd7d9');
        for(const dx of [-3,-1,1,3])box(x+dx,y+6.96,z,.16,.61,3.05,white);
      }
    }
    if(shade&&i%2)canopy(x-4,-22.6,10.98,8,id==='bahrain'?5.8:3.9);
    if(ribbon){
      // Staggered glass lounges with deep bands on the night streets.
      const z=10.56+(id==='vegas'&&i%8<4?1.2:0);
      box(x,-22.5,10.52,8,12,z-7,'#203246');
      panel(x,-16.45,z+.22,8,3.05,i%4*512,0,512,252);
      box(x,-21.7,z+3.46,8,14.8,.48,ink);
      box(x,-14.21,z+3.46,8,.16,.23,trim);
      box(x,-14.21,z+3.82,8,.16,.095,'#abedff');
      if(i%4===0)box(x-3.71,-15.77,4.95,.35,.66,z-1.46,white);
    }
    if(park&&i%3!==0){
      box(x,-15.8,10.56,8,6,.18,'#27554c');
      for(const dx of [-3.74,3.74])box(x+dx,-13.3,8.66,.12,.14,1.96,white);
    }
    // Steel downstand, shaded soffit, external gallery and window frames.
    box(x,-15.1,8.9,8,.5,1.12,'#24394a');
    panel(x,-16.78,.08,8,4.13,(i*7%4)*512,256,512,316);
    panel(x,-15.41,4.89,8,3.77,i%4*512,0,512,252);
    if(i%3===1)panel(x,-14.81,8.94,7.94,.8,260,745,1750,248);
    else panel(x,-14.81,8.94,7.94,.8,i%4*512,87,512,56);
    box(x-3.88,-15.2,4.81,.24,.48,4.2,'#8297ab');
    box(x,-14.76,6.17,8,.085,.07,'#c5d8e2');
    box(x,-14.76,5.36,8,.085,.064,'#8c9db0');
    for(let j=0;j<4;j++)box(x-3+j*2,-14.76,4.86,.05,.07,1.36,'#9dabba');
    box(x,-16.28,3.86,7.98,.22,.64,accent);
    panel(x-2.97*flip,-16.14,3.87,1.22,.61,(i%17)*120,584+Math.floor(i/17)*68,120,68);
    if(i%3===1){
      const r=flip*3.98;
      ad.quad(grid(x+r,-14.65,4.5),grid(x-r,-14.65,4.5),
        grid(x-r,-14.65,5.28),grid(x+r,-14.65,5.28));
    }
    setback=0;
    // Trackside timing consoles. Leave a gap for the podium walkway.
    if(i%3===0 && i!==21){
      box(x,-12.99,0,4.26,1.25,2.18,'#26313e');
      box(x,-12.88,2.54,4.53,1.65,.14,'#283141');
      box(x,-12.23,2.27,4.58,.26,.24,i%2===0?white:accent);
      for(const k of [-1,1]){
        box(x+k*1.97,-12.39,2.15,.08,.08,.46,metal);
        box(x+k*1.07,-12.29,1.54,1.55,.13,.49,'#0d1721');
        box(x+k*1.07,-12.2,1.85,1.42,.03,.06,'#83989e');
      }
    }
  }
  if(track.id==='hungary'){
    for(let x=-172;x<-100;x+=8){
      box(x,-32,-1,8,13,20.7,'#466172');
      for(let z=4;z<=20;z+=4)box(x,-31.7,z,8,14,.36,white);
    }
  }
  // Seating is laid out in 14 m terraces rather than one slab cutting
  // through the last corner. Keep the sight lines clear below the truss.
  for(let i=0;i<15;i++){
    const mid=-68+i*14;
    for(let j=0;j<16;j++){
      const y=14+j*.82,h=1+j*.51;
      box(mid,y,-1,14,.9,h+1,j%4?'#354361':'#596377');
      for(let x=-6.16;x<6.28;x+=.66){
        if(rng()<.18)continue;
        const p=track.at(mid+x);
        seated(fans,(u,z)=>loc(p,flip*y,h+z,u),rng);
      }
    }
    const x=mid-6.87;
    if(park&&(i<4||i>=11)){
      box(mid,27,8.66,14,.32,.56,'#2a5042');
      box(mid,27,9.22,14,.45,.15,metal);
      continue;
    }
    box(x,26,0,.52,.6,14,'#cad3da');
    box(x,21,13,.28,16,.5,'#d6d7d8');
    if(shade)canopy(mid,21,14.05,7,id==='bahrain'?6:id==='lusail'?3.4:4.7);
    else if(pitched||ribbon){
      const roof=x=>pitched?15.2+1.9*Math.sin((x+75)*Math.PI/210):
        15.15+1.24*Math.cos((x+75)*Math.PI/49);
      const a=mid-7,c=mid+7,h=roof(a),k=roof(c);
      face([a,29,13.56],[c,29,13.56],[c,13,k],[a,13,h],ribbon?'#344458':'#d2d7dc');
      face([a,13,h],[c,13,k],[c,13,k-.55],[a,13,h-.55],ribbon?trim:ink);
      face([a,13,h],[a,29,13.56],[a,29,13.28],[a,13,13.28],metal);
      for(const y of [14,20])box(a,y,13.45,.16,.16,(h-13.46)*(29-y)/16,white);
    }else box(mid,21,13.5,14,16,.26,park?'#c7d7cd':'#e3e7ed');
    box(mid,13,13.36,14,.15,.54,ink);
    box(mid,12.9,13.82,14,.08,.18,trim);
    const brace=(a,c,u,v,z,h,t,color)=>b.quad(grid(a,u,z),grid(c,v,h),grid(c,v,h+t),grid(a,u,z+t),color);
    brace(x,x,26,14,10,13,.32,'#535e70');
    for(let j=1;j<4;j++)box(x,26-j*3,10+j*.75,.12,.12,3-j*.75,metal);
    for(let j=0;j<7;j++)brace(mid-7+j*2,mid-5+j*2,13.36,13.36,j%2?13.32:12.32,j%2?12.32:13.32,.095,metal);
    box(mid,13.36,12.28,14,.1,.11,'#435063');
    box(x,15,13.75,.095,.095,3,'#a9b6c2');
    if(flags&&i%2===0)flags.add((u,h,f)=>grid(x+u,15+f,16.75+h),2.32,i);
    else b.quad(grid(x,15,16.75),grid(x+2.8,14.7,16.48),grid(x+2.8,14.7,15.25),grid(x,15,15.43),
      i%2?accent:white);
  }

  const sign=new Batch();
  const point=(y,z,along=0)=>loc(road(starter),y,z,along);
  for(const s of [-1,1]){
    box(starter,12.7*s,0,1.6,1,8,ink);
    box(starter-1,12.68*s,0,.43,.91,8,accent);
    box(starter-1.22,12.68*s,.08,.1,.5,7.69,metal);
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
