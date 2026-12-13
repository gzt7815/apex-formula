import {texture} from '../model/parts/studio.js';
import {unit} from '../src/spec.js';

// Hand-built foliage, four different silhouettes per biome. Multiple crossed
// planes keep the canopy in place when passing the trees or looking back.
export function foliage(id,random) {
  const alpine=id==='spielberg' || id==='yunling';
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
      const x=t*512+256;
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
        const hue=(alpine?139:89)+t*4;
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

// Fill the terrain between stretches of track using the same sampled grades.
// Roadside geometry takes precedence within the paved and braking areas.
export function ground(scene,track,Batch,material) {
  if(!track.line) return;
  const mountain=track.id==='spielberg',park=track.id==='monza',step=14;
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
  const path=[];
  for(let i=0;i<track.length;i+=6){
    const p=track.at(i);
    path.push(p);a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x);d=Math.max(d,p.y);
  }
  const nx=Math.ceil((c-a+840)/step),ny=Math.ceil((d-b+840)/step);
  a-=420;b-=420;
  const field=Array.from({length:nx*ny},(_,i)=>({
    x:a+(i%nx)*step,y:b+Math.floor(i/nx)*step,top:Infinity,z:0,weight:0
  }));
  for(const p of path){
    const i=Math.floor((p.x-a)/step),j=Math.floor((p.y-b)/step);
    for(let x=i-12;x<=i+12;x++) for(let y=j-12;y<=j+12;y++){
      const point=field[x+y*nx],dx=point.x-p.x,dy=point.y-p.y;
      const r2=dx*dx+dy*dy;
      if(r2>165**2) continue;
      const weight=(1-r2/165**2)**2/(r2+700);
      point.z+=weight*p.z;point.weight+=weight;
      if(r2<56**2)point.top=Math.min(point.top,p.z-1.15);
    }
  }
  for(const f of field) {
    const wave=Math.cos(f.x/106+f.y/140)+.65*Math.sin(f.y/71)+.23*Math.cos(f.x/41);
    const height=mountain?32+17*wave:park?2+1.7*wave:-1;
    const density=unit(f.weight*6500);
    const h=height*(1-density)+density*(f.weight?f.z/f.weight-1.7:0);
    f.pt=[f.x,Math.min(f.top,h),-f.y];
  }
  const batch=new Batch();
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const k=i+j*nx,pt=l=>field[k+l].pt;
    const color=park?'#537044':mountain?['#829953','#92a859','#749249'][Math.floor((i+2*j)/9)%3]:'#8fa962';
    batch.quad(pt(0),pt(1),pt(nx+1),pt(nx),color,2,2);
  }
  batch.mesh(scene,material);
}
