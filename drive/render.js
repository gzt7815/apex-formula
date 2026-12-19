import * as T from 'three';
import { pitMotion } from '../src/pit-motion.js';
import { pitEquipment } from './pit-crew.js';
import { sun,raceLight } from '../src/lighting.js';
import { mountCourse } from './course-loading.js';
import { mountSpray } from './spray.js';
import { mountLine } from './line.js';
import { mountBoards } from './marker.js';
import { cancelMaps } from './atlas-loader.js';
import { createPlanView } from './plan-view.js';
import { chaseFraming, displayPose, renderScale } from '../src/chase.js';
import { AdaptiveResolution,FrameQueue } from '../src/frame-times.js';
import { speedBlur } from './motion.js';
import { clamp } from '../src/spec.js';
import { mountGhost,mountRivals } from '../model/opponents.js';
import {mountCar,lacquer} from './vehicle-view.js';

export async function createView(container,track,onLost,vehicle,chase='close',route,quality='native',motion='standard',planned) {
  const canvas=document.createElement('canvas');
  const attributes={antialias:true,stencil:motion!=='off',powerPreference:'high-performance'};
  let context;
  try {context=canvas.getContext('webgl2',{...attributes,alpha:true});} catch {}
  if(!context || context.isContextLost()){
    planned?.cancel();
    cancelMaps(true);
    return createPlanView(container,track);
  }
  const renderer=new T.WebGLRenderer({canvas,context,...attributes});
  container.dataset.renderer='3d';
  container.dataset.chase=chase;
  renderer.domElement.setAttribute('aria-label',vehicle.name+' · '+track.name);
  container.append(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.07,455);
  const lighting=raceLight(track.id),night=lighting==='night',dusk=lighting==='dusk';
  const power=night?2.48:dusk?2.53:2.82;
  const key=new T.DirectionalLight(night?0xecf5ff:dusk?0xffc09b:0xfff1df,power);
  key.position.set(...(night?[3,12,4]:dusk?[5.4,3.2,8.8]:sun));
  scene.add(key,new T.HemisphereLight(night?0xcee0ff:0xe3efff,
    night?0x777ca3:dusk?0xab7a78:0x998b83,night?1.77:1.37));
  if(night||dusk){
    const rim=new T.DirectionalLight(0xb9d8ff,night?.87:.58);
    rim.position.set(-4,3,-6);scene.add(rim);
  }
  scene.fog=new T.FogExp2(night?'#26334b':dusk?'#da9e91':'#bdd4e4',track.id==='shanghai'?.0035:night?.0036:.00295);
  // Submit the vehicle programs and maps to the same GL context that
  // will draw the grid. The CPU can construct the circuit while the GPU
  // processes this work. Keep the rig outside the static survey batches.
  const pending=planned&&mountCourse(scene,track,route,renderer,planned);
  const car=new T.Group(),pose=mountCar(car,vehicle,lighting,renderer);
  const materials=renderer.compile(car,camera,scene);
  const maps=new Set();
  for(const material of materials)if(material.map)maps.add(material.map);
  for(const map of maps)renderer.initTexture(map);
  context.flush();
  const {sky,updateWalls,sunlight,brakeBoards,fence}=await (pending??mountCourse(scene,track,route,renderer));
  // A device can lose the context while the worker hands over a map,
  // before the live-session recovery listener has been installed.
  if(context.isContextLost()){
    canvas.remove();renderer.dispose();
    return createPlanView(container,track);
  }
  // Survey batches live in world coordinates. Wall deflection edits their
  // vertices, not their transforms. Avoid re-composing the whole circuit
  // for every frame and again for the mirrors. The sky follows the camera.
  scene.updateMatrixWorld(true);
  scene.matrixAutoUpdate=false;
  for(const part of scene.children)if(part!==sky)part.traverse(node=>{node.matrixAutoUpdate=false;});
  const blur=speedBlur(renderer,scene,motion,brakeBoards,fence);
  const activeMotion=blur?motion:'off';
  container.dataset.motion=activeMotion;
  scene.add(car);
  const spray=mountSpray(scene);
  const service=track.pitLane?pitEquipment(scene,track,container):null;
  const line=mountLine(scene),boards=mountBoards(scene);
  const gl=renderer.getContext();
  const frames=new FrameQueue(gl);
  let traffic,reference;
  let resolution,width,height,density,lenses;
  function setBuffer(){
    const next=renderScale(width,height,devicePixelRatio,quality,resolution.step);
    if(next===density)return;
    density=next;
    frames.clear();
    renderer.setDrawingBufferSize(width,height,density);
    blur?.resize(canvas.width,canvas.height);
  }
  function resize(w=innerWidth,h=innerHeight){
    width=Math.max(1,w);height=Math.max(1,h);
    camera.aspect=width/height;
    // The cockpit owns its own projection. All other views hold their
    // chosen distance and lens through acceleration, braking and turns.
    lenses=[chase,'roof',null,'high'].map(view=>view&&chaseFraming(view,camera.aspect));
    resolution=new AdaptiveResolution();
    density=null;
    setBuffer();
    container.dataset.quality=quality;
  }
  function complete(now){
    if(frames.completed&&resolution.complete(now,quality==='auto'))setBuffer();
  }
  resize();
  function draw(session,mode,_dt,_snap,rivals=session.rivals,remainder=0,handRoll=0) {
    if(_snap)frames.clear();
    const {state:s,pose:p,rig,dt}=displayPose(session,remainder);
    const cockpit=mode===2;
    const depth=session.guided?.pose.depth??0;
    const daylight=sunlight(p.d,p.offset)*(1-.74*clamp((depth-3.8)/2.85,0,1));
    key.intensity=power*daylight;
    service?.(session.paddock??session.race,s);
    const tools=pitMotion(session.guided);
    const seat=pose(s,p,cockpit,daylight,dt,tools);
    const cars=Array.isArray(rivals)?rivals:rivals?.cars;
    if(cars?.length)traffic??=mountRivals(scene,cars,container,lighting,lacquer);
    traffic?.(cars,s);
    const ghost=session.ghost?.car;
    if(ghost?.fade)reference??=mountGhost(scene);
    reference?.(ghost);
    container.toggleAttribute('data-ghost',!!ghost?.fade);
    updateWalls(session);
    spray(session,canvas.height);
    line(session);
    const {pitch}=rig;
    const onboard=mode===1,high=mode===3;
    if(cockpit){
      sky.position.copy(camera.position);
      seat.render(renderer,scene,camera,s,rig,_snap,session);
    }else{
      camera.near=onboard?.075:.45;
      // In chase views swing out over the fast lane, away from the garage
      // awning. The same physical clock drives camera, crew and release.
      // Onboard views stay with the driver throughout the stop.
      const shot=!onboard&&tools?tools.shot:0;
      const travel=tools?.t??0;
      const pan=travel*travel*(3-2*travel);
      const yaw=onboard?s.heading:rig.yaw+shot*(session.guided?.cfg.side??0)*(.94+.344*pan);
      const {back:reach,height:heightAbove,down:tilt,fov,narrow}=lenses[mode];
      const confined=clamp(depth/4,0,1);
      const baseReach=reach+(Math.min(reach,5.65)-reach)*confined;
      const baseUp=heightAbove+(Math.min(heightAbove,2.06)-heightAbove)*confined;
      const back=baseReach+(7.1+.28*pan-baseReach)*shot;
      const up=baseUp+(4.49+1.81*narrow-.68*pan-baseUp)*shot;
      const height=p.z+up-back*Math.tan(pitch);
      camera.position.set(s.x-back*Math.cos(yaw),height,-s.y+back*Math.sin(yaw));
      const follow=tilt-pitch;
      const down=follow+(Math.atan2(up-.36,Math.max(.1,back))-pitch-follow)*shot;
      camera.lookAt(camera.position.x+Math.cos(yaw),height-Math.tan(down),camera.position.z-Math.sin(yaw));
      if(!onboard&&depth>0){
        const behind=session.guided.behind(back);
        const w=confined*confined*(3-2*confined);
        const u=camera.position.x+(behind.x-camera.position.x)*w;
        const v=camera.position.z+(-behind.y-camera.position.z)*w;
        const h=height+(behind.z+up-height)*w;
        const aim=height-Math.tan(down)*back;
        camera.position.set(u,h,v);
        camera.lookAt(s.x,aim+(p.z+.50-aim)*w,-s.y);
      }
      camera.rotateZ(-rig.cross*(onboard?.88:high?.2:.46));
      camera.fov=fov;
      camera.fov+=shot*(Math.max(44,Math.atan(4.89/(8*camera.aspect))*360/Math.PI)-camera.fov);
    }
    // Roll the camera with the handset so the world turns the other way
    // on its screen. Render all four corners, without cropping or zooming.
    if(handRoll)camera.rotateZ(handRoll);
    camera.updateProjectionMatrix();
    boards(session,camera);
    sky.position.copy(camera.position);
    blur?.prepare(seat,s,rig,!!session.guided);
    renderer.render(scene,camera);
    blur?.draw(camera,s,rig);
    frames.submit();
  }
  function lostContext(){
    if(!onLost) return;
    canvas.remove();
    onLost();
    renderer.dispose();
  }
  canvas.addEventListener('webglcontextlost',lostContext,{once:true});
  function dispose(){
    // Drop the context deliberately. This must not trigger the recovery
    // flow or replace a new race with the old lightweight view.
    canvas.removeEventListener('webglcontextlost',lostContext);
    frames.clear();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  return {draw,resize,dispose,motion:container.dataset.motion,ready:pipeline=>frames.ready(pipeline),complete,lost:()=>gl.isContextLost(),
    get completed(){return frames.completed;},
    busy:()=>frames.busy(),
    suspend:()=>resolution.suspend(),
    frameInfo:()=>({width:canvas.width,height:canvas.height,fps:resolution.fps}),
    setQuality(value,width,height){quality=value;resize(width,height);},
    // Only queried on explicit request, never during a normal drive.
    graphicsInfo(){
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,samples:gl.getParameter(gl.SAMPLES),
        calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    }};
}
