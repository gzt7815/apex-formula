import * as T from 'three';
import {texture} from '../model/parts/studio.js';
import {unit} from '../src/spec.js';
import {skylineSlope} from '../src/relief.js';
import {sun,raceLight} from '../src/lighting.js';

const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const climate={
  // Far ridge above the horizon, relief, tree height and cloud cover.
  monza:[18,13,5,.02],silverstone:[5,5,3,.1],shanghai:[2,3,3,.04],
  spa:[55,33,9,.12],spielberg:[83,52,8,.06],interlagos:[32,23,5,.09],
  yunling:[104,66,8,.02]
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
  const w=width/2,h=244,band=document.createElement('canvas');
  band.width=w;band.height=h;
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

function skyline(g,w,rng,top,id){
  const city=id==='interlagos';
  const lit=raceLight(id)!=='day';
  for(let x=0;x<w-26;){
    const y=top[x]+4,r=rng(),l=4+Math.floor(rng()*10);
    const h=Math.round((lit?53:city?36:22)*r*r+5);
    const tone=lit?'#1b263f':city?['#c1bec0','#c8c5c2','#adb8c4','#afbbbf'][x%4]:'#b8c7d2';
    g.fillStyle=tone;g.fillRect(x,y-h,l,h+20);
    g.fillStyle=lit?'#101729':city?'#8b9eaa':'#9caebb';g.fillRect(x+l*.68,y-h,l*.32,h+20);
    if(h>22)g.fillRect(x+2,y-h-3,l*.4,3);
    g.fillStyle='#7089a078';
    for(let k=2;k<h;k+=3){
      if(lit){
        for(let j=1;j<l-1;j+=2.7){
          const v=rng();
          g.fillStyle=v>.79?'#fcd699':v>.43?'#7f9bbe':'#121d32';
          g.fillRect(x+j,y-h+k,1.45,1.25);
        }
      }else g.fillRect(x+1,y-h+k,l*.54,1);
    }
    if(lit&&h>33){g.fillStyle='#e74f54';g.fillRect(x+l*.5,y-h-4,1.58,1.67);}
    if(!city && rng()<.08)g.fillRect(x+2,y-h-11,1.6,13);
    x+=l+Math.floor(rng()*(city?5:10));
  }
}

function ranges(g,w,h,track,rng,noise,[rise,relief,trees]) {
  const id=track.id;
  const light=raceLight(id);
  const city=id==='interlagos'||id==='shanghai'||track.street||id==='melbourne'||id==='mexico'||
    id==='vegas'||id==='singapore'||id==='abudhabi'||id==='jeddah';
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
    if(city && layer===1)skyline(g,w,rng,tops,id);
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

export function panorama(scene,rng,track) {
  const sky=texture(4096,1024,(g,w,h)=>{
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
    ranges(g,w,h,track,rng,noise,profile);
  });
  sky.wrapS=T.RepeatWrapping;
  sky.anisotropy=1;
  // Keep the same horizon angle and extend the top row of sky through the
  // upper corners of a wide cockpit lens, including on steep climbs.
  const shell=new T.CylinderGeometry(310,310,2100,128,1,true);
  const uv=shell.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,.5+(uv.getY(i)-.5)*2100/487);
  const dome=new T.Mesh(shell,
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
