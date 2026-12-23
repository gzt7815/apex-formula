import * as T from 'three';
import { clamp } from '../../src/physics/spec.js';
import {carLayout} from '../../src/cars/car-layout.js';

// Paint a monochrome glyph sheet once on entry. The screen is 512 by 288
// in layout coordinates, including on the smaller smooth texture. The
// digits occupy five columns on the left, fixed labels two on the right.
function typeSheet(width,classic=false){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=width*9/16;
  const g=canvas.getContext('2d',{alpha:false});
  g.scale(width/512,width/512);
  g.fillStyle='black';g.fillRect(0,0,512,288);
  g.fillStyle='white';g.textAlign='center';
  const face=classic?'"Courier New",monospace':'Raj, Arial, sans-serif';
  g.font='900 100px '+face;
  for(let i=0;i<10;i++)g.fillText(String(i),34+i%5*68,90+108*Math.floor(i/5),49);
  g.font='900 28px '+face;
  const labels=classic?['KM/H','RPM','ENGINE','KERS','DRS','V8','V10']:
    ['ERS','OVT','DRS','FIX','STR','TURN','PIT','INV','KM/H','L','%'];
  labels.forEach((label,i)=>{
    g.fillText(label,383+i%2*86,32+48*Math.floor(i/2),78);
  });
  const texture=new T.CanvasTexture(canvas);
  texture.minFilter=T.LinearMipmapLinearFilter;
  return texture;
}

// Only the LCD uses this shader. Read the glyph under this pixel, without
// uploading a new canvas or drawing a separate mesh per digit. Compute the
// screen footprint before branching so mip choice is stable near cell edges.
const glyphs=`
  uniform vec4 wheelValues;
  float letter(vec2 at,vec2 local,vec2 bounds,float scale){
    if(any(greaterThan(abs(local),bounds)))return 0.;
    vec2 uv=(at+local)/vec2(512.,288.);
    float texels=scale*float(textureSize(map,0).x)/512.;
    return textureLod(map,vec2(uv.x,1.-uv.y),clamp(log2(max(texels,1.)),0.,1.5)).r;
  }
  float labelInk(vec2 p,float id,vec2 baseline,float size,float pixel){
    vec2 cell=vec2(383.+86.*mod(id,2.),24.+48.*floor(id*.5));
    vec2 local=(p-baseline)*(28./size)+vec2(0.,8.);
    return letter(cell,local,vec2(41.,22.),pixel*28./size);
  }
  float numberInk(vec2 p,float value,float count,vec2 baseline,float size,float pixel){
    vec2 local=(p-baseline)*(100./size);
    float advance=count==1.?68.:51.;
    float x=local.x/advance+count*.5;
    if(x<0.||x>=count)return 0.;
    float place=count-1.-floor(x);
    float divisor=place==0.?1.:place==1.?10.:place==2.?100.:place==3.?1000.:10000.;
    float n=mod(floor(value/divisor),10.);
    vec2 cell=vec2(34.+68.*mod(n,5.),54.+108.*floor(n*.2));
    return letter(cell,vec2((fract(x)-.5)*advance,local.y+36.),vec2(32.,52.),pixel*100./size);
  }
  float places(float v){return v>=100.?3.:v>=10.?2.:1.;}
`;

const digits=glyphs+`
  uniform vec4 wheelBars, wheelStatus;
  uniform vec3 wheelAccent;
  vec3 segments(float x,float width,float count,float amount,vec3 ink){
    float idx=x*count/width;
    return x<0.||x>=width||fract(idx)*width/count>width/count-2.?vec3(.012,.027,.051):
      floor(idx)<amount?ink:vec3(.149,.2,.267);
  }
  vec3 readWheel(vec2 p){
    float pixel=max(length(dFdx(p)),length(dFdy(p)));
    vec3 bg=vec3(.012,.027,.051),fg=vec3(.984,1.,1.);
    const vec3 mint=vec3(.373,1.,.757);
    const vec3 hot=vec3(1.,.471,.322);
    float ink=0.;
    if(p.y>=247.&&p.y<272.){
      bg=p.x<256.?segments(p.x-10.,243.,16.,wheelBars.x,vec3(1.,.38,.247)):
                   segments(p.x-261.,243.,16.,wheelBars.y,vec3(.22,.969,.729));
    }else if(p.x>=166.&&p.x<341.&&p.y>=6.&&p.y<231.){
      bg=p.y<13.?wheelAccent:vec3(.067,.133,.192);
      if(p.y<188.){
        ink=numberInk(p,wheelValues.z,1.,vec2(254.,180.),196.,pixel);
        if(wheelStatus.x>=14.)fg=hot;
      }else{
        float lap=wheelStatus.y;
        if(lap<0.){
          ink=labelInk(p,lap< -1.?6.:7.,vec2(254.,222.),38.,pixel);
          fg=lap< -1.?vec3(1.,.816,.404):hot;
        }else{
          float n=max(2.,places(lap));
          ink=labelInk(p,9.,vec2(254.-n*9.7,222.),38.,pixel)+
              numberInk(p,lap,n,vec2(264.,222.),38.,pixel);
          fg=vec3(.608,.933,.843);
        }
      }
    }else if(p.x<158.||p.x>=348.){
      if(p.y>=157.&&p.y<160.)bg=vec3(.11,.188,.243);
      else if(p.x<158.){
        if(p.y<53.){
          ink=labelInk(p,wheelStatus.z,vec2(80.,42.),37.,pixel);
          if(wheelStatus.z>0.)fg=mint;
        }else if(p.y<120.){
          float n=places(wheelValues.w);
          ink=numberInk(p,wheelValues.w,n,vec2(55.,106.),63.,pixel)+
              labelInk(p,10.,vec2(80.+n*16.,106.),63.,pixel);
        }else if(p.y>=121.&&p.y<135.){
          bg=segments(p.x-11.,143.,12.,wheelBars.z,vec3(.22,.929,.753));
        }else if(p.y>=160.){
          ink=labelInk(p,wheelStatus.w,vec2(80.,220.),51.,pixel);
          fg=wheelBars.w>1.?mint:wheelBars.w>0.?vec3(1.,.855,.357):vec3(.396,.471,.529);
        }
      }else if(p.y<56.){
        ink=labelInk(p,8.,vec2(429.,42.),37.,pixel);
        fg=vec3(.612,.89,.937);
      }else if(p.y<157.){
        ink=numberInk(p,wheelValues.x,places(wheelValues.x),vec2(429.,134.),87.,pixel);
      }else{
        float rpm=wheelValues.y;
        ink=numberInk(p,rpm,rpm>=10000.?5.:rpm>=1000.?4.:places(rpm),vec2(429.,218.),56.,pixel);
        fg=wheelStatus.x>=14.?vec3(1.,.58,.467):vec3(.753,.851,.929);
      }
    }
    float glass=dot(p,vec2(92.,287.))/90833.;
    vec3 rgb=mix(bg,fg,min(1.,ink));
    return mix(rgb,vec3(.628,.831,1.),glass<.515 ? .086*(1.-glass):0.);
  }
`;

export function wheelDisplay(controls,vehicle,width,panel){
  const {spec}=carLayout(vehicle);
  const screen=panel(controls,typeSheet(width),.123,.071,-.030,.017);
  screen.name='Wheel LCD';
  const values=new T.Vector4(),bars=new T.Vector4(),status=new T.Vector4();
  const accent=new T.Color(vehicle.accent).convertLinearToSRGB();
  screen.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wheelValues:{value:values},wheelBars:{value:bars},
      wheelStatus:{value:status},wheelAccent:{value:accent}});
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+digits)
      .replace('#include <map_fragment>',
        'diffuseColor *= sRGBTransferEOTF(vec4(readWheel(vec2(vMapUv.x,1.-vMapUv.y)*vec2(512.,288.)),1.));');
  };
  const indicators=document.createElement('canvas');
  // Keep every shift-light state in one GPU texture. A change in RPM
  // moves the UV window without repainting 15 halos or uploading a canvas.
  indicators.width=768;indicators.height=48*16;
  const leds=indicators.getContext('2d');
  function light(i,on){
    const c=i<5?'#42ff95':i<10?'#ff3b24':'#907cff';
    const x=27+i*51;
    leds.shadowBlur=0;
    leds.beginPath();leds.arc(x,24,20,0,2*Math.PI);leds.fillStyle='#343945';leds.fill();
    leds.shadowBlur=on?13:0;leds.shadowColor=c;
    leds.beginPath();leds.arc(x,24,16,0,2*Math.PI);
    leds.fillStyle=on?c:'#121925';leds.fill();
    leds.fillStyle=on?'#f9ffff':'#ffffff22';
    leds.beginPath();leds.arc(x-1,21,on?8:5,0,2*Math.PI);leds.fill();
  }
  // Start with all lamps dark. Each following row adds one more light.
  leds.fillStyle='#05080c';leds.fillRect(0,0,768,48);
  for(let i=0;i<15;i++)light(i,false);
  for(let i=0;i<15;i++){
    const y=(i+1)*48;
    leds.drawImage(indicators,0,y-48,768,48,0,y,768,48);
    leds.save();leds.translate(0,y);
    leds.beginPath();leds.rect(0,0,768,48);leds.clip();
    light(i,true);
    leds.restore();
  }
  const strip=new T.CanvasTexture(indicators);
  strip.colorSpace=T.SRGBColorSpace;
  strip.generateMipmaps=false;strip.minFilter=T.LinearFilter;
  strip.repeat.y=47/indicators.height;
  panel(controls,strip,.151,.011,-.023,.065);
  const lit=value=>Math.round(16*Math.round(value*100)/100);
  return (s,session)=>{
    const lights=clamp(Math.floor((s.rpm/spec.shiftRPM-.5)*30),0,15);
    strip.offset.y=((15-lights)*48+.5)/indicators.height;
    const battery=Math.round(s.charge*100);
    values.set(Math.round(s.speed*3.6),Math.round(s.rpm/50)*50,s.gear,battery);
    bars.set(lit(s.brake),lit(s.throttle),Math.round(12*battery/100),s.drs?2:s.drsAvailable?1:0);
    const wing=s.drsBlocked?3:spec.wing==='active'?(s.powerMap?.fixedWing?3:s.drs?4:5):2;
    status.set(lights,session.guided?-2:session.invalid?-1:session.lap,s.overtakeActive?1:0,wing);
  };
}

// Period cars keep their own fixed or column-mounted instrument panel.
// The entire atlas is uploaded once. Only two vec4s change as revs rise.
const classicLCD=glyphs+`
  uniform vec4 classicStatus;
  vec3 readClassic(vec2 p){
    float pixel=max(length(dFdx(p)),length(dFdy(p)));
    float speed=wheelValues.x,rpm=wheelValues.y;
    float n=rpm>=10000.?5.:rpm>=1000.?4.:places(rpm);
    float ink=0.;
    vec3 frame=vec3(.055,.063,.063);
    bool warn=classicStatus.y>.5;
    if(p.x<6.||p.x>=506.||p.y>=274.)return frame;
    if(classicStatus.w>.5){
      if(p.y<16.)return frame;
      if(p.x>=477.&&p.x<493.&&p.y>=40.&&p.y<90.)
        return warn?vec3(.99,.31,.13):vec3(.20,.10,.075);
      if((abs(p.x-189.)<=1.5&&abs(p.y-143.)<116.)||
         (abs(p.y-118.)<=1.75&&abs(p.x-253.)<227.))return vec3(.20,.19,.16);
      if(p.y<118.){
        ink=p.x<189.?labelInk(p,0.,vec2(98.,93.),55.,pixel):
          labelInk(p,2.,vec2(281.,93.),48.,pixel)+labelInk(p,1.,vec2(404.,93.),48.,pixel);
      }else{
        ink=p.x<189.?numberInk(p,speed,places(speed),vec2(98.,234.),101.,pixel):
                     numberInk(p,rpm,n,vec2(338.,234.),100.,pixel);
      }
      return mix(vec3(.655,.596,.443),vec3(.13,.122,.09),min(1.,ink));
    }
    if(p.y<38.){
      float i=(p.x-47.)/24.8;
      if(i<0.||i>=17.||fract(i)>.78||p.y<9.||p.y>=27.)return frame;
      if(floor(i)>=classicStatus.x)return vec3(.204,.212,.22);
      return i>=14.?vec3(.945,.27,.14):i>=10.?vec3(1.,.78,.208):vec3(.475,.875,.46);
    }
    vec3 fg=vec3(.09,.13,.114);
    if(p.x<192.){
      ink=p.y<110.?labelInk(p,0.,vec2(98.,95.),43.,pixel):
        numberInk(p,speed,places(speed),vec2(98.,216.),92.,pixel);
    }else if(p.x<309.){
      ink=numberInk(p,wheelValues.z,1.,vec2(254.,231.),199.,pixel);
      if(warn)fg=vec3(.88,.29,.14);
    }else if(p.y<94.)ink=labelInk(p,1.,vec2(407.,86.),37.,pixel);
    else if(p.y<184.)ink=numberInk(p,rpm,n,vec2(407.,163.),66.,pixel);
    else if(classicStatus.z==3.)ink=labelInk(p,3.,vec2(364.,236.),34.,pixel)+
      numberInk(p,wheelValues.w,places(wheelValues.w),vec2(460.,236.),43.,pixel);
    else ink=labelInk(p,classicStatus.z,vec2(407.,236.),42.,pixel);
    return mix(vec3(.725,.812,.678),fg,min(1.,ink));
  }
`;

export function periodDisplay(cabin,hardware,{low,spec},width,panel){
  const map=typeSheet(width,true);
  const face=low?panel(cabin,map,.179,.056,.301,.652):panel(hardware,map,.124,.071,-.030,.017);
  const values=new T.Vector4(),status=new T.Vector4();
  face.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wheelValues:{value:values},classicStatus:{value:status}});
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+classicLCD)
      .replace('#include <map_fragment>',
        'diffuseColor *= sRGBTransferEOTF(vec4(readClassic(vec2(vMapUv.x,1.-vMapUv.y)*vec2(512.,288.)),1.));');
  };
  return s=>{
    const rpm=s.rpm/spec.shiftRPM;
    values.set(Math.round(s.speed*3.6),Math.round(s.rpm/100)*100,s.gear,Math.round((s.charge??0)*100));
    const label=spec.hybrid?(s.drs?4:3):spec.cylinders===10?6:5;
    status.set(clamp(Math.ceil((rpm-.5)/.029),0,17),rpm>.977?1:0,label,low?1:0);
  };
}
