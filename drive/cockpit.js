import * as T from 'three';
import { CAR,clamp } from '../src/spec.js';
import { group,texture } from '../model/parts/studio.js';

// The cockpit is mounted on the very same column, mirrors and chassis as
// the exterior. Local X goes forward, Y is up and positive Z is right.
const panel=(parent,map,w,h,x,y=0,z=0)=>{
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

// One transparent print for six caps and three encoder scales. The cap
// faces, scales and mask rotate with the same column as the driver's hands.
function legends(controls) {
  const face=texture(1024,640,g=>{
    const print=(label,x,y,size,col='#f2f6fb')=>{
      g.font='900 '+size+'px Arial';g.textAlign='center';g.textBaseline='middle';
      g.fillStyle=col;g.fillText(label,x,y);
    };
    const at=(x,y)=>[512+x*4480,320-y*4480];
    for(const s of [-1,1]){
      const captions=s<0?['N','P','−']:['DRS','OT','+'];
      for(let i=0;i<3;i++){
        const [x,y]=at(s*(.088+(i===1?.003:0)),.045-.029*i);
        print(captions[i],x,y,captions[i].length>1?20:34);
      }
    }
    for(let k=-1;k<=1;k++){
      const [x,y]=at(.05*k,-.046);
      for(let i=0;i<13;i++){
        const a=(i-6)*.383;
        const mark=i%3===0;
        const point=r=>[x+r*Math.sin(a),y-r*Math.cos(a)];
        g.beginPath();g.moveTo(...point(78));g.lineTo(...point(mark?99:90));
        g.strokeStyle=mark?'#f8fafa':'#b0c3d5';g.lineWidth=mark?7:4;g.stroke();
      }
      print(['BB','MODE','DIFF'][k+1],x,y+84,22);
    }
    for(const y of [.052,-.015])for(const s of [-1,1]){
      const [x,h]=at(s*.068,y);
      g.beginPath();g.arc(x,h,6,0,Math.PI*2);g.strokeStyle='#101828';g.lineWidth=3;g.stroke();
    }
  });
  const print=panel(controls,face,1024/4480,640/4480,-.032,0);
  print.name='Control legends';
  print.material.transparent=true;
  print.material.depthWrite=false;
  print.material.alphaTest=.18;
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
  legends(hardware);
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
      eye.set(-.106,.758,0);
      body.localToWorld(eye);
      camera.position.copy(eye);
      // The camera rides with the chassis. The view follows the track's
      // slope and banking with the existing filtered horizon, never the stick.
      const tilt=.144-rig.pitch;
      camera.lookAt(eye.x+Math.cos(s.heading),eye.y-Math.tan(tilt),eye.z-Math.sin(s.heading));
      camera.rotateZ(-rig.cross);
      camera.near=.036;
      camera.fov=clamp(2*Math.atan(1.39/camera.aspect)*180/Math.PI,69,88);
      rear(renderer,scene,s,rig,force);
    }
  };
}
