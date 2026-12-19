import {prepareSurvey,ridges} from './survey-store.js';

// Only one event can be on deck. A quick launch uses whatever is already
// finished, never waiting for a worker or a second network trip.
let active;
export function cancelMaps(){
  if(!active)return;
  active.worker.terminate();
  for(const {image} of Object.values(active.items))image.close();
  active=null;
}
export function beginMaps(track){
  if(active?.id===track.id)return;
  cancelMaps();
  if(!track.geo||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||
     !OffscreenCanvas.prototype.transferToImageBitmap||navigator.connection?.saveData)return;
  const {source,id,desert,street,geo:{s,c}}=track;
  let worker;
  try{
    worker=new Worker(new URL(APEX_ATLAS_WORKER,document.baseURI),{name:'course-textures'});
  }catch{return;}
  const job=active={id,worker,items:{}};
  worker.onerror=event=>{
    event.preventDefault();
    job.done=true;
    worker.terminate();
  };
  worker.onmessage=({data})=>{
    if(job!==active){data.image?.close();return;}
    if(data.image)job.items[data.name]=data;
    if(data.done){job.done=true;worker.terminate();}
  };
  prepareSurvey(track).then(()=>{
    if(job===active)worker.postMessage({track:{source,id,desert,street,geo:{s,c}},arcs:ridges[source]});
  }).catch(()=>{if(job===active)cancelMaps();});
}

export async function collectMaps(track,roadOnly=false){
  if(active?.id!==track.id){cancelMaps();return {};}
  const job=active;
  // Synchronous geometry construction holds the event loop. Give pending
  // bitmap transfers a turn before checking which maps still need painting.
  if(!job.done)await new Promise(resolve=>setTimeout(resolve,0));
  if(active!==job)return {};
  const {items,worker}=job;
  if(!roadOnly){
    active=null;
    worker.terminate();
  }
  // Keep the same upright HTML canvas sources for WebGL UNPACK_FLIP_Y
  // and alpha conversion as in the single-threaded renderer.
  const ready={};
  for(const [name,{image,seed}] of Object.entries(items)){
    if(roadOnly&&name!=='asphalt'&&name!=='grass')continue;
    delete items[name];
    if(!roadOnly&&(name==='asphalt'||name==='grass')){image.close();continue;}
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
  return ready;
}
