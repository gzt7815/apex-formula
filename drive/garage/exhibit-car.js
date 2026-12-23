import {FormulaCar} from '../../src/physics/vehicle.js';
import {mountCar} from '../view/vehicle-view.js';

export function release(root){
  const meshes=new Set(),maps=new Set(),materials=new Set();
  root?.traverse(o=>{
    if(!o.isMesh)return;
    if(o.isInstancedMesh)o.dispose();
    meshes.add(o.geometry);materials.add(o.material);if(o.material.map)maps.add(o.material.map);
  });
  for(const obj of [...meshes,...materials,...maps])obj.dispose();
}

// The vehicle cards and the interactive inspection share the complete mesh,
// setup, tyre loads, paint and film lighting.
export function mountExhibit(rig,car,renderer){
  const pose=mountCar(rig,car,'workshop');
  let triangles=0;
  rig.traverse(child=>{
    if(!child.isMesh)return;
    triangles+=(child.geometry.index??child.geometry.attributes.position).count/3;
    const m=child.material;
    child.castShadow=!m.transparent;
    child.receiveShadow=!!m.isMeshStandardMaterial;
    if(m.name==='carbon'){
      m.roughness=.67;
      m.metalness=.42;
      m.color.setHex(0x969797);
      m.envMapIntensity=.3;
    }
    if(m.map)m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  });
  renderer.shadowMap.needsUpdate=true;
  pose(new FormulaCar({model:car.model,compound:car.compound,setup:car.setup}).state,{z:0,slope:0,heading:0},false,0);
  return triangles;
}
