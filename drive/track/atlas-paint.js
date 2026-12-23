import {unit} from '../../src/physics/spec.js';
import {skyBearing,skylineSlope} from '../../src/circuits/relief.js';
import {sun,raceLight} from '../../src/circuits/event-light.js';

const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const climate={
  // Far ridge above the horizon, relief, tree height and cloud cover.
  monza:[18,13,5,.02],silverstone:[5,5,3,.1],shanghai:[2,3,3,.04],
  spa:[55,33,9,.12],spielberg:[83,52,8,.06],interlagos:[32,23,5,.09],
};

// Generate periodic noise once per venue. Horizontal frequencies are an
// integer number of waves on the cylinder, including in the cloud detail.
function field(rng){
  const table=Float32Array.from({length:65536},rng);
  return (u,v,n)=>{
    const x=u*n,i=Math.floor(x),j=Math.floor(v),a=smooth(x-i),b=smooth(v-j);
    const p=(i+397*j)&65535,q=((i+1===n?0:i+1)+397*j)&65535;
    return mix(mix(table[p],table[q],a),mix(table[(p+397)&65535],table[(q+397)&65535],a),b);
  };
}

function clouds(g,width,noise,cover){
  const w=width/2,h=244,band=paper(w,h);
  const ctx=band.getContext('2d');
  const pixels=ctx.createImageData(w,h),depth=new Float32Array(w*h);
  const phi=Math.atan2(sun[0],sun[2]);
  for(let y=0;y<h;y++){
    const v=y/h;
    // Cloud layers flatten towards the horizon. Small, strongly lit
    // patches at the top break up the otherwise even colour of the sky.
    const z=4.35*v+1.6*v*v*v*v;
    for(let x=0;x<w;x++){
      const u=x/w,warp=noise(u,z*.8,15);
      const k=z+warp*.41;
      const broad=noise(u,k*.53,12)*.32+noise(u,k*1.2,23)*.24;
      const fine=noise(u,k*2.6,49)*.19+noise(u,k*5,97)*.117+
        noise(u,k*10,204)*.078+noise(u,k*20,397)*.035+noise(u,k*43,807)*.02;
      const density=broad+fine+cover*.64-.62+.126*smooth(v)-.21*(1-v)**3;
      depth[x+w*y]=unit(density*6.2)*smooth(unit((h-y)/18));
    }
  }
  for(let x=0;x<w;x++){
    const a=x*tau/w-phi,bright=.5+.5*Math.cos(a),dx=Math.round(Math.sin(a)*4);
    for(let y=0;y<h;y++){
      const i=x+w*y,v=y/h,d=depth[i];
      if(!d)continue;
      const above=(n,k)=>depth[Math.max(0,y-n)*w+((x+dx*k+w)%w)];
      const shade=.33*above(3,1)+.45*above(9,2)+.22*above(18,3);
      const light=unit(.7*(d-shade)+.39-.64*shade+.24*bright+.15*v);
      const tone=smooth(light);
      pixels.data[i*4]=mix(164+37*v,255,tone);
      pixels.data[i*4+1]=mix(185+29*v,254,tone);
      pixels.data[i*4+2]=mix(208+21*v,251,tone);
      pixels.data[i*4+3]=smooth(unit(d*2.65))*(190+57*v);
    }
  }
  ctx.putImageData(pixels,0,0);g.drawImage(band,0,24,width,h*2);
}

// Far districts only. Use rough compass sectors (centre and half-angle in
// degrees, apparent height) to leave the open sea and hills unobstructed.
// Nearby buildings are drawn separately using projected map footprints.
const districts={
  abudhabi:[[205,43,13],[26,50,9],[271,21,7]],
  jeddah:[[98,92,28],[159,38,47],[25,21,22]],
  melbourne:[[2,32,38],[53,28,14],[278,25,14]],
  montreal:[[305,39,31],[257,32,12],[80,29,9]],
  monaco:[[315,64,24],[47,35,33]],
  miami:[[140,54,12],[273,60,8]],madrid:[[243,38,26],[311,51,12]],
  baku:[[26,75,25],[260,32,36],[337,41,18]],
  singapore:[[233,43,65],[292,45,35],[345,49,28],[169,12,20]],
  mexico:[[266,81,22],[52,70,14]],interlagos:[[2,90,32],[96,40,18],[330,30,21]],
  vegas:[[202,51,40],[339,43,34],[270,32,19]],shanghai:[[156,83,12],[285,28,10]]
};
function skyline(g,w,rng,top,track){
  const sectors=districts[track.id],light=raceLight(track.id);
  const lit=light==='night',dusk=light==='dusk';
  const facades=lit?['#263552','#2e3a54','#273149','#1c2741']:
    dusk?['#765773','#906b7f','#966979','#765d78']:['#b6bcc2','#c8c5c2','#adb8c4','#afbbbf'];
  for(let x=0;x<w-38;){
    const bearing=skyBearing(track,x/w)*360;
    let height=0;
    for(const [centre,span,scale] of sectors){
      const d=Math.abs((bearing-centre+540)%360-180);
      if(d<span)height=Math.max(height,scale*smooth(1-d/span));
    }
    const spread=rng(),l=6+Math.floor(rng()*15);
    const y=Math.max(498,top[x]+4);
    const h=Math.round(2+height*(.19+.81*spread*spread));
    if(h>4){
      const step=spread>.84?3:0;
      const colour=facades[Math.floor(rng()*4)];
      const side=lit?'#151e35':dusk?'#694f69':'#95a5b5';
      const tint=lit?'#65718b':dusk?'#e1aaa0':'#ced1ce';
      g.fillStyle=colour;g.fillRect(x,y-h,l,h+16);
      g.fillStyle=side;g.fillRect(x+l*.69,y-h,l*.31,h+16);
      if(h>18&&step){
        g.fillStyle=colour;g.fillRect(x+2,y-h-step,l*.6,step);
        g.fillStyle=side;g.fillRect(x+l*.54,y-h-step,l*.21,step);
      }
      g.fillStyle=tint;g.fillRect(x,y-h,l,.87);
      for(let k=2.5;k<h;k+=3){
        if(lit||dusk){
          for(let j=1;j<l-1;j+=2.7){
            const v=rng();
            if(v<(dusk?.67:.4))continue;
            g.fillStyle=v>.79?'#fcd699':'#8daccf';
            g.fillRect(x+j,y-h+k,1.45,1.25);
          }
        }else{
          g.fillStyle='#758ca280';g.fillRect(x+1,y-h+k,l*.54,1);
        }
      }
      if(h>30&&spread>.86){
        g.fillStyle=side;g.fillRect(x+l*.46,y-h-step-6,1,7);
        if(lit){g.fillStyle='#f46c72';g.fillRect(x+l*.46,y-h-step-7,1.3,1.4);}
      }
    }
    x+=l+Math.floor(rng()*6);
  }
}
function ranges(g,w,h,track,rng,noise,[rise,relief,trees]) {
  const id=track.id;
  const light=raceLight(id);
  const city=districts[id];
  for(let layer=0;layer<4;layer++){
    const tops=new Float32Array(w+1);
    const scale=[1,.79,.58,.29][layer],base=514-rise*scale+layer*1.5;
    for(let x=0;x<=w;x++){
      const u=x===w?0:x/w;
      let a=0;
      for(let i=0;i<7;i++)a+=(noise(u,layer*19+i*1.6,10*(1<<i))-.5)*1.65**(1-i);
      const ridge=skylineSlope(track,u,layer);
      // The sky cylinder has radius 310 and height 487. Retain only small
      // procedural tree-line irregularities over the measured bearings.
      tops[x]=ridge==null?base+a*relief*scale:
        512-Math.max(-.018,ridge)*1024*310/487+(layer===3?10:0)+a*(trees*.37+.47);
    }
    const haze=g.createLinearGradient(0,base-42,0,542);
    if(light==='night'){
      haze.addColorStop(0,['#2a334c','#222d44','#1a263f','#14203a'][layer]);
      haze.addColorStop(1,'#26324a');
    }else if(light==='dusk'){
      haze.addColorStop(0,['#b77d82','#835e74','#59455f','#353959'][layer]);
      haze.addColorStop(1,'#936c83');
    }else{
      haze.addColorStop(0,['#94afc9','#7797ac','#537889','#416360'][layer]);
      haze.addColorStop(1,['#e4e8e6','#c2d4dc','#a8bfc5','#8ba6a6'][layer]);
    }
    g.fillStyle=haze;
    g.beginPath();g.moveTo(0,h);tops.forEach((v,x)=>g.lineTo(x,v));g.lineTo(w,h);g.fill();
    if(city && layer===1)skyline(g,w,rng,tops,track);
    if(layer<2)continue;
    for(let x=0;x<w;x++){
      const y=tops[x],t=trees*(.35+.65*rng());
      g.fillStyle=light==='night'?'#101a32aa':layer===2?'#4b666c4d':'#3459515a';
      g.fillRect(x,y-t,1,t+rng()*10);
      if(x%2===1 && (id==='spa'||id==='spielberg')){
        g.beginPath();g.moveTo(x,y-t*1.4);g.lineTo(x+1.9,y+4);g.lineTo(x-1.9,y+4);g.fill();
      }
    }
  }
}

// Sunlight and cloud noise are independent of the downloaded ridge
// bearings. Start them while the venue sheet is still over the wire.
export function skyBackdrop(track) {
  const rng=randomSource(431+track.id.length);
  let finish;
  const canvas=texture(4096,1024,(g,w,h)=>{
    const profile=climate[track.id]??(track.desert?[4,5,0,.018]:track.street?[6,8,3,.045]:[22,12,6,.075]),noise=field(rng);
    const look=raceLight(track.id),night=look==='night',dusk=look==='dusk';
    const grad=g.createLinearGradient(0,0,0,526);
    const skyTone=night?['#040616','#080d20','#101a33','#222f4c','#685268']:
      dusk?['#092452','#31538f','#7b82ac','#ff9c79','#ffda9c']:
      ['#16488f','#3887d5','#6ba9e5','#bcdcf2','#ebeff0'];
    [0,.51,.77,.945,1].forEach((stop,i)=>grad.addColorStop(stop,skyTone[i]));
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    g.fillStyle=dusk?'#ffb076':'#fff8eb';
    for(let x=0;x<w;x++){
      g.globalAlpha=(night?.018:dusk?.32:.26)*(.5+.5*Math.cos(tau*x/w-Math.atan2(sun[0],sun[2])))**5;
      g.fillRect(x,0,1,526);
    }
    g.globalAlpha=night?.039:dusk?.25:1;
    clouds(g,w,noise,profile[3]);
    g.globalAlpha=1;
    if(dusk){
      const x=w*Math.atan2(sun[0],sun[2])/tau;
      const disc=g.createRadialGradient(x,471,0,x,471,119);
      disc.addColorStop(0,'#fffcdf');disc.addColorStop(.056,'#fff5be');
      disc.addColorStop(.07,'#ffd987ca');disc.addColorStop(.28,'#ffb76978');disc.addColorStop(1,'#ff954500');
      g.fillStyle=disc;g.fillRect(x-120,350,240,238);
    }
    finish=()=>{ranges(g,w,h,track,rng,noise,profile);return canvas;};
  });
  return finish;
}

export function randomSource(seed) {
  const rng=()=>((seed=seed*16807%2147483647)/2147483647);
  rng.state=()=>seed;
  return rng;
}

// Identical painters for the parallel and synchronous paths. The worker
// receives only the chosen skyline and compass transform, never the world.
function paper(w,h){
  if(typeof document==='undefined')return new OffscreenCanvas(w,h);
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas;
}
function texture(w,h,paint){
  const canvas=paper(w,h);
  const g=canvas.getContext('2d');
  if(!g)throw Error('Missing texture canvas');
  paint(g,w,h);
  return canvas;
}

function asphalt(rng) {
  return texture(1024,1024,(g,w,h)=>{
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
  return texture(512,512,(g,w,h)=>{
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

// Seated figures share an alpha-tested sheet. Render them on the actual
// terraces to keep parallax and aisles visible from the driver's seat.
function spectators(id,random) {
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

// Hand-built foliage, four different silhouettes per biome. Multiple crossed
// planes keep the canopy in place when passing the trees or looking back.
function foliage(id,random) {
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

// Return the precise RNG state after the road and grass. The placement
// of trees, trackside props and stands must not depend on worker timing.
export const painters={
  sky:track=>skyBackdrop(track)(),
  asphalt:(_,rng)=>asphalt(rng),
  grass:(_,rng)=>verge(rng),
  leaves:track=>foliage(track.id,randomSource(909)),
  crowd:track=>spectators(track.id,randomSource(165))
};
