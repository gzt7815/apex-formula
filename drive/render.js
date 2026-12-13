import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCar } from '../model/car.js';
import { contacts } from '../model/contacts.js';
import { oval } from '../model/parts/studio.js';
import { buildScenery } from './scenery.js';
import { createPlanView } from './plan-view.js';
import { angle } from '../src/circuit.js';
import { clamp, CAR } from '../src/spec.js';

// Merge fixed meshes across assemblies, never across a moving pivot.
function batchFixed(root,pivots) {
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert();
  const groups=new Map();
  function collect(parent) {
    for(const child of parent.children) {
      if(pivots.has(child)) continue;
      if(child.isMesh) {
        const key=child.material.uuid+(child.geometry.index?'i':'f');
        if(!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(child);
      } else collect(child);
    }
  }
  collect(root);
  for(const meshes of groups.values()) {
    if(meshes.length<2) continue;
    const g=mergeGeometries(meshes.map(m=>m.geometry.applyMatrix4(
      new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld))));
    root.add(new T.Mesh(g,meshes[0].material));
    for(const mesh of meshes) {mesh.removeFromParent();mesh.geometry.dispose();}
  }
}

function mountCar(scene) {
  const base=new T.Group(), body=createCar({driving:true}), shade=contacts();
  scene.add(base);
  base.add(body,shade);
  shade.position.y=.029;
  shade.scale.set(1.11,1.16,1);
  shade.material.opacity=1.65;
  // Align the CG to the physics wheelbase. Keep independent rolling hubs
  // in the road frame so that sprung heave and pitch don't lift the tyres.
  const shift=CAR.wheelbase*(1-CAR.frontFraction)-1.49;
  shade.position.x=body.position.x=shift;
  const wheels=['Front left','Front right','Rear left','Rear right'].map(name=>{
    const wheel=body.getObjectByName(name);
    base.add(wheel);
    wheel.position.x+=shift;
    return wheel;
  });
  const flap=body.getObjectByName('DRS hinge');
  const controls=body.getObjectByName('Display and controls');
  const helmet=new T.Group();
  helmet.userData.driving=true;
  body.add(helmet);
  const enamel=color=>new T.MeshStandardMaterial({color,roughness:.31,metalness:.14});
  oval(helmet,enamel(0xfff1d6),[-.03,.703,0],[.147,.157,.129]);
  oval(helmet,enamel(0x152332),[.01,.711,0],[.131,.069,.137]);
  oval(helmet,enamel(0xff661b),[-.033,.736,0],[.143,.128,.086]);
  // Static studio PBR materials share a lighter shader on track.
  const converted=new Map();
  base.traverse(obj=>{
    const m=obj.material;
    if(!m?.isMeshStandardMaterial) return;
    if(!converted.has(m)) {
      const fast=new T.MeshPhongMaterial({color:m.color,map:m.map,side:m.side,
        specular:new T.Color().setScalar(m.roughness>.6?.017:.052+.26*(1-m.roughness)),
        shininess:Math.max(4,96*(1-m.roughness)),transparent:m.transparent,
        depthWrite:m.depthWrite,alphaTest:m.alphaTest,emissive:m.emissive,
        emissiveIntensity:m.emissiveIntensity,polygonOffset:m.polygonOffset,
        polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits});
      converted.set(m,fast);
    }
    obj.material=converted.get(m);
  });
  batchFixed(body,new Set([flap,controls,helmet]));
  return (s,p)=>{
    base.position.set(s.x,p.z+.003,-s.y);
    base.rotation.set(Math.atan(p.slope*Math.sin(p.heading-s.heading)),s.heading,
      Math.atan(p.slope*Math.cos(p.heading-s.heading)),'YZX');
    const compression=s.wheels.reduce((total,w)=>total+w.staticTravel*.25,0);
    body.position.y=s.suspension.heave-compression;
    body.rotation.set(s.roll,0,s.pitch);
    flap.rotation.z=.54*s.drsOpening;
    controls.rotation.x=-s.steerAngle*5.3;
    helmet.rotation.z=-.002*s.ax;
    wheels.forEach((wheel,i)=>{
      const w=s.wheels[i];
      wheel.position.y=.36+w.hubHeight;
      const left=i%2===0;
      wheel.rotation.set(0,w.steer+(left?Math.PI:0),left?w.rotation:-w.rotation,'YXZ');
    });
  };
}

export function createView(container,track,onLost) {
  const canvas=document.createElement('canvas');
  const attributes={antialias:false,powerPreference:'high-performance'};
  let context;
  try {context=canvas.getContext('webgl2',{...attributes,alpha:true});} catch {}
  if(!context || context.isContextLost()) return createPlanView(container,track);
  const renderer=new T.WebGLRenderer({canvas,context,...attributes});
  container.dataset.renderer='3d';
  renderer.domElement.setAttribute('aria-label','APEX 27 号赛车 · 云岭试车场');
  container.append(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.07,455);
  const sky=buildScenery(scene,track),pose=mountCar(scene);
  const gl=renderer.getContext();
  let fence=null;
  // Avoid accumulating several stale views on a busy or software GPU. Never
  // block physics/input waiting for a frame. Camera changes force a redraw.
  function ready() {
    if(!fence) return true;
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence);
    fence=null;
    return true;
  }
  const key=new T.DirectionalLight(0xfff2d8,2.2);
  key.position.set(-6,9,-4);
  scene.add(key,new T.HemisphereLight(0xe5f4ff,0xc4b6b3,1.96));
  let bearing=0,zoom=0,quality=1,average=16,samples=0;
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    const density=Math.min(devicePixelRatio,1.7,Math.sqrt(2450000/(innerWidth*innerHeight)));
    renderer.setPixelRatio(quality*density);
    renderer.setSize(innerWidth,innerHeight,false);
  }
  resize();
  function draw(session,mode,dt=0,snap=false) {
    const s=session.state,p=session.pose;
    if(dt>0 && !snap) {
      average+=.06*(Math.min(120,dt*1000)-average);
      if(++samples>=48 || (average>45 && samples>=4)) {
        samples=0;
        const next=clamp(quality+(average>45?-.26:average>24?-.10:average<17.7?.055:0),.54,1);
        if(next!==quality){quality=next;resize();}
      }
    }
    pose(s,p);
    const speed=clamp(s.speed/86,0,1);
    const lag=snap?1:1-Math.exp(-dt*12);
    bearing+=angle(s.heading-bearing)*lag;
    zoom+=(speed-zoom)*lag;
    const pitch=Math.atan(p.slope*Math.cos(s.heading-p.heading));
    const onboard=mode===1,high=mode===2;
    camera.near=onboard?.075:.45;
    const yaw=onboard?s.heading:bearing;
    const narrow=clamp((.93-camera.aspect)*1.6,0,1);
    const back=onboard?-.24:(high?10.9:8.02)+zoom*.39+1.7*narrow;
    const up=onboard?1.16:(high?4.14:2.39)+narrow*.36;
    const height=p.z+up-back*Math.tan(pitch)+(onboard?s.suspension.heave:0);
    camera.position.set(s.x-back*Math.cos(yaw),height,-s.y+back*Math.sin(yaw));
    const look=yaw+clamp((onboard?.08:.185)*s.yawRate,-.135,.135);
    const down=(onboard?.076:high?.244:.154)+.027*narrow-pitch;
    camera.lookAt(camera.position.x+Math.cos(look),height-Math.tan(down),camera.position.z-Math.sin(look));
    camera.rotateZ(onboard?s.roll*.64:clamp(s.transferY*.0005,-.022,.022));
    camera.fov=(onboard?68:high?54:48)+6*zoom+9*narrow;
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    renderer.render(scene,camera);
    if(fence) gl.deleteSync(fence);
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }
  canvas.addEventListener('webglcontextlost',()=>{
    if(!onLost) return;
    canvas.remove();
    onLost();
    renderer.dispose();
  },{once:true});
  return {draw,resize,ready,lost:()=>gl.isContextLost()};
}
