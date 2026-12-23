import * as T from 'three';
import { clamp } from '../src/physics/spec.js';

const pi=Math.PI;
const lampOn=new T.Color(0xff371a),lampOff=new T.Color(0x982311);
const rotation=new T.Matrix4();
const mirror=new T.Matrix4().makeRotationY(pi);

function shadowMaterial(hubs) {
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.scale(192/6.36,96/2.8);
  ctx.translate(2.96,1.4);
  for(const [x,z,w,d] of [[.12,0,4.55,1.57],[2.629,0,.46,1.91],
    ...hubs.map(({x,z})=>[x,z,.78,.47])]) {
    for(let i=0;i<8;i++) {
      ctx.fillStyle='rgba(0,0,0,.15)';
      ctx.fillRect(x-w*.5-i*.026,z-d*.5-i*.023,w+i*.052,d+i*.046);
    }
  }
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,
    polygonOffset:true,polygonOffsetFactor:-1,depthWrite:false,opacity:.88});
}

// One draw per finish and moving assembly, independent of the grid size.
// Wheel lettering is indexed by the *fitted* tyre, never by grid slot.
export function fleet(scene,cars,parts,art,model,lighting,lacquer,quality){
  // One transform stream per moving joint. Finishes still have separate
  // materials and draw calls, but paint and decals on the same panel must
  // use exactly the same instance order, including in the mirrors.
  const batches=new Map(),groups=[];
  const {spec,active}=model.layout;
  const build=({key,type,geo,map})=>{
    const wheel=key==='front'||key==='rear';
    const capacity=cars.length*(wheel?2:1);
    const [kind,overlay]=type.split('-');
    const coat=kind==='orange'||kind==='ember',lamp=kind==='lamp';
    const rubber=kind==='walls'||kind==='tread',shadow=key==='shadow';
    const material=shadow?shadowMaterial(model.hubs):lamp?
      new T.MeshBasicMaterial({side:T.DoubleSide}):new T.MeshPhongMaterial({
        map:map??(kind==='carbon'?model.carbon:art[kind]?.isTexture?art[kind]:null),
        vertexColors:true,side:T.DoubleSide,shininess:coat?71:rubber?12:36,
        specular:new T.Color().setScalar(coat?.047:rubber?.016:.083),
        alphaTest:overlay?.36:0,polygonOffset:!!overlay,polygonOffsetFactor:-1,polygonOffsetUnits:-1
      });
    if(coat){
      material.onBeforeCompile=shader=>lacquer(shader,lighting);
      material.customProgramCacheKey=()=>'paint-'+lighting;
    }
    let group=batches.get(key);
    if(!group){
      const transforms=new T.InstancedBufferAttribute(new Float32Array(capacity*16),16);
      transforms.setUsage(T.DynamicDrawUsage);
      group={count:0,transforms,parts:[],varying:[]};
      batches.set(key,group);
      groups.push(group);
    }
    const mesh=new T.InstancedMesh(geo,material,0);
    mesh.instanceMatrix=group.transforms;
    mesh.frustumCulled=mesh.matrixAutoUpdate=false;
    mesh.name='Grid '+quality+' / '+key+' / '+type;
    mesh.count=0;
    if(!shadow)mesh.renderOrder=overlay?-1:-2;
    const row=(kind==='entries'||kind==='walls')?art.bind(mesh,kind,capacity):null;
    const part={mesh,row,kind,lamp,previous:[],dirty:false};
    group.parts.push(part);
    if(row||coat||lamp)group.varying.push(part);
    scene.add(mesh);
  };
  for(const part of parts)build(part);
  if(quality!=='far')build({key:'shadow',type:'shade',
    geo:new T.PlaneGeometry(6.36,2.8).rotateX(-pi/2).translate(.22,.019,0)});
  const local=new T.Object3D(),base=new T.Matrix4(),motion=new T.Matrix4();
  let id,compound,signal;
  function push(key,matrix){
    const group=batches.get(key);
    if(!group)return;
    const at=group.count++;
    matrix.toArray(group.transforms.array,at*16);
    for(const part of group.varying){
      const {mesh,row,kind,lamp,previous}=part;
      // Index by slot, not driver. A wheel can be removed in the pits
      // and another car can take this slot after a camera or LOD change.
      const value=row?(kind==='entries'?id:compound):lamp?signal:art.colors[id][kind];
      if(previous[at]===value)continue;
      previous[at]=value;
      if(row)row.setX(at,value);
      else mesh.setColorAt(at,value);
      part.dirty=true;
    }
  }
  function joint(name,rx,ry,rz){
    if(!batches.has(name))return;
    local.position.copy(model.centers[name]);
    local.rotation.set(rx,ry,rz,'YXZ');
    local.updateMatrix();push(name,motion.multiplyMatrices(base,local.matrix));
  }
  return {
    clear(){for(const group of groups)group.count=0;},
    add(car,road,tools){
      id=art.index(car);compound=art.compound(car);
      signal=car.braking?lampOn:lampOff;
      const steer=clamp(car.steer??Math.atan((car.k||0)*spec.wheelbase),-.54,.54);
      const spin=car.rotation??car.distance/spec.radius;
      const ay=clamp((car.curve??car.k??0)*car.speed*car.speed,-43,43);
      const ax=clamp(car.acceleration??(car.braking?-12:0),-36,18);
      push('shadow',road);
      local.position.set(0,(tools?.lift??0)-.004-Math.min(.011,.0000016*car.speed*car.speed),0);
      local.rotation.set(-.00042*ay,0,.00054*ax,'YXZ');
      local.updateMatrix();base.multiplyMatrices(road,local.matrix);
      push('body',base);
      joint('DRS hinge',0,0,(active?.405:.54)*(car.drsOpening??0));
      if(active)joint('Front flap',0,0,.34*(car.drsOpening??0));
      joint('Helmet and visor',-.0022*ay,.19*steer,-.0019*ax);
      joint('Display and controls',-5.3*steer,0,0);
      for(let i=0;i<4;i++){
        const {x,y,z}=model.hubs[i],wheel=tools?.wheels[i];
        local.position.set(x,y-.006+(tools?.lift??0),z);
        local.rotation.set(0,i<2?steer:0,0,'YXZ');
        local.updateMatrix();
        motion.multiplyMatrices(road,local.matrix);
        push('hub'+i,motion);
        if(wheel?.vacant)continue;
        if(wheel?.slide)motion.multiply(rotation.makeTranslation(0,0,Math.sign(z)*wheel.slide));
        motion.multiply(rotation.makeRotationZ(-spin*spec.radius/y));
        if(i%2===0)motion.multiply(mirror);
        push(i<2?'front':'rear',motion);
      }
    },
    send(prime=false){
      for(const {parts,count,transforms} of groups){
        if(count){
          // The buffer is allocated for the whole field once. On each
          // update only the leading, occupied slots can be referenced.
          transforms.clearUpdateRanges();
          if(count<transforms.count)transforms.addUpdateRange(0,count*16);
          transforms.needsUpdate=true;
        }
        for(const part of parts){
          const {mesh,row}=part;
          mesh.count=count;
          // A zero-instance mesh still binds its materials and buffers.
          // Use the same per-instance colours as the first live draw so
          // activating the close car cannot introduce a shader variant.
          if(prime&&!row&&(part.lamp||part.kind==='orange'||part.kind==='ember')&&!mesh.instanceColor)
            mesh.setColorAt(0,lampOff);
          mesh.visible=count>0||prime;
          if(part.dirty){
            (row??mesh.instanceColor).needsUpdate=true;
            part.dirty=false;
          }
        }
      }
    }
  };
}
