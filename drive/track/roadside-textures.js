import * as T from 'three';
import {gZone,texture,title} from '../../model/parts/studio.js';
import {straightFor} from '../../src/circuits/start-straight.js';
import {randomSource} from './atlas-paint.js';
import {venueName} from './landmarks.js';
import {coverAtlas} from './course-finish.js';

const tau=Math.PI*2;
export const ink='#0b1d39',white='#f4f8ff';
function tile(w,h,draw) {
  const t=texture(w,h,draw);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.anisotropy=8;
  return t;
}

// Cast concrete panel seams, recessed lifting sockets, repairs and tyre
// rub. All details sit on the same face used by the collision barrier.
export function pitWall(accent){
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
export function gravelBed(rng) {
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
export function meshFence(){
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
export function billboard(track){
  return tile(1024,128,(g,w,h)=>{
    g.fillStyle=ink;g.fillRect(0,0,w,h);
    gZone(g,213,64,366,51,white,true);
    g.fillStyle=straightFor(track).trim;g.fillRect(428,26,8,76);
    title(g,venueName(track.id),728,66,464,53,'#f0efe8',false);
  });
}
// The climb to Casino runs directly above the harbour. The underside
// of that upper street is a retaining wall, visible all the way to Tabac.
export function harbourStone(){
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
export function barrierAtlas(track) {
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
