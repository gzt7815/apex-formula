import * as T from 'three';
import {texture} from '../model/parts/studio.js';
import {unit} from '../src/spec.js';
import {skyBearing,skylineSlope} from '../src/relief.js';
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
