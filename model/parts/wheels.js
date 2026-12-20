import * as T from 'three';
import {carLayout} from '../../src/car-layout.js';
import {material,texture,tau,S,solid,group,rod,box,oval,path,patch,mix,power,label,apex,title,spline} from './studio.js';

// Metres. The fitted tyre bulges beyond the nominal 305 / 405 mm tread.
// The 490.6 mm rim lip is not the 18-inch bead-seat diameter.
const R=.360, LIP=.2453;

// Original heavy-cut lettering. Wrap the outlines, including the counters,
// around the shoulder instead of laying out individual system-font glyphs.
const glyphs={
  V:['M0 0H31L46 64L61 0H92L62 100H27Z',92],
  E:['M0 0H80V24H30V38H73V61H30V76H80V100H0Z',80],
  C:['M15 0H86V26H31V74H86V100H15L0 84V16Z',86],
  T:['M0 0H90V26H61V100H29V26H0Z',90],
  O:['M16 0H76L92 16V84L76 100H16L0 84V16ZM31 26V74H61V26Z',92],
  R:['M0 0H76L91 16V55L77 68L96 100H61L43 70H31V100H0ZM31 23V47H61V23Z',96],
  Z:['M0 0H90V22L44 75H90V100H0V77L46 25H0Z',90],
  '·':['M7 36H31V61H7Z',38],
};
function word(g,text,angle,span,height,ink) {
  const chars=Array.from(text,c=>glyphs[c]);
  const width=chars.reduce((n,[,w])=>n+w+7,-7);
  let x=0;
  for(const [shape,w] of chars) {
    g.save();
    g.rotate(angle+span*((x+w/2)/width-.5));
    g.translate(0,-425);
    g.scale(span*425/width,height/100);
    g.transform(1,0,-.145,1,7.25-w/2,-50);
    g.fillStyle=ink;
    g.fill(new Path2D(shape),'evenodd');
    g.restore();
    x+=w+7;
  }
}

export const compoundInk={soft:'#ff3844',medium:'#ffda34',hard:'#f8f6ed',inter:'#47d35c',wet:'#419aff'};

function periodInk(g,compound,model){
  const turbo=model==='mp44',v10=model==='f2004',brawn=model==='bgp001';
  const paint=turbo?'#ebe7d7':brawn||v10?'#ebebe3':compoundInk[compound]??'#f0eece';
  const radius=turbo?397:414;
  function arc(text,angle,span,height,colour,wide=false){
    g.save();
    g.font=(turbo?'italic 900 ':'bold ')+height+'px Arial,sans-serif';
    g.fillStyle=colour;
    g.textAlign='center';g.textBaseline='middle';
    const size=g.measureText(text).width;
    let extent=0;
    for(const ch of text){
      const w=g.measureText(ch).width;
      g.save();
      g.rotate(angle+span*((extent+w*.5)/size-.5));
      g.translate(0,-radius);
      g.scale(wide?1.19:1,1);
      g.fillText(ch,0,0);
      g.restore();
      extent+=w;
    }
    g.restore();
  }
  if(turbo||v10||brawn){
    // Period stencilling, repeated at half turns. A small compound dot
    // remains for pit identification, without a modern circumferential band.
    for(const angle of [.31,.31+Math.PI]){
      arc(turbo?'APEX':'VECTOR',angle,turbo?.945:1.012,turbo?91:71,paint,true);
      arc(turbo?'RACING':'RACING  /  AX',angle+1.414,.946,turbo?31:42,turbo?'#a49b87':paint);
      g.save();g.rotate(angle+.741);g.fillStyle=compoundInk[compound]??paint;
      g.beginPath();g.arc(0,-377,6,0,tau);g.fill();g.restore();
    }
    for(const r of [291,301,314,329,352,454]){
      g.lineWidth=1.6;g.strokeStyle='#1b1b1c';g.beginPath();g.arc(0,0,r,0,tau);g.stroke();
    }
    if(brawn&&compound==='soft'){
      g.strokeStyle='#97d843';g.lineWidth=9;g.beginPath();g.arc(0,0,345,0,tau);g.stroke();
    }
  }else{
    for(const angle of [0,Math.PI]){
      word(g,'VECTOR',angle,1.004,55,paint);
      word(g,'R·ZERO',angle+Math.PI*.5,1.033,57,paint);
      g.strokeStyle=paint;g.lineWidth=model==='rb9'?11:8;
      g.beginPath();g.arc(0,0,358,angle-1.45,angle+1.45);g.stroke();
    }
  }
}

export function sidewall(compound,size=1536,rim=18,model='') {
  const map=texture(size,size,(g,w,h)=>{
    g.scale(w/1024,h/1024);
    g.translate(512,512);
    const grad=g.createRadialGradient(0,0,342,0,0,490);
    grad.addColorStop(0,'#161618'); grad.addColorStop(.38,'#29282b');
    grad.addColorStop(.72,'#252427'); grad.addColorStop(1,'#1d1d1e');
    g.fillStyle=grad; g.fillRect(-512,-512,1024,1024);
    const ring=(r,c,width,a=0,b=tau)=>{
      g.strokeStyle=c; g.lineWidth=width; g.beginPath(); g.arc(0,0,r,a,b); g.stroke();
    };
    for(const r of [353,357,362,376,380,467,474]) {
      ring(r,'#171718',1.5);
      ring(r+1.5,'#353537',1);
    }
    if(rim===13){periodInk(g,compound,model);return;}
    const ink=compoundInk[compound]??compoundInk.medium;
    word(g,'VECTOR',0,.736,48,ink);
    word(g,'R·ZERO',Math.PI,1.045,57,ink);
    // Interrupted compound arcs with mould alignment indicators.
    for(const sign of S) {
      const centre=sign>0?-.265:Math.PI+.265;
      ring(425,ink,31,centre-.703,centre+.703);
      g.save(); g.rotate(centre);
      for (const end of S) {
        g.save(); g.rotate(.785*end);
        g.strokeStyle=ink;g.lineWidth=2.4;
        g.beginPath();g.arc(425,0,12,0,tau);g.stroke();
        g.fillStyle=ink;g.font='bold 17px Arial';g.textAlign='center';
        g.fillText(compound[0].toUpperCase(),425,6);g.restore();
      }
      g.restore();
    }
    for(let j=0;j<324;j++) {
      g.rotate(tau/324); g.fillStyle='#424143';
      g.fillRect(-.7,365,1.4,j%3?6:9);
    }
    for(const angle of [1.04,2.1,4.2,5.22]) {
      g.save();g.rotate(angle);
      g.font='bold 14px Arial';g.fillStyle='#555458';g.textAlign='center';
      g.fillText('AX     /     '+rim,0,396);g.restore();
    }
    g.rotate(.73);
    g.fillStyle='#d7d2bd';g.fillRect(-34,401,68,18);
    for(let j=0;j<28;j++) {
      g.fillStyle='#171717';g.fillRect(-32+j*2.3,402,1.8-j%4*.42,15);
    }
  });
  const wall=material(0xffffff,.64,.015,{map});
  wall.name='Tyre sidewall';
  return wall;
}

function rubber(driving) {
  const m=texture(1024,256,(g,w,h)=>{
    let n=1009;
    const rand=()=>((n=n*16807%2147483647)/2147483647);
    const pixels=g.createImageData(w,h);
    for(let j=0;j<h;j++) {
      const edge=Math.abs(2*(j+.5)/h-1);
      const base=32+rand()*5+1.5*Math.sin(j*.24)-6*edge**5+3*Math.cos(j*.11);
      for(let i=0;i<w;i++) {
        const d=4*(j*w+i);
        const c=base+rand()*9+1.7*Math.sin(i*.054+j*.25);
        pixels.data[d]=c;pixels.data[d+1]=c;pixels.data[d+2]=c+1;pixels.data[d+3]=255;
      }
    }
    g.putImageData(pixels,0,0);
    for(let j=0;j<2100;j++){
      g.fillStyle=rand()<.5?'#c4b7a50c':'#00000027';
      g.fillRect(rand()*w,rand()*h,rand()*48+.5,.2+rand()*.8);
    }
    // Mould seams, tread-depth dimples and wax-pencil witness strokes.
    for(const y of [19,234]){
      g.fillStyle='#0a090935';g.fillRect(0,y,w,1.6);
      g.fillStyle='#dad3c913';g.fillRect(0,y+1.7,w,.8);
    }
    for(const y of [52,104,152,204])for(let i=0;i<10;i++){
      const x=w*(i+.5)/10;
      g.fillStyle='#837c7244';g.beginPath();g.ellipse(x,y+1,1.25,1.7,0,0,tau);g.fill();
      g.fillStyle='#0e0e11';g.beginPath();g.ellipse(x,y,1.25,1.65,0,0,tau);g.fill();
    }
    for(const [x,y,len] of [[63,24,32],[456,216,28],[740,30,19]]){
      g.strokeStyle='#d2bc8155';
      for(let i=0;i<8;i++){
        const dy=rand()*8;
        g.lineWidth=.5+rand();g.beginPath();g.moveTo(x+rand()*6,y+dy);
        g.lineTo(x+len-rand()*8,y+dy-3);g.stroke();
      }
    }
    // Use the alpha channel as a threshold map. The live wheel controls
    // how much marbling and blistering is visible, without a texture upload.
    if(driving)g.globalCompositeOperation='destination-out';
    for(let i=0;i<1530;i++){
      const x=w*rand(),y=h*rand(),r=.32+rand()**4*2.16;
      g.strokeStyle=driving?'rgba(0,0,0,'+(.13+rand()*.84)+')':'#100f0d4f';
      g.lineCap='round';g.lineWidth=r;
      g.beginPath();g.moveTo(x,y);
      g.quadraticCurveTo(x+r,y+(rand()-.5)*r*4,x+r*(1+rand()*2.4),y+(rand()-.5)*r*5);
      g.stroke();
    }
  });
  m.wrapS=T.RepeatWrapping;
  return material(0xffffff,.63,.02,{map:m,bumpMap:m,bumpScale:.0011});
}

// A radial material carries the small vents and machined rings in the
// driving LOD. Keep a faceted centre lock proud of the recessed dish.
export function hubFace(m,id) {
  return material(0xffffff,.45,.26,{map:texture(512,512,(g,w,h)=>{
    g.translate(w/2,h/2);
    const ring=(r,c,width)=>{
      g.beginPath();g.arc(0,0,r,0,tau);g.strokeStyle=c;g.lineWidth=width;g.stroke();
    };
    const disc=(r,c,x=0,y=0)=>{
      g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=c;g.fill();
    };
    const paint='#'+m.orange.color.getHexString();
    disc(257,'#16191e');
    for(const [r,c,w] of [[250,'#656873',2],[245,'#30343b',6],[237,'#0b0e12',5],
      [228,paint,3],[210,'#06080c',6],[206,'#525659',2]])ring(r,c,w);
    // Graphite aero cover. A team-colour pinstripe leaves the machined
    // edge, valve, centre lock and air holes visible under floodlights.
    disc(203,id==='sf25'?paint:'#151820');
    ring(197,id==='rb19'?'#bd3625':paint,8);ring(187,'#0e1015',2);
    for(let j=0;j<90;j++){
      g.save();g.rotate(j*tau/90);
      g.fillStyle=j%2?'#bccad311':'#01030531';g.fillRect(-1,113,1.45,71);g.restore();
    }
    ring(110,id==='rb19'?'#d0df37':paint,5);
    const light=g.createRadialGradient(0,0,60,0,0,206);
    for(const [f,c] of [[0,'#000000be'],[.16,'#0000008d'],[.29,'#ffffff22'],[.83,'#ffffff00'],[1,'#17080055']])
      light.addColorStop(f,c);
    disc(204,light);ring(101,'#737986',4);ring(94,'#0d1116',3);
    for(let i=0;i<9;i++){
      g.rotate(tau/9);
      disc(14,'#ffffff87',0,-175);
      disc(13.5,'#090b0e',0,-177);
      disc(11,'#111419',0,-175);
      disc(3.4,'#16191f',0,-116);disc(1.7,'#8f9296',0,-115);
    }
    disc(21,'#171d23',0,165);disc(7.8,'#96969e',0,165);disc(4.7,'#101418',0,165);
    disc(68,'#0b0e14');ring(64,'#5c6064',3);ring(56,'#272f3b',10);
    for(let i=0;i<12;i++){
      g.rotate(tau/12);
      g.fillStyle='#9c8a71';g.fillRect(-3.8,40,7.6,10);
    }
  })});
}

function ring(o,m,r,t,z) {
  return solid(o,new T.TorusGeometry(r,t,o.userData.driving?4:6,o.userData.driving?28:80),m,[0,0,z]);
}

// Circumference on V, so patch() can smooth the seam. Give the tyre crown
// linearly spaced texture coordinates even through the densely sampled shoulder.
function revolved(o,m,profile,steps=96) {
  return patch(o,m,profile.length-1,steps,(u,v)=>{
    const [r,z]=profile[Math.round(u*(profile.length-1))];
    return [r*Math.cos(v*tau),r*Math.sin(v*tau),z];
  },true);
}

function tyre(o,{half:w,tread:t,bead:b},tread,wall) {
  const half=[[R,0],[R-.0002,t*.53],[R-.0007,t*.86],[.358,t-.005],[.356,t+.003],
    [.352,w-.013],[.347,w-.009],[.34,w-.006]];
  const section=[...half.slice(1).reverse().map(([r,z])=>[r,-z]),...half];
  const crown=revolved(o,tread,section);
  crown.name='Contact band';
  const {uv,position}=crown.geometry.attributes;
  for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i),.5+position.getZ(i)/(2*w));
  for (const sign of S) {
    const profile=[[.34,w-.006],[.331,w-.003],[.32,w-.001],[.307,w],
      [.29,w-.0003],[.276,w-.0015],[.263,w-.003],[.251,w-.005],
      [.246,b+.004],[.24,b+.002],[.232,b]];
    const mesh=revolved(o,wall,profile.map(([r,z])=>[r,sign*z]));
    const p=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv;
    for(let i=0;i<p.count;i++)
      uv.setXY(i,.5+p.getX(i)*sign/(2*R),.5+p.getY(i)/(2*R));
  }
}

// A recessed wheel cover with through-holes, return flanges, a tapered centre
// recess and a separate centrelock. All distances are relative to the wheel.
function cover(o,m,{bead:b},id) {
  const z=b+.002;
  if(o.userData.driving) {
    m.face??=hubFace(m,id);
    m.face.name='Rim cover';
    rod(o,m.dark,[0,0,-b],[0,0,z-.006],.244,.242,80);
    solid(o,new T.CircleGeometry(.243,56),m.face,[0,0,z-.005]);
    rod(o,m.gold,[0,0,z-.004],[0,0,z+.004],.043,.039,16);
    rod(o,m.dark,[0,0,z+.003],[0,0,z+.006],.026,.024,32);
    return;
  }
  rod(o,m.dark,[0,0,-b],[0,0,b-.050],.233,.233,80);
  for(const s of S) {
    revolved(o,m.satin,[[.223,b-.017],[.232,b+.003],[.24,b+.005],
      [LIP,b+.004],[LIP,b-.004],[.236,b-.011]].map(([r,d])=>[r,d*s]));
    ring(o,m.titanium,.241,.0011,s*(b+.005));
  }
  revolved(o,m.dark,[[.199,z-.004],[.202,z+.001],[.219,z+.002],[.231,z-.002],[.231,z-.015]]);
  ring(o,m.satin,.212,.0022,z+.002);
  ring(o,m.carbon,.201,.003,z);
  const disk=new T.Shape();
  disk.absarc(0,0,.198,0,tau,false);
  const bore=(x,y,r)=>{
    const p=new T.Path();p.absarc(x,y,r,0,tau,true);disk.holes.push(p);
  };
  bore(0,0,.094);
  for (let j=0;j<9;j++) {
    const a=j*tau/9;
    bore(.168*Math.sin(a),.168*Math.cos(a),.0127);
  }
  bore(0,-.163,.021);
  solid(o,new T.ExtrudeGeometry(disk,{
    depth:.004,bevelSize:.001,bevelThickness:.0009,bevelSegments:o.userData.driving?1:2,curveSegments:o.userData.driving?5:24
  }),id==='sf25'?m.orange:m.satin,[0,0,z-.006]);
  ring(o,id==='rb19'?material(0xb22e25,.346,.323):m.orange,.192,.004,z-.001);
  revolved(o,m.orange,[[.095,z-.002],[.088,z-.004],[.082,z-.011],[.078,z-.021],
    [.073,z-.029],[.067,z-.034],[.054,z-.035]]);
  ring(o,m.pearl,.093,.005,z-.0012);
  ring(o,m.satin,.062,.004,z-.032);
  rod(o,m.titanium,[0,0,z-.039],[0,0,z-.028],.06,.054,36);
  rod(o,m.satin,[0,0,z-.029],[0,0,z-.023],.052,.049,32);
  rod(o,m.gold,[0,0,z-.024],[0,0,z-.01],.044,.041,12);
  rod(o,m.titanium,[0,0,z-.012],[0,0,z-.006],.035,.032,12);
  rod(o,m.hole,[0,0,z-.007],[0,0,z-.005],.026,.025,24);
  ring(o,m.steel,.0248,.0017,z-.005);
  for(let i=0;i<12;i++) {
    const a=i*tau/12;
    const tooth=box(o,m.titanium,[.041*Math.sin(a),.041*Math.cos(a),z-.014],[.008,.009,.014]);
    tooth.rotation.z=-a;
  }
}

// An actual intake aperture, with a rolled lip, dark return and flow dividers.
// The brake assembly does not spin with the tyre. These positions are relative
// to the inboard sidewall, with positive d going towards the car centreline.
function brakes(o,m,at,front) {
  const scale=front?1:.84;
  rod(o,m.carbon,at(0,R,-.023),at(0,R,.033),.221,.205,60);
  rod(o,m.dark,at(0,R,.033),at(0,R,.042),.195,.176,60);
  rod(o,m.satin,at(0,R,.04),at(0,R,.057),.105,.075,32);
  const scoop=(a,size,x)=>{
    const y=power(Math.cos(a),.62),d=power(Math.sin(a),.72);
    return at(x+.012*y,.362+.007*(x-.215)+.076*scale*y*size,
      .048+.033*scale*d*size*(1-.16*y));
  };
  const lip=(u,v)=>scoop(v*tau,1-.13*u,.215+.005*Math.sin(u*Math.PI));
  patch(o,m.carbon,6,40,(u,v)=>scoop(v*tau,1+.27*u,.215-.118*u),true);
  patch(o,m.satin,5,40,lip,true);
  patch(o,m.dark,4,40,(u,v)=>scoop(v*tau,.87-.07*u,.215-.041*u),true);
  patch(o,m.hole,2,40,(u,v)=>scoop(v*tau,.8*u,.174),true);
  for(const h of [-.028,.024])
    box(o,m.carbon,at(.197,.362+h,.048),[.032,.004,.062*scale]);
  // Lower and aft louvres on the brake drum exit.
  for(const [i,a] of (front?[3.32,3.62]:[3.17,3.48,3.78]).entries()) {
    patch(o,m.carbon,14,4,(u,v)=>{
      const t=a+.24*u;
      const r=.211+.021*Math.sin(u*Math.PI)+.018*v;
      return at(r*Math.cos(t),R+r*Math.sin(t),.012+(.064-i*.006)*v);
    });
  }
}

function deflector(o,m,at,s,badge) {
  // The front-view section turns upwards beside the intake, then rolls
  // outwards over the tyre. Radius and inboard offset are coupled to keep
  // the curved underside clear of the crown along its full chord.
  const section=spline([
    [0,.135,.025],[.23,.22,.035],[.4,.302,.056],[.53,.337,.055],
    [.63,.36,.043],[.73,.38,.019],[.86,.394,-.027],[1,.4,-.085]
  ]);
  const surface=(u,v,offset=0)=>{
    const [r,d]=section(v);
    const a=mix(.27+.4*v,2.17-.25*v,u);
    const radius=r+offset-.005*(2*u-1)**2;
    const sweep=.009*Math.sin(Math.PI*u);
    return at(radius*Math.cos(a),R+radius*Math.sin(a),d+sweep+offset*(1-v));
  };
  patch(o,m.carbon,40,28,surface);
  patch(o,m.satin,40,28,(u,v)=>surface(u,v,-.004));
  patch(o,m.satin,40,2,(u,v)=>surface(u,1,-.004*v));
  for(const u of [0,1])
    path(o,m.titanium,Array.from({length:25},(_,i)=>surface(u,i/24,-.002)),.0021);
  patch(o,badge,14,18,(u,v)=>surface(.34+.233*v,.827+s*(.5-u)*.312,.0014));
  // A contrasting edge on the upright makes small front-wheel angles
  // readable from the cockpit as well as from above and behind.
  if(o.userData.driving) {
    patch(o,m.orange,32,4,(u,v)=>surface(.04+.92*u,.92+.08*v,.002));
    patch(o,m.pearl,6,4,(u,v)=>surface(.82+.08*u,.81+.19*v,.003));
  }
}

// Flattened, tapered airfoil fairings around the load-bearing links. End
// sections are buried in the inboard clevises and outboard upright bosses.
function link(o,m,p,q,chord,thickness) {
  patch(o,m.carbon,6,18,(u,v)=>{
    const t=(1-Math.cos(tau*v))*.5;
    const width=chord*(1.05-.22*u);
    return [mix(p[0],q[0],u)+(.45-t)*width,
      mix(p[1],q[1],u)+Math.sin(tau*v)*thickness*(1.14-.77*t)+(.4-t)*.051*width,
      mix(p[2],q[2],u)];
  },true);
  oval(o,m.satin,p,[.62*chord,thickness*1.34,.026]);
  oval(o,m.satin,q,[.5*chord,thickness*1.24,.023]);
}

function suspension(o,m,at,front,mark) {
  // x from axle, y above road, z from centreline. Both pull rods run
  // from a low inboard rocker to the upper part of the wheel carrier.
  const links=front?[
    [.023,.49,.109, .028,.459,.598, .091,.019],
    [-.342,.412,.166, -.032,.452,.598, .094,.017],
    [.078,.323,.083, .042,.284,.598, .079,.016],
    [-.358,.269,.153, -.043,.272,.598, .087,.016],
    [-.226,.267,.133, -.012,.425,.585, .044,.012],
    [.085,.326,.119, .112,.295,.585, .041,.011],
  ]:[
    [.427,.411,.123, .028,.479,.511, .095,.021],
    [-.158,.436,.085, -.034,.477,.511, .085,.017],
    [.421,.211,.123, .032,.238,.511, .081,.016],
    [-.146,.234,.092, -.036,.237,.511, .083,.017],
    [.286,.198,.107, .004,.455,.502, .043,.012],
    [-.191,.317,.085, -.131,.356,.504, .048,.012],
  ];
  for(const [px,py,pz,qx,qy,qz,c,t] of links)
    link(o,m,at(px,py,pz),at(qx,qy,qz),c,t);
  const mount=front ? .587 : .497;
  for(const y of (front ? [.45,.279] : [.47,.233])) {
    rod(o,m.satin,at(0,y,mount-.012),at(0,y,mount+.04),.03,.046,20);
    rod(o,m.titanium,at(0,y,mount-.014),at(0,y,mount-.012),.011,.012,6);
  }
  if(front) {
    rod(o,m.satin,at(.08,.326,.128),at(.08,.326,.26),.022,.019,20);
    for(const d of [.154,.243]) rod(o,m.titanium,at(.08,.326,d),at(.08,.326,d+.004),.023);
    patch(o,mark,10,6,(u,v)=>{
      const t=.507+Math.sign(at(0,0,1)[2])*(.5-u)*.52;
      const chord=.091*(1.05-.22*t), f=.22+.405*v;
      return at(.023+.005*t+(.45-f)*chord, .49-.031*t+
        2*Math.sqrt(f*(1-f))*.019*(1.14-.77*f)+(.4-f)*.051*chord+.0014,.109+.489*t);
    });
  } else {
    rod(o,m.satin,at(0,R,.09),at(0,R,.522),.022);
    for (const end of [.16,.426]) {
      rod(o,m.carbon,at(0,R,end),at(0,R,end+.065),.039,.034,24);
      for(let i=0;i<5;i++)
        rod(o,m.dark,at(0,R,end+i*.012),at(0,R,end+.008+i*.012),.04,.045,24);
      rod(o,m.titanium,at(0,R,end+.062),at(0,R,end+.068),.037,.037,24);
    }
  }
}


// A crown, rounded casing and a separate rim barrel. The four channels of
// the 2004 tyre are actual recesses through the contact band.
function periodTyre(o,a,l,tread,wall){
  const {radius:r,half:w,tread:t,bead:b}=a;
  const lip=l.active?.2314:l.modern?.239:.176,sh=r-(l.low?.039:l.modern?.023:.027);
  const cuts=[];
  for(let i=0;i<(l.spec.grooves??0);i++){
    const c=(i-1.5)*.05;
    cuts.push([r,c-.009],[r-.0003,c-.007],[r-.0034,c-.005],[r-.004,c+.005],[r,c+.007],[r,c+.009]);
  }
  if(!cuts.length)cuts.push([r-.0003,-t*.6],[r,0],[r-.0003,t*.6]);
  const shoulder=l.low?[[r-.0008,t-.014],[r-.0016,t-.009],[r-.0038,t-.004],[r-.007,t],
    [r-.013,t+.004],[r-.02,t+.006],[r-.028,t+.009],[sh,w-.009]]:[[r-.0008,t-.006],[r-.0019,t],
    [r-.0045,mix(t,w-.004,.34)],[r-.009,mix(t,w-.004,.63)],[r-.014,mix(t,w-.004,.84)],[sh,w-.004]];
  const crown=revolved(o,tread,[...shoulder.slice().reverse().map(([d,z])=>[d,-z]),...cuts,...shoulder],128);
  crown.name='Contact band';
  const {uv,position}=crown.geometry.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getY(i),.5+position.getZ(i)/(2*w));
  for(const s of S){
    const profile=l.low?[[0,w-.009],[.069,w-.006],[.15,w-.003],[.27,w-.001],[.39,w],[.5,w-.0006],
      [.68,w-.003],[.785,w-.006],[.864,w-.009],[.907,b+.001],[.954,b],[1,b-.002],[1.025,b-.007]]:
      [[0,w-.004],[.09,w-.0017],[.21,w],[.43,w-.0008],[.61,w-.002],[.84,w-.006],
      [.899,b+.0035],[.93,b+.001],[.964,b],[1,b-.0007],[1.02,b-.004]];
    const side=revolved(o,wall,profile.map(([f,z])=>[mix(sh,lip,f),s*z]),128);
    const {uv,position:p}=side.geometry.attributes;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+p.getX(i)*s/(2*r),.5+p.getY(i)/(2*r));
  }
}

// The paint on the radial vanes sits outside the spokes. The crescent
// cut-out belongs to the front brake duct. It steers with the upright but
// never spins with the tyre. The full rear fairing rotates with the rim.
function fairing09(o,m,at,front){
  const fan=group(o,front?'BGP 001 · fixed brake shroud':'BGP 001 · rotating wheel fairing');
  const n=front?15:14,phi=(i,t)=>tau*(i+t)/n;
  const point=(a,r,d)=>at(r*Math.cos(a),r*Math.sin(a),d+.009*(1-((r-.054)/.105)**2));
  function sector(i,u,v,h=0){
    const inset=(front?.022:.079)*(1+.39*(1-v));
    const a=phi(i,mix(inset,1-inset,u));
    const r0=front?.049:.064;
    const radius=mix(r0,.147,v);
    // A single bottom exit reveals the spokes from the side.
    const k=front?Math.min(radius,.069/Math.max(.001,-Math.sin(a))):radius;
    return point(a,k,h);
  }
  for(let j=0;j<n;j++){
    patch(fan,m.ember,7,11,(u,v)=>sector(j,u,v));
    if(!o.userData.driving)for(const u of [0,1])
      patch(fan,m.satin,9,2,(v,d)=>sector(j,u,v,-.003*d));
  }
  patch(fan,m.dark,105,8,(u,v)=>{
    const a=u*tau,r=mix(.047,.151,v);
    return point(a,front?Math.min(r,.066/Math.max(.001,-Math.sin(a))):r,-.002);
  });
  path(fan,m.steel,Array.from({length:73},(_,i)=>point(i*tau/72,.151,0)),.0027);
  path(fan,front?m.steel:m.satin,Array.from({length:49},(_,i)=>point(i*tau/48,.053,.001)),.0036);
}

function alloy(o,m,a,l){
  const r=l.active?.248:l.modern?.243:.18,b=a.bead;
  const ten=l.id==='f2004',mp=l.id==='mp427',brawn=l.id==='bgp001',rb=l.id==='rb9';
  const painted=l.active?m.dark:l.low||mp?material(0x0d0e10,.33,.52):ten||brawn||rb?m.steel:m.satin;
  const spoke=brawn?m.titanium:painted;
  const lock=l.low||brawn?m.titanium:ten&&a.front?material(0x1a4e7c,.271,.51):mp||ten?m.red:m.gold;
  const count=l.low?6:l.modern?18:ten?12:brawn?15:mp?8:11;
  const race=o.userData.driving;
  const face=a.face;
  for(const s of S){
    // 2026 lip extends 9.5 mm beyond each mounting plane.
    const barrel=l.active?[[.221,0],[.222,b-.023],[.227,b-.011],[.229,b+.004],
      [.2314,b+.0095],[.244,b+.0095],[r,b+.007],[r,b+.003],[.246,b],[.2314,b],[.229,b-.01]]:
      [[r-.009,0],[r-.01,b-.02],[r-.005,b],[r-.002,b+.002],[r,b],[r,b-.009]];
    revolved(o,painted,barrel.map(([q,z])=>[q,s*z]),96);
    ring(o,l.low||mp?m.dark:l.modern?m.satin:m.steel,r-.003,l.low?.003:.0019,s*(b+(l.active?.007:.002)));
  }
  ring(o,l.low?painted:l.active?m.black:m.titanium,r-.016,.004,face+.005);
  if(ten||brawn||rb){
    revolved(o,m.steel,[[.14,face-.003],[.141,face+.004],[.143,face+.008],
      [.148,b-.013],[.154,b-.007],[.174,b-.003],[.18,b-.002]],96);
    ring(o,m.steel,.157,.0025,b-.005);
    ring(o,m.titanium,.173,.0013,b-.0007);
    if(brawn&&!a.front)fairing09(o,m,(x,y,d)=>[x,y,b-.007+d],false);
  }
  if(l.low){
    revolved(o,painted,[[.137,face-.003],[.151,face+.007],[.161,face+.014],
      [.163,b-.021],[.165,b-.012],[.17,b-.006],[.177,b-.001],[.18,b-.003]],144);
    ring(o,m.titanium,.173,.0012,b-.0007);
    for(let i=0;i<18;i++){
      const x=.156*Math.cos(tau*i/18),y=.156*Math.sin(tau*i/18);
      rod(o,m.titanium,[x,y,face+.008],[x,y,face+.013],.0029,.0026,8);
    }
  }
  // Leave air between the spokes and show the non-rotating brake caliper
  // through them. Build these outside the high-resolution rubber profile.
  const hub=group(o,'Forged rim');
  const dish=l.modern?.043:.019;
  for(let i=0;i<count;i++){
    const t=i*tau/count;
    const arc=(u,v)=>{
      const k=mix(.035,r-.008,u),d=power(Math.cos(v*tau),.49);
      const width=ten?.0056+.014*(1-u)**6+.005*u**6:brawn?.0045:rb?.0062:l.low?.025:l.modern?.009:.012;
      const f=t+(ten||brawn||rb?0:l.low?.021:.064)*Math.sin(Math.PI*u)+d*width*(1-.22*u)/k;
      return [k*Math.cos(f),k*Math.sin(f),face-dish*(1-u)**2+.012*power(Math.sin(v*tau),.52)];
    };
    patch(hub,spoke,12,20,arc,true);
    if(!race)rod(hub,m.titanium,[.059*Math.cos(t),.059*Math.sin(t),face-dish],
      [.059*Math.cos(t),.059*Math.sin(t),face-dish+.014],.004,.005,8);
  }
  if(l.modern){
    // The dark wheel face is recessed into the outer flange. Route the
    // spokes behind the dish so they do not show through in the highlights.
    revolved(o,m.black,[[.047,face-.006],[.074,face+.006],[.143,face+.017],[.196,face+.018],
      [.207,face+.016],[.212,face+.012],[.214,face+.005]],128);
    ring(o,m.dark,.207,.003,face+.016);
    for(let j=0;j<10;j++){
      const t=tau*j/10,x=.185*Math.cos(t),y=.185*Math.sin(t);
      rod(hub,m.satin,[x,y,face+.017],[x,y,face+.02],.006,.005);
      rod(hub,m.hole,[x,y,face+.02],[x,y,face+.021],.003,.003);
    }
  }
  for(const [z0,z1,r0,r1,mat,n] of [
    [-.124,-.022,.053,.066,painted,36],[-.022,-.015,.066,.058,m.titanium,36],
    [-.015,-.008,.057,.051,m.dark,32],[-.008,.015,.042,.038,lock,l.low?6:12],
    [.015,.018,.027,.025,m.titanium,24],[.018,.019,.023,.022,m.hole,24]
  ])rod(hub,mat,[0,0,face+z0],[0,0,face+z1],r0,r1,n);
  ring(o,m.satin,.045,.002,face-.006);
  if(!race){
    for(let i=0;i<12;i++){
      const t=i*tau/12;
      const nut=box(o,m.titanium,[.047*Math.sin(t),.047*Math.cos(t),face-.008],[.006,.009,.01]);
      nut.rotation.z=-t;
    }
    // Machined drive socket with twelve lobes, internal bore, locking
    // sleeve, concentric bead seats and the barrel's cooling vanes. None
    // of these sub-millimetre details enter the moving grid or pit props.
    const retainer=group(hub,'Centre lock · retaining collar');
    const section=[[.038,.002],[.04,.003],[.04,.008],[.039,.011],[.038,.012],
      [.037,.014],[.028,.014],[.026,.013],[.025,.011],[.025,.007]];
    patch(retainer,lock,section.length-1,192,(u,v)=>{
      const [radial,depth]=section[Math.round(u*(section.length-1))];
      const k=radial+(radial>.035?.0018*power(Math.cos(v*tau*12),.65):0);
      return [k*Math.cos(v*tau),k*Math.sin(v*tau),face+.006+depth];
    },true);
    revolved(retainer,m.steel,[[.026,.019],[.025,.021],[.023,.021],[.022,.019],
      [.022,.018],[.021,.019],[.021,.021],[.02,.022],[.018,.021],[.018,.0195]]
      .map(([u,d])=>[u,face+d]),144);
    for(const z of [-b,b])for(const d of [.003,.006,.011])
      ring(hub,painted,r-d,.0008,z+.0024*Math.sign(z));
    if(l.modern){
      const profile=[[.217,-.017],[.225,-.006],[.226,.005],[.219,.018],[.214,.022],
        [.206,.023],[.204,.021],[.204,.019],[.206,.017],[.209,.012]];
      revolved(hub,m.black,profile.map(([p,d])=>[p,face+d]),192);
      for(let j=0;j<36;j++){
        patch(hub,m.satin,12,12,(u,v)=>{
          const k=.199+.024*u,phi=j*tau/36+.048*u+.008*Math.cos(v*tau);
          return [k*Math.sin(phi),k*Math.cos(phi),face+.013+.012*Math.sin(v*tau)*(.36+u*.6)];
        },true);
      }
    }
    const valve=[(r-.021)*Math.cos(.42),(r-.021)*Math.sin(.42)];
    rod(o,m.gold,[...valve,face-.002],[...valve,face+.017],.0035);
  }
}

function periodSuspension(o,carrier,m,l,a,at){
  const {front,radius:r,inner:k,link:act,centre}=a;
  const old=l.low,scale=l.modern?1:.73,h=r+scale*.116,b=r-.094*scale;
  const q=k-.035;
  // Rockers live inside the survival cell or the casing of the gearbox.
  // The lower and upper carrier points are shared by each wishbone pair.
  const upper=front?(l.active?.503:old?.298:l.id==='rb9'?.591:l.id==='mp427'?.555:l.modern?.511:.489):
    l.id==='rb19'?.484:old?.387:.428;
  const lower=front?l.active?.267:old?.124:l.id==='rb9'||l.id==='mp427'?.34:l.modern?.309:.268:old?.143:.214;
  const w=old?.096:front?.112:.092;
  for(const [x,y,z,xx,yy,f] of [
    [front?.09:.385,upper,w,.034,l.active&&front?r+.097:h,1],[front?-.378:-.176,upper-(front?.076:.017),w+.026,-.035,l.active&&front?r+.097:h,.94],
    [front?.123:.409,lower,w,.038,b,1],[front?-.316:-.151,lower-(front?.046:.02),w,-.037,b,.94],
    [front?-.075:-.19,front?lower+.009:r+.015,w,front?-.118:-.135,r-.012,.56]
  ]){
    const root=at(x,y,z),outer=at(xx,yy,q);
    if(old)rod(o,m.satin,root,outer,.0134*f,.0112*f,14);
    else link(o,m,root,outer,.078*scale*f,.015*scale*f);
  }
  // The tie rod terminates on a steering arm behind the upright.
  // Bridge the wishbone pickup points to the bearing and the clevis.
  const clevis=at(front?-.118:-.135,r-.012,q);
  const boss=at(0,r,k+.009);
  rod(carrier,m.satin,clevis,boss,.013*scale,.027*scale,14);
  oval(carrier,m.titanium,clevis,[.018*scale,.014*scale,.013*scale]);
  for(const y of [h,b])rod(carrier,m.satin,boss,at(0,y,q),.032*scale,.017*scale,16);
  const push=act==='push';
  link(o,m,at(front?-.175:.186,push?upper+.017:lower-.018,w),at(0,push?b:h,q-.009),.036*scale,.011*scale);
  if(!front){
    rod(o,m.satin,at(0,r,.057),at(0,r,centre),.019,.021);
    for(const z of [.136,k-.109]){
      rod(o,m.carbon,at(0,r,z),at(0,r,z+.081),.039,.033,24);
      for(let i=0;i<4;i++)rod(o,m.dark,at(0,r,z+i*.015),at(0,r,z+i*.015+.01),.04,.043,24);
      rod(o,m.steel,at(0,r,z+.068),at(0,r,z+.073),.037,.037,24);
    }
  }
  for(const y of [h,b]){
    rod(carrier,m.titanium,at(0,y,q-.008),at(0,y,k+.025),.019,.038,14);
    rod(carrier,m.dark,at(0,y,q),at(0,y,q+.006),.026,.028,12);
  }
  if(l.modern){
    brakes(carrier,m,(x,y,d)=>at(x,r+y-R,k-d),front);
  }else{
    if(l.id==='bgp001'&&front)fairing09(carrier,m,(x,y,d)=>at(x,y+r,centre+a.bead-.007+d),true);
    const disc=centre+a.bead-(l.low?(front?.141:.191):.113);
    rod(carrier,m.dark,at(0,r,k-.019),at(0,r,disc-.014),.087,.076,42);
    rod(carrier,m.titanium,at(0,r,disc-.016),at(0,r,disc+.012),.141,.141,72);
    rod(carrier,m.carbon,at(0,r,disc+.012),at(0,r,disc+.014),.138,.138,72);
    rod(carrier,m.dark,at(0,r,disc+.014),at(0,r,disc+.026),.081,.076,40);
    for(const side of S)box(carrier,old?m.dark:m.gold,at(-.119,r+.031*side,disc),[.049,.069,.069]);
    if(!old){
      const port=(u,v)=>at(.172-.094*u+.012*Math.cos(tau*v),
        r+.063*power(Math.cos(tau*v),.56),k-.045+.032*power(Math.sin(tau*v),.51)+.033*u);
      patch(carrier,m.carbon,8,40,port,true);
      patch(carrier,m.hole,2,36,(u,v)=>{const [x,y,z]=port(.174,v);return [x,r+(y-r)*u,mix(at(0,0,k-.039)[2],z,u)];});
      box(carrier,m.satin,at(.152,r,k-.038),[.034,.004,.052]);
    }
  }
}

// A removed wheel is the same complete rotating assembly as a fitted wheel.
export function spareWheel(layout,a,m){
  const wheel=new T.Group();
  wheel.userData.driving=wheel.userData.tireProfile=true;
  const rubberBand=rubber(false),wall=sidewall('medium',512,layout.spec.rim,layout.id);
  if(layout.covered){
    tyre(wheel,a,rubberBand,wall);
    cover(wheel,m,a,layout.id);
  }else{
    periodTyre(wheel,a,layout,rubberBand,wall);
    alloy(wheel,m,a,layout);
  }
  return wheel;
}

export function* runningGear(car,m,articulated=car.userData.driving,layout=carLayout()) {
  const {axles,id,covered,spec}=layout;
  const tread=rubber(articulated);
  yield;
  const wall=sidewall(m.compound,1536,spec.rim,id);
  const badge=label((g,w,h)=>{
    g.beginPath();g.arc(w/2,h/2,w*.47,0,tau);g.fillStyle='#f1f1ee';g.fill();
    g.beginPath();g.arc(w/2,h/2,w*.432,0,tau);g.fillStyle='#202529';g.fill();
    apex(g,w*.5,h*.5,w*.78,h*.26,'#ff6c0b');
  },256,256);
  const mark=label((g,w,h)=>title(g,'VECTOR',w/2,h/2,w*.96,h*.89,'#f8f6ee'),512,96);
  const hub=group(car,'Wheels & uprights');
  const under=group(car,id==='sf25'?'Pull-rod suspension, wishbones and half-shafts':
    'Wishbones · '+axles.map(a=>a.link+'-rod').join(' / '));
  for(const s of S) for(const a of axles) {
    yield;
    const {front,x,inner:edge,centre,radius}=a;
    const wheel=group(hub,(front?'Front':'Rear')+(s>0?' right':' left'));
    wheel.userData.tireProfile=true;
    wheel.position.set(x,radius,s*centre);
    if(s<0) wheel.rotation.y=Math.PI;
    if(covered){
      tyre(wheel,a,tread,wall);
      cover(wheel,m,a,layout.id);
    }else{
      periodTyre(wheel,a,layout,tread,wall);
      alloy(wheel,m,a,layout);
    }
    yield;
    const at=(dx,y,z)=>[x+dx,y,s*z];
    const inner=(dx,y,d)=>at(dx,y,edge-d);
    const carrier=articulated?group(hub,wheel.name+' upright'):hub;
    if(id==='sf25'){
      brakes(carrier,m,inner,front);
      suspension(under,m,at,front,mark);
    }else periodSuspension(under,carrier,m,layout,a,at);
    if(front&&covered)deflector(carrier,m,inner,s,badge);
  }
}
