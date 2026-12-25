import {Color,Vector3} from 'three';
import {protection} from '../../src/circuits/barriers.js';
import {drawEventBridges} from './event-bridges.js';
import {drawAnderson,drawOverpass} from './overpass.js';
import {standBase,terraceGroups} from '../../src/circuits/trackside.js';
import {title,texture,gZone} from '../../model/parts/studio.js';
import {bowl,motorway} from './madring.js';
import {seated} from './landscape.js';
import {additions} from '../../src/circuits/calendar.js';
import {siteFrame,yasBanks} from '../../src/circuits/venue-sites.js';
import {yasTribune,cotaPark,saoPaulo,venueStructures} from './venue-structures.js';

const tau=Math.PI*2,white='#f6f5ec',red='#ed353a',steel='#a6b4bf',navy='#182945';
const sites={
  ...Object.fromEntries(additions.map(c=>[c.id,{
    name:({abudhabi:'YAS MARINA',melbourne:'ALBERT PARK',hungary:'HUNGARORING',vegas:'LAS VEGAS',austin:'COTA'})[c.id]??c.id.toUpperCase(),
    accent:c.theme,flag:[c.theme,white,navy]
  }])),
  shanghai:{name:'SHANGHAI',accent:'#d52b35',flag:[red,red,red]},
  monza:{name:'MONZA',accent:'#008e60',flag:['#008650',white,red]},
  spielberg:{name:'SPIELBERG',accent:'#285cb6',flag:[red,white,red]},
  silverstone:{name:'SILVERSTONE',accent:'#3377cd',flag:['#2357a1',white,red]},
  spa:{name:'SPA-FRANCORCHAMPS',accent:'#efc652',flag:['#131719','#f0d343',red]},
  interlagos:{name:'INTERLAGOS',accent:'#3aa65e',flag:['#249550','#efc542','#305caf']},
};
export const livery=id=>sites[id]?.accent??'#087aff';
export const venueName=id=>sites[id]?.name??'GZONE TRACK';
export function gantry(id){
  const site=sites[id]??{name:(id||'GZONE TRACK').toUpperCase(),accent:livery(id),flag:[navy,white,navy]};
  return texture(2048,256,(g,w,h)=>{
    const paint=c=>{g.fillStyle=c;g.fillRect(0,0,w,h);};
    const lettering=(color=white)=>{
      gZone(g,w/2,47,362,52,color,true);
      title(g,site.name,w/2,155,Math.min(1180,440+site.name.length*74),108,color,false);
    };
    if(['vegas','singapore','jeddah','miami'].includes(id)){
      const cyan='#32f0f4',pink='#ff619b',night=id!=='miami';
      const grad=g.createLinearGradient(0,0,w,h);
      grad.addColorStop(0,night?'#24144a':'#037b8d');grad.addColorStop(.5,night?'#0e1636':'#0a405e');
      grad.addColorStop(1,night?'#081c3d':'#007284');paint(grad);
      for(const side of [-1,1]){
        g.save();g.translate(side<0?w:0,0);g.scale(-side,1);
        for(let j=0;j<5;j++){
          g.strokeStyle=j%2||id==='jeddah'?cyan:pink;g.lineWidth=j===1?18:6;
          g.beginPath();g.moveTo(-10,108-j*31);
          g.bezierCurveTo(115,110-j*31,153,346-j*34,480,270-j*29);g.stroke();
        }
        g.restore();
      }
      lettering();return;
    }
    if(['bahrain','lusail','abudhabi'].includes(id)){
      paint('#f6f2e9');
      for(const side of [-1,1])for(let j=0;j<5;j++){
        const x=side>0?320-69*j:w-320+69*j;
        g.strokeStyle=j%2?site.accent:'#bf9154';g.lineWidth=28;
        g.beginPath();g.moveTo(x-side*122,-5);g.lineTo(x,128);g.lineTo(x-side*122,261);g.stroke();
      }
      lettering('#132942');return;
    }
    if(id==='suzuka'){
      paint('#faf8f4');lettering('#151d29');
      for(const x of [220,w-220]){
        g.fillStyle='#d51c38';g.beginPath();g.arc(x,128,106,0,tau);g.fill();
      }
      return;
    }
    paint(['monza','melbourne','montreal'].includes(id)?'#0b3632':'#101e31');
    lettering();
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
export function landmarks(scene,track,Batch,solid,loc,rng,spectatorMaterial,flags,walls) {
  const site=sites[track.id];
  if(!site)return;
  let b=new Batch();
  function frame(d){
    const q=typeof d==='number'?track.at(d):d;
    const scale=q.scale??1;
    const point=(x,y,z)=>loc(q,y*scale,z,x*scale);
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
  // Keep each stand and its crowd in a local bounding volume. The camera
  // and the much smaller mirrors can cull all the other corners at once.
  for(const {start,side,kind,rows} of terraceGroups(track)){
    const fans=new Batch();
    if(kind==='bowl'){
      bowl(track,rows,b,fans,loc,rng,flags);
      fans.mesh(scene,spectatorMaterial);
      b.mesh(scene,solid);b=new Batch();
      continue;
    }
    for(const {d,setback} of rows){
      const {point,face,box,tube}=frame(d);
      const y=v=>side*(setback+v);
      box(0,y(5),-6,16,10,8,'#75818c');
      for(let j=0;j<11;j++){
        const z=2+j*.56,offset=y(j*.9);
        box(0,offset,1.8,16,.93,z-1.55,track.id==='portimao'&&d>3400?'#bd302e':j%3?site.accent:navy);
        for(let x=-7.3;x<7.4;x+=.69) {
          if(rng()<.19)continue;
          seated(fans,(u,h)=>point(x+u,offset,z+.25+h),rng);
        }
      }
      const high=track.id==='shanghai',open=kind==='terrace' || track.id==='spielberg' && start<1000;
      const roof=high?13:open?8:kind==='raidillon'?14:11;
      for(const x of [-7,7]) {
        box(x,y(9),0,.23,.28,roof,steel);
        if(!open)tube([x,y(9),8],[x,y(.2),roof],.14,.085,white,4);
      }
      if(high) {
        // Radial membrane roofs on the auxiliary stands.
        const ring=(i,r,z)=>[r*Math.cos(i*tau/22),y(5+r*Math.sin(i*tau/22)),z+.45*Math.cos(i*tau/11)];
        tube([0,y(5),0],[0,y(5),15],.31,.18,steel);
        for(let i=0;i<22;i++)face(ring(i,.15,15),ring(i+1,.15,15),ring(i+1,8.8,12),ring(i,8.8,12),i%2?white:'#d5dae1');
      }else if(!open&&track.id==='bahrain'){
        // Twin tensioned peaks with a luminous leading edge.
        for(const x of [-4,4]){
          tube([x,y(7),8],[x,y(7),roof+3.2],.105,.067,steel);
          const corner=(i,r)=>[x+4*r*Math.sign(Math.cos((i+.5)*tau/4)),y(4.5+6.2*r*Math.sign(Math.sin((i+.5)*tau/4))),roof+(1-r)**2*2.6];
          for(let i=0;i<4;i++)for(const s of [0,.35,.65]){
            const u=s===0?.35:s===.35?.65:1;
            face(corner(i,s),corner(i+1,s),corner(i+1,u),corner(i,u),s<.4?'#e1d5ba':'#ffdf9b');
          }
        }
        box(0,y(-1.7),roof-.36,16,.16,.4,'#ffbe41');
      }else if(!open) {
        box(0,y(4.7),roof,16.1,12,.35,white);
        box(0,y(-1.35),roof-.22,16,.16,.5,site.accent);
        if(kind==='raidillon'||kind==='endurance'){
          const upper=kind==='raidillon';
          if(upper){
            box(0,y(6.25),8.86,16,6.2,.38,steel);
            box(0,y(6.25),9.24,16,6.15,3.75,'#344859');
            for(let i=-7;i<8;i+=2)box(i,y(3.1),9.32,.115,.22,3.65,steel);
          }
          for(let i=-8;i<8;i+=4){
            tube([i,y(-1.2),roof],[i+2,y(-1.2),roof-.84],.089,.089,steel,4);
            tube([i+2,y(-1.2),roof-.84],[i+4,y(-1.2),roof],.089,.089,steel,4);
          }
          box(0,y(-1.24),roof-.9,16,.19,.15,navy);
        }
      }
      if((d-start)%48===8 && flags) {
        box(-7,y(9),roof,.08,.08,5,white);
        flags.add((u,h,f)=>point(-7+u,y(9+f),roof+5+h),3.02,d);
      }
    }
    fans.mesh(scene,spectatorMaterial);
    b.mesh(scene,solid);
    b=new Batch();
  }

  if(track.id==='shanghai') {
    // The grandstand footprint has two cross-track projections, at its
    // ends. Each oval gallery sits on a pair of flared red piers.
    for(const d of [-41,318]) {
      const {box,tube,face}=frame(d),x=0;
      for(const y of [19.7,-32]) {
        tube([0,y,0],[0,y,16.4],1.67,2.9,'#b32b36',16);
        box(0,y,14.26,17,10,6.67,red);
      }
      for(let i=0;i<32;i++){
        const rim=(j,z,scale=1)=>[x+scale*14.24*Math.cos(tau*j/32),-18+scale*52*Math.sin(tau*j/32),z];
        for(const [z,z2,f,tint] of [[14.6,15.47,1.05,white],[15.47,20.8,1,'#3a5667'],[20.8,21.6,1.055,white]]){
          face(rim(i,z,f),rim(i+1,z,f),rim(i+1,z2,f),rim(i,z2,f),tint);
        }
        face(rim(i,14.6,1.05),rim(i+1,14.6,1.05),[0,-18,14.6],[0,-18,14.6],'#606b71');
        face(rim(i,21.6,1.055),rim(i+1,21.6,1.055),[0,-18,22.14],[0,-18,22.14],white);
        for(const z of [16.92,18.65])tube(rim(i,z),rim(i+1,z),.067,.067,steel,4);
        for(const k of [0,.5])tube(rim(i+k,15.45),rim(i+k,20.84),.075,.075,steel,5);
      }
    }
    const {box}=frame(0);
    // Waterside pavilions behind the garages.
    box(137,-100,-1.2,315,79,.36,'#5395a2');
    for(let x=5;x<289;x+=31) {
      box(x,-80,-2,20,17,7,'#42617b');
      box(x,-80,5,23,21,.46,white);
      box(x,-80,5.46,16,14,1.2,'#635949');
      box(x,-65,.1,4,22,.35,'#947d67');
    }
  }

  if(track.id==='monza'){
    // The Gran Premio course dips under the old north banking after Serraglio.
    const {box,face,tube}=frame(3240+track.surveyShift);
    const deck=(x,y,z=0)=>[x+.23*y+.002*y*y,y,7.98+.36*x-.0011*y*y+z];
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
    // Taper the spandrels to the opening below the North banking.
    // Follow the deck's banking and skew at both mouths.
    for(const side of [-1,1]){
      const end=Math.max(9.5,protection(track,3240+track.surveyShift,side).width+1.44);
      for(const x of [-6,7]){
        const edge=(y,f)=>[deck(x,y)[0],y,deck(x,y,-1)[2]-f];
        for(let i=0;i<9;i++){
          const off=j=>side*(end-2.15*(1-Math.cos(Math.PI*j/18)));
          const drop=j=>1.85*(1-Math.sin(Math.PI*j/18));
          face(edge(off(i),0),edge(off(i+1),0),edge(off(i+1),drop(i+1)),edge(off(i),drop(i)),'#8b8b82');
        }
        const p=edge(side*end,0),u=edge(side*(end+14),0);
        face(p,u,[u[0],u[1],-5],[p[0],p[1],-5],'#89867c');
      }
      const a=deck(-6,side*end,-1),r=deck(7,side*end,-1);
      face(a,r,[r[0],r[1],-5],[a[0],a[1],-5],'#46423e');
    }
    const grid=frame(0);
    for(const y of [-13,16])grid.box(87,y,0,1.1,1.4,10,steel);
    grid.box(87,0,7.6,3.5,34,.6,'#9ba2a8');
    for(let i=0;i<3;i++)grid.box(85.1,11-i*11,8.1,.4,11,1.51,site.flag[i]);
    for(let i=0;i<11;i++)grid.tube([87,-16+i*3,8.2],[87,-13+i*3,10.3],.17,.17,white,5);
    grid.box(87,0,10.25,2,35,.26,steel);
    // Monza's podium is reached on a steel walkway over the pit lane.
    // Anchor the pier at the divider and keep the cantilever above traffic.
    const podium=frame(73);
    podium.box(0,-12.86,-.15,1.9,.83,6.62,'#687780');
    podium.box(0,-18.7,6.29,3.5,24.6,.45,steel);
    for(const x of [-1.56,1.56]){
      podium.tube([x*.45,-12.86,4.55],[x,-6.4,6.32],.17,.10,'#495967',6);
      podium.tube([x*.45,-12.86,4.55],[x,-18,6.32],.17,.1,'#495967',6);
      podium.box(x,-20,6.76,.07,21.4,.83,'#597887');
      podium.box(x,-20,7.63,.08,21.4,.068,white);
      for(let y=-30;y<=-10;y+=2)podium.box(x,y,6.72,.08,.09,.97,steel);
    }
    const rim=(i,h,r=3.64)=>[r*Math.cos(i*tau/32),-6.5+r*Math.sin(i*tau/32),h];
    for(let i=0;i<32;i++){
      podium.face([0,-6.5,6.82],rim(i,6.82),rim(i+1,6.82),[0,-6.5,6.82],white);
      podium.face([0,-6.5,6.16],rim(i,6.16),rim(i+1,6.16),[0,-6.5,6.16],navy);
      podium.face(rim(i,6.16),rim(i+1,6.16),rim(i+1,6.82),rim(i,6.82),red);
      if(i<22||i>=26){
        for(const h of [7.19,7.7])podium.tube(rim(i,h),rim(i+1,h),.037,.037,steel,4);
        if(i%2===0)podium.tube(rim(i,6.8),rim(i,7.72),.043,.043,steel,4);
      }
    }
  }

  if(track.id==='spielberg'){
    // The folded pit canopy is part of pitHall, on the local grade.
    const {tube,face}=frame(655+track.surveyShift);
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
  if(track.id==='spa'){
    // The old downhill pit lane between La Source and Eau Rouge. Follow
    // the grade with short bays so the far end cannot float above the dip.
    for(let d=522;d<890;d+=16){
      const setback=standBase(track,d,-1);
      if(!setback)continue;
      const {box,face}=frame(d),y=-setback;
      box(0,y-2.9,-4,16,8.4,9,'#8e999c');
      box(0,y+1.4,.04,15.42,.17,3.42,'#293342');
      box(0,y+1.4,3.57,16,.43,.59,'#db3730');
      for(let x=-7.5;x<8;x+=4)box(x,y+1.52,0,.38,.29,4,white);
      box(0,y-2,4.86,16,10.4,.32,white);
      for(let x=-7.2;x<8;x+=1.6)box(x,y+2.75,5.11,.08,.09,1.07,steel);
      box(0,y+2.75,6.12,16,.08,.09,navy);
      if(d%32===10){
        box(0,y-2,5.21,14,5.19,1.92,'#456076');
        face([-7.5,y-5,7.08],[7.5,y-5,7.08],[7.5,y+2,7.42],[-7.5,y+2,7.42],white);
      }
    }
  }

  if(track.id==='silverstone'){
    // Low brick and glass bays of the old National pit straight, on
    // the opposite side of the circuit from the Wing.
    for(let d=2656;d<=2930;d+=16){
      const setback=standBase(track,d,-1);
      if(!setback)continue;
      const {box}=frame(d),y=-setback;
      box(0,y-4.9,-2,16,10,8.36,'#947f72');
      box(0,y+.2,.04,15.4,.28,3.35,'#43494f');
      box(0,y+.42,3.39,16,1.26,.42,white);
      box(0,y+.17,3.95,15.86,.26,1.88,'#36475c');
      for(let x=-7.8;x<8;x+=4)box(x,y+.41,0,.23,.2,5.94,steel);
      box(0,y-4.8,6.34,16,12.66,.37,'#dadcdb');
    }
    // Articulated roof of the Wing beside the Hamilton Straight.
    // Asymmetric folds and exposed steel ties share the garage station.
    const knots=[[-20,12.2],[15,15.6],[36,12.8],[87,17.8],[108,13.1],[153,19.5],
      [174,12.4],[221,20.5],[241,14.6],[288,22.4],[306,13.5],[352,25.9]];
    const p=(x,y,z)=>loc(track.at(x),y,z);
    const quad=(a,c,d,e,tint)=>b.quad(p(...a),p(...c),p(...d),p(...e),tint);
    for(let j=1;j<knots.length;j++){
      const [a,h]=knots[j-1],[c,k]=knots[j];
      const count=Math.ceil((c-a)/3.4);
      const vertex=(i,y,s,t=0)=>[a+(c-a)*i/count,y,h+(k-h)*i/count+s+t];
      for(let i=0;i<count;i++){
        const u=(y,z)=>vertex(i,y,z),v=(y,z)=>vertex(i+1,y,z);
        quad(u(-41,2),v(-41,2),v(-14.5,.2),u(-14.5,.2),j%2?'#a3b4c2':white);
        quad(u(-14.5,.2),v(-14.5,.2),v(-14.5,-.39),u(-14.5,-.39),'#cad2da');
        quad(u(-14.5,-.39),v(-14.5,-.39),v(-19.8,-.83),u(-19.8,-.83),'#2f3a46');
        const A=u(-19.8,-.83),B=v(-19.8,-.83);
        quad([A[0],-19.8,9.3],[B[0],-19.8,9.3],B,A,i%2?'#405d74':'#4c6b84');
        quad([A[0],-19.72,9.3],[A[0]+.12,-19.72,9.3],[A[0]+.12,-19.72,A[2]],A,steel);
        if(i%2===0){
          const {tube}=frame(A[0]);
          tube([0,-22.7,8.8],[0,-14.5,A[2]+.6],.13,.1,steel,5);
        }
      }
    }
    // Glass link across the straight to the hotel. Eighty metres end to end.
    const {box,tube}=frame(108);
    box(0,0,11.36,5,80,.62,'#72828e');
    box(0,0,12,4.45,80,3.75,'#354c62');
    box(0,0,15.77,5.3,80,.42,white);
    for(let y=-40;y<40;y+=2.5){
      box(-2.26,y+1.2,12,.17,2.35,3.64,y%5?'#496b83':'#4c718c');
      tube([-2.46,y,12],[-2.46,y+2.5,15.8],.095,.095,'#839aad',5);
    }
    for(const y of [-29,17])box(0,y,0,1.2,1.2,11.5,steel);
    box(21,49,-2,122,20,21,'#838a90');
    for(let k=0;k<5;k++){
      box(21,38.75,4+k*3,122,.65,2.6,'#374b59');
      box(21,38.4,4+k*3,122,1,.22,white);
      for(let x=-40;x<82;x+=4)box(x,38.35,4+k*3,.19,.5,2.95,steel);
    }
  }

  if(track.id==='interlagos'){
    saoPaulo(track,frame);
    // Flags high on the outside of the uphill approach.
    const {tube,face}=frame(182);
    tube([0,-31,-6],[0,-31,23.2],.25,.083,steel,9);
    const flag=(u,v,t=0)=>[-u*9.4,-30.8+1.05*Math.sin(7*u)*u+t,22.95-5.85*v-.51*u];
    for(let i=0;i<24;i++){
      const a=i/24,c=(i+1)/24;
      face(flag(a,0),flag(c,0),flag(c,1),flag(a,1),'#168954');
      const gap=x=>Math.abs(x-.5)*.88+.068;
      face(flag(a,gap(a),.036),flag(c,gap(c),.036),flag(c,1-gap(c),.036),flag(a,1-gap(a),.036),'#efd655');
      const disc=x=>flag(.5+.126*Math.cos(x*tau),.5+.2*Math.sin(x*tau),.095);
      face(flag(.5,.5,.095),disc(a),disc(c),flag(.5,.5,.095),'#164991');
    }
  }
  // Structures that span the racing surface follow surveyed stations.
  // Use the same frame for every joint, including grade and crossfall.
  if(track.tunnel){
    const [a,c]=track.tunnel;
    for(let d=a;d<c;d+=4){
      const h=Math.min(c,d+4),q=track.at(d),r=track.at(h);
      const join=(y,z,l,w,color)=>b.quad(loc(q,y,z),loc(r,y,z),loc(r,l,w),loc(q,l,w),color);
      join(-15,6.4,15,6.4,'#372f2b');
      // Portier to the chicane runs south-west. The coastal openings are
      // on the driver's left, and the uphill wall is on the right.
      // Recess a narrow service walk outside the rails, keeping the
      // larger hotel terrace above the arcade.
      join(-9.24,-.3,-9.24,6.4,(d-a)%8===0?'#917561':'#987c64');
      join(-9.21,.37,-9.21,1.54,'#424e59');
      join(-9.21,1.54,-9.21,1.76,'#ede1aa');
      join(-9.13,4.75,-9.13,4.98,'#343d49');
      join(-9.13,4.98,-8.52,5.01,'#586271');
      join(-8.52,5.01,-7,6.39,'#414b56');
      if(c-d>42)join(9.48,4.9,9.48,6.4,steel);
      else {
        // Open, sunlit end of the arcade. Recessed lintel and diagonal braces.
        join(9.48,5.84,9.48,6.4,'#f9ebcf');
        if((d-a)%16===0)frame(d).tube([0,9.42,3.9],[2.65,9.42,5.92],.23,.23,white,5);
      }
      join(9.48,-.65,9.48,1.07,'#b4bbc0');
      join(-15,6.42,15,6.42,'#c7c0b2');
      if(d===a||h===c){
        const p=d===a?q:r;
        const fascia=(y1,y2,z1,z2,tint)=>b.quad(loc(p,y1,z1),loc(p,y2,z1),loc(p,y2,z2),loc(p,y1,z2),tint);
        fascia(-15,15,5.76,6.43,steel);
        fascia(-15,15,5.62,5.76,'#384854');
        for(let i=0;i<15;i++)fascia(-15+i*2,-14+i*2,5.56,5.62,white);
      }
      if(d<a+135){
        // The hotel terraces sit above the span, clear of traffic below.
        for(let level=0;level<5;level++){
          const z=6.46+level*3.4,w=12.7-level*.8;
          join(w,z,w,z+2.98,'#44677d');
          join(w,z+2.97,w+1,z+2.98,'#dfdace');
          join(w+1,z+2.98,w+1,z+3.4,white);
          join(w+1,z+3.4,w-.85,z+3.4,'#d7d3cd');
          join(-13,z,-13,z+2.98,'#435d6e');
          join(-13,z+2.98,-13,z+3.4,'#d7d3cd');
          if(level===4)join(-13,z+3.4,w-.85,z+3.4,'#c3bfb5');
          if((d-a)%8===0)frame(d).box(0,w+.03,z,.24,.18,3,white);
          // Close the hotel terraces at both ends of the covered street.
          if(d===a||h>=a+135){
            const end=d===a?q:r;
            const cap=(x,y,u,v,color)=>b.quad(loc(end,x,u),loc(end,y,u),loc(end,y,v),loc(end,x,v),color);
            cap(-13,w,z,z+2.97,'#476078');
            cap(-13,w+1,z+2.97,z+3.4,white);
            for(let i=-13;i<w;i+=2.6)cap(i,i+.14,z,z+2.97,'#b9bfbe');
          }
        }
      }
      for(const side of [-1,1]){
        // Paired strip lights in suspended channels. Segment breaks follow
        // the cross-beams so no beam passes through a luminaire.
        join(side*4.45,5.88,side*5.24,5.88,'#485663');
        join(side*4.45,5.88,side*4.45,6.34,'#2e3641');
        join(side*5.24,5.88,side*5.24,6.34,'#2e3641');
        for(const y of [4.55,4.9]){
          const u=side*y,v=side*(y+.2),z=5.85;
          b.quad(loc(q,u,z,.13),loc(r,u,z,-.13),loc(r,v,z,-.13),loc(q,v,z,.13),'#ffe0a7');
        }
        join(side*1.27,6.31,side*1.46,6.31,'#56616d');
        if((d-a)%16===0)frame(d).box(0,side*9.42,0,.72,.86,6.4,steel);
      }
      if((d-a)%8===0)frame(d).box(0,0,5.95,.24,19.4,.28,'#393d45');
    }
  }
  if(track.id==='bahrain'){
    for(const num of [2,10]){
      const t=track.turns[num-1],{tube}=frame(t.apex);
      const y=t.side*(track.halfWidth(t.apex)+1.61);
      tube([0,y,0],[0,y,.13],.16,.13,navy,8);
      for(let j=0;j<5;j++)tube([0,y,.12+j*.186],[0,y,.306+j*.186],.071,.071,j%2?white:'#ff4829',8);
    }
  }
  if(track.bridge){
    const [low,high]=track.bridge;
    // The two centre lines cross at an oblique angle. Set the abutments
    // back from the *lower* Armco, independently of the upper road.
    for(let d=high-46;d<high+46;d+=2){
      const q=track.at(d),r=track.at(d+2);
      const girder=(u,z,v,h,col)=>b.quad(loc(q,u,z),loc(r,u,z),loc(r,v,h),loc(q,v,h),col);
      girder(-14,-.79,14,-.79,'#6a7480');
      for(let j=-12;j<=12;j+=3){
        girder(j,-.78,j,-1.29,'#434d58');
        girder(j-.24,-1.29,j+.24,-1.29,'#515966');
      }
      for(const s of [-1,1]){
        const y=s*14;
        girder(y,-1.62,y,.28,'#1954a5');
        girder(y,.28,y,.46,'#e4e6e3');
        girder(y,-1.6,y-s*.86,-1.6,'#51535d');
        girder(y+s*.012,-1.38,y+s*.012,-1.28,'#81c6f1');
        girder(y,.46,y-s*2.4,.04,'#b6babb');
        if((d-high)%4===0)frame(d).box(0,y,-1.67,.09,.18,2.1,'#0e4188');
      }
    }
    const top=track.at(high);
    for(let d=low-42;d<low+42;d+=2){
      const q=track.at(d),r=track.at(d+2);
      for(const side of [-1,1]){
        const pier=a=>{
          const y=side*(protection(track,a.d,side).width+1.92);
          const p=loc(a,y),x=(p[0]-top.x)*top.c-(p[2]+top.y)*top.s;
          const t=track.at(high+x);
          const taper=Math.min(1,Math.max(0,(42-Math.abs(a.d-low))/14));
          return h=>[p[0],a.z-1+(t.z-a.z-.29)*h*taper,p[2]];
        };
        const l=pier(q),u=pier(r);
        b.quad(l(0),u(0),u(1),l(1),'#8d9395');
        b.quad(l(.84),u(.84),u(1),l(1),'#555f69');
      }
    }
  }
  const fascia=new Batch();
  drawEventBridges(track,frame,fascia);
  fascia.mesh(scene,walls);
  const anchor=siteFrame(track);
  if(anchor){
    const spectators=new Batch();
    venueStructures(track.id,frame(anchor),spectators,rng);
    spectators.mesh(scene,spectatorMaterial);
    b.mesh(scene,solid);
    b=new Batch();
  }
  if(track.id==='abudhabi')for(const [id,lon,lat,rows] of yasBanks){
    const fans=new Batch();
    yasTribune(frame(siteFrame(track,[id,lon,lat])),rows,fans,rng);
    fans.mesh(scene,spectatorMaterial);
    b.mesh(scene,solid);
    b=new Batch();
  }
  if(track.id==='baku'){
    for(let d=2080;d<2320;d+=8){
      const {box}=frame(d+track.surveyShift);
      for(let j=0;j<5;j++)box(0,11.4+j*.78,-1,8,.8,3.8+j*.62,j%2?'#134168':'#72aac4');
      box(0,14.75,4.9,8,.22,.64,'#d3e5ed');
    }
  }
  if(track.id==='madrid')motorway(track,b,frame,loc);
  if(track.id==='austin')cotaPark(track,frame);
  if(track.anderson)drawAnderson(track,frame);
  for(const deck of track.decks??[])drawOverpass(track,deck,frame);
  b.mesh(scene,solid);
}
