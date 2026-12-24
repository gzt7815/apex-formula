import * as T from 'three';
import { pitMotion } from '../../src/race/pit-motion.js';
import { pitEquipment } from './pit-crew.js';
import { raceSurface } from '../track/race-surface.js';
import { mountCourse } from '../track/course-loading.js';
import { clipCourse,prepareCourse } from '../track/course-batch.js';
import { mountSpray } from './spray.js';
import { loadRain,overcast } from './weather.js';
import { mountLine } from './line.js';
import { mountBoards } from './marker.js';
import { cancelMaps,canRetainCourse } from '../startup/atlas-loader.js';
import { drivingBody } from './driving-body.js';
import { createPlanView } from './plan-view.js';
import { chaseFraming, displayPose } from '../../src/graphics/chase.js';
import { detailFor, initialStep, openingStep, renderScale } from '../../src/graphics/graphics.js';
import { AdaptiveResolution,FrameQueue } from '../../src/graphics/frame-times.js';
import { speedBlur } from './motion.js';
import { clamp } from '../../src/physics/spec.js';
import { mountGhost,mountRivals } from '../../model/opponents.js';
import {ghostReady} from '../../model/ghost-outline.js';
import {prepareGhost} from '../hud/ghost-store.js';
import {mountCar,lacquer} from './vehicle-view.js';

export async function createView(container,track,onLost,vehicle,chase='close',route,quality='native',motion='standard',planned,spareBody) {
  const started=performance.now();
  const detail=detailFor(quality),fast=quality==='fast';
  const surface=planned?.surface(motion,quality)??raceSurface(track,motion,quality);
  if(!surface){
    planned?.cancel();
    cancelMaps(true);
    return createPlanView(container,track);
  }
  const {renderer,canvas,context,scene,camera,lighting,key,power}=surface;
  container.dataset.renderer='3d';
  container.dataset.chassis=vehicle.model??'sf25';
  container.dataset.chase=chase;
  renderer.domElement.setAttribute('aria-label',vehicle.name+' · '+track.name);
  container.append(renderer.domElement);
  // Submit the vehicle programs and maps to the same GL context that
  // will draw the grid. The CPU can construct the circuit while the GPU
  // processes this work. Keep the rig outside the static survey batches.
  const shower=vehicle.weather?loadRain():null;
  const pending=planned&&mountCourse(scene,track,route,renderer,detail,planned);
  const shellStart=performance.now();
  const {body,phase,parked}=drivingBody(vehicle,planned?.body??spareBody,track.pitLane&&canRetainCourse(),detail.compact);
  spareBody=null;
  const rigStart=performance.now();
  const car=new T.Group(),pose=mountCar(car,vehicle,lighting,renderer,body,detail);
  const shaderStart=performance.now();
  const materials=renderer.compile(car,camera,scene);
  const maps=new Set();
  for(const material of materials)if(material.map)maps.add(material.map);
  for(const map of maps)renderer.initTexture(map);
  context.flush();
  const courseStart=performance.now();
  const {sky,updateWalls,sunlight,brakeBoards,fence,park}=await (pending??mountCourse(scene,track,route,renderer,detail));
  const effect=shower?await shower:null;
  const finishStart=performance.now();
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
  const releaseClipping=fast?clipCourse(scene):null;
  const rain=shower?overcast(surface,sky,vehicle.weather,detail.compact,effect):null;
  if(shower)container.dataset.rain=effect?'full':'overcast';
  else delete container.dataset.rain;
  track.environment?.({scene,sky,container,camera,compact:detail.compact});
  const blur=speedBlur(renderer,scene,motion,brakeBoards,fence,detail.blurPairs);
  const activeMotion=blur?motion:'off';
  container.dataset.motion=activeMotion;
  scene.add(car);
  const spray=mountSpray(scene);
  const service=track.pitLane?pitEquipment(scene,track,container,vehicle):null;
  const line=mountLine(scene),boards=mountBoards(scene);
  const gl=renderer.getContext();
  const frames=new FrameQueue(gl);
  let firstImage=true;
  let traffic,reference,grid=planned?.rivals,requestedGhost=false;
  planned=null;
  let resolution,width,height,density,lenses,budget=detail;
  function setBuffer(){
    budget=detailFor(quality,resolution.step);
    container.toggleAttribute('data-reduced-detail',budget!==detail);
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
    resolution=new AdaptiveResolution(openingStep(quality));
    density=null;
    setBuffer();
    container.dataset.quality=quality;
  }
  function complete(now){
    if(frames.completed&&resolution.complete(now,fast||quality==='auto',fast?initialStep:undefined))setBuffer();
  }
  resize();
  const stamps=[started,shellStart,rigStart,shaderStart,courseStart,finishStart,performance.now()];
  const costs=stamps.slice(1).map((end,i)=>Math.round(end-started)-Math.round(stamps[i]-started));
  canvas.dataset.bodyBuild=phase;
  canvas.dataset.buildTimes=costs.join(' ');
  if(parked)canvas.dataset.bodyBytes=parked.bytes;
  function draw(session,mode,_dt,_snap,rivals=session.rivals,remainder=0,handRoll=0) {
    if(_snap)frames.clear();
    const {state:s,pose:p,rig,dt}=displayPose(session,remainder);
    const cockpit=mode===2;
    const depth=session.guided?.pose.depth??0;
    const daylight=sunlight(p.d,p.offset)*(1-.74*clamp((depth-3.8)/2.85,0,1));
    key.intensity=power*daylight*(rain?.shade??1);
    rain?.draw?.(session,_dt);
    service?.(session.paddock??session.race,s);
    const tools=pitMotion(session.guided);
    const seat=pose(s,p,cockpit,daylight,dt,tools);
    const cars=Array.isArray(rivals)?rivals:rivals?.cars;
    if(cars?.length&&!traffic){
      traffic=mountRivals(scene,cars,container,lighting,lacquer,grid,vehicle,detail);
      grid=null;
    }
    if(!fast)traffic?.draw(cars,s);
    // The initial reference is ready before the grid. A later source
    // change or first-ever personal best can introduce a new reference.
    const lap=session.ghost,ghost=lap?.car;
    if(!requestedGhost&&lap?.enabled&&!session.assisted&&!session.guided&&!session.invalid&&
       (lap.reference||lap.source==='coach')){
      requestedGhost=true;
      prepareGhost(vehicle);
    }
    if(!reference&&(ghost?.fade||firstImage&&lap?.enabled&&lap.reference)&&ghostReady(vehicle))
      reference=mountGhost(scene,container,vehicle);
    reference?.draw(ghost,firstImage);
    container.toggleAttribute('data-ghost',!!reference&&!!ghost?.fade);
    container.toggleAttribute('data-ghost-clear',!!reference&&ghost?.fade>.84);
    updateWalls(session);
    spray(session,canvas.height);
    line(session);
    const {pitch}=rig;
    const onboard=mode===1,high=mode===3;
    if(cockpit){
      sky.position.copy(camera.position);
      seat.render(renderer,scene,camera,s,rig,_snap,session,
        fast&&traffic?rear=>traffic.draw(cars,s,rear,true,budget):null,budget.mirrorInterval);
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
    if(fast)traffic?.draw(cars,s,camera,false,budget);
    boards(session,camera);
    sky.position.copy(camera.position);
    blur?.prepare(seat,s,rig,!!session.guided);
    if(firstImage){
      const restore=prepareCourse(scene,camera);
      try{renderer.render(scene,camera);}
      finally{restore();}
    }else renderer.render(scene,camera);
    blur?.draw(camera,s,rig);
    firstImage=false;
    frames.submit();
  }
  function lostContext(){
    if(!onLost) return;
    canvas.remove();
    onLost();
    renderer.dispose();
  }
  canvas.addEventListener('webglcontextlost',lostContext,{once:true});
  function dispose(repeat=false){
    // Drop the context deliberately. This must not trigger the recovery
    // flow or replace a new race with the old lightweight view.
    canvas.removeEventListener('webglcontextlost',lostContext);
    reference?.dispose();
    rain?.dispose?.();
    releaseClipping?.();
    frames.clear();
    let layout;
    if(repeat&&!gl.isContextLost()){
      try{
        layout=park();
        if(layout&&parked&&layout.bytes+parked.bytes<=192*1024**2)layout.body=parked;
        if(layout&&traffic){
          const remaining=192*1024**2-layout.bytes-(layout.body?.bytes??0);
          layout.rivals=traffic.park(remaining);
        }
      }
      catch(error){console.warn('返回时无法保留赛道，下次重新布置',error);}
    }
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    return layout;
  }
  return {draw,resize,dispose,motion:container.dataset.motion,ready:pipeline=>frames.ready(pipeline),complete,lost:()=>gl.isContextLost(),
    get completed(){return frames.completed;},
    busy:()=>frames.busy(),
    suspend:()=>resolution.suspend(),
    frameInfo:()=>({width:canvas.width,height:canvas.height,fps:resolution.fps,triangles:renderer.info.render.triangles,
      programs:renderer.info.programs.length,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries}),
    setQuality(value,width,height){quality=value;resize(width,height);},
    // Only queried on explicit request, never during a normal drive.
    graphicsInfo(){
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,samples:gl.getParameter(gl.SAMPLES),
        calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    }};
}
