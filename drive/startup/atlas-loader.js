import {prepareSurvey,ridges} from './survey-store.js';
import {assets} from './assets.js';

// Retain only the common pair and one venue on desktops with headroom.
// Source pixels survive a return to the event. Every drive still owns
// an independent WebGL context and fresh GPU texture allocations.
let road,active,common,last;
export const canRetainCourse=()=>navigator.deviceMemory>=8&&navigator.hardwareConcurrency>=6&&
  !matchMedia('(pointer: coarse)').matches&&!navigator.connection?.saveData;
function stop(job){
  if(!job)return;
  job.worker.terminate();job.finish();
  for(const {image} of Object.values(job.items))image.close();
  job.items={};
}
export function cancelMaps(all=false){
  stop(active);active=null;
  if(all){stop(road);road=null;common=last=null;}
}

function painter(id){
  if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||
     !OffscreenCanvas.prototype.transferToImageBitmap||navigator.connection?.saveData)return;
  let worker;
  try{
    worker=new Worker(new URL(assets().atlasWorker,document.baseURI),{name:id?'course-textures':'road-textures'});
  }catch{return;}
  const job={id,worker,items:{}};
  job.completion=new Promise(resolve=>{
    job.finish=()=>{job.done=true;resolve();};
  });
  worker.onerror=event=>{
    event.preventDefault();
    job.finish();
    worker.terminate();
  };
  worker.onmessage=({data})=>{
    if(job!==road&&job!==active){data.image?.close();return;}
    if(data.image)job.items[data.name]=data;
    if(data.done){job.finish();worker.terminate();}
  };
  return job;
}

function beginRoad(){
  if(road||common)return;
  road=painter(null);
  road?.worker.postMessage({});
}

export function beginMaps(track){
  if(active?.id===track.id)return;
  cancelMaps();
  if(!track.geo)return;
  beginRoad();
  if(last?.id===track.id)return;
  last=null;
  const job=active=painter(track.id);
  if(!job)return;
  const {source,id,desert,street,geo:{s,c}}=track;
  job.worker.postMessage({track:{source,id,desert,street,geo:{s,c}}});
  prepareSurvey(track).then(()=>{
    if(job===active&&!job.done)job.worker.postMessage({arcs:ridges[source]});
  }).catch(()=>{if(job===active)cancelMaps();});
}

export async function collectMaps(track,roadOnly=false){
  // The caller merges the layers. Never add venue maps to the common pair.
  if(roadOnly&&common)return {...common};
  if(!roadOnly&&last?.id===track.id)return {...last.items};
  const job=roadOnly?road:active;
  if(!job)return {};
  if(!roadOnly&&job.id!==track.id){cancelMaps();return {};}
  // Several bitmaps can arrive together while the main thread builds
  // geometry. Drain that queue instead of repainting the same map twice.
  // Bound the hand-off so an unavailable worker cannot hold up a drive.
  if(!job.done)await Promise.race([job.completion,
    new Promise(resolve=>setTimeout(resolve,roadOnly?36:135))]);
  if(job!==(roadOnly?road:active))return {};
  if(roadOnly)road=null;
  else active=null;
  job.worker.terminate();
  // Keep the same upright HTML canvas sources for WebGL UNPACK_FLIP_Y
  // and alpha conversion as in the single-threaded renderer.
  const ready={};
  for(const [name,{image,seed}] of Object.entries(job.items)){
    try{
      const canvas=document.createElement('canvas');
      canvas.width=image.width;canvas.height=image.height;
      const target=canvas.getContext('bitmaprenderer');
      if(target)target.transferFromImageBitmap(image);
      else canvas.getContext('2d').drawImage(image,0,0);
      ready[name]={image:canvas,seed};
    }catch{/* Paint just this layer synchronously on older browsers. */}
    finally{image.close();}
  }
  if(canRetainCourse()){
    if(roadOnly&&ready.asphalt&&ready.grass)common={...ready};
    if(!roadOnly&&ready.leaves&&ready.crowd&&ready.sky)last={id:track.id,items:{...ready}};
  }
  return ready;
}
