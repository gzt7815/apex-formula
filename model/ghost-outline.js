import {BufferAttribute,BufferGeometry,EdgesGeometry} from 'three';
import {referenceShell} from './grid-geometry.js';

// Only neutral vertex and index arrays can live across sessions. Each
// renderer owns fresh geometries, with no listeners from a previous GL.
let pending,outline;
function decode(buffer){
  const [n,f,e]=new Uint32Array(buffer,0,3);
  const offset=12+n*12;
  if(!n||n>65535||!f||f%3||!e||e%2||offset+2*(f+e)!==buffer.byteLength)
    throw Error('Invalid reference mesh');
  const positions=new Float32Array(buffer,12,n*3);
  const indices=new Uint16Array(buffer,offset,f+e);
  if(indices.some(i=>i>=n)||!positions.every(Number.isFinite))throw Error('Invalid reference coordinates');
  return {positions,faces:indices.subarray(0,f),lines:indices.subarray(f)};
}

export function prepareGhost(){
  if(outline||pending)return;
  const controller=new AbortController();
  const expiry=setTimeout(()=>controller.abort(),8000);
  pending=fetch(APEX_GHOST_MESH,{priority:'low',signal:controller.signal})
    .then(res=>res.ok?res.arrayBuffer():null)
    .then(data=>{if(data)outline=decode(data);})
    .catch(()=>{/* A blocked optional file must never prevent a lap. */})
    .finally(()=>{clearTimeout(expiry);pending=null;});
}

export function ghostParts(){
  if(!outline){
    // The original procedural outline is also the source of the release
    // asset. Never wait for the network while the reference is in view.
    const shell=referenceShell();
    return {shell,edges:new EdgesGeometry(shell,55),source:'generated'};
  }
  const positions=new BufferAttribute(outline.positions,3);
  const from=indices=>new BufferGeometry().setAttribute('position',positions)
    .setIndex(new BufferAttribute(indices,1));
  return {shell:from(outline.faces),edges:from(outline.lines),source:'asset'};
}
