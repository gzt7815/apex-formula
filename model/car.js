import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette } from './parts/studio.js';
import { runningGear } from './parts/wheels.js';
import { monocoque, cockpit, sidepods } from './parts/body.js';
import { powerUnit } from './parts/engine.js';
import { floor, frontWing, rearWing } from './parts/aero.js';

// Keep the assemblies and wheel pivots independent. Batch opaque parts only
// within a single assembly, preserving UVs and split normals at hard edges.
function* batchParts(root) {
  for (const assembly of root.children) {
    if (!assembly.isGroup) continue;
    yield* batchParts(assembly);
    const batches = new Map();
    for (const mesh of assembly.children) {
      if (!mesh.isMesh || mesh.material.transparent) continue;
      const key = mesh.material.uuid + (mesh.geometry.index ? ':indexed' : ':flat');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(mesh);
    }
    for (const meshes of batches.values()) {
      if (meshes.length < 2) continue;
      const geometry = mergeGeometries(meshes.map(mesh => {
        mesh.updateMatrix();
        return mesh.geometry.applyMatrix4(mesh.matrix);
      }));
      const batch = new THREE.Mesh(geometry,meshes[0].material);
      batch.castShadow = batch.receiveShadow = true;
      assembly.remove(...meshes);
      assembly.add(batch);
      for (const mesh of meshes) mesh.geometry.dispose();
    }
    if(batches.size)yield;
  }
}

/**
 * Independent SF-25 exterior study with an original livery. Coordinates in metres, nose +X, up +Y.
 * Canvas-generated markings need a DOM. The model owns no lights, camera,
 * runtime or dynamics state and can be inspected independently.
 */
export function createCar(options) {
  const steps=assembleCar(options);
  let part;
  do{part=steps.next();}while(!part.done);
  return part.value;
}

// The grid, workshop and showroom all use the same part sequence. Only
// the idle menu spreads it over frames. A launch can finish it inline.
export function* assembleCar({driving=false,articulated=driving,vehicle}={}) {
  const car = new THREE.Group();
  if(driving) car.userData.driving=true;
  car.name = 'APEX 27 - SF-25 exterior study';
  const m = palette();
  // Stable part roles also let the race grid batch different liveries
  // without relying on the colour or the order of the meshes.
  for(const role of ['orange','ember','lamp','carbon'])m[role].name=role;
  m.number=vehicle?.number ?? '27';
  m.compound=vehicle?.compound??'medium';
  if(vehicle) {
    car.name=vehicle.name;
    m.orange.color.setHex(vehicle.paint);
    m.ember.color.setHex(vehicle.trim);
    if(vehicle.titanium){
      m.orange.roughness=.31;
      m.orange.metalness=.68;
      m.orange.clearcoat=.28;
      m.pearl.color.setHex(0xad7956);
      m.black.color.setHex(0x171715);
    }
  }
  for(const build of [floor,monocoque,sidepods,powerUnit,cockpit,frontWing,rearWing]){
    yield;
    build(car,m);
  }
  yield;
  yield* runningGear(car,m,articulated);
  if(vehicle) {
    const rear=car.getObjectByName('Single-pylon rear wing & DRS');
    // Change chord around the pylon, keeping the wheelbase unchanged.
    const front=car.getObjectByName('Swept front wing & adjusters');
    front.scale.x=vehicle.nose??1;
    front.position.x=2.38*(1-front.scale.x);
    rear.scale.x=vehicle.wing;
    rear.position.x=-2.52*(1-vehicle.wing);
    car.getObjectByName('Overbite sidepod intakes and downwash channels').scale.z=vehicle.pod;
  }
  yield* batchParts(car);
  return car;
}

