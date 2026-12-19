import {Scene} from 'three';
import {prepareLine,rubberLine} from '../src/racing-line.js';
import {courseLines} from './survey-store.js';
import {buildScenery} from './scenery.js';

// While the driver looks at an event, use spare CPU time for the fixed
// geometry. No renderer, physics clock, opponents or sound until launch.
// Changing event cancels the only pending build, including a queued idle turn.
export function planCourse(track){
  const scenery=new Scene(),textures=[];
  let cancelled=false,claimed=false,complete=false,release,until=0,upload;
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
      },{timeout:120});
      release=()=>{cancelIdleCallback(handle);release=null;resolve();};
    });
    if(cancelled)throw new DOMException('Event changed','AbortError');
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
    if(!claimed&&!cancelled)mark('ready');
    return built;
  }
  const ready=assemble().catch(error=>{
    if(!cancelled)console.warn('赛道预载中断，出发时重新布置',error);
    return null;
  });
  return {
    cancel(){
      cancelled=true;release?.();textures.length=0;
      mark('cancel');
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
