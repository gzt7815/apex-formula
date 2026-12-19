import {Color} from 'three';
import {relief,sceneryHeight} from '../src/relief.js';
import {texture} from '../model/parts/studio.js';
import {unit} from '../src/spec.js';
import {roadCeiling} from '../src/terrain.js';
import { along,within } from '../src/surroundings.js';

// Seated figures share an alpha-tested sheet. Render them on the actual
// terraces to keep parallax and aisles visible from the driver's seat.
export function spectators(id,random) {
  const local={shanghai:'#df343a',monza:'#e42b32',spielberg:'#eb7027',spa:'#f49a2a',
    interlagos:'#fed144',silverstone:'#466991'}[id]??'#ff7c36';
  const palettes=[local,'#243453','#5594c3','#e7e6de',local,'#171f2c','#f4be29','#79949e'];
  return texture(2048,256,g=>{
    const oval=(x,y,a,b,color)=>{
      g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);g.fillStyle=color;g.fill();
    };
    const line=(x,y,u,v,r,color)=>{
      g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=color;
      g.lineWidth=r;g.lineCap='round';g.stroke();
    };
    for(let i=0;i<16;i++){
      g.save();g.translate(i*128,0);
      const shirt=palettes[i%8],skin=['#825038','#d2986c','#eeac89','#e2ac87'][i%4];
      const x=60+random()*8;
      for(const side of [-1,1]){
        line(x+side*15,187,x+side*24,249,32,'#283044');
        const raised=i%5===0 || (i===7 && side<0);
        const y=raised?69:174;
        line(x+side*31,127,x+side*51,y,14,skin);
        line(x+side*51,y,x+side*45,raised?32:198,14,skin);
        line(x+side*27,110,x+side*39,raised?85:140,24,shirt);
      }
      const fade=g.createLinearGradient(0,91,0,210);
      fade.addColorStop(0,shirt);fade.addColorStop(.65,shirt);fade.addColorStop(1,'#1a2432');
      line(x,125,x,182,69,fade);
      line(x,86,x,99,19,skin);
      oval(x,71,22,27,skin);oval(x,56,23,17,i%3?shirt:'#382b25');
      if(i%3)line(x-21,59,x+24,60,8,shirt);
      if(i%2)line(x-20,69,x+20,69,8,'#1c2835');
      line(x-18,126,x+13,126,5,i%8===3?'#4d6a8b':'#dddcd5');
      g.restore();
    }
  });
}

export function seated(batch,point,rng) {
  const i=Math.floor(rng()*16);
  const h=1.13+rng()*.25;
  batch.quad(point(-.31,0),point(.31,0),point(.31,h),point(-.31,h),
    rng()>.45?'#fffdf4':'#d9dbe3',(i+1)/16,1,i/16,0);
}

// Hand-built foliage, four different silhouettes per biome. Multiple crossed
// planes keep the canopy in place when passing the trees or looking back.
export function foliage(id,random) {
  const forest=['spielberg','spa'].includes(id);
  return texture(2048,512,g=>{
    const dot=(x,y,r,color)=>{
      g.beginPath();g.ellipse(x,y,r*1.08,r*.82,0,0,Math.PI*2);
      g.fillStyle=color;g.fill();
    };
    function limb(x,y,ex,ey,w) {
      g.beginPath();g.moveTo(x,y);g.lineTo(ex,ey);g.lineWidth=w;
      g.strokeStyle='#483d2d';g.stroke();
    }
    for(let t=0;t<4;t++) {
      const x=t*512+256,alpine=forest && t!==2;
      limb(x,512,x,205,alpine?10:16);
      const clusters=[];
      if(alpine){
        for(let r=0;r<35;r++) for(const side of [-1,1]){
          const y=446-r*11.6+random()*9;
          const w=(.16+random()*.11)*y;
          limb(x,y-33,x+side*w,y,3);
          for(let j=0;j<=7;j++)clusters.push([x+side*w*j/7,y-30+33*j/7,7+.027*y,side*.05+random()*.22]);
        }
      } else {
        for(let j=0;j<23;j++) {
          const a=j*2.4,r=161*Math.sqrt(random());
          const u=x+r*Math.cos(a),v=224+.9*r*Math.sin(a);
          limb(x,340,u,v,3+random()*4);
          for(let m=0;m<6;m++) clusters.push([u+random()*38-19,v+random()*35-18,23+random()*26,random()*.27]);
        }
      }
      clusters.sort((a,b)=>b[1]-a[1]);
      for(const [u,v,r,tint] of clusters) {
        const hue=(alpine?132:87)+t*6;
        const l=(alpine?15:20)+tint*21+(260-v)*.036;
        dot(u,v,r,'hsl('+hue+',34%,'+l+'%)');
        for(let j=0;j<55;j++){
          const a=2*Math.PI*random(),len=Math.sqrt(random())*r;
          const dx=len*Math.cos(a),dy=len*Math.sin(a);
          dot(u+dx,v+dy,r*(.035+.22*random()),'hsl('+(hue+random()*15-9)+',35%,'+
            (l+random()*9-(dx*.4+dy)*8/r)+'%)');
        }
      }
    }
  });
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
export function ground(scene,track,Batch,material,plan) {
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
  for(const p of path){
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
  for(const f of field)f.pt=[f.x,sceneryHeight(site,f),-f.y];
  banks(plan,field,a,b,nx,ny,step);
  // Shared edge vertices keep the same elevation and UV phase. A single
  // circuit-wide mesh would submit the entire terrain even to a small mirror.
  const size=20;
  for(let y=0;y<ny-1;y+=size)for(let x=0;x<nx-1;x+=size){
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
