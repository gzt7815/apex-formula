import {BufferAttribute,BufferGeometry,Vector3} from 'three';
import {modelOf} from '../src/cars/generations.js';
import {unpackGhost} from '../src/graphics/ghost-mesh.js';
import {stageReference} from './grid-geometry.js';

// Cache only neutral arrays. Each WebGL context owns its own geometry.
const assets=new Map(),pending=new Map();
async function download(file,signal){
  if(typeof DecompressionStream!=='function')throw Error('No mesh decoder');
  const response=await fetch(file,{signal});
  if(!response.ok)throw Error('Mesh unavailable');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const mesh=unpackGhost(await new Response(stream).arrayBuffer());
  mesh.positions=Float32Array.from(mesh.positions,v=>v/8192);
  return mesh;
}

// A slow, valid download must not trigger a second complete car build
// on the racing thread. Schedule the same generator in short slices only
// if the network or decoding fails. Keep neutral buffers keyed by model.
export function ghostReady(vehicle){
  const id=modelOf(vehicle);
  return assets.has(id);
}
async function recover(vehicle,id){
  const work=stageReference(vehicle),channel=new MessageChannel();
  try{
    for(;;){
      // Unlike chained timers, messages are not coalesced in a background
      // tab. A blocked art file should be ready before the out lap starts.
      await new Promise(done=>{channel.port1.onmessage=done;channel.port2.postMessage(0);});
      const end=performance.now()+5;
      do{
        const state=work.next();
        if(state.done){assets.set(id,state.value);return;}
      }while(performance.now()<end);
    }
  }finally{channel.port1.close();channel.port2.close();}
}

export function prepareGhost(vehicle,files){
  const id=modelOf(vehicle);
  if(ghostReady(vehicle))return Promise.resolve();
  if(pending.has(id))return pending.get(id);
  const controller=new AbortController();
  const expiry=setTimeout(()=>controller.abort(),8000);
  const file=files[id];
  pending.set(id,download(file,controller.signal)
    .then(data=>assets.set(id,data))
    .catch(()=>recover(vehicle,id))
    .catch(e=>console.warn('幽灵车外观无法载入，继续显示圈速差',e))
    .finally(()=>{clearTimeout(expiry);pending.delete(id);}));
  return pending.get(id);
}

export function ghostParts(vehicle){
  const data=assets.get(modelOf(vehicle));
  if(data.shell)return {shell:data.shell.clone(),hubs:data.hubs,source:'generated'};
  const shell=new BufferGeometry()
    .setAttribute('position',new BufferAttribute(data.positions,3))
    .setAttribute('normal',new BufferAttribute(data.normals,3,true))
    .setAttribute('part',new BufferAttribute(data.parts,1))
    .setIndex(new BufferAttribute(data.faces,1));
  const hubs=Array.from({length:4},(_,i)=>new Vector3().fromArray(data.hubs,i*3));
  return {shell,hubs,source:'asset'};
}
