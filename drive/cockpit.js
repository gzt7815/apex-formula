import * as T from 'three';
import { CAR,clamp } from '../src/spec.js';
import { group,oval,rod } from '../model/parts/studio.js';

// The cockpit is mounted on the very same column, mirrors and chassis as
// the exterior. Local X goes forward, Y is up and positive Z is right.
const panel=(parent,map,w,h,x,y,z=0)=>{
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
  face.position.set(x,y,z);face.rotation.y=-Math.PI/2;
  parent.add(face);
  return face;
};

function instruments(controls,vehicle){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=288;
  const g=canvas.getContext('2d',{alpha:false});
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;
  const screen=panel(controls,texture,.123,.071,-.030,.017);
  screen.name='Wheel LCD';
  const indicators=document.createElement('canvas');
  indicators.width=768;indicators.height=48;
  const leds=indicators.getContext('2d');
  const strip=new T.CanvasTexture(indicators);
  strip.colorSpace=T.SRGBColorSpace;
  strip.generateMipmaps=false;strip.minFilter=T.LinearFilter;
  panel(controls,strip,.151,.011,-.023,.065);
  const text=(value,x,y,size,color='#fbffff',align='center')=>{
    g.fillStyle=color;g.textAlign=align;
    g.font='900 '+size+'px Raj, Arial, sans-serif';g.fillText(value,x,y);
  };
  let before='',lights=-1,updated=-1,lastGear=-1;
  return (s)=>{
    const count=clamp(Math.floor((s.rpm-6100)/(CAR.shiftRPM-6100)*15),0,15);
    if(count!==lights){
      lights=count;leds.fillStyle='#05080c';leds.fillRect(0,0,768,48);
      for(let i=0;i<15;i++){
        const on=i<count;
        const c=i<5?'#42ff95':i<10?'#ff3b24':'#9da6ff';
        leds.shadowBlur=on?11:0;leds.shadowColor=c;
        leds.beginPath();leds.arc(27+i*51,24,18,0,2*Math.PI);
        leds.fillStyle=on?c:'#202933';leds.fill();
      }
      strip.needsUpdate=true;
    }
    if(s.time>=updated&&s.time-updated<1/30&&lastGear===s.gear)return;
    updated=s.time;lastGear=s.gear;
    const speed=Math.round(s.speed*3.6),battery=Math.round(s.charge*100);
    const rpm=Math.round(s.rpm/50)*50;
    const gas=Math.round(s.throttle*100),brake=Math.round(s.brake*100);
    const key=[s.gear,speed,battery,rpm,gas,brake,s.drs,s.drsAvailable,s.aids.stabilizing,document.fonts.status].join('/');
    if(key===before)return;
    before=key;
    g.fillStyle='#040911';g.fillRect(0,0,512,288);
    g.fillStyle='#1a2534';g.fillRect(166,8,180,226);
    g.fillStyle=vehicle.accent;g.fillRect(166,8,180,6);
    text('ERS',85,55,38,'#87d6fa');text(battery+'%',85,118,60);
    text('DRS',85,200,54,s.drs?'#5fffc1':s.drsAvailable?'#ffda5b':'#697c8c');
    text(s.gear,256,201,212,lights>=14?'#ff9458':'#fff');
    text('KM/H',426,53,37,'#ace7ff');text(speed,426,134,77);
    text(rpm,425,204,49,'#a9cae4');
    for(const [val,x,col] of [[brake,10,'#ff643b'],[gas,262,'#38f7ba']]){
      g.fillStyle='#263349';g.fillRect(x,248,240,25);
      g.fillStyle=col;g.fillRect(x,248,val*2.4,25);
    }
    texture.needsUpdate=true;
  };
}

function gloves(controls,paint){
  const ink=new T.MeshPhongMaterial({color:0x1d2733,specular:0x222936});
  const seam=new T.MeshPhongMaterial({color:0xf0f7fa});
  const glove=new T.MeshPhongMaterial({color:paint});
  const buttons=new T.MeshPhongMaterial({color:0xb8cad8});
  for(const side of [-1,1]){
    const palm=group(controls,'Stitched racing glove');
    palm.position.z=.137*side;
    oval(palm,ink,[-.027,-.006,.003*side],[.039,.059,.038]);
    oval(palm,glove,[-.039,-.007,.004*side],[.03,.055,.034]);
    oval(palm,seam,[-.043,.029,-.018*side],[.023,.018,.028]);
    oval(palm,ink,[-.045,.027,-.032*side],[.02,.013,.019]);
    for(let k=0;k<4;k++){
      const y=.039-.025*k;
      oval(palm,glove,[-.017,y,.024*side],[.031,.015,.018]);
      rod(palm,seam,[-.065,y-.005,-.004*side],[-.061,y+.004,.014*side],.0016);
    }
    for(let i=0;i<3;i++){
      rod(controls,ink,[-.031,.046-.029*i,.09*side],[-.032,.046-.029*i,.09*side],.007);
      rod(controls,buttons,[-.032,.046-.029*i,.09*side],[-.034,.046-.029*i,.09*side],.0033);
    }
  }
  for(let k=-1;k<=1;k++){
    const z=k*.05;
    for(let i=0;i<10;i++){
      const a=(i-4.5)*.49;
      const point=r=>[-.025,-.047+r*Math.cos(a),z+r*Math.sin(a)];
      rod(controls,seam,point(.019),point(.022),.0011);
    }
    rod(controls,seam,[-.041,-.047,z],[-.041,-.034,z+k*.005],.0021);
  }
}

function rearView(mirrors,base){
  // One rear panorama shared by both pieces of glass. Cropping separate
  // halves and reversing U preserves the driver's left/right convention.
  const camera=new T.PerspectiveCamera(23,5,1,340);
  const target=new T.WebGLRenderTarget(640,128);
  target.texture.generateMipmaps=false;
  for(const mirror of mirrors){
    const glass=panel(mirror,target.texture,.198,.035,-.042,.003);
    const uv=glass.geometry.getAttribute('uv');
    const start=mirror.position.z<0?.978:.525;
    for(let i=0;i<uv.count;i++)uv.setX(i,start-uv.getX(i)*.503);
    glass.name='Live mirror glass';
  }
  let frame=-Infinity;
  return (renderer,scene,s,rig,force)=>{
    if(!force&&s.time>=frame&&s.time-frame<.078)return;
    frame=s.time;
    camera.position.copy(base.position);
    camera.position.y+=.82;
    camera.lookAt(camera.position.x-Math.cos(s.heading),camera.position.y-.051-Math.tan(rig.pitch),camera.position.z+Math.sin(s.heading));
    camera.rotateZ(rig.cross);
    base.visible=false;
    renderer.setRenderTarget(target);
    try{renderer.render(scene,camera);}
    finally{renderer.setRenderTarget(null);base.visible=true;}
  };
}

export function cockpitSeat(base,body,controls,vehicle){
  const hardware=group(controls,'Driver controls');
  gloves(hardware,vehicle.paint);
  const display=instruments(hardware,vehicle);
  const mirrors=[];
  body.traverse(node=>{if(node.name==='Mirror with lower aero slat')mirrors.push(node);});
  const rear=rearView(mirrors,base);
  const glass=mirrors.map(m=>m.getObjectByName('Live mirror glass'));
  const eye=new T.Vector3();
  return {
    hardware,
    visibility(active){
      hardware.visible=active;
      for(const pane of glass)pane.visible=active;
    },
    render(renderer,scene,camera,s,rig,force){
      display(s);
      eye.set(-.091,.773,0);
      body.localToWorld(eye);
      camera.position.copy(eye);
      // The camera rides with the chassis. The view follows the track's
      // slope and banking with the existing filtered horizon, never the stick.
      const tilt=.165-rig.pitch;
      camera.lookAt(eye.x+Math.cos(s.heading),eye.y-Math.tan(tilt),eye.z-Math.sin(s.heading));
      camera.rotateZ(-rig.cross);
      camera.near=.036;
      camera.fov=clamp(2*Math.atan(1.39/camera.aspect)*180/Math.PI,69,88);
      rear(renderer,scene,s,rig,force);
    }
  };
}
