import {BufferGeometry} from 'three';
import {createCar} from '../model/car.js';

// Only the unposed factory body is parked with the circuit. It has never
// been attached to a renderer, driver, suspension or tyre wear uniforms.
export function bodyKey(v){
  return JSON.stringify([v.id,v.name,v.number,v.paint,v.trim,!!v.titanium,
    v.nose??1,v.wing,v.pod,v.compound??'medium']);
}

function instance(template){
  const body=template.clone(),materials=new Map(),textures=new Map();
  body.traverse(mesh=>{
    if(!mesh.isMesh)return;
    // batchFixed bakes matrices into these attributes in place. Even a
    // pristine-looking clone would otherwise distort the next car.
    mesh.geometry=new BufferGeometry().copy(mesh.geometry);
    const original=mesh.material;
    if(!materials.has(original)){
      const m=original.clone();
      if(original.map){
        const map=original.map;
        if(!textures.has(map))textures.set(map,map.clone());
        m.map=textures.get(map);
      }
      materials.set(original,m);
    }
    mesh.material=materials.get(original);
  });
  return body;
}

function cost(body){
  const buffers=new Set(),images=new Set();
  body.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const g=mesh.geometry;
    for(const a of Object.values(g.attributes))buffers.add(a.array.buffer);
    if(g.index)buffers.add(g.index.array.buffer);
    if(mesh.material.map)images.add(mesh.material.map.image);
  });
  let bytes=0;
  for(const buffer of buffers)bytes+=buffer.byteLength;
  for(const im of images)bytes+=im.width*im.height*4;
  return bytes;
}

export function drivingBody(vehicle,previous,retain){
  const make=()=>createCar({vehicle,driving:true,articulated:true});
  const key=bodyKey(vehicle);
  if(!retain)return {body:make(),reused:false};
  const reused=previous?.key===key;
  const template=reused?previous.template:make();
  const bytes=reused?previous.bytes:cost(template);
  if(!(bytes>0&&bytes<=48*1024**2))return {body:template,reused:false};
  return {body:instance(template),parked:{key,template,bytes},reused};
}
