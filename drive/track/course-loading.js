import {Scene} from 'three';
import {prepareLine,rubberLine} from '../../src/driving/racing-line.js';
import {courseLines} from '../startup/survey-store.js';
import {buildScenery} from './scenery.js';
import {raceSurface} from './race-surface.js';
import {canRetainCourse} from '../startup/atlas-loader.js';
import {bodyReady,stageBody} from '../view/driving-body.js';
import {detailFor} from '../../src/graphics/graphics.js';
import {gridMatches,stageRivals} from '../../model/opponents.js';

// Set sampling on upload, including when reusing a parked course with
// a different preset. Keep the sky, braking signs and light maps intact.
function uploadMap(renderer,map,detail){
  const layer=map.userData.courseLayer;
  if(layer==='asphalt')map.anisotropy=detail.asphalt;
  else if(layer==='grass'||layer==='crowd'||layer==='leaves')map.anisotropy=detail.landscape;
  renderer.initTexture(map);
}

// Take only the meshes added by buildScenery, before a vehicle, pit crew,
// mirrors or racing guide enter the scene. Release the old GL resources and
// their renderer listeners, leaving the CPU attributes and pixels intact.
function keepLayout(track,background,parts,built){
  if(!track.pitLane||document.hidden||!canRetainCourse())return;
  const materials=new Set(),maps=new Set(),buffers=new Set();
  for(const mesh of parts){
    if(!mesh.isMesh||mesh.children.length||!mesh.material?.isMeshBasicMaterial)return;
    materials.add(mesh.material);
    const g=mesh.geometry;
    for(const attr of Object.values(g.attributes))buffers.add(attr.array.buffer);
    if(g.index)buffers.add(g.index.array.buffer);
  }
  let bytes=0;
  for(const buffer of buffers)bytes+=buffer.byteLength;
  for(const material of materials){
    if(material.map)maps.add(material.map);
    if(material.lightMap)maps.add(material.lightMap);
  }
  for(const map of maps)bytes+=4*map.image.width*map.image.height;
  if(!Number.isFinite(bytes)||bytes>192*1024**2)return;

  // A pause can interrupt the first frames of a barrier impact.
  built.updateWalls();
  built.sky.position.set(0,0,0);
  // The next drive chooses its own motion settings and uniforms.
  delete built.fence.onBeforeCompile;
  for(const sign of built.brakeBoards)sign.stencilWrite=false;
  for(const mesh of parts){
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  for(const material of materials)material.dispose();
  for(const map of maps)map.dispose();
  return {id:track.id,layout:track.layoutId,background,parts,maps,built,bytes};
}

// One settled event at a time. No driving frame, input, physics or sound
// until launch. Leaving the event also releases an unused graphics context.
export function planCourse(track,motion,previous,vehicle,carried,career,quality){
  const detail=detailFor(quality),{compact}=detail;
  let body=bodyReady(vehicle,previous?.body,compact)?previous.body:bodyReady(vehicle,carried,compact)?carried:null;
  let rivals=career&&gridMatches(vehicle,previous?.rivals,compact)?previous.rivals:null;
  const scenery=new Scene(),textures=[];
  let cancelled=false,claimed=false,complete=false,release,until=0,upload,spare;
  function mark(step){
    const name='apex-course-'+step;
    performance.clearMarks(name);
    performance.mark(name,{detail:track.id});
  }
  function prime(...maps){
    if(upload)upload(...maps);
    else textures.push(...maps);
  }
  async function rest(){
    if(cancelled)throw new DOMException('Event changed','AbortError');
    if(claimed||performance.now()<until)return;
    await new Promise(resolve=>{
      const handle=requestIdleCallback(deadline=>{
        release=null;
        until=performance.now()+Math.min(9,Math.max(3,deadline.timeRemaining()));
        resolve();
      },{timeout:48});
      release=()=>{cancelIdleCallback(handle);release=null;resolve();};
    });
    if(cancelled)throw new DOMException('Event changed','AbortError');
  }
  function discard(){
    if(!spare)return;
    spare.renderer.dispose();
    spare.renderer.forceContextLoss();
    spare=null;
  }
  async function prepareGraphics(){
    if((navigator.deviceMemory??0)<8||navigator.hardwareConcurrency<6)return;
    // A quick launch takes over at the next yield. Never wait on the GPU
    // or grow a full-size multisample buffer behind the menu.
    until=0;
    await rest();
    if(claimed)return;
    spare=raceSurface(track,motion,quality);
    if(!spare)return;
    const {renderer,canvas,scene,camera,context}=spare;
    canvas.dataset.courseWarm=track.id;
    mark('graphics');
    await rest();
    if(claimed)return;
    // Queue shader linking and the actual atlas sources on the final GL
    // context. The visible grid is still drawn by the normal render path.
    const materials=renderer.compile(scenery,camera,scene);
    const maps=new Set(textures);
    for(const material of materials)if(material.map)maps.add(material.map);
    context.flush();
    for(const map of maps){
      await rest();
      if(claimed)return;
      uploadMap(renderer,map,detail);
    }
    context.flush();
    for(const part of scenery.children){
      if(part.geometry&&!part.geometry.boundingSphere)part.geometry.computeBoundingSphere();
      if(performance.now()>=until){
        await rest();
        if(claimed)return;
      }
    }
    if(context.isContextLost())discard();
    else mark('uploaded');
  }
  async function build(){
    if(previous){
      mark('reuse');
      scenery.background=previous.background;
      scenery.add(...previous.parts);
      prime(...previous.maps);
      return previous.built;
    }
    await rest();
    // Full events use the open pit configuration, even in solo practice.
    // Keep the menu's course unchanged for a possible Academy selection.
    const layout=Object.assign(Object.create(Object.getPrototypeOf(track)),track,{pitLane:true});
    if(!prepareLine(layout,courseLines[track.source]))return null;
    // The painted rubber follows lateral offset only. The actual speed
    // and braking targets are computed from the chosen setup at launch.
    mark('start');
    const path=rubberLine(layout);
    await rest();
    return buildScenery(scenery,layout,path,prime,rest);
  }
  async function assemble(){
    const built=await build();
    if(!built)return null;
    complete=true;
    if(!claimed&&!cancelled){
      try{await prepareGraphics();}
      catch(error){
        discard();
        if(!cancelled)console.warn('提前上传中断，出发时重试',error);
      }
    }
    // The surface and its maps take priority. Preparing only neutral
    // parts here cannot advance the race or capture the driver's HUD.
    if(vehicle&&!body&&!claimed&&!cancelled&&canRetainCourse()){
      try{
        await rest();
        if(!claimed){
          body=stageBody(vehicle,compact);
          mark('body');
          while(!claimed&&!body.advance())await rest();
        }
      }catch(error){
        body=null;
        if(!cancelled)console.warn('车身预载中断，出发时重新装配',error);
      }
    }
    if(career&&!rivals&&!claimed&&!cancelled&&canRetainCourse()){
      try{
        await rest();
        if(!claimed){
          rivals=stageRivals(vehicle,compact);
          mark('rivals');
          while(!claimed&&!rivals.advance())await rest();
        }
      }catch(error){
        rivals=null;
        if(!cancelled)console.warn('对手赛车预载中断，发车时重新装配',error);
      }
    }
    if(!claimed&&!cancelled)mark('ready');
    return built;
  }
  const ready=assemble().catch(error=>{
    if(!cancelled)console.warn('赛道预载中断，出发时重新布置',error);
    return null;
  });
  return {
    cancel(){
      cancelled=true;release?.();textures.length=0;discard();
      mark('cancel');
    },
    get body(){return body;},
    get rivals(){return rivals;},
    get built(){return complete;},
    surface(requested,mode){
      if(!spare)return null;
      if(spare.motion!==requested||spare.quality!==mode||spare.context.isContextLost()){
        discard();
        return null;
      }
      const surface=spare;
      spare=null;
      return surface;
    },
    async take(scene,send){
      if(cancelled||claimed)return;
      claimed=true;release?.();
      const phase=previous?'reused':complete?'ready':'partial';
      upload=send;
      if(textures.length)send(...textures);
      textures.length=0;
      const built=await ready;
      if(!built)return;
      scene.background=scenery.background;
      scene.add(...scenery.children.slice());
      if(previous)scene.userData.courseBytes=previous.bytes;
      return {...built,phase};
    }
  };
}

// Both paths upload the same maps and use the same car and camera. An
// early click promotes work already in flight without waiting for an idle turn.
export async function mountCourse(scene,track,line,renderer,detail,planned){
  function prime(...maps){
    for(const map of maps)uploadMap(renderer,map,detail);
    renderer.getContext().flush();
  }
  const first=scene.children.length;
  const built=(planned&&await planned.take(scene,prime))||
    await buildScenery(scene,track,line,prime);
  renderer.domElement.dataset.atlases=built.atlases;
  renderer.domElement.dataset.courseBuild=built.phase??'direct';
  if(scene.userData.courseBytes)renderer.domElement.dataset.courseBytes=scene.userData.courseBytes;
  const parts=scene.children.slice(first);
  return {...built,park:()=>keepLayout(track,scene.background,parts,built)};
}
