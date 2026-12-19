import * as T from 'three';
import {courseFinish,coverAtlas,coverUV} from './course-finish.js';
import {drawOldCity} from './old-city.js';
import {drawQuay} from './quay.js';
import {roadLight} from './road-light.js';
import { apex, texture, title } from '../model/parts/studio.js';
import { HALF } from '../src/circuit.js';
import { protection,dividerGap,railDepth } from '../src/barriers.js';
import { ground } from './landscape.js';
import {painters,randomSource} from './atlas-paint.js';
import {collectMaps} from './atlas-loader.js';
import { panorama } from './horizon.js';
import { surroundings } from '../src/surroundings.js';
import { drawSurroundings } from './venue-world.js';
import { paddock } from './paddock.js';
import { drawPitLane } from './pit-road.js';
import { openPit,activeLane } from '../src/pit-lane.js';
import { landscapeFloor, shoulderLimit } from '../src/terrain.js';
import {straightFor} from '../src/start-straight.js';
import { landmarks, livery, venueName } from './landmarks.js';
import { occupied } from '../src/trackside.js';
import { flagCloth } from './flags.js';
import { raceLight,lightPoles } from '../src/lighting.js';
import { floodlights } from './floodlights.js';

const tau=Math.PI*2;
const ink='#15202d',orange='#ff641b',white='#f4f5ef';
// Track paint repeats thousands of times. Colours varied per tree or
// façade are already in linear space, and are copied into the mesh below.
const palette=new Map();
function paint(value){
  if(value?.isColor)return value;
  let color=palette.get(value);
  if(!color){
    color=new T.Color(value);
    if(palette.size<512)palette.set(value,color);
  }
  return color;
}
const mat=(map,options={})=>new T.MeshBasicMaterial({map,vertexColors:true,
  side:T.DoubleSide,toneMapped:false,...options});
function tile(w,h,draw) {
  const t=texture(w,h,draw);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.anisotropy=8;
  return t;
}

// Each stretch has its own positions, colours and UVs. Its two-triangle
// winding is identical for every road panel, building and stretch of fence.
// Share just the immutable index pattern. Wall positions stay independent.
const quadIndices=new Map();
function order(count){
  // 0xffff is the fixed restart index for 16-bit WebGL element buffers.
  const rounded=Math.max(16,2**Math.ceil(Math.log2(count)));
  const capacity=count<16384?Math.min(16383,rounded):rounded;
  let elements=quadIndices.get(capacity);
  if(!elements){
    const Type=capacity>=16384?Uint32Array:Uint16Array;
    elements=new Type(6*capacity);
    for(let i=0,v=0;i<elements.length;i+=6,v+=4){
      elements[i]=v;elements[i+1]=v+1;elements[i+2]=v+2;
      elements[i+3]=v;elements[i+4]=v+2;elements[i+5]=v+3;
    }
    quadIndices.set(capacity,elements);
  }
  return new T.BufferAttribute(elements.subarray(0,count*6),1);
}
function extend(old,length){
  const next=new Float32Array(length);
  if(old)next.set(old);
  return next;
}

// Fill the final Float32 attributes directly. No intermediate arrays of
// doubles or per-vertex argument spreads in the circuit construction loop.
class Batch {
  count=0;capacity=0;
  constructor(light){this.light=light;}
  get positionLength(){return this.count*12;}
  grow(){
    const size=this.capacity?this.capacity*2:16;
    this.capacity=size;
    this.xyz=extend(this.xyz,12*size);
    this.rgb=extend(this.rgb,12*size);
    this.uv=extend(this.uv,8*size);
    if(this.light)this.lightUV=extend(this.lightUV,8*size);
  }
  quad(a,b,c,d,col=white,u=1,v=1,x=0,y=0) {
    if(this.count===this.capacity)this.grow();
    const i=this.count++,p=i*12,t=i*8;
    const xyz=this.xyz,rgb=this.rgb,uv=this.uv;
    xyz[p]=a[0];xyz[p+1]=a[1];xyz[p+2]=a[2];
    xyz[p+3]=b[0];xyz[p+4]=b[1];xyz[p+5]=b[2];
    xyz[p+6]=c[0];xyz[p+7]=c[1];xyz[p+8]=c[2];
    xyz[p+9]=d[0];xyz[p+10]=d[1];xyz[p+11]=d[2];
    const shade=paint(col);
    for(let j=p;j<p+12;j+=3){
      rgb[j]=shade.r;rgb[j+1]=shade.g;rgb[j+2]=shade.b;
    }
    uv[t]=x;uv[t+1]=y;uv[t+2]=u;uv[t+3]=y;
    uv[t+4]=u;uv[t+5]=v;uv[t+6]=x;uv[t+7]=v;
    if(this.light){
      const row=this.light.row(a.d),out=this.lightUV;
      this.light.uv(a.d,a.offset,row,out,t);
      this.light.uv(b.d??a.d,b.offset??a.offset,row,out,t+2);
      this.light.uv(c.d??a.d,c.offset??a.offset,row,out,t+4);
      this.light.uv(d.d??a.d,d.offset??a.offset,row,out,t+6);
    }
  }
  mesh(scene,material){
    if(!this.count)return;
    const g=new T.BufferGeometry();
    const attribute=(name,array,width)=>{
      const used=this.count*4*width;
      // Trim large spare tails once. A small buffer can be used as-is.
      const data=array.length-used>2048?array.slice(0,used):array.subarray(0,used);
      g.setAttribute(name,new T.BufferAttribute(data,width));
    };
    attribute('position',this.xyz,3);
    attribute('color',this.rgb,3);
    attribute('uv',this.uv,2);
    if(this.lightUV)attribute('uv1',this.lightUV,2);
    g.setIndex(order(this.count));
    scene.add(new T.Mesh(g,material));
    return g.getAttribute('position');
  }
}

// Cast concrete panel seams, recessed lifting sockets, repairs and tyre
// rub. All details sit on the same face used by the collision barrier.
function pitWall(accent){
  return tile(1024,192,(g,w,h)=>{
    const tone=g.createLinearGradient(0,0,0,h);
    for(const [x,c] of [[0,'#888f96'],[.04,'#e1e2e1'],[.15,'#d6d8d9'],[.64,'#bec4c7'],[1,'#797f84']])tone.addColorStop(x,c);
    g.fillStyle=tone;g.fillRect(0,0,w,h);
    const random=randomSource(179);
    for(let i=0;i<5100;i++){
      g.fillStyle=i%3?'#2833410c':'#ffffff16';
      g.fillRect(random()*w,random()*h,random()*13+.3,random()*3);
    }
    for(let x=0;x<w;x+=256){
      g.fillStyle='#3f4652';g.fillRect(x,0,2,h);
      g.fillStyle='#f0f0e4aa';g.fillRect(x+3,0,1.5,h);
      for(let i=0;i<16;i++){
        g.fillStyle='#141a2012';g.fillRect(x+random()*245,3,1+random()*2,random()*88);
      }
      for(const dx of [24,232])for(const y of [37,127]) {
        g.fillStyle='#ece8d6';g.fillRect(x+dx,y,5,6);
        g.fillStyle='#545862';g.fillRect(x+dx,y,5,4);
      }
      for(let j=0;j<11;j++){
        g.fillStyle='#0b0c1424';g.fillRect(x+8+random()*96,116+random()*38,12+random()*103,1+random()*3);
      }
    }
    g.fillStyle=accent;g.fillRect(0,h-20,w,12);
    g.fillStyle='#19242f';g.fillRect(0,h-7,w,7);
  });
}
function gravelBed(rng) {
  return tile(512,512,(g,w,h)=>{
    g.fillStyle='#b7afa7';g.fillRect(0,0,w,h);
    const colors=['#bca886','#eae2d1','#cabfab','#9e958c','#c6bdb0'];
    for(let i=0;i<30000;i++){
      const x=rng()*w,y=rng()*h,r=1.1+1.8*rng();
      g.fillStyle='#3d312373';
      g.fillRect(x-r,y-r+1.2,r*2,r*1.65);
      g.fillStyle=colors[i%colors.length];
      g.beginPath();
      g.ellipse(x,y,r,r*.77,rng()*Math.PI,0,tau);
      g.fill();
    }
  });
}
function meshFence(){
  return tile(256,128,(g,w,h)=>{
    g.strokeStyle='#1d2d3b8f';g.lineWidth=1.4;
    for(let i=-128;i<384;i+=9) for(const sign of [-1,1]){
      g.beginPath();g.moveTo(i,0);g.lineTo(i+sign*h,h);g.stroke();
    }
    g.fillStyle='#18232d';
    g.fillRect(0,0,6,h);g.fillRect(0,0,w,3);g.fillRect(0,h-4,w,4);
    g.fillRect(0,h*.45,w,1.4);
    g.fillStyle='#83939c';g.fillRect(4,0,1.6,h);g.fillRect(0,3,w,1);
  });
}
function billboard(track){
  return tile(1024,128,(g,w,h)=>{
    g.fillStyle=ink;g.fillRect(0,0,w,h);
    apex(g,201,63,263,57,white);
    g.fillStyle=straightFor(track).trim;g.fillRect(428,26,8,76);
    title(g,venueName(track.id),728,66,464,53,'#f0efe8',false);
  });
}
function loc(q,y,h=0,x=0) {
  const p=[q.x-y*q.s+x*q.c,q.z+h+(q.cross||0)*Math.sign(y)*Math.min(Math.abs(y),(q.edge??HALF)+2),-q.y-y*q.c-x*q.s];
  p.d=q.d+x;p.offset=y;
  return p;
}

// The climb to Casino runs directly above the harbour. The underside
// of that upper street is a retaining wall, visible all the way to Tabac.
function harbourStone(){
  const rng=randomSource(244);
  return tile(512,512,g=>{
    g.fillStyle='#746e64';g.fillRect(0,0,512,512);
    for(let i=0;i<16;i++){
      for(let j=-1;j<7;j++){
        const x=j*85.34+(i%2)*42.67,y=i*32,v=148+Math.floor(24*rng());
        g.fillStyle='rgb('+(v+6)+','+(v+2)+','+(v-8)+')';
        g.fillRect(x+1,y+1,84,31);
        g.fillStyle='#ede0c56b';g.fillRect(x+2,y+1,83,1.6);
      }
    }
    for(let i=0;i<4000;i++){
      g.fillStyle=i%2?'#413f3614':'#fff5e815';
      g.fillRect(rng()*512,rng()*512,1+rng()*5,1+rng()*3);
    }
    for(let j=0;j<8;j++){
      g.fillStyle='#48464142';g.fillRect(j*64,0,3,512);
    }
  });
}

// Four panels in one atlas. The top of a tyre bundle shows the open cores,
// while the front is belted, so the driver sees a continuous contact face.
function barrierAtlas(track) {
  return texture(512,2560,g=>{
    coverAtlas(g,venueName(track.id));
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    const shade=(x,y,w,h,colors)=>{
      const f=g.createLinearGradient(x,y,x,y+h);
      colors.forEach((c,i)=>f.addColorStop(i/(colors.length-1),c));
      rect(x,y,w,h,f);
    };
    const dot=(x,y,r,c)=>{
      g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=c;g.fill();
    };
    rect(0,0,512,320,'#35404a');
    for(const y of [7,105,203]){
      shade(0,y,512,94,['#f7fafb','#738596','#dfe7e9','#97a8b3','#647582','#cedce1','#516172']);
      for(const x of [12,43,465,497]) {
        dot(x,y+45,6,'#495164');dot(x-1,y+43,4,'#e1e3dc');
      }
    }
    rect(0,320,512,320,'#2e2525');
    for(const x of [0,256]){
      shade(x+4,325,248,310,['#ffffff','#dad6d9','#dbdada','#b9b9bf','#73767b']);
      for(const y of [359,578]){
        rect(x+18,y,219,19,'#b1b2b3');rect(x+18,y,219,6,'#828387');
        rect(x+18,y+19,219,4,'#efeff0');
      }
      for(const z of [32,222]) dot(x+z,480,10,'#44464d');
      rect(x+105,331,48,10,'#686876');
    }
    rect(0,640,512,320,'#151a1d');
    for(let j=0;j<5;j++) for(let i=0;i<3;i++)
      shade(i*171+2,643+j*63,166,60,['#595e64','#373a40','#232631','#121519']);
    shade(0,714,512,148,['#636c71','#42484e','#33393b','#202224']);
    for(const x of [27,484]) for(const y of [733,844]) dot(x,y,5,'#afb3b3');
    rect(0,960,512,320,'#131519');
    for(const y of [1040,1200]) for(const x of [85,256,427]){
      dot(x,y,80,'#696969');dot(x,y+3,76,'#393c40');dot(x,y,47,'#14151a');
    }
  });
}

function fencePanel(batch,q,r,side,w,v,type,i,backA,backB,cover) {
  const row=type==='rail'?0:type==='blocks'?1:2;
  const h=[1.04,1.16,1.28][row];
  const face=type==='blocks'?(i%6<3?'#f33b21':'#fefefe'):white;
  const a=loc(q,side*w,h), b=loc(r,side*v,h);
  const ta=loc(q,side*backA,h),tb=loc(r,side*backB,h);
  const uv=cover?coverUV(cover,side,i):[1,1-row/8-.002,0,.877-row/8];
  batch.quad(loc(q,side*w,-.04),loc(r,side*v,-.04),b,a,cover?white:face,...uv);
  if(row===2) batch.quad(a,b,tb,ta,white,1,.623,0,.502);
  else batch.quad(a,b,tb,ta,cover?white:face,1,.746,0,.723);
  batch.quad(ta,tb,loc(r,side*backB,-.1),loc(q,side*backA,-.1),'#747981',1,.998,0,.877);
  return h;
}

// Reposition just the panels close to the last impact. Blend adjacent
// edges by distance, and return the buffers to rest even after a reset.
function deflect(chunks,track) {
  let active=[];
  return session=>{
    const hit=session.impact;
    if(!hit && !active.length) return;
    for(const chunk of active){
      chunk.pos.array.set(chunk.base);
      chunk.pos.needsUpdate=true;
    }
    active=[];
    if(!hit?.stroke) return;
    const t=session.state.time-hit.time;
    if(t<0 || t>=.72) return;
    const displacement=hit.stroke*Math.min(1,t/.055)*Math.exp(-5*Math.max(0,t-.055));
    const q=track.at(hit.d);
    for(const chunk of chunks) {
      if(hit.d<chunk.from-6 || hit.d>chunk.to+6) continue;
      active.push(chunk);
      const {base,pos,panels}=chunk;
      for(const {side,start,end,d} of panels) {
        if(side!==hit.side || Math.abs(d-hit.d)>6) continue;
        for(let j=start;j<end;j+=3) {
          const distance=(base[j]-q.x)*q.c-(base[j+2]+q.y)*q.s;
          const move=side*displacement*Math.exp(-.27*distance*distance);
          pos.array[j]=base[j]-move*q.s;
          pos.array[j+2]=base[j+2]-move*q.c;
        }
      }
      pos.needsUpdate=true;
    }
  };
}
function grove(b,q,side,rng,track,w,light,plan,depth=0) {
  const park=track.id==='monza'||track.id==='melbourne'&&q.d>480&&q.d<2060||
    track.id==='montreal'&&q.d>460&&q.d<2110;
  const height=(park?14:track.id==='spa'?15:9)+(park?14:11)*rng(),width=height*(.4+.26*rng());
  const y=side*(w+8+depth+13*rng());
  if(track.line) {
    const x=q.x-y*q.s,l=q.y+y*q.c;
    // Preserve close roadside shade, with gaps outside mapped woodland.
    if(plan&&(plan.paved(x,l)||plan.blocked(x,l,Math.min(13,width))||
      !plan.wooded(x,l)&&rng()>(park?.72:track.id==='spa'?.38:.16)))return;
    const p=track.project(x,l);
    if(Math.abs(p.offset)<protection(track,p.d,Math.sign(p.offset)).width+width+1) return;
  }
  const base=track.line?-3:2.3;
  light.tree(q,y,base+height,width);
  const t=Math.floor(rng()*4),start=rng()*tau;
  const tint=new T.Color(1,.96+.07*rng(),.97+.12*rng()).multiplyScalar(.59+.61*rng());
  for(let i=0;i<3;i++){
    const a=start+i*Math.PI/3,dx=Math.cos(a)*width,dy=Math.sin(a)*width;
    const point=(s,h)=>loc(q,y+s*dy,base+h,s*dx);
    b.quad(point(-1,0),point(1,0),point(1,height),point(-1,height),tint,(t+1)*.25,1,t*.25,0);
  }
}

export async function buildScenery(scene,track,route,prime,rest) {
  const lighting=raceLight(track.id),night=lighting==='night',dusk=lighting==='dusk';
  const vegasCrossings=track.id==='vegas'?
    [885,923,1203,2418,2447,2812,3488,3765,4033,4055,4756,5319,5531,5856,5883]
      .map(s=>track.fromSurvey(s+78)):[];
  const lamps=lightPoles(track),light=roadLight(track,route,lamps);
  let ready;
  let rng=randomSource(9231);
  function atlas(name,repeat=false){
    const item=ready[name];
    if(item?.seed!=null)rng=randomSource(item.seed);
    const image=item?.image??painters[name](track,rng);
    const map=new T.CanvasTexture(image);
    map.anisotropy=8;
    map.colorSpace=T.SRGBColorSpace;
    if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
    return map;
  }
  scene.background=new T.Color(night?'#111d34':dusk?'#b98e9b':'#93c2eb');
  // Build geometry that does not depend on the road random stream first.
  // The worker paints at the same time as the CPU builds the landscape.
  const walls=mat(barrierAtlas(track)),chunks=[],finish=courseFinish(track);
  const concrete=mat(pitWall(livery(track.id)),light.options);
  const pitSide=activeLane(track).side;
  const apron=track.id==='monza'?'#248557':track.id==='spielberg'?'#2552a1':'#15999c';
  const solid=mat(null),marking=mat(null,light.options);
  const road=mat(null,{...light.options,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const grass=mat(null,light.options);
  const stone=track.id==='monaco'?mat(harbourStone()):null;
  prime(walls.map);
  if(rest)await rest();
  const plan=surroundings(track);
  const shoulder=(q,side,w)=>{
    const far=shoulderLimit(track,q.d,side,w);
    if(!plan?.coast)return far;
    // Keep the bank outside the wall, stop at the first quay. Never
    // shorten an actual road, escape area or pit surface for scenery.
    for(let m=w+2;m<=far;m+=3){
      if(plan.waterside(q.x-q.s*m*side,q.y+q.c*m*side))return Math.max(w,m-3.1);
    }
    return far;
  };
  const distanceTurf=mat(null);
  if(rest)await rest();
  const elevation=await ground(scene,track,Batch,distanceTurf,plan,rest);
  const leaves=mat(null,{alphaTest:.48,alphaToCoverage:true});
  const crowd=mat(null,{alphaTest:.46,alphaToCoverage:true});
  if(rest)await rest();
  await drawSurroundings(scene,track,plan,elevation,Batch,mat,solid,leaves,randomSource(5601),crowd,randomSource(6517),rest);
  if(rest)await rest();
  const floor=landscapeFloor(track);
  if(track.line) {
    // Fill distant gaps from below the entire survey, including banked edges.
    const base=new T.PlaneGeometry(7600,7600);
    base.rotateX(-Math.PI/2).translate(0,floor,0);
    scene.add(new T.Mesh(base,new T.MeshBasicMaterial({color:night?'#1c2837':'#688743'})));
  }
  const ads=mat(billboard(track)),stones=mat(gravelBed(randomSource(718)),light.options);
  if(rest)await rest();
  const fence=mat(meshFence(),{transparent:true,depthWrite:false,forceSinglePass:true});
  if(track.castle)drawOldCity(scene,track,Batch,loc,solid,mat(harbourStone()));
  if(track.quay)drawQuay({scene,track,light,Batch,solid,road,marking,fence,walls,crowd});
  if(night||dusk){
    for(const m of [grass,stones])m.color.set(night?'#8593b0':'#e0c0b4');
    for(const m of [solid,crowd,walls,fence])m.color.set(night?'#9eaeca':'#e7cfc8');
    for(const m of [distanceTurf,leaves])m.color.set(night?'#49526b':'#bca4ac');
    for(const m of [concrete,marking])m.color.set(night?'#d4dff4':'#ffece4');
    road.color.set(night?'#d2dff9':'#f8e7e1');
    floodlights(scene,track,lamps,Batch,mat,loc);
  }
  if(rest)await rest();
  const numbers=[200,150,100,50].map(n=>[n,mat(texture(256,144,(g,w,h)=>{
    g.fillStyle=ink;g.fillRect(0,0,w,h);
    const dark=track.id==='suzuka'?'#12439a':track.id==='bahrain'?'#10141b':null;
    g.fillStyle=dark??white;g.fillRect(5,5,w-10,h-10);
    title(g,String(n),w/2,h/2,w*.81,h*.66,dark?white:ink,false);
  }))]);
  const brackets=new Batch(),brakeBoards=numbers.map(([,material])=>material);
  for(const [n,material] of numbers) {
    const batch=new Batch();
    for(const b of track.turns) {
      const q=track.brakeBoard(b,n);
      if(!q) continue;
      const rail=protection(track,q.d,-b.side).width;
      if(track.quay&&b.id===10&&q.d>track.tunnel[1]||track.id==='vegas'&&b.id===14){
        const digits=String(n),face=mat(texture(128,132*digits.length,(g,w,h)=>{
          g.fillStyle=ink;g.fillRect(0,0,w,h);
          g.fillStyle=white;g.fillRect(3,3,w-6,h-6);
          for(let i=0;i<digits.length;i++)title(g,digits[i],w/2,66+132*i,78,103,ink,false);
        }));
        const panel=new Batch(),y=-rail+.13,z=1.06,top=z+.66*digits.length;
        panel.quad(loc(q,y+.34,z),loc(q,y-.34,z),loc(q,y-.34,top),loc(q,y+.34,top),white);
        panel.mesh(scene,face);brakeBoards.push(face);
        brackets.quad(loc(q,y-.34,z,.06),loc(q,y+.34,z,.06),loc(q,y+.34,top,.06),loc(q,y-.34,top,.06),'#39404a');
        brackets.quad(loc(q,-rail-.09,.48,.03),loc(q,-rail,.48,.03),
          loc(q,-rail,top,.03),loc(q,-rail-.09,top,.03),'#556165');
        continue;
      }
      if(track.id==='suzuka'&&b.id===8&&n===50){
        const y=-Math.min(q.edge+2.58,protection(track,q.d,-1).width-1.14);
        batch.quad(loc(q,y+1.05,.04),loc(q,y-1.05,.04),loc(q,y-1.05,1.22),loc(q,y+1.05,1.22),white);
      }
      const mounted=rail<(q.edge??HALF)+3.7;
      const y=-b.side*(mounted?rail+.27:(q.edge??HALF)+2.6),z=mounted?1.33:.04;
      batch.quad(loc(q,y+1.05,z),loc(q,y-1.05,z),loc(q,y-1.05,z+1.18),loc(q,y+1.05,z+1.18),white);
      if(mounted){
        // Clamp the upright to the outside of the rail. The board itself
        // stays visible above it, with a solid back in the mirrors.
        const post=-b.side*(rail+.18);
        brackets.quad(loc(q,post-.054,.32,.05),loc(q,post+.054,.32,.05),
          loc(q,post+.054,z+.56,.05),loc(q,post-.054,z+.56,.05),'#647180');
        brackets.quad(loc(q,post,.32,.05),loc(q,post,.32,.15),
          loc(q,post,z+.56,.15),loc(q,post,z+.56,.05),'#424954');
        brackets.quad(loc(q,y+1.05,z,.075),loc(q,y-1.05,z,.075),
          loc(q,y-1.05,z+1.18,.075),loc(q,y+1.05,z+1.18,.075),'#657181');
      }
    }
    batch.mesh(scene,material);
  }
  if(rest)await rest();
  ready=await collectMaps(track,true);
  if(rest)await rest();
  road.map=atlas('asphalt',true);
  grass.map=distanceTurf.map=atlas('grass',true);
  prime(road.map,grass.map);
  const steps=Math.ceil(track.length/2), scale=track.length/steps;
  for(let k=0;k<steps;k+=110) {
    if(rest)await rest();
    const barrier=new Batch(),panels=[];
    const surface=new Batch(light),terrain=new Batch(light),bed=new Batch(light),paintwork=new Batch(light);
    const trees=new Batch(),wire=new Batch(),ad=new Batch();
    const pits=new Batch(light),retaining=stone?new Batch():null;
    for(let i=k;i<Math.min(steps,k+110);i++){
      const d=i*scale,q=track.at(d),r=track.at(d+scale);
      const midpoint=d+scale/2;
      const edge=q.edge??HALF,next=r.edge??HALF;
      surface.quad(loc(q,edge),loc(q,-edge),loc(r,-next),loc(r,next),white,1,(i+1)/10,0,i/10);
      const gridZone=Math.min(midpoint,track.length-midpoint)<210;
      // Faded public carriageway lines remain visible down Lakeside Drive.
      if(track.id==='melbourne'&&midpoint>490&&midpoint<4730){
        const stripe=y=>paintwork.quad(loc(q,y-.061,.008),loc(q,y+.061,.008),
          loc(r,y+.061,.008),loc(r,y-.061,.008),'#b1b3b1');
        if(midpoint>2490&&midpoint<3230){
          stripe(-.53);
          if(i%5<2){stripe(-3.76);stripe(2.83);}
        }else if(i%6<2&&Math.abs(q.k)<.004)stripe(.63);
      }
      if(track.id==='spa'&&d>1360&&d<1815){
        const u=Math.min(1,(d-1360)/126),v=Math.min(1,(d+scale-1360)/126);
        const a=-edge+u*2.74,b=-next+v*2.74;
        if(d<1540||i%5<2)paintwork.quad(loc(q,a,.009),loc(q,a+.14,.009),
          loc(r,b+.14,.009),loc(r,b,.009),'#e2e3d8');
      }
      if(track.id==='suzuka'&&d>4160&&d<4900&&i%3===0)
        paintwork.quad(loc(q,-edge+1.16,.008),loc(q,-edge+1.32,.008),
          loc(r,-next+1.32,.008),loc(r,-next+1.16,.008),white);
      if(track.id==='vegas'&&d>820&&d<6080){
        // Crosswalks are registered in the road survey before smoothing.
        const crossing=vegasCrossings.find(s=>s>=d&&s<d+scale);
        if(crossing){
          const road=track.at(crossing),e=road.edge-.35;
          for(let y=-e;y<e-.6;y+=1.02)
            paintwork.quad(loc(road,y,.011,-1.64),loc(road,y+.51,.011,-1.64),
              loc(road,y+.51,.011,1.64),loc(road,y,.011,1.64),'#b5b4ae');
        }else if(!vegasCrossings.some(s=>Math.abs(s-d)<4)&&Math.abs(q.k)<.008){
          const line=(y,ink)=>paintwork.quad(loc(q,y,.008),loc(q,y+.102,.008),
            loc(r,y+.102,.008),loc(r,y,.008),ink);
          if(i%6<2)for(const y of [-3.51,-.03,3.45])line(y,'#bbbbb9');
          if(d<1470||d>3330&&d<5130)line(edge-.33,'#d8b150');
        }
      }
      if(track.id==='singapore'&&d>895&&d<4200&&Math.abs(q.k)<.006){
        const stripe=(y,w=.104)=>paintwork.quad(loc(q,y,.008),loc(q,y+w,.008),
          loc(r,y+w,.008),loc(r,y,.008),'#bfc4c7');
        if(d>=track.anderson[0]&&d<=track.anderson[1]){
          if(i%4<2)stripe(-.34);
        }else if(i%6<2)for(const y of [-1.64,1.73])stripe(y);
        if(d>3210&&d<3410){stripe(-edge+.8);stripe(-edge+1);}
      }
      if(track.id==='baku'){
        // Road paint survives the temporary conversion of the boulevard,
        // including the hatching before the old city and T17.
        const strip=(y,w=.109)=>paintwork.quad(loc(q,y,.008),loc(q,y+w,.008),
          loc(r,y+w,.008),loc(r,y,.008),'#c8c8c1');
        if(d>2530&&d<2795){
          strip(1.22);
          if(i%3===0)strip(2.52,.092);
          if(d>2734&&d<2790&&i%2===0)strip(-1.28,.096);
        }else if(d>3670&&d<4000||d>4570&&d<5050){
          strip(.35,.098);strip(.59,.098);
        }else if(!gridZone&&Math.abs(q.k)<.009){
          if(i%5<2)for(const y of d<850||d>3920?[-2.7,1.65]:[.4])strip(y);
          if(d>1300&&d<1620||d>4072&&d<4280){
            strip(edge-1.46,.08);strip(edge-2.48,.08);
            if(i%2===0)paintwork.quad(loc(q,edge-2.47,.009),loc(q,edge-1.46,.009,.89),
              loc(q,edge-1.46,.009,1.06),loc(q,edge-2.47,.009,.17),'#bcc0bf');
          }
        }
      }
      const harbour=track.quay&&midpoint>=track.quay.start&&midpoint<track.quay.end;
      if(track.quay&&midpoint>track.tunnel[0]+24&&midpoint<track.quay.start){
        // White centre marking of the public street through the tunnel
        // and down to the junction, continuous with the lane dashes.
        paintwork.quad(loc(q,-.078,.012),loc(q,.078,.012),loc(r,.078,.012),loc(r,-.078,.012),'#dfdcd1');
      }
      for(const side of [-1,1]){
        const {width:w}=protection(track,d,side),{width:v}=protection(track,d+scale,side);
        const {type}=protection(track,midpoint,side);
        const band=(batch,a,b,h,col,rep=1,h1=h,b1=b)=>batch.quad(loc(q,side*(edge+a),h),
          loc(q,side*(edge+b),h1),loc(r,side*(next+b1),h1),loc(r,side*(next+a),h),col,1,(i+1)/rep,0,i/rep);
        const branch=openPit(track,midpoint,side);
        if(!harbour&&(!branch||branch.fast||i%4<2))band(paintwork,-.19,0,.012,white);
        const style=!branch&&!harbour?finish(midpoint,side,i):null;
        const kerb=branch?null:track.kerbSpec(midpoint,side);
        if(kerb) {
          const width=kerb.width,top=kerb.rise*(1-kerb.rib);
          const col=style?.kerb??(track.id==='monza'?['#dd2926',white,'#008357'][i%3]:
            i%2?'#e82f27':track.id==='spa'?'#fbd049':white);
          const backing=style?.apron??apron;
          if(style?.seam)band(paintwork,-.075,0,.015,style.seam);
          band(paintwork,0,width/6,.008,col,1,top);
          // A wide braking strip follows the widening shoulder. Keep
          // each flat course narrower than the rest of the paint mesh.
          if(width>1.72){
            band(paintwork,width/6,width*.39,top,col);
            band(paintwork,width*.39,width*.62,top,col);
          }else band(paintwork,width/6,width*.62,top,col);
          band(paintwork,width*.62,width*.84,top,kerb.paint??style?.outer??(kerb.second?'#f2bf35':col),1,top+(kerb.second||0));
          band(paintwork,width*.84,width,top+(kerb.second||0),kerb.paint??style?.outer??col,1,.009);
          if(style?.lip)band(paintwork,width,width+.092,.013,style.lip);
          const gravel=track.gravelStrip(midpoint,side);
          if(gravel) band(bed,width,width+gravel,.006,'#f4dcb6',2);
          else if(style?.full){
            // Keep the crown break at edge+2 m. A single triangle across
            // it would float over the descending side of La Monumental.
            const a=w-edge,b=v-next,lo=Math.min(2,a),hi=Math.min(2,b);
            band(paintwork,width,lo,.009,style.bands?col:style.ribbon??backing,1,.009,hi);
            if(a>lo||b>hi)paintwork.quad(loc(q,side*(edge+lo),.009),loc(q,side*w,.009),
              loc(r,side*v,.009),loc(r,side*(next+hi),.009),backing);
            if(style.dashes){
              band(paintwork,width,width+.42,.012,'#34383f');
              paintwork.quad(loc(q,side*(edge+width+.28),.015),loc(q,side*(edge+width+.54),.015),
                loc(q,side*(edge+width+.54),.015,.31),loc(q,side*(edge+width+.28),.015,.31),white);
            }
          }else if(kerb.braking)band(paintwork,width,width+.08,.009,col);
          else if(!harbour)band(paintwork,width,width+.77,.009,backing);
          else if(side<0)band(paintwork,width,width+.14,.01,'#f0ece0');
          if(style?.teeth){
            // One white tooth per kerb plate. Use each end's road frame
            // so the tip follows the grade and camber all the way out.
            const a=loc(q,side*(edge+width+.035),.015),b=loc(r,side*(next+width+.035),.015);
            const tip=loc(r,side*(next+width+.73),.015);
            paintwork.quad(a,b,tip,loc(q,side*(edge+width+.061),.015),white);
          }
          if(!track.pavedToWall(midpoint)){
            const end=width+(gravel||.77);
            band(gravel?bed:paintwork,end,end,.009,gravel?'#d5c39e':backing,1,-.018);
          }
        }
        if(harbour)continue;
        const turf=style?.turf??(track.desert?'#dbbf8d':track.streetAt(midpoint)?'#9b9e99':i%24<12?'#7e9f60':'#849f5a');
        // Follow the crossfall to the end of the apron. A single strip to
        // the gravel would cut through the low side of a banked corner.
        // Pit branches and street shoulders are paved all the way up to
        // the line. No grass triangles beneath the tarmac or the kerbs.
        const covered=track.tunnel&&midpoint>=track.tunnel[0]&&midpoint<=track.tunnel[1];
        if(branch||track.pavedToWall(midpoint)){
          const near=Math.min(2,w-edge),far=Math.min(2,v-next);
          const tint=branch?'#d6d9dd':'#e4e5e6';
          band(surface,0,near,-.016,tint,5,-.016,far);
          if(w>edge+near||v>next+far)surface.quad(loc(q,side*(edge+near),-.016),loc(q,side*w,-.016),
            loc(r,side*v,-.016),loc(r,side*(next+far),-.016),'#d6d9dd',
            Math.max(.1,(w-edge-near)/8),(i+1)/4,0,i/4);
          if(!kerb&&style?.edgeBand)band(paintwork,0,Math.min(1.1,near),.009,style.edgeBand);
          if(covered){
            // Concrete service walk between the Armco and hotel columns.
            paintwork.quad(loc(q,side*w,-.03),loc(q,side*12.75,-.03),
              loc(r,side*12.75,-.03),loc(r,side*v,-.03),'#788089');
          }
        }else{
          // Do not lay grass under a kerb, its concrete backing or a gravel
          // strip. A banked inside kerb can cut through interpolated turf
          // even if every individual centreline sample is above ground.
          const shoulder=kerb?kerb.width+(track.gravelStrip(midpoint,side)||.77):gridZone?.78:0;
          const runoff=track.runoff(midpoint,side),start=runoff.start;
          const left=Math.min(w,Math.max(edge+shoulder,start)),right=Math.min(v,Math.max(next+shoulder,start));
          const edgeA=Math.min(shoulder,w-edge),edgeB=Math.min(shoulder,v-next);
          const midA=Math.min(left-edge,Math.max(2,edgeA)),midB=Math.min(right-next,Math.max(2,edgeB));
          const soil=(u,a,v,b)=>terrain.quad(loc(q,side*(edge+u),-.011),loc(q,side*(edge+a),-.011),
            loc(r,side*(next+b),-.011),loc(r,side*(next+v),-.011),turf,1,(i+1)/4,0,i/4);
          if(midA>edgeA||midB>edgeB)soil(edgeA,midA,edgeB,midB);
          if(left-edge>midA||right-next>midB)soil(midA,left-edge,midB,right-next);
          if(w>start || v>start) {
            const grit=runoff.material==='gravel',paved=runoff.material==='asphalt';
            const target=grit?bed:paved?surface:terrain;
            const endA=Math.min(w,runoff.end??w),endB=Math.min(v,runoff.end??v);
            if(w>endA||v>endB)soil(endA-edge,w-edge,endB-next,v-next);
            target.quad(loc(q,side*left,-.011),loc(q,side*endA,-.011),
              loc(r,side*endB,-.011),loc(r,side*right,-.011),
              grit?'#f4dcb6':runoff.island?'#0c9c6c':paved?style?.runoff??'#d9dce2':turf,Math.max(.1,(w+v-left-right)/8),(i+1)/4,0,i/4);
            if(runoff.flag){
              const mark=(p,a,b,f)=>loc(p,side*(a+f*(b-a)),.002);
              // The white central third follows the widening escape
              // surface, leaving the entire narrow gravel strip visible.
              for(const [j,ink] of ['#ce2931',white,'#ce2931'].entries())
                paintwork.quad(mark(q,left,w,j/3),mark(q,left,w,(j+1)/3),
                  mark(r,right,v,(j+1)/3),mark(r,right,v,j/3),ink);
            }
            if(Array.isArray(style?.bands)&&paved&&Math.min(endA-left,endB-right)>3.4){
              const at=(p,a,b,j)=>loc(p,side*(a+(b-a)*j/style.bands.length),.003);
              for(const [j,col] of style.bands.entries())
                paintwork.quad(at(q,left,endA,j),at(q,left,endA,j+1),
                  at(r,right,endB,j+1),at(r,right,endB,j),col);
            }
            if(style?.border&&paved&&Math.min(w-left,v-right)>2.8){
              const stripe=(q,s,a,b,u)=>loc(q,side*(a+(b-a)*u),.004,s);
              for(const t of [.12,.4,.68]){
                paintwork.quad(stripe(q,0,left,w,t),stripe(q,0,left,w,t+.095),
                  stripe(r,0,right,v,t+.095),stripe(r,0,right,v,t),style.border);
              }
            }
            if(runoff.raidillon) {
              const a=2.16;
              band(paintwork,kerb?.width??0,a,.01,'#1d8667');
              for(let j=0;j<3;j++) {
                const l=Math.min(w-edge,a+j*1.8);
                band(paintwork,l,Math.min(w-edge,a+(j+1)*1.8),.014,
                  ['#df3026','#edbe3a','#313640'][j],1,.014,Math.min(v-next,a+(j+1)*1.8));
              }
            }else if(!runoff.island&&!runoff.flag && paved && left+.18<w && right+.18<v)
              paintwork.quad(loc(q,side*left),loc(q,side*(left+.18)),
                loc(r,side*(right+.18)),loc(r,side*right),track.id==='monza'?'#f4c439':white);
          }
        }
        if(gridZone && !branch && !kerb) {
          band(paintwork,0,.78,.012,style?.apron??apron);
          if(i%4===0) band(paintwork,0,.16,.014,'#f2f6f7');
        }
        const outer=(batch,h0,h1,col,span=1,y=0)=>batch.quad(
          loc(q,side*w,h0),loc(r,side*v,h0),loc(r,side*v,h1),loc(q,side*w,h1),col,
          (i+1)/span,1,i/span,y);
        if(dividerGap(track,d,d+scale,side))continue;
        if(type==='concrete') {
          outer(paintwork,-.2,.25,'#4b535d');
          // The counter-clockwise grid puts the boards on driver's right.
          if(side!==pitSide&&!branch)outer(ad,.25,1.35,white,5*side);
          else outer(pits,.25,1.35,white,4);
          outer(paintwork,1.35,1.43,ink);
          const top=side===pitSide?3.84:4.54;
          outer(wire,1.43,top,white,2);
          const face=(p,l,h)=>loc(p,side*l,h);
          wire.quad(face(q,w,top),face(r,v,top),face(r,v-.52,top+.51),face(q,w-.52,top+.51),
            '#aebcc5',(i+1)/2,.31,i/2,0);
          if(i%2===0) {
            const a=w-.024;
            paintwork.quad(face(q,a,1.34),face(q,a+.1,1.34),face(q,a+.1,top),face(q,a,top),'#34414b');
            paintwork.quad(face(q,a,top),face(q,a+.1,top),face(q,a-.43,top+.53),face(q,a-.53,top+.53),'#283947');
          }
        } else {
          const start=barrier.positionLength;
          const depth=type==='blocks'?1.14:1.32;
          const backA=w+(type==='rail'?railDepth(track,d,side):depth);
          const backB=v+(type==='rail'?railDepth(track,d+scale,side):depth);
          const h=fencePanel(barrier,q,r,side,w,v,type,i,backA,backB,style?.wall);
          if(style?.tall){
            const u=side*(w+.08),z=side*(v+.08);
            barrier.quad(loc(q,u,h),loc(r,z,h),loc(r,z,h+1.08),loc(q,u,h+1.08),white,...coverUV(style.wall,side,i));
          }
          panels.push({start,end:barrier.positionLength,side,d:midpoint});
          if(style?.wall&&i%2===0){
            const a=side*(w+.18),z=3.78;
            wire.quad(loc(q,a-.046,h),loc(q,a+.046,h),loc(q,a+.046,z),loc(q,a-.046,z),'#414f5b');
          }
          const seaward=track.quay&&side>0&&d<track.quay.end+112&&d>track.tunnel[1];
          if(!covered&&!seaward&&(style?.wall || Math.abs(q.k)>.002 || type!=='rail')) {
            const a=side*(style?.wall?w+.18:type==='rail'?backA:w+1.3),b=side*(style?.wall?v+.18:type==='rail'?backB:v+1.3);
            wire.quad(loc(q,a,h),loc(r,b,h),loc(r,b,3.5),loc(q,a,3.5),white,(i+1)/2,1,i/2,0);
          }
        }
        const deck=track.bridge&&Math.abs(d-track.bridge[1])<46||
          track.pitLane&&track.id==='abudhabi'&&d>165&&d<425;
        if(track.line&&!deck) {
          // Close the subgrade directly below the roadside, where the
          // clearance check prevents it crossing an adjacent stretch.
          const qa=loc(q,side*w,-.06),ra=loc(r,side*v,-.06);
          const rb=[ra[0],floor-.15,ra[2]],qb=[qa[0],floor-.15,qa[2]];
          if(retaining){
            const h=Math.max(1,(qa[1]+ra[1])*.5-floor);
            retaining.quad(qa,ra,rb,qb,'#dcdce1',(i+1)/4,h/8,i/4,0);
          }else terrain.quad(qa,ra,rb,qb,'#597540',1,3);
        }
        if(!deck && !covered && !branch && !gridZone && !(track.line && track.turns.some(t=>t.radius<53 && t.side===side && d>t.start-62 && d<t.end+62))) {
          // Do not extrude tall skirts through a neighbouring hairpin.
          const bankHeight=d=>track.line?-2:6*Math.min(1,Math.max(0,(Math.min(d,track.length-d)-210)/45));
          const near=bankHeight(d),far=bankHeight(d+scale);
          const shelf=shoulder(q,side,w),nextShoulder=shoulder(r,side,v);
          const a=loc(q,side*w,-.1),b=loc(r,side*v,-.1);
          // Where the shoulder ends at the wall, share its edge instead of
          // collapsing onto a vertical strip above the neighbouring lane.
          if(shelf>w+.02 || nextShoulder>v+.02)
            terrain.quad(a,b,nextShoulder>v+.02?loc(r,side*nextShoulder,far):b,
              shelf>w+.02?loc(q,side*shelf,near):a,
              track.desert?'#b79e72':track.streetAt(midpoint)?'#828689':'#758e55',3,(i+1)/4,0,i/4);
          if(!track.line) terrain.quad(loc(q,side*45,near),loc(r,side*45,far),loc(r,side*45,-29),loc(q,side*45,-29),'#577743');
          if(!occupied(track.id,d,side)&&!track.desert&&!track.pavedToWall(midpoint)){
            if(rng()<(track.id==='shanghai'?.115:track.id==='silverstone'?.14:track.id==='monza'?.78:.45)) grove(trees,q,side,rng,track,w,light,plan);
            if(track.id==='monza' && rng()<.56) grove(trees,q,side,rng,track,w,light,plan,13);
          }
        }
      }
    }
    surface.mesh(scene,road);terrain.mesh(scene,grass);bed.mesh(scene,stones);paintwork.mesh(scene,marking);
    pits.mesh(scene,concrete);retaining?.mesh(scene,stone);
    trees.mesh(scene,leaves);wire.mesh(scene,fence);ad.mesh(scene,ads);
    const pos=barrier.mesh(scene,walls);
    if(pos) chunks.push({pos,base:pos.array.slice(),panels,from:k*scale,to:(k+110)*scale});
  }
  if(rest)await rest();
  brackets.mesh(scene,solid);
  const fans=new Batch();
  drawPitLane(scene,track,light,Batch,mat,loc,solid,marking,road);
  if(rest)await rest();
  const flags=flagCloth(track,Batch);
  paddock(scene,solid,ads,rng,track,fans,light,marking,Batch,mat,loc,flags);
  fans.mesh(scene,crowd);
  if(rest)await rest();
  landmarks(scene,track,Batch,solid,loc,randomSource(3737),crowd,flags,walls);
  flags?.attach(scene);
  if(rest)await rest();
  const sunlight=light.finish();
  prime(light.options.lightMap);
  // The rest of the maps need only be ready before the first draw. Attach
  // them after generating the road so a fast launch can use late arrivals.
  if(rest)await rest();
  Object.assign(ready,await collectMaps(track));
  if(rest)await rest();
  const sky=panorama(scene,atlas('sky'));
  leaves.map=atlas('leaves');crowd.map=atlas('crowd');
  prime(sky.material.map,leaves.map,crowd.map);
  return {sky,fence,updateWalls:deflect(chunks,track),sunlight,atlases:Object.keys(ready).join(' '),
    brakeBoards};
}
