import * as T from 'three';
import {carLayout} from '../src/car-layout.js';
import { clamp } from '../src/spec.js';
import { group,texture } from '../model/parts/studio.js';
import { fitCabin } from './cabin.js';

// The cockpit is mounted on the very same column, mirrors and chassis as
// the exterior. Local X goes forward, Y is up and positive Z is right.
const panel=(parent,map,w,h,x,y=0,z=0)=>{
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
  face.position.set(x,y,z);face.rotation.y=-Math.PI/2;
  parent.add(face);
  return face;
};

// The turbo car has a fixed instrument pack behind the round wheel.
// Pre-hybrid V8s use compact shift lamps and a segmented wheel display.
function periodDisplay(cabin,hardware,layout){
  const {low,spec}=layout;
  const map=texture(640,256,()=>{});
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const screen=low?panel(cabin,map,.179,.056,.301,.652):panel(hardware,map,.124,.071,-.030,.017);
  const g=map.image.getContext('2d');
  const row=(text,x,y,size,colour)=>{
    g.font='bold '+size+'px "Courier New",monospace';g.textAlign='center';
    g.fillStyle=colour;g.fillText(text,x,y);
  };
  let last='';
  return s=>{
    const rpm=Math.round(s.rpm/100),v=Math.round(s.speed*3.6),charge=Math.round(s.charge*100);
    const key=[rpm,s.gear,v,charge,s.drs,s.drsAvailable].join('/');
    if(key===last)return;
    last=key;
    g.fillStyle='#0e1010';g.fillRect(0,0,640,256);
    const warn=s.rpm>spec.shiftRPM*.977;
    if(low){
      g.fillStyle='#a79871';g.fillRect(8,15,624,226);
      g.fillStyle='#343028';g.fillRect(235,24,3,206);g.fillRect(33,104,567,3);
      const ink='#211f17';
      row('KM/H',122,83,65,ink);row(v,122,207,116,ink);
      row('ENGINE RPM',423,83,56,ink);row(rpm*100,422,210,114,ink);
      g.fillStyle=warn?'#fc5021':'#341913';g.fillRect(596,36,20,44);
      map.needsUpdate=true;
      return;
    }
    for(let i=0;i<17;i++){
      const active=s.rpm/spec.shiftRPM>.5+i*.029;
      g.fillStyle=!active?'#343638':i>13?'#f14524':i>9?'#ffc735':'#79df75';
      g.fillRect(59+i*31,8,24,16);
    }
    const digits='#b9cfad',ink='#17211d';
    g.fillStyle=digits;g.fillRect(7,34,626,210);
    row('KM/H',122,86,40,ink);row(v,122,192,90,ink);
    row(s.gear,318,202,184,warn?'#e04b24':ink);
    row('RPM',509,77,34,ink);row(rpm*100,509,146,65,ink);
    if(spec.hybrid)row(s.drs?'DRS':'KERS '+charge,512,211,39,ink);
    else row('V'+spec.cylinders,510,209,39,ink);
    map.needsUpdate=true;
  };
}

function instruments(controls,vehicle,width){
  const {spec}=carLayout(vehicle);
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=width*9/16;
  const g=canvas.getContext('2d',{alpha:false});
  g.scale(width/512,width/512);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;
  const screen=panel(controls,texture,.123,.071,-.030,.017);
  screen.name='Wheel LCD';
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
  const text=(value,x,y,size,color='#fbffff',align='center')=>{
    g.fillStyle=color;g.textAlign=align;
    g.font='900 '+size+'px Raj, Arial, sans-serif';g.fillText(value,x,y);
  };
  let before='',updated=-1,lastGear=-1;
  const bars=(x,y,w,h,amount,color,segments)=>{
    const d=w/segments;
    for(let i=0;i<segments;i++){
      g.fillStyle=i<Math.round(segments*amount/100)?color:'#263344';
      g.fillRect(x+i*d,y,d-2,h);
    }
  };
  return (s,session)=>{
    const lights=clamp(Math.floor((s.rpm/spec.shiftRPM-.5)*2*15),0,15);
    strip.offset.y=((15-lights)*48+.5)/indicators.height;
    if(s.time>=updated&&s.time-updated<1/30&&lastGear===s.gear)return;
    updated=s.time;lastGear=s.gear;
    const speed=Math.round(s.speed*3.6),battery=Math.round(s.charge*100);
    const rpm=Math.round(s.rpm/50)*50;
    const gas=Math.round(s.throttle*100),brake=Math.round(s.brake*100);
    const flag=session.guided?'PIT':session.invalid?'INV':'L'+String(session.lap).padStart(2,'0');
    const key=[s.gear,speed,battery,rpm,gas,brake,s.drs,s.drsAvailable,s.overtakeActive,s.aids.stabilizing,flag,document.fonts.status].join('/');
    if(key===before)return;
    before=key;
    g.fillStyle='#03070d';g.fillRect(0,0,512,288);
    g.fillStyle='#112231';g.fillRect(166,7,175,224);
    g.fillStyle=vehicle.accent;g.fillRect(166,6,175,7);
    g.fillStyle='#1c303e';g.fillRect(0,157,158,3);g.fillRect(348,157,164,3);
    text(s.overtakeActive?'OVT':'ERS',80,42,37,s.overtakeActive?'#5fffc1':'#86d4e7');text(battery+'%',81,106,63);
    bars(11,121,143,14,battery,'#38edc0',12);
    text(spec.wing==='active'?(s.powerMap?.fixedWing?'FIX':s.drs?'STR':'TURN'):'DRS',80,220,51,s.drs?'#5fffc1':s.drsAvailable?'#ffda5b':'#657887');
    text(s.gear,254,180,196,lights>=14?'#ff7852':'#fcfdff');
    text(flag,254,222,38,session.guided?'#ffd067':session.invalid?'#ff876b':'#9beed7');
    text('KM/H',429,42,37,'#9ce3ef');text(speed,429,134,87);
    text(rpm,429,218,56,lights>=14?'#ff9477':'#c0d9ed');
    bars(10,247,243,25,brake,'#ff613f',16);
    bars(261,247,243,25,gas,'#38f7ba',16);
    const glass=g.createLinearGradient(0,0,92,287);
    glass.addColorStop(0,'#a0d4ff16');glass.addColorStop(.51,'#9baad00b');glass.addColorStop(.52,'#00000000');
    g.fillStyle=glass;g.fillRect(0,0,512,288);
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

function rearView(mirrors,base,detail){
  // One rear panorama shared by both pieces of glass. Cropping separate
  // halves and reversing U preserves the driver's left/right convention.
  const camera=new T.PerspectiveCamera(16.5,7,.55,detail.rearRange);
  const target=new T.WebGLRenderTarget(detail.mirrors,detail.mirrors/7);
  target.texture.generateMipmaps=false;
  for(const mirror of mirrors){
    const glass=panel(mirror,target.texture,.198,.035,-.042,.003);
    const uv=glass.geometry.getAttribute('uv');
    const start=mirror.position.z<0?.978:.525;
    // Each glass is much wider than half of the render target. Crop in
    // height as well as width so cars behind retain their proportions.
    const crop=.503*camera.aspect*.035/.198;
    for(let i=0;i<uv.count;i++)uv.setXY(i,start-uv.getX(i)*.503,.5+(uv.getY(i)-.5)*crop);
    glass.name='Live mirror glass';
  }
  let frame=-Infinity;
  return (renderer,scene,s,rig,force,prepareRear,interval)=>{
    if(!force&&s.time>=frame&&s.time-frame<interval)return;
    frame=s.time;
    camera.position.copy(base.position);
    camera.position.y+=.82;
    camera.lookAt(camera.position.x-Math.cos(s.heading),camera.position.y-.029-Math.tan(rig.pitch),camera.position.z+Math.sin(s.heading));
    camera.rotateZ(rig.cross);
    prepareRear?.(camera);
    base.visible=false;
    renderer.setRenderTarget(target);
    try{renderer.render(scene,camera);}
    finally{renderer.setRenderTarget(null);base.visible=true;}
  };
}

export function cockpitSeat(base,body,controls,vehicle,detail){
  const hardware=group(controls,'Driver controls');
  const cabin=fitCabin(body,hardware,vehicle);
  const layout=carLayout(vehicle);
  if(!layout.low)legends(hardware);
  const display=layout.modern?instruments(hardware,vehicle,detail.displayWidth):periodDisplay(cabin,hardware,layout);
  const mirrors=[];
  body.traverse(node=>{if(node.name==='Mirror with lower aero slat')mirrors.push(node);});
  const rear=rearView(mirrors,base,detail);
  const glass=mirrors.map(m=>m.getObjectByName('Live mirror glass'));
  const eye=new T.Vector3();
  return {
    hardware,cabin,
    visibility(active){
      hardware.visible=cabin.visible=active;
      for(const pane of glass)pane.visible=active;
    },
    render(renderer,scene,camera,s,rig,force,session,prepareRear,interval=detail.mirrorInterval){
      display(s,session);
      // Both front tyres and the inboard portions of both mirrors fit on
      // a 16:9 display. A portrait screen leaves room for the whole wheel.
      const narrow=clamp((1.25-camera.aspect)*1.6,0,1);
      eye.set(-.128-.025*narrow,.777-layout.drop,0);
      body.localToWorld(eye);
      camera.position.copy(eye);
      // The camera rides with the chassis. The view follows the track's
      // slope and banking with the existing filtered horizon, never the stick.
      const tilt=.101+.027*narrow-rig.pitch;
      camera.lookAt(eye.x+Math.cos(s.heading),eye.y-Math.tan(tilt),eye.z-Math.sin(s.heading));
      camera.rotateZ(-rig.cross);
      camera.near=.036;
      camera.fov=clamp(2*Math.atan(1.455/camera.aspect)*180/Math.PI,67,88);
      rear(renderer,scene,s,rig,force,prepareRear,interval);
    }
  };
}
