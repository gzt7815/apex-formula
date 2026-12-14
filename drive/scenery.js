import * as T from 'three';
import {roadLight} from './road-light.js';
import { apex, texture, title } from '../model/parts/studio.js';
import { HALF } from '../src/circuit.js';
import { protection } from '../src/barriers.js';
import { foliage, ground, seated, spectators } from './landscape.js';
import { landscapeFloor, shoulderLimit } from '../src/terrain.js';
import { gantry, landmarks, livery, occupied } from './landmarks.js';

const tau=Math.PI*2;
const ink='#15202d',orange='#ff641b',white='#f4f5ef';
function randomSource(seed) {
  return ()=>((seed=seed*16807%2147483647)/2147483647);
}
const paint=color=>new T.Color(color).toArray();
const mat=(map,options={})=>new T.MeshBasicMaterial({map,vertexColors:true,
  side:T.DoubleSide,toneMapped:false,...options});
function tile(w,h,draw) {
  const t=texture(w,h,draw);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.anisotropy=8;
  return t;
}

// One indexed mesh per material per stretch, including the small roadside
// details. Draw distances use physical boundaries, independent of frame rate.
class Batch {
  xyz=[]; uv=[]; rgb=[]; index=[];
  constructor(lighting){
    if(lighting){this.light=lighting;this.lightUV=[];}
  }
  quad(a,b,c,d,col=white,u=1,v=1,x=0,y=0) {
    const i=this.xyz.length/3, rgb=paint(col);
    this.xyz.push(...a,...b,...c,...d);
    this.rgb.push(...rgb,...rgb,...rgb,...rgb);
    this.uv.push(x,y,u,y,u,v,x,v);
    if(this.light) {
      const row=this.light.row(a.d);
      for(const p of [a,b,c,d])this.lightUV.push(...this.light.uv(p.d??a.d,p.offset??a.offset,row));
    }
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  mesh(scene,material) {
    if(!this.xyz.length) return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    if(this.lightUV)g.setAttribute('uv1',new T.Float32BufferAttribute(this.lightUV,2));
    g.setIndex(this.index);
    scene.add(new T.Mesh(g,material));
    return g.getAttribute('position');
  }
}

function asphalt(rng) {
  return tile(1024,1024,(g,w,h)=>{
    const im=g.createImageData(w,h);
    // Small aggregate over irregular paving lanes. The racing groove is
    // laid out separately so its rubber follows each corner of this track.
    for(let x=0;x<w;x++) {
      const f=x/w;
      let shade=79+2.6*(rng()-.5)+1.3*Math.cos(f*tau*6)+Math.sin(f*tau*14);
      shade-=6*Math.pow(Math.abs(2*f-1),8);
      for(const line of [.222,.538,.831])shade-=6*Math.exp(-(((line-f)*117)**2));
      for(let y=0;y<h;y++) {
        const i=(y*w+x)*4,grain=rng()-.5;
        const v=shade+26*grain+13*(rng()-.5)+grain*grain*10;
        im.data[i]=v;im.data[i+1]=v+.3;im.data[i+2]=v+3.2;im.data[i+3]=255;
      }
    }
    g.putImageData(im,0,0);
    for(let i=0;i<5200;i++){
      g.fillStyle=i%4?'#1d171809':'#cedffe09';
      g.fillRect(rng()*w,rng()*h,.5+rng()*3,8+rng()*152);
    }
    for(let i=0;i<26000;i++){
      g.fillStyle=i%2?'#070b192c':'#dfd6c420';
      g.fillRect(rng()*w,rng()*h,.6+rng()*2,.7+rng()*1.3);
    }
    for(let i=0;i<11;i++){
      const x=w*rng(),y=h*rng(),l=24+rng()*175,bend=(rng()-.5)*7;
      g.strokeStyle='#1514181c';g.lineWidth=rng()*2+1;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+bend,y+.54*l,x+bend,y+l);g.stroke();
    }
  });
}

function verge(rng) {
  return tile(512,512,(g,w,h)=>{
    g.fillStyle='#c4c7bf';g.fillRect(0,0,w,h);
    for(let j=0;j<410;j++){
      const x=w*rng(),y=h*rng(),r=4+rng()*42;
      const haze=g.createRadialGradient(x,y,0,x,y,r);
      haze.addColorStop(0,j%3?'#4454422a':'#f9d48533');haze.addColorStop(1,'#85856e00');
      g.fillStyle=haze;g.fillRect(x-r,y-r,r*2,r*2);
    }
    for(let i=0;i<90000;i++){
      g.fillStyle=['#e7f4ce59','#25291d4d','#3152314f','#ffea9a4a'][i%4];
      g.fillRect(rng()*w,rng()*h,.5+1.7*rng(),1+4*rng());
    }
  });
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
function billboard(){
  return tile(1024,128,(g,w,h)=>{
    g.fillStyle=ink;g.fillRect(0,0,w,h);
    apex(g,255,63,375,80,white);
    g.fillStyle=orange;g.beginPath();g.moveTo(533,0);g.lineTo(w,0);
    g.lineTo(w,h);g.lineTo(488,h);g.fill();
    title(g,'FORMULA',763,66,355,67,ink);
  });
}
function panorama(scene,rng,track) {
  const sky=texture(4096,1024,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,0,h*.58);
    grad.addColorStop(0,'#2e6dbf');grad.addColorStop(.43,'#6ca9e1');
    grad.addColorStop(.77,'#c6e3f5');grad.addColorStop(1,'#fff4ce');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let i=0;i<79;i++) {
      const x=rng()*w,y=135+rng()*292,r=20+rng()*95;
      for(let j=0;j<13;j++) {
        const a=x+r*(rng()-.5)*2,b=y+r*.25*(rng()-.5);
        if(a<r*.55 || a>w-r*.55) continue;
        const cloud=g.createRadialGradient(a,b,0,a,b,r*.52);
        cloud.addColorStop(0,'#fffefa33');cloud.addColorStop(1,'#ffffff00');
        g.fillStyle=cloud;
        g.save();g.translate(a,b);g.scale(1,.31);g.translate(-a,-b);
        g.fillRect(a-r,b-r,2*r,2*r);g.restore();
      }
    }
    for(let layer=0;layer<4;layer++){
      const tops=[];
      for(let x=0;x<=w;x++) {
        const t=x*tau/w+layer*1.93;
        const flat=track.id==='shanghai';
        let y=flat?483+layer*12:398+layer*37+(track.id==='monza'?50:0);
        for(const [freq,amp] of [[6,43],[11,18],[23,13],[47,5],[136,3],[290,1.5]])
          y+=Math.sin(freq*t+freq)*amp*(1-layer*.14)*(flat?.15:1);
        tops.push(y+rng()*3);
      }
      const haze=g.createLinearGradient(0,330,0,560);
      haze.addColorStop(0,['#8ca9c8','#698aaa','#537584','#3b595e'][layer]);
      haze.addColorStop(1,['#e4e8e6','#b2ccd7','#8faeb7','#779597'][layer]);
      g.fillStyle=haze;
      g.beginPath();g.moveTo(0,h);tops.forEach((v,x)=>g.lineTo(x,v));g.lineTo(w,h);g.fill();
      for(let x=1;x<w;x++) {
        if(layer===0 && tops[x]<366+4*Math.sin(x*.16)){
          g.fillStyle='#f7f7f690';g.fillRect(x,tops[x],1,(369-tops[x])*(.52+.22*Math.sin(x*.22)+.09*rng()));
        }
        if(layer>=2){
          g.fillStyle='#3e59663a';g.fillRect(x,tops[x]-rng()*6,1,12+rng()*11);
        }
      }
    }
  });
  const dome=new T.Mesh(new T.CylinderGeometry(310,310,487,128,1,true),
    new T.MeshBasicMaterial({map:sky,side:T.BackSide,fog:false,depthWrite:false,toneMapped:false}));
  // Fill only uncovered sky pixels, including through the openings in the
  // halo. Put the cylinder at the far plane so it never masks distant hills.
  dome.renderOrder=100;
  dome.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ngl_Position.z=gl_Position.w;');
  };
  scene.add(dome);
  return dome;
}

function loc(q,y,h=0,x=0) {
  const p=[q.x-y*q.s+x*q.c,q.z+h+(q.cross||0)*Math.sign(y)*Math.min(Math.abs(y),(q.edge??HALF)+2),-q.y-y*q.c-x*q.s];
  p.d=q.d+x;p.offset=y;
  return p;
}
const grid=(x,y,z)=>[x,z,-y];

// Four panels in one atlas. The top of a tyre bundle shows the open cores,
// while the front is belted, so the driver sees a continuous contact face.
function barrierAtlas() {
  return texture(512,1280,g=>{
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

function fencePanel(batch,q,r,side,w,v,type,i) {
  const row=type==='rail'?0:type==='blocks'?1:2;
  const h=[1.04,1.16,1.28][row], depth=[.18,1.14,1.32][row];
  const face=type==='blocks'?(i%6<3?'#f33b21':'#fefefe'):white;
  const a=loc(q,side*w,h), b=loc(r,side*v,h);
  const ta=loc(q,side*(w+depth),h),tb=loc(r,side*(v+depth),h);
  batch.quad(loc(q,side*w,-.04),loc(r,side*v,-.04),b,a,face,1,1-row/4-.004,0,.754-row/4);
  if(row===2) batch.quad(a,b,tb,ta,white,1,.246,0,.004);
  else batch.quad(a,b,tb,ta,face,1,.492,0,.446);
  batch.quad(ta,tb,loc(r,side*(v+depth),-.1),loc(q,side*(w+depth),-.1),'#747981',1,.996,0,.754);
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
function block(batch,x,y,z,l,w,h,color) {
  const a=x-l/2,b=x+l/2,c=y-w/2,d=y+w/2;
  const wall=(x0,y0,x1,y1,tint)=>batch.quad(grid(x0,y0,z),grid(x1,y1,z),
    grid(x1,y1,z+h),grid(x0,y0,z+h),new T.Color(color).multiplyScalar(tint));
  wall(a,c,b,c,.85);wall(a,d,b,d,.69);wall(a,c,a,d,.59);wall(b,c,b,d,.74);
  batch.quad(grid(a,c,z+h),grid(b,c,z+h),grid(b,d,z+h),grid(a,d,z+h),color);
  batch.quad(grid(a,c,z),grid(b,c,z),grid(b,d,z),grid(a,d,z),new T.Color(color).multiplyScalar(.41));
}
function paddock(scene,solid,ads,rng,track,fans,light,marking) {
  const b=new Batch(),ad=new Batch();
  const accent=livery(track.id);
  const box=(...args)=>block(b,...args);
  // Pit garages on the right, with a glazed upper gallery and overhanging roof.
  box(39,-23,0,284,12,10,'#a9b6c4');
  for(const h of [4.6,8.7,10.2]) box(39,-22,h,286,15,.45,white);
  box(39,-14.45,9.9,286,.24,.42,accent);
  for(let i=-12;i<22;i++){
    const x=i*8;
    box(x,-16.75,.1,7.75,.5,4.4,'#333c45');
    for(let j=0;j<6;j++) box(x,-16.43,.25+.57*j,7.5,.12,.065,'#768898');
    for(let j=0;j<4;j++) box(x-3+2*j,-16,5.13,1.91,2,3.5,j%2?'#375069':'#3b546c');
    box(x,-14.95,7.25,8,.12,.09,'#879caf');
    box(x,-16.35,3.96,7.72,.26,.42,i%3?accent:white);
    box(x,-14.5,5.1,7.91,.08,.8,'#46515f');
    if(i%2===0) ad.quad(grid(x+4,-14.41,5.1),grid(x-4,-14.41,5.1),
      grid(x-4,-14.41,5.94),grid(x+4,-14.41,5.94));
  }
  // Raked seating, aisle gaps, cantilever roof and crowd.
  for(let j=0;j<16;j++){
    const y=14+j*.82,h=1+j*.51;
    box(30,y,0,210,.9,h,j%4?'#354361':'#596377');
    for(let x=-73;x<=133;x+=.66) {
      if(Math.abs(x%15)<.8 || rng()<.18) continue;
      seated(fans,(u,z)=>grid(x+u,y,h+z),rng);
    }
  }
  for(let x=-74;x<135;x+=13){
    box(x,26,0,.52,.6,14,'#cad3da');
    box(x,21,13,.28,16,.5,'#d6d7d8');
    box(x,15,13.75,.095,.095,3,'#a9b6c2');
    b.quad(grid(x,15,16.75),grid(x+2.8,14.7,16.48),grid(x+2.8,14.7,15.25),grid(x,15,15.43),
      x%2?accent:white);
  }
  box(30,21,13.5,211,16,.26,'#e3e7ed');box(30,13,13.36,211,.15,.54,ink);
  box(30,12.9,13.82,211,.08,.18,accent);
  const sign=new Batch();
  // Starter's bridge and light clusters.
  const bridge=30;
  for(const s of [-1,1]){
    box(bridge,12.7*s,0,1.6,1,8,ink);
    box(bridge-1,12.68*s,0,.43,.91,8,accent);
  }
  box(bridge,0,5.7,1.6,26,3.15,ink);
  box(bridge,0,8.86,1.7,26,.17,accent);
  sign.quad(grid(bridge-.82,12.9,5.8),grid(bridge-.82,-12.9,5.8),
    grid(bridge-.82,-12.9,8.86),grid(bridge-.82,12.9,8.86));
  box(bridge,0,5.18,.45,4.65,.56,'#363e48');
  for(let j=-2;j<=2;j++){
    box(bridge-.37,j*.85,4.32,.55,.76,1.36,'#111a20');
    for(let k=0;k<3;k++) box(bridge-.67,j*.85,4.46+.4*k,.09,.35,.31,k===0?'#54fcad':'#492329');
  }
  // Lay each grid mark on the actual grade, including the last corner.
  const gridPaint=new Batch(light);
  function stripe(x,y,l,w,color=white){
    const q=track.at(x-l*.5),r=track.at(x+l*.5),a=y-w*.5,c=y+w*.5;
    gridPaint.quad(loc(q,a,.017),loc(q,c,.017),loc(r,c,.017),loc(r,a,.017),color);
  }
  for(let x=-152;x<90;x+=9){
    const y=((x+152)%18===0?1:-1)*3.35;
    stripe(x,y,.12,2.7);stripe(x-.73,y+1.34,1.48,.10);stripe(x-.73,y-1.34,1.48,.10);
    stripe(x+.47,y,.12,.84,'#f2c939');
  }
  const tileWidth=track.halfWidth(0)/20;
  for(let i=0;i<40;i++)for(let j=0;j<2;j++)
    stripe(tileWidth*j,(i-19.5)*tileWidth,tileWidth,tileWidth,(i+j)%2?ink:white);
  gridPaint.mesh(scene,marking);
  b.mesh(scene,solid);ad.mesh(scene,ads);
  sign.mesh(scene,track.line?mat(gantry(track.id)):ads);
}

function grove(b,q,side,rng,track,w,light,depth=0) {
  const park=track.id==='monza';
  const height=(park?16:10)+10*rng(),width=height*.5;
  const y=side*(w+8+depth+13*rng());
  if(track.line) {
    const p=track.project(q.x-y*q.s,q.y+y*q.c);
    if(Math.abs(p.offset)<protection(track,p.d,Math.sign(p.offset)).width+width+1) return;
  }
  const base=track.line?-3:2.3;
  light.tree(q,y,base+height,width);
  const t=Math.floor(rng()*4),start=rng()*tau;
  const tint=new T.Color(1,1,1).multiplyScalar(.67+.47*rng());
  for(let i=0;i<3;i++){
    const a=start+i*Math.PI/3,dx=Math.cos(a)*width,dy=Math.sin(a)*width;
    const point=(s,h)=>loc(q,y+s*dy,base+h,s*dx);
    b.quad(point(-1,0),point(1,0),point(1,height),point(-1,height),tint,(t+1)*.25,1,t*.25,0);
  }
}

export function buildScenery(scene,track,route) {
  const light=roadLight(track,route);
  const rng=randomSource(9231);
  scene.background=new T.Color('#93c2eb');
  scene.fog=new T.FogExp2('#c0d4df',.0038);
  const sky=panorama(scene,rng,track);
  const walls=mat(barrierAtlas()),chunks=[];
  const concrete=mat(pitWall(livery(track.id)),light.options);
  const pitSide=track.id==='interlagos'?1:-1;
  const apron=track.id==='monza'?'#248557':track.id==='spielberg'?'#2552a1':'#15999c';
  const solid=mat(null),marking=mat(null,light.options);
  const road=mat(asphalt(rng),{...light.options,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const turfMap=verge(rng),grass=mat(turfMap,light.options);
  ground(scene,track,Batch,mat(turfMap));
  const leaves=mat(foliage(track.id,randomSource(909)),{alphaTest:.48,alphaToCoverage:true});
  const floor=landscapeFloor(track);
  if(track.line) {
    // Fill distant gaps from below the entire survey, including banked edges.
    const base=new T.PlaneGeometry(7600,7600);
    base.rotateX(-Math.PI/2).translate(0,floor,0);
    scene.add(new T.Mesh(base,new T.MeshBasicMaterial({color:'#688743'})));
  }
  const ads=mat(billboard()),stones=mat(gravelBed(randomSource(718)),light.options);
  const fence=mat(meshFence(),{transparent:true,depthWrite:false,forceSinglePass:true});
  const numbers=[200,150,100,50].map(n=>[n,mat(texture(256,144,(g,w,h)=>{
    g.fillStyle=ink;g.fillRect(0,0,w,h);
    g.fillStyle=white;g.fillRect(5,5,w-10,h-10);
    title(g,String(n),w/2,h/2,w*.81,h*.66,ink,false);
  }))]);
  for(const [n,material] of numbers) {
    const batch=new Batch();
    for(const b of track.turns) {
      const q=track.brakeBoard(b,n);
      if(!q) continue;
      const y=-b.side*((q.edge??HALF)+2.6);
      batch.quad(loc(q,y+1.05,.04),loc(q,y-1.05,.04),loc(q,y-1.05,1.22),loc(q,y+1.05,1.22),white);
    }
    batch.mesh(scene,material);
  }
  const steps=Math.ceil(track.length/2), scale=track.length/steps;
  for(let k=0;k<steps;k+=110) {
    const barrier=new Batch(),panels=[];
    const surface=new Batch(light),terrain=new Batch(light),bed=new Batch(light),paintwork=new Batch(light);
    const trees=new Batch(),wire=new Batch(),ad=new Batch();
    const pits=new Batch(light);
    for(let i=k;i<Math.min(steps,k+110);i++){
      const d=i*scale,q=track.at(d),r=track.at(d+scale);
      const midpoint=d+scale/2;
      const edge=q.edge??HALF,next=r.edge??HALF;
      surface.quad(loc(q,edge),loc(q,-edge),loc(r,-next),loc(r,next),white,1,(i+1)/10,0,i/10);
      const gridZone=Math.min(midpoint,track.length-midpoint)<210;
      for(const side of [-1,1]){
        const {width:w}=protection(track,d,side),{width:v}=protection(track,d+scale,side);
        const {type}=protection(track,midpoint,side);
        const band=(batch,a,b,h,col,rep=1,h1=h,b1=b)=>batch.quad(loc(q,side*(edge+a),h),
          loc(q,side*(edge+b),h1),loc(r,side*(next+b1),h1),loc(r,side*(next+a),h),col,1,(i+1)/rep,0,i/rep);
        band(paintwork,-.19,0,.012,white);
        const kerb=track.kerbSpec(midpoint,side);
        if(kerb) {
          const width=kerb.width,top=kerb.rise*(1-kerb.rib);
          const col=track.id==='monza'?['#dd2926',white,'#008357'][i%3]:i%2?'#e82f27':white;
          band(paintwork,0,width/6,.008,col,1,top);
          band(paintwork,width/6,width*.62,top,col);
          band(paintwork,width*.62,width*.84,top,kerb.second?'#f2bf35':col,1,top+(kerb.second||0));
          band(paintwork,width*.84,width,top+(kerb.second||0),col,1,.009);
          const gravel=track.gravelStrip(midpoint,side);
          if(gravel) band(bed,width,width+gravel,.006,'#f4dcb6',2);
          else band(paintwork,width,width+.77,.009,apron);
        }
        const turf=i%24<12?'#7e9f60':'#849f5a';
        // Follow the crossfall to the end of the apron. A single strip to
        // the gravel would cut through the low side of a banked corner.
        band(terrain,0,2,-.011,turf,4);
        const runoff=track.runoff(midpoint,side),start=runoff.start;
        const left=Math.min(w,start),right=Math.min(v,start);
        band(terrain,2,left-edge,-.011,turf,3,-.011,right-next);
        if(w>start || v>start) {
          const grit=runoff.material==='gravel',paved=runoff.material==='asphalt';
          const target=grit?bed:paved?surface:terrain;
          target.quad(loc(q,side*left,-.011),loc(q,side*w,-.011),
            loc(r,side*v,-.011),loc(r,side*right,-.011),
            grit?'#f4dcb6':paved?'#d9dce2':turf,Math.max(.1,(w+v-left-right)/8),(i+1)/4,0,i/4);
          if(paved && left+.18<w && right+.18<v)
            paintwork.quad(loc(q,side*left),loc(q,side*(left+.18)),
              loc(r,side*(right+.18)),loc(r,side*right),track.id==='monza'?'#f4c439':white);
        }
        if(gridZone && !kerb) {
          band(paintwork,0,.78,.012,apron);
          if(i%4===0) band(paintwork,0,.16,.014,'#f2f6f7');
        }
        const outer=(batch,h0,h1,col,span=1,y=0)=>batch.quad(
          loc(q,side*w,h0),loc(r,side*v,h0),loc(r,side*v,h1),loc(q,side*w,h1),col,
          (i+1)/span,1,i/span,y);
        if(type==='concrete') {
          outer(paintwork,-.2,.25,'#4b535d');
          if(side!==pitSide)outer(ad,.25,1.35,white,5);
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
          const start=barrier.xyz.length;
          const h=fencePanel(barrier,q,r,side,w,v,type,i);
          panels.push({start,end:barrier.xyz.length,side,d:midpoint});
          if(Math.abs(q.k)>.002 || type!=='rail') {
            const depth=type==='rail'?.18:1.3;
            wire.quad(loc(q,side*(w+depth),h),loc(r,side*(v+depth),h),
              loc(r,side*(v+depth),3.5),loc(q,side*(w+depth),3.5),white,(i+1)/2,1,i/2,0);
          }
        }
        if(track.line) {
          // Close the subgrade directly below the roadside, where the
          // clearance check prevents it crossing an adjacent stretch.
          const qa=loc(q,side*w,-.06),ra=loc(r,side*v,-.06);
          terrain.quad(qa,ra,[ra[0],floor-.15,ra[2]],[qa[0],floor-.15,qa[2]],'#597540',1,3);
        }
        if(!gridZone && !(track.line && track.turns.some(t=>t.radius<53 && t.side===side && d>t.start-62 && d<t.end+62))) {
          // Do not extrude tall skirts through a neighbouring hairpin.
          const bankHeight=d=>track.line?-2:6*Math.min(1,Math.max(0,(Math.min(d,track.length-d)-210)/45));
          const near=bankHeight(d),far=bankHeight(d+scale);
          const shoulder=shoulderLimit(track,d,side,w),nextShoulder=shoulderLimit(track,d+scale,side,v);
          const a=loc(q,side*w,-.1),b=loc(r,side*v,-.1);
          // Where the shoulder ends at the wall, share its edge instead of
          // collapsing onto a vertical strip above the neighbouring lane.
          if(shoulder>w+.02 || nextShoulder>v+.02)
            terrain.quad(a,b,nextShoulder>v+.02?loc(r,side*nextShoulder,far):b,
              shoulder>w+.02?loc(q,side*shoulder,near):a,'#758e55',3,(i+1)/4,0,i/4);
          if(!track.line) terrain.quad(loc(q,side*45,near),loc(r,side*45,far),loc(r,side*45,-29),loc(q,side*45,-29),'#577743');
          if(!occupied(track.id,d,side)){
            if(rng()<(track.id==='shanghai'?.115:track.id==='monza'?.78:.45)) grove(trees,q,side,rng,track,w,light);
            if(track.id==='monza' && rng()<.56) grove(trees,q,side,rng,track,w,light,13);
          }
        }
      }
    }
    surface.mesh(scene,road);terrain.mesh(scene,grass);bed.mesh(scene,stones);paintwork.mesh(scene,marking);
    pits.mesh(scene,concrete);
    trees.mesh(scene,leaves);wire.mesh(scene,fence);ad.mesh(scene,ads);
    const pos=barrier.mesh(scene,walls);
    if(pos) chunks.push({pos,base:pos.array.slice(),panels,from:k*scale,to:(k+110)*scale});
  }
  const fans=new Batch();
  paddock(scene,solid,ads,rng,track,fans,light,marking);
  landmarks(scene,track,Batch,solid,loc,randomSource(3737),fans);
  fans.mesh(scene,mat(spectators(track.id,randomSource(165)),{alphaTest:.46,alphaToCoverage:true}));
  return {sky,updateWalls:deflect(chunks,track),sunlight:light.finish()};
}
