import {BufferAttribute,BufferGeometry,Vector3} from 'three';
import {modelOf} from '../src/generations.js';
import {stageReference} from './grid-geometry.js';

// Cache only neutral arrays. Each WebGL context owns its own geometry.
const assets=new Map(),pending=new Map();
function decode(buffer){
  const [magic,n,f]=new Uint32Array(buffer,0,3);
  if(magic!==0x41505832||!n||n>65535||!f||f%3||60+10*n+2*f!==buffer.byteLength)
    throw Error('Invalid reference mesh');
  const hubs=new Float32Array(buffer,12,12);
  const positions=Float32Array.from(new Int16Array(buffer,60,3*n),v=>v/8192);
  const normals=new Int8Array(buffer,60+6*n,3*n);
  const parts=new Uint8Array(buffer,60+9*n,n);
  const faces=new Uint16Array(buffer,60+10*n,f);
  if(faces.some(i=>i>=n)||!hubs.every(Number.isFinite)||parts.some(v=>v>36))
    throw Error('Invalid reference coordinates');
  return {hubs,positions,normals,parts,faces};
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

export function prepareGhost(vehicle){
  const id=modelOf(vehicle);
  if(ghostReady(vehicle))return Promise.resolve();
  if(pending.has(id))return pending.get(id);
  const controller=new AbortController();
  const expiry=setTimeout(()=>controller.abort(),8000);
  const file=APEX_GHOST_MESH[id];
  pending.set(id,fetch(file,{signal:controller.signal})
    .then(res=>{if(!res.ok)throw Error('Mesh unavailable');return res.arrayBuffer();})
    .then(data=>assets.set(id,decode(data)))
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
