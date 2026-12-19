import {Scene} from 'three';
import {prepareLine,rubberLine} from '../src/racing-line.js';
import {courseLines} from './survey-store.js';
import {buildScenery} from './scenery.js';
import {raceSurface} from './race-surface.js';

// One settled event at a time. No driving frame, input, physics or sound
// until launch. Leaving the event also releases an unused graphics context.
export function planCourse(track,motion){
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
    spare=raceSurface(track,motion);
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
      renderer.initTexture(map);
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
  async function assemble(){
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
    const built=await buildScenery(scenery,layout,path,prime,rest);
    complete=true;
    if(!claimed&&!cancelled){
      try{await prepareGraphics();}
      catch(error){
        discard();
        if(!cancelled)console.warn('提前上传中断，出发时重试',error);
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
    surface(requested){
      if(!spare)return null;
      if(spare.motion!==requested||spare.context.isContextLost()){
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
      const phase=complete?'ready':'partial';
      upload=send;
      if(textures.length)send(...textures);
      textures.length=0;
      const built=await ready;
      if(!built)return;
      scene.background=scenery.background;
      scene.add(...scenery.children.slice());
      return {...built,phase};
    }
  };
}

// Both paths upload the same maps and use the same car and camera. An
// early click promotes work already in flight without waiting for an idle turn.
export async function mountCourse(scene,track,line,renderer,planned){
  function prime(...maps){
    for(const map of maps)renderer.initTexture(map);
    renderer.getContext().flush();
  }
  const built=(planned&&await planned.take(scene,prime))||
    await buildScenery(scene,track,line,prime);
  renderer.domElement.dataset.atlases=built.atlases;
  renderer.domElement.dataset.courseBuild=built.phase??'direct';
  return built;
}
