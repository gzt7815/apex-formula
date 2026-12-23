import {Color,IcosahedronGeometry} from 'three';
import {saoPauloFrames,outerStadium,stadiumSeating,hotelWings,hotelLink} from '../../src/circuits/venue-sites.js';
import {fromWGS84} from '../../src/circuits/relief.js';
import {seated} from './landscape.js';

const white='#f6f7f3',navy='#192a47',metal='#b7c6d3',red='#e52c39',tau=Math.PI*2;
const lerp=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
const point=(p,z)=>[...p,z];

function sakhir({tube,box}){
  tube([0,0,-6],[0,0,44],9,10,navy,28);
  for(let i=0;i<8;i++){
    const z=8+i*4.4;
    tube([0,0,z],[0,0,z+1.7],17,12,white,32);
    tube([0,0,z+1.7],[0,0,z+4.26],11.9,12.7,i%2?'#94acc8':'#536e91',32);
    tube([0,0,z-.34],[0,0,z],17,17,'#2556ff',32);
    tube([0,0,z+.1],[0,0,z+.51],17.15,16.25,'#527dff',32);
    tube([0,0,z+1.67],[0,0,z+1.78],12.6,12.6,'#fff3d6',32);
  }
  for(let i=0;i<12;i++){
    const a=i*tau/12;
    tube([Math.cos(a)*14,Math.sin(a)*14,-5],[Math.cos(a)*14,Math.sin(a)*14,8],.52,.64,metal);
  }
  tube([0,0,43.5],[0,0,45],16.5,15,white,32);
  tube([0,0,45],[0,0,55],.31,.17,metal);
  box(1.5,0,52,3,.05,2.1,red);
  box(.44,0,52,.86,.07,2.1,white);
}

function tower({box,tube}){
  // The observation deck is below the red, cantilevered canopy.
  box(0,2,67,17,11,2,navy);
  box(0,2,69,17,11,.5,white);
  box(0,2,69.5,16,10.5,1.35,'#8ca3c4');
  for(const sign of [-1,1]){
    const chord=(dir,j)=>[dir*(5.8-j*.17),sign*(4-j*.085),j*4.8];
    for(const dir of [-1,1]){
      tube(chord(dir,-1),chord(dir,14),.69,.36,white,6);
      for(let j=0;j<14;j++)tube(chord(dir,j),chord(-dir,j+1),.21,.21,metal,5);
    }
    for(let j=0;j<14;j++)tube(chord(-1,j),chord(1,j),.18,.18,metal,5);
  }
  for(let i=-9;i<=9;i++){
    const x=i*.61;
    tube([x,-6,-5],[x,-6,60],.225,.23,red,5);
    const curve=a=>[x,-6+16*(1-Math.cos(a)),60+16*Math.sin(a)];
    for(let j=0;j<12;j++)tube(curve(j*tau/48),curve((j+1)*tau/48),.23,.23,red,5);
  }
}
function wheel({tube,box},flyer){
  const n=flyer?28:40,r=flyer?75:23,h=flyer?90:27;
  const rim=(a,y=0,radius=r)=>[radius*Math.cos(a),y,h+radius*Math.sin(a)];
  const accent=flyer?'#66d4ff':'#ee3849';
  for(const y of [-1.55,1.55])for(let i=0;i<2*n;i++){
    const a=tau*i/(2*n),b=tau*(i+1)/(2*n);
    tube(rim(a,y),rim(b,y),.35,.35,flyer?'#b8edff':white,5);
    tube(rim(a,y),rim(b,-y),.13,.13,metal,4);
    if(i%2===0)tube([0,y*3,h],rim(a,-y),flyer?.1:.067,flyer?.1:.067,metal,4);
  }
  for(let i=0;i<n;i++){
    const [x,,z]=rim(tau*i/n);
    const w=flyer?4.3:1.14;
    const paint=flyer?'#f9f2dd':[red,'#ffb81e','#338aca','#4ab676'][i%4];
    tube([x,-w,z],[x,w,z],flyer?2.1:.94,flyer?2.1:.94,flyer?'#6eabc8':paint,10);
    for(const side of [-1,1])tube([x,side*w,z],[x,side*w*1.04,z],flyer?2.23:1,flyer?2.23:1,paint,10);
    if(!flyer)box(x,0,z+.13,1.92,1.95,.71,'#34536c');
  }
  for(const sign of [-1,1])for(const y of [-1,1]){
    tube([sign*r*.48,y*(flyer?7:5),-4],[0,4*y,h],flyer?1.7:.85,flyer?1:.65,white);
  }
  tube([0,-5,h],[0,5,h],r*.072,r*.072,accent,20);
  for(const s of [-1,1])tube([0,5*s,h],[0,5.25*s,h],r*.05,r*.05,white,16);
}

function sphere({tube,face}){
  // An original luminous ribbon pattern laid on the curved surface.
  const rings=30,sides=64,r=78.6,base=33.2;
  const theta=j=>-.53+2.10*j/rings;
  const shell=(i,j)=>[r*Math.cos(theta(j))*Math.cos(tau*i/sides),
    r*Math.cos(theta(j))*Math.sin(tau*i/sides),base+r*Math.sin(theta(j))];
  for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
    const phase=j*.62+2.7*Math.cos(i*tau*3/sides+j*.09);
    const tint=new Color().setHSL(.64+.095*Math.cos(phase*.5),.82,.1+.23*(1+Math.sin(phase)));
    face(shell(i,j),shell(i+1,j),shell(i+1,j+1),shell(i,j+1),tint);
  }
  tube([0,0,-7],[0,0,5],73,72,'#1f2641',48);
}

function biosphere({tube,box}){
  const geo=new IcosahedronGeometry(37.7,4),a=geo.getAttribute('position');
  const edges=new Set();
  function vertex(i){return [a.getX(i),a.getY(i),a.getZ(i)+24.3];}
  for(let j=0;j<a.count;j+=3)for(let k=0;k<3;k++){
    const p=vertex(j+k),q=vertex(j+(k+1)%3);
    const hash=[p.join(','),q.join(',')].sort().join('/');
    if(edges.has(hash)||Math.max(p[2],q[2])<0)continue;
    edges.add(hash);tube(p,q,.29,.29,'#edf1f5',4);
  }
  geo.dispose();
  box(1,0,-6,26,22,24,'#8298a2');
  for(let i=0;i<4;i++)box(1,0,4.7*i+2,28,24,.8,white);
  box(5,0,18,13,16,8,'#536d7e');
  box(5,0,26,15,18,1.2,white);
}

// The stadium walls follow their footprint. The open roof spans the
// seating bowl and its four cable fans stay inside its corners.
function hardRock({face,tube}){
  const corner=(i,h,s=1)=>point(outerStadium[(i+outerStadium.length)%outerStadium.length].map(x=>x*s),h);
  for(let i=0;i<outerStadium.length;i++){
    const wall=(z,top,tint,s)=>face(corner(i,z,s),corner(i+1,z,s),corner(i+1,top,s),corner(i,top,s),tint);
    wall(-5,35,'#384956',.95);
    for(let j=0;j<5;j++){
      wall(j*7+1.5,j*7+4.8,j===3?'#06848c':'#697d86',.953);
      wall(j*7+4.8,j*7+5.5,j===3?'#f87c38':white,.953);
    }
    const a=corner(i,0,.96),b=corner(i+1,0,.96);
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/7);
    for(let j=0;j<n;j++){
      const p=lerp(a,b,j/n);
      tube(p,[p[0],p[1],41],.64,.55,metal,4);
      const t=(f,z,s)=>lerp(corner(i,z,s),corner(i+1,z,s),f/n);
      face(t(j,42,1),t(j+1,42,1),t(j+1,49,.49),t(j,49,.49),j%3?'#f6fafb':'#d4dfe8');
      face(t(j,40,1),t(j+1,40,1),t(j+1,47,.49),t(j,47,.49),'#8799a5');
      tube(t(j,42,1),t(j,49,.49),.26,.24,metal,4);
    }
    wall(39.3,42.2,white,1);
    wall(41.2,41.67,'#1e9397',1.002);
  }
  for(const i of [0,4,5,9]){
    const peak=corner(i,92,.88);
    tube(corner(i,-5,.87),peak,1.35,.82,white,8);
    for(const j of [i-1,i,i+1])for(const s of [.53,.93])
      tube(peak,corner(j,42+(1-s)*14,s),.25,.25,white,4);
    tube(peak,corner(i,94,.88),.62,.45,red,6);
  }
}

function estadio({face,point:world,tube},fans,rng){
  for(const bank of stadiumSeating)for(let i=0;i<bank.length-1;i++){
    const at=(u,v,z)=>point(lerp(lerp(...bank[i],v),lerp(...bank[i+1],v),u),z);
    const rail=(v,low,high,tint)=>face(at(0,v,low),at(1,v,low),at(1,v,high),at(0,v,high),tint);
    rail(0,-5,2.7,'#363f4c');rail(0,1.8,2.7,'#14867c');
    rail(1,-6,20.6,'#687987');rail(1,19.5,21.1,'#e8ebed');
    for(const k of [0,1])face(at(k,0,-5),at(k,1,-5),at(k,1,19.5),at(k,0,2.7),'#536274');
    const rows=26;
    for(let j=0;j<rows;j++){
      const v=j/rows,high=2.7+j*.65;
      const a=at(0,v,high),b=at(1,v,high);
      const distance=Math.hypot(b[0]-a[0],b[1]-a[1]);
      face(a,b,at(1,v+1/rows,high+.65),at(0,v+1/rows,high+.65),
        j===12||j===24?'#8c9aa3':j<12?'#196661':'#3b546e');
      if(j===12||j===24)continue;
      const sections=Math.max(1,Math.round(distance/15));
      // Break up the two tiers with shared stairs and dark entrance tunnels.
      for(let k=1;k<sections;k++){
        const u=k/sections,t=(j>=10&&j<12?2.03:.73)/distance;
        face(at(u-t,v,high+.04),at(u+t,v,high+.04),at(u+t,v+1/rows,high+.69),
          at(u-t,v+1/rows,high+.69),j>=10&&j<12?'#172a3c':'#c8cbd0');
      }
      for(let n=1;n<distance-.62;n+=.81){
        const t=n/distance*sections;
        if(Math.abs(t-Math.round(t))*distance/sections<(j>=10&&j<12?2.2:.81)||rng()<.087)continue;
        seated(fans,(x,z)=>world(...at((n+x)/distance,v,high+.1+z)),rng);
      }
    }
    tube(at(0,.99,21),at(1,.99,21),.19,.2,white,5);
    const span=Math.hypot(...at(0,1,0).map((v,i)=>at(1,1,0)[i]-v));
    for(let k=7;k<span-4;k+=16){
      const f=(u,h)=>at((k+u)/span,1,h+.21*Math.sin(2*u));
      tube(f(0,20.9),f(0,25.1),.075,.05,metal,5);
      for(const [i,c] of ['#057951',white,'#dc2838'].entries())
        face(f(i,23.2),f(i+1,23.2),f(i+1,25),f(i,25),c);
    }
    if(i===0||i===3){
      const a=at(.77,1,20);
      tube(a,[a[0],a[1],35],.43,.32,metal,6);
      for(let j=0;j<3;j++)railLight(a,j);
    }
    function railLight([x,y],j){
      const z=33+j;
      face([x-3,y,z],[x+3,y,z],[x+3,y,z+.84],[x-3,y,z+.84],'#fdf4d9');
    }
  }
}

function yasHotel({face,tube}){
  const facade=(ring,lo,hi,paint)=>{
    let a=ring.at(-1);
    for(const b of ring){
      face(point(a,lo),point(b,lo),point(b,hi),point(a,hi),paint);
      a=b;
    }
  };
  for(const [wing,shape] of hotelWings.entries()){
    const floors=wing?9:8;
    facade(shape,-7,5,'#28495f');
    for(let i=0;i<floors;i++){
      const h=5+3.55*i;
      facade(shape,h,h+2.9,i%3?'#385670':'#527993');
      facade(shape,h+2.9,h+3.55,i%2?'#d2d1ec':'#b7bcc9');
    }
  }
  facade(hotelLink,8.8,10,'#242e4e');facade(hotelLink,10,17.5,'#446687');
  facade(hotelLink,17.5,18.6,'#dcd9eb');
  for(const h of [8.8,18.6]){
    for(let i=0;i<hotelLink.length;i++)face([0,0,h],point(hotelLink[i],h),
      point(hotelLink[(i+1)%hotelLink.length],h),[0,0,h],h>10?metal:'#2e4054');
  }
  for(let j=-2;j<=2;j++){
    const x=j*6.6;
    tube([x,-14+x*.19,8.62],[x,14+x*.19,8.62],.14,.14,'#dce9ff',4);
  }
  // The two rounded wings meet above the track. Vary the span and crown
  // of each rib, then connect the ribs with a continuous diamond lattice.
  function shell(rows){
    const across=12;
    const rim=(i,j)=>{
      const [x,y,dx,dy,z,crest]=rows[i];
      const a=Math.PI*j/across,u=Math.cos(a);
      return [x+dx*u,y+dy*u,z+crest*Math.sin(a)];
    };
    for(let i=1;i<rows.length;i++)for(let j=0;j<across;j++){
      const a=rim(i-1,j),b=rim(i,j),c=rim(i,j+1),d=rim(i-1,j+1);
      const k=.5+.5*Math.cos(.69*i-.47*j);
      const tint=new Color().setHSL(.49+.069*k,.72,.28+.21*k);
      face(a,b,c,d,tint);
      const colour=k>.62?'#c2f9fa':'#58dddd';
      tube(a,c,.105,.105,colour,4);tube(b,d,.105,.105,colour,4);
      if(j===0)tube(a,b,.23,.23,white,5);
      if(j===across-1)tube(c,d,.23,.23,white,5);
    }
  }
  const rows=[];
  for(let i=0;i<=28;i++){
    const t=i/28,x=-154+184*t;
    const belly=Math.sqrt(Math.max(.002,1-((t-.5)*2)**2));
    const v=Math.min(1,Math.max(0,(t-.56)/.34));
    rows.push([x,-21+25*t,0,3+25*belly,10+5*v,11+25*belly-11*v]);
  }
  shell(rows);
  const east=[];
  for(let i=0;i<=22;i++){
    const t=i/22,belly=Math.sqrt(Math.max(.004,1-(t*2-1)**2));
    east.push([42-16*t,-66+146*t,3+20*belly,2.3,12,9+31*belly]);
  }
  shell(east);
}

export function venueStructures(id,frame,fans,rng){
  if(id==='bahrain')sakhir(frame);
  if(id==='portimao')torreVip(frame);
  if(id==='suzuka'||id==='singapore')wheel(frame,id==='singapore');
  if(id==='vegas')sphere(frame);
  if(id==='montreal')biosphere(frame);
  if(id==='miami')hardRock(frame);
  if(id==='mexico')estadio(frame,fans,rng);
  if(id==='austin')tower(frame);
  if(id==='abudhabi')yasHotel(frame);
}


// The lift and footprint are tied to mapped park structures. The skyline
// is a distant silhouette, with no moving trains or ride simulation.
export function cotaPark(track,frame){
  const {x,y}=fromWGS84(track,-97.644982,30.133116);
  const {c,s,scale}=track.geo;
  const {tube,box}=frame({x,y,c,s:-s,z:track.at(track.turns[19].apex).z,scale});
  const rails=[[-52,10,6],[-26,10,6],[15,-22,37],[20,-25,39],[26,-26,39],[31,-23,39],
    [32,-21,39],[31,-15,39],[30,-12,36],[29,-10,9],[26,-6,3],[24,-2,1],
    [22,7,1],[20,22,6],[16,32,14],[12,34,16],[5,35,15],[-7,30,6],[-23,28,6],
    [-35,27,17],[-41,26,20],[-49,24,18],[-55,20,12],[-57,14,8],[-52,10,6]];
  const dark='#4d5058';
  box(-38,10,-4,31,9,10,'#a4adb4');box(-38,10,10,32,10,.57,red);
  for(let i=1;i<rails.length;i++){
    const a=rails[i-1],b=rails[i],n=Math.ceil(Math.hypot(...b.map((v,j)=>v-a[j]))/8);
    for(let j=1;j<=n;j++){
      const p=lerp(a,b,(j-1)/n),q=lerp(a,b,j/n);
      const [x,y,z]=q;
      if(z>3&&j%2===n%2){
        const w=z>21?4:2.4;
        for(const sign of [-1,1])tube(q,[x+sign*w,y+sign*w,-7],.42,.65,dark,5);
        if(z>21)tube([x-w*.5,y-w*.5,z*.5],[x+w*.5,y+w*.5,z*.5],.23,.23,metal,4);
      }
      tube(p,q,.71,.71,'#962827',6);
      tube([p[0],p[1],p[2]+.73],[x,y,z+.73],.38,.38,'#f54724',5);
    }
  }
}

export function saoPaulo(track,frame){
  // The inside of Curva do Sol is shared with the pit exit.
  const {suite,dome}=saoPauloFrames(track);
  const {box}=frame(suite),y=0;
  box(0,y,-6,41,14,9,'#8f9297');
  for(const h of [3,6.72]){
    box(0,y,h,43,15,.96,'#cc2027');
    box(0,y,h+.95,41,14,2.8,'#375061');
    for(let x=-20;x<=20;x+=4)box(x,y-7.04,h+.95,.19,.22,2.8,white);
    box(0,y-7.74,h+.94,43,.1,.65,'#91a4b3');
    box(0,y-7.74,h+1.6,43,.1,.12,white);
  }
  box(0,y,10.46,44,16,.51,white);
  box(0,y,10.93,44,16,1.25,'#bc2122');
  // Pavilion above the left bank, seen on the approach to Bico do Pato.
  const p=frame(dome),side=0;
  p.tube([0,side,-8],[0,side,3],16.1,16.1,'#266756',18);
  const vertex=(i,j)=>{
    const h=j*Math.PI/12,a=(i+j*.5)*tau/18;
    return [Math.cos(a)*16.1*Math.cos(h),side+Math.sin(a)*16.1*Math.cos(h),3+16*Math.sin(h)];
  };
  for(let i=0;i<18;i++)for(let j=0;j<6;j++){
    const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+1,j+1),d=vertex(i,j+1);
    p.face(a,b,c,d,['#13815e','#188d60','#399a6c','#3aa676','#54b87d','#75bf88'][j]);
    p.tube(a,d,.063,.063,'#ccdcc6',4);p.tube(b,d,.052,.052,'#a1b68b',4);
    p.tube(a,b,.052,.052,'#9fc9ae',4);
  }
}

// The rounded Torre VIP is seen past the crest at the exit of T4.
// Set back the glazing under each projecting white balcony.
function torreVip({face,tube}){
  const pt=(i,r,h)=>[r*Math.cos(i*tau/24),r*Math.sin(i*tau/24),h];
  function storey(radius,z0,z1,finish){
    for(let j=0;j<24;j++)face(pt(j,radius,z0),pt(j+1,radius,z0),
      pt(j+1,radius,z1),pt(j,radius,z1),finish);
  }
  storey(17.5,-12,4.6,'#a0a5a6');
  for(let j=0;j<4;j++){
    const r=18.5+j*.45,z=4.6+j*3.61;
    storey(r+2,z,z+.58,white);
    storey(r,z+.58,z+3.61,j%2?'#446278':'#334d63');
    for(let i=0;i<24;i++){
      tube(pt(i,r+2,z+1.45),pt(i+1,r+2,z+1.45),.087,.087,metal,4);
      tube(pt(i,r+2,z+.52),pt(i,r+2,z+1.45),.061,.061,metal,4);
      tube(pt(i,r,z+.43),pt(i,r,z+3.61),.18,.18,white,4);
    }
  }
  storey(23.1,19.04,20.38,white);
  storey(23.16,19.53,20.08,'#b63934');
  for(let i=0;i<24;i++)
    face(pt(i,23.1,20.38),pt(i+1,23.1,20.38),[0,0,21],[0,0,21],white);
}

// Seats, access rows and tensioned roof bays follow the mapped banks,
// including the curved north end and the two legs of the west stand.
export function yasTribune({point:world,face,tube},rows,fans,rng){
  for(let i=1;i<rows.length;i++){
    const at=(t,f,z)=>point(lerp(lerp(...rows[i-1],f),lerp(...rows[i],f),t),z);
    const length=f=>Math.hypot(...at(1,f,0).map((v,j)=>v-at(0,f,0)[j]));
    const bays=Math.max(1,Math.round(length(.6)/18));
    for(const f of [0,1])face(at(0,f,-5),at(1,f,-5),at(1,f,2.67+13*f),at(0,f,2.67+13*f),'#375571');
    for(const t of [0,1])face(at(t,0,-5),at(t,1,-5),at(t,1,15.67),at(t,0,2.67),'#31567c');
    face(at(0,0,1.5),at(1,0,1.5),at(1,0,2.78),at(0,0,2.78),'#1888bf');
    for(let j=0;j<18;j++){
      const v=j/18,w=(j+1)/18,z=2.67+v*13,span=length(v);
      face(at(0,v,z),at(1,v,z),at(1,w,z+13/18),at(0,w,z+13/18),
        j===8?'#b7cbd4':j<8?'#126996':'#1287a9');
      if(j===8)continue;
      for(let x=.68;x<span-.3;x+=.99){
        if(x%18<1.41||rng()<.18)continue;
        seated(fans,(u,h)=>world(...at((x+u)/span,v,z+.13+h)),rng);
      }
    }
    for(let j=0;j<bays;j++){
      const a=j/bays,b=(j+1)/bays,h=(a+b)*.5;
      const back=at(h,.96,25.2),tip=at(h,-.05,19.5);
      tube(at(h,.96,-5),back,.35,.23,white,6);
      for(const t of [a,b]){
        const corner=at(t,-.065,17.2),rear=at(t,1,19.5);
        face(corner,tip,back,rear,t===a?'#d7e5ec':'#fffbed');
        tube(corner,back,.096,.096,white,4);
        tube(corner,tip,.19,.19,'#fbf0d9',5);
        tube(rear,back,.19,.19,white,5);
      }
      tube(at(h,.96,16),tip,.21,.19,metal,5);
    }
  }
}
