import {BufferAttribute,BufferGeometry,Vector3} from 'three';
import {modelOf} from '../src/generations.js';
import {referenceShell} from './grid-geometry.js';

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

export function prepareGhost(vehicle){
  const id=modelOf(vehicle);
  if(assets.has(id)||pending.has(id))return;
  const controller=new AbortController();
  const expiry=setTimeout(()=>controller.abort(),8000);
  const file=APEX_GHOST_MESH[id];
  pending.set(id,fetch(file,{priority:'low',signal:controller.signal})
    .then(res=>res.ok?res.arrayBuffer():null)
    .then(data=>{if(data)assets.set(id,decode(data));})
    .catch(()=>{/* A blocked optional file must never prevent a lap. */})
    .finally(()=>{clearTimeout(expiry);pending.delete(id);}));
}

export function ghostParts(vehicle){
  const data=assets.get(modelOf(vehicle));
  if(!data)return {...referenceShell(vehicle),source:'generated'};
  const shell=new BufferGeometry()
    .setAttribute('position',new BufferAttribute(data.positions,3))
    .setAttribute('normal',new BufferAttribute(data.normals,3,true))
    .setAttribute('part',new BufferAttribute(data.parts,1))
    .setIndex(new BufferAttribute(data.faces,1));
  const hubs=Array.from({length:4},(_,i)=>new Vector3().fromArray(data.hubs,i*3));
  return {shell,hubs,source:'asset'};
}
