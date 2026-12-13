import {Color,Vector3} from 'three';
import {protection} from '../src/barriers.js';
import {title,texture} from '../model/parts/studio.js';
import {seated} from './landscape.js';

const tau=Math.PI*2,white='#f6f5ec',red='#ed353a',steel='#a6b4bf',navy='#182945';
const sites={
  shanghai:{name:'SHANGHAI',accent:'#d52b35',flag:[red,red,red],
    stands:[[309,437,1],[4332,4588,1],[4760,4888,1],[4944,5120,-1]]},
  monza:{name:'MONZA',accent:'#008e60',flag:['#008650',white,red],
    stands:[[430,606,1],[1772,1852,-1],[3470,3614,-1],[4640,4816,1],[5290,5514,1]]},
  spielberg:{name:'SPIELBERG',accent:'#285cb6',flag:[red,white,red],
    stands:[[425,825,1],[1180,1276,1],[2010,2106,1],[3790,3918,1]]},
  // Signage palettes only. The new layouts share the generic paddock until
  // their venue-specific buildings and locations have been surveyed.
  silverstone:{name:'SILVERSTONE',accent:'#3377cd',flag:['#2357a1',white,red]},
  spa:{name:'SPA-FRANCORCHAMPS',accent:'#efc652',flag:['#131719','#f0d343',red]},
  interlagos:{name:'INTERLAGOS',accent:'#3aa65e',flag:['#249550','#efc542','#305caf']},
};
export const livery=id=>sites[id]?.accent??'#ff641b';
export function occupied(id,d,s){
  return sites[id]?.stands?.some(([a,b,side])=>s===side && d>a-10 && d<b+10)
    || (id==='spielberg' && s<0 && d<765)
    || (id==='monza' && Math.abs(d-3240)<26);
}
export function gantry(id){
  const site=sites[id]??{name:(id||'APEX').toUpperCase(),accent:livery(id),flag:[navy,white,navy]};
  return texture(2048,256,(g,w,h)=>{
    g.fillStyle='#101e31';g.fillRect(0,0,w,h);
    title(g,site.name,w/2,127,id==='monza'?790:1160,134,white,false);
    for(const mirror of [1,-1]){
      g.save();if(mirror<0){g.translate(w,0);g.scale(-1,1);}
      g.transform(1,0,-.37,1,0,0);
      for(let j=0;j<3;j++) {
        g.fillStyle=site.flag[j];g.fillRect(-106+j*138,0,133,h);
      }
      g.fillStyle=site.accent;g.fillRect(320,0,15,h);g.restore();
    }
  });
}

// Approximate placements in metres along the game route. Map into the
// local road frame once so even inclined sections share a single draw call.
export function landmarks(scene,track,Batch,solid,loc,rng,fans) {
  const site=sites[track.id];
  if(!site?.stands)return;
  const b=new Batch();
  function frame(d){
    const q=track.at(d);
    const point=(x,y,z)=>loc(q,y,z,x);
    const face=(a,c,e,f,color)=>b.quad(point(...a),point(...c),point(...e),point(...f),color);
    function box(x,y,z,l,w,h,color){
      const a=x-l/2,c=x+l/2,u=y-w/2,v=y+w/2;
      const shade=k=>new Color(color).multiplyScalar(k);
      const wall=(x1,y1,x2,y2,k)=>face([x1,y1,z],[x2,y2,z],[x2,y2,z+h],[x1,y1,z+h],shade(k));
      wall(a,u,c,u,.78);wall(a,v,c,v,.59);wall(a,u,a,v,.65);wall(c,u,c,v,.91);
      face([a,u,z+h],[a,v,z+h],[c,v,z+h],[c,u,z+h],color);
      face([a,u,z],[a,v,z],[c,v,z],[c,u,z],shade(.36));
    }
    function tube(a,c,r,s,color,n=7){
      const start=new Vector3(...a),end=new Vector3(...c);
      const axis=end.clone().sub(start).normalize();
      const u=new Vector3(0,0,1);
      if(Math.abs(axis.z)>.92) u.set(1,0,0);
      u.cross(axis).normalize();
      const v=axis.clone().cross(u);
      const dir=j=>u.clone().multiplyScalar(Math.cos(j*tau/n)).addScaledVector(v,Math.sin(j*tau/n));
      const at=(p,r,i)=>p.clone().addScaledVector(dir(i),r).toArray();
      for(let j=0;j<n;j++){
        const d=dir(j+.5),shade=.7+.3*d.z-.11*d.x;
        face(at(start,r,j),at(start,r,j+1),at(end,s,j+1),at(end,s,j),new Color(color).multiplyScalar(shade));
      }
    }
    return {point,face,box,tube};
  }
  // Raked terraces, coloured seating, spectators and local flags.
  for(const [start,end,side] of site.stands)for(let d=start+8;d<end;d+=16) {
    const {point,face,box,tube}=frame(d);
    const setback=Math.max(...[-9,0,9].map(x=>protection(track,d+x,side).width))+4;
    const y=v=>side*(setback+v);
    const p=track.at(d,y(12)),other=track.project(p.x,p.y);
    if(Math.abs(other.offset)<protection(track,other.d,Math.sign(other.offset)).width+6) continue;
    box(0,y(5),-6,16,10,8,'#75818c');
    for(let j=0;j<11;j++){
      const z=2+j*.56,offset=y(j*.9);
      box(0,offset,1.8,16,.93,z-1.55,j%3?site.accent:navy);
      for(let x=-7.3;x<7.4;x+=.69) {
        if(rng()<.19)continue;
        seated(fans,(u,h)=>point(x+u,offset,z+.25+h),rng);
      }
    }
    const high=track.id==='shanghai',open=track.id==='spielberg' && start<1000,roof=high?13:open?8:11;
    for(const x of [-7,7]) {
      box(x,y(9),0,.23,.28,roof,steel);
      if(!open)tube([x,y(9),8],[x,y(.2),roof],.14,.085,white,4);
    }
    if(high) {
      // Radial membrane roofs on the auxiliary stands.
      const ring=(i,r,z)=>[r*Math.cos(i*tau/22),y(5+r*Math.sin(i*tau/22)),z+.45*Math.cos(i*tau/11)];
      tube([0,y(5),0],[0,y(5),15],.31,.18,steel);
      for(let i=0;i<22;i++)face(ring(i,.15,15),ring(i+1,.15,15),ring(i+1,8.8,12),ring(i,8.8,12),i%2?white:'#d5dae1');
    }else if(track.id==='monza' || start>1000) {
      box(0,y(4.7),roof,16.1,12,.35,white);
      box(0,y(-1.35),roof-.22,16,.16,.5,site.accent);
    }
    if((d-start)%48===8) {
      box(-7,y(9),roof,.08,.08,5,white);
      for(let i=0;i<3;i++) {
        if(track.id==='monza')box(-6.45+1.1*i,y(9),roof+3,1.1,.07,2,site.flag[i]);
        else box(-5.4,y(9),roof+3+.67*i,3.2,.07,.67,site.flag[i]);
      }
      if(high)box(-6.43,y(8.95),roof+4.15,.5,.13,.5,'#ffdc50');
    }
  }

  if(track.id==='shanghai') {
    const {box,tube,face}=frame(0);
    // Glazed galleries connecting the pit and the lantern roof.
    for(const x of [-70,145]) {
      for(const s of [-1,1]) {
        tube([x,s*18,0],[x,s*18,14],1.8,2.9,'#b32b36',16);
        box(x,s*22,12,17,11,7,red);
      }
      for(let i=0;i<32;i++){
        const rim=(j,z,scale=1)=>[x+scale*10*Math.cos(tau*j/32),scale*33*Math.sin(tau*j/32),z];
        for(const [z,z2,f,tint] of [[11.9,12.6,1.05,white],[12.6,17.8,1,'#305775'],[17.8,18.6,1.08,white]]){
          face(rim(i,z,f),rim(i+1,z,f),rim(i+1,z2,f),rim(i,z2,f),tint);
        }
        face(rim(i,11.9,1.05),rim(i+1,11.9,1.05),[x,0,11.9],[x,0,11.9],'#6c7784');
        face(rim(i,18.6,1.08),rim(i+1,18.6,1.08),[x,0,19],[x,0,19],white);
        tube(rim(i,12.5),rim(i,17.9),.1,.1,steel,5);
      }
    }
    for(let x=-55;x<=127;x+=14) {
      box(x,27,0,1,2,17,'#c32f39');
      tube([x,27,13],[x,10,18],.4,.24,white);
      tube([x,27,17],[x,10,18],.34,.34,white);
      tube([x,21,13.7],[x,21,17.5],4,5.6,x%3?'#c12630':'#e9a037',22);
      box(x,21,17.5,14.05,22,.36,white);
      box(x,10,17.25,14,.16,.61,red);
    }
    // Waterside pavilions behind the garages.
    box(30,-74,-1.2,238,83,.36,'#5395a2');
    for(let x=-60;x<130;x+=31) {
      box(x,-61,-2,20,17,7,'#42617b');
      box(x,-61,5,23,21,.46,white);
      box(x,-61,5.46,16,14,1.2,'#635949');
      box(x,-42,.1,4,22,.35,'#947d67');
    }
  }

  if(track.id==='monza'){
    // The Gran Premio course dips under the old north banking after Serraglio.
    const {box,face,tube}=frame(3240);
    const deck=(x,y,z=0)=>[x+.23*y+.002*y*y,y,7.2+.36*x-.0011*y*y+z];
    for(let y=-64;y<64;y+=4){
      face(deck(-6,y),deck(-6,y+4),deck(7,y+4),deck(7,y),'#97968e');
      face(deck(-6,y,-1),deck(-6,y+4,-1),deck(7,y+4,-1),deck(7,y,-1),'#46484a');
      for(const x of [-6,7]){
        face(deck(x,y,-1),deck(x,y+4,-1),deck(x,y+4),deck(x,y),'#b8b4a9');
        for(const z of [.35,.83])tube(deck(x,y,z),deck(x,y+4,z),.115,.115,steel,5);
        tube(deck(x,y),deck(x,y,1),.09,.09,navy,4);
      }
      if(Math.abs(y)>=24 && y%8===0)for(const x of [-4,4]){
        const top=deck(x,y,-.6);
        tube([top[0],y,-6],top,.87,1.15,'#a19c90',8);
      }
    }
    for(const side of [-1,1])box(1,side*22,-4,15,1.55,8.2,'#858681');
    const grid=frame(0);
    for(const y of [-16,16])grid.box(87,y,0,1.1,1.4,10,steel);
    grid.box(87,0,7.6,3.5,34,.6,'#9ba2a8');
    for(let i=0;i<3;i++)grid.box(85.1,11-i*11,8.1,.4,11,1.51,site.flag[i]);
    for(let i=0;i<11;i++)grid.tube([87,-16+i*3,8.2],[87,-13+i*3,10.3],.17,.17,white,5);
    grid.box(87,0,10.25,2,35,.26,steel);
    grid.box(73,-11,5.8,8,12,1.04,red);
    grid.box(73,-10,6.83,8,10,.89,'#557484');
    grid.tube([73,-5,5.8],[73,-5,6.89],3.94,4,red,20);
    grid.box(73,-4.95,6.75,7.6,6,.21,white);
  }

  if(track.id==='spielberg'){
    // Folded roof beside the grid and a steel sculpture on the infield.
    const grid=frame(0);
    for(let x=-96;x<168;x+=8){
      const wing=(u,v,h)=>[u,v,h+2.1*Math.sin((u+96)/264*Math.PI)];
      grid.face(wing(x,-35,15),wing(x+8,-35,15),wing(x+8,-12,11),wing(x,-12,11),white);
      grid.face(wing(x,-12,11),wing(x+8,-12,11),[x+8,-15,10],[x,-15,10],'#36475d');
      grid.tube([x,-25,9],wing(x,-35,15),.22,.13,steel);
    }
    const {tube,face}=frame(655);
    const p=(x,y,z)=>[x,y-47,z+3];
    const dirt=(i,r,z)=>p(r*Math.cos(i*tau/40),r*Math.sin(i*tau/40),z);
    for(let i=0;i<40;i++){
      face(dirt(i,21,-6),dirt(i+1,21,-6),dirt(i+1,11,0),dirt(i,11,0),'#71933f');
      face(dirt(i,11,0),dirt(i+1,11,0),p(0,0,0),p(0,0,0),'#86a94e');
    }
    const hoop=i=>p(0,8.2*Math.cos(i*tau/44),8.4+8.2*Math.sin(i*tau/44));
    for(let i=0;i<44;i++)tube(hoop(i),hoop(i+1),.6,.6,'#d2d6d8',7);
    const rust='#81382a';
    const limb=(a,c,r,s,color=rust)=>tube(p(...a),p(...c),r,s,color,9);
    limb([5,0,10.6],[2,0,10],.35,2.12);
    limb([2,0,10],[-3.2,0,7.2],2.12,2.75);
    limb([-3.2,0,7.2],[-5.6,0,5.75],2.75,1.58);
    limb([-5.6,0,5.75],[-7.5,0,4.8],1.58,.81);
    limb([-7.5,0,4.8],[-7.8,0,4.7],.81,.08);
    for(const s of [-1,1]){
      limb([-5.5,s,6],[-6.2,s*2.3,6.45],.48,.32);
      limb([-6.2,s*2.3,6.45],[-7.9,s*3.6,7.8],.32,.015);
      limb([3,s,10],[5.1,s*1.3,7.8],1,.51);
      limb([5.1,s*1.3,7.8],[8.6,s*1.5,9+s],.51,.22);
      limb([-3.1,s,7],[-2.6,s*1.4,3.6],1.16,.58);
      limb([-2.6,s*1.4,3.6],[-4.75+s,s*1.5,0],.58,.28);
    }
    limb([4,0,10.7],[7,.4,13],.24,.09);
    limb([7,.4,13],[8,1,12.1],.09,.28);
  }
  b.mesh(scene,solid);
}
