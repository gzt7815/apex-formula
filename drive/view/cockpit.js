import * as T from 'three';
import {carLayout} from '../../src/cars/car-layout.js';
import { clamp } from '../../src/physics/spec.js';
import { group,texture } from '../../model/parts/studio.js';
import { wheelDisplay,periodDisplay } from './wheel-display.js';
import { fitCabin } from './cabin.js';
import {prepareCourse} from '../track/course-batch.js';

// The cockpit is mounted on the very same column, mirrors and chassis as
// the exterior. Local X goes forward, Y is up and positive Z is right.
const panel=(parent,map,w,h,x,y=0,z=0)=>{
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
  face.position.set(x,y,z);face.rotation.y=-Math.PI/2;
  parent.add(face);
  return face;
};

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
    const first=frame===-Infinity;
    frame=s.time;
    camera.position.copy(base.position);
    camera.position.y+=.82;
    camera.lookAt(camera.position.x-Math.cos(s.heading),camera.position.y-.029-Math.tan(rig.pitch),camera.position.z+Math.sin(s.heading));
    camera.rotateZ(rig.cross);
    prepareRear?.(camera);
    base.visible=false;
    renderer.setRenderTarget(target);
    const restore=first?prepareCourse(scene,camera,true):null;
    try{renderer.render(scene,camera);}
    finally{restore?.();renderer.setRenderTarget(null);base.visible=true;}
  };
}

export function cockpitSeat(base,body,controls,vehicle,detail){
  const hardware=group(controls,'Driver controls');
  const cabin=fitCabin(body,hardware,vehicle);
  const layout=carLayout(vehicle);
  if(!layout.low)legends(hardware);
  const display=layout.modern?wheelDisplay(hardware,vehicle,detail.displayWidth,panel):periodDisplay(cabin,hardware,layout,detail.displayWidth,panel);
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
      // The low seat looks over a round wheel at the fixed tachometer.
      // Keep the modern driving position and the same stabilised horizon.
      const low=layout.low;
      eye.set((low?-.164:-.128)-.025*narrow,(low?.797:.777)-layout.drop,0);
      body.localToWorld(eye);
      camera.position.copy(eye);
      // The camera rides with the chassis. The view follows the track's
      // slope and banking with the existing filtered horizon, never the stick.
      const tilt=(low?.125:.101)+.027*narrow-rig.pitch;
      camera.lookAt(eye.x+Math.cos(s.heading),eye.y-Math.tan(tilt),eye.z-Math.sin(s.heading));
      camera.rotateZ(-rig.cross);
      camera.near=.036;
      camera.fov=clamp(2*Math.atan(1.455/camera.aspect)*180/Math.PI,67,88);
      rear(renderer,scene,s,rig,force,prepareRear,interval);
    }
  };
}
