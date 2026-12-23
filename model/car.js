import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {garage} from '../src/cars/garage.js';
import {carLayout} from '../src/cars/car-layout.js';
import {cell44,deck44,engine44,cockpit44,floor44,wings44} from './parts/mp44.js';
import {front19,radiators19,cowling19} from './parts/redbull19.js';
import {intakes26,cowling26} from './parts/ferrari26.js';
import {survivalCell} from './parts/survival-cell.js';
import {radiators} from './parts/radiators.js';
import {engineCover} from './parts/bonnets.js';
import {underbody} from './parts/underbody.js';
import {frontPlanes,tailPlanes} from './parts/planes.js';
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
 * Independent exterior studies with original liveries. Coordinates in metres, nose +X, up +Y.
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
export function* assembleCar({driving=false,articulated=driving,vehicle=garage[0],compact=false}={}) {
  const car = new THREE.Group();
  if(driving)car.userData.driving=true;
  if(driving&&compact)car.userData.compact=true;
  car.name = 'GZone 27 - SF-26 exterior study';
  const m = palette(),layout=carLayout(vehicle);
  car.userData.model=layout.id;
  // Stable part roles also let the race grid batch different liveries
  // without relying on the colour or the order of the meshes.
  for(const role of ['orange','ember','lamp','carbon'])m[role].name=role;
  m.number=vehicle?.number ?? '27';
  m.compound=vehicle?.compound??'medium';
  if(vehicle) {
    car.name=vehicle.name;
    m.orange.color.setHex(vehicle.paint);
    m.ember.color.setHex(vehicle.trim);
    if(layout.id==='mp427'){
      m.orange.metalness=.777;
      m.orange.roughness=.221;
      m.orange.clearcoat=.48;
    }else if(layout.id==='rb19'){
      m.orange.roughness=.376;
      m.orange.clearcoat=.214;
    }
    if(layout.active){
      m.orange.roughness=vehicle.titanium?.29:.24;
      m.orange.metalness=vehicle.titanium?.62:.36;
      m.orange.clearcoat=.44;
      m.pearl.color.setHex(vehicle.titanium?0x52caff:0xc9e2ff);
      m.black.color.setHex(0x061732);
    }
  }
  const stages=layout.low?
    [floor44,cell44,deck44,engine44,cockpit44,wings44]:layout.id==='sf25'?
    [floor,monocoque,sidepods,powerUnit,cockpit,frontWing,rearWing]:layout.id==='rb19'?
    [underbody,survivalCell,radiators19,cowling19,cockpit,front19,tailPlanes]:
    [underbody,survivalCell,layout.active?intakes26:radiators,layout.active?cowling26:engineCover,
      cockpit,frontPlanes,tailPlanes];
  for(const build of stages){
    yield;
    build(car,m,layout);
  }
  yield;
  yield* runningGear(car,m,articulated,layout);
  yield* batchParts(car);
  return car;
}

