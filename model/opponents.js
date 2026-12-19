import * as T from 'three';
import { CAR, clamp } from '../src/spec.js';
import { pitMotion } from '../src/pit-motion.js';
import { gridAtlas, gridArtwork } from './rival-markings.js';
import { gridGeometry } from './grid-geometry.js';
import { ghostParts } from './ghost-outline.js';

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
function fleet(scene,cars,parts,art,model,lighting,lacquer,quality){
  const batches=new Map(),all=[];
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
    const mesh=new T.InstancedMesh(geo,material,capacity);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name='Grid '+quality+' / '+key+' / '+type;
    mesh.count=0;
    if(!shadow)mesh.renderOrder=overlay?-1:-2;
    const row=(kind==='entries'||kind==='walls')?art.bind(mesh,kind,capacity):null;
    const batch={mesh,row,kind,coat,lamp};
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(batch);all.push(batch);
    scene.add(mesh);
  };
  for(const part of parts)build(part);
  if(quality!=='far')build({key:'shadow',type:'shade',
    geo:new T.PlaneGeometry(6.36,2.8).rotateX(-pi/2).translate(.22,.019,0)});
  const local=new T.Object3D(),base=new T.Matrix4(),motion=new T.Matrix4();
  let id,compound,signal;
  function push(key,matrix){
    const list=batches.get(key);
    if(!list)return;
    for(const {mesh,row,kind,coat,lamp} of list){
      const at=mesh.count++;
      mesh.setMatrixAt(at,matrix);
      if(coat||lamp)mesh.setColorAt(at,lamp?signal:art.colors[id][kind]);
      if(row)row.setX(at,kind==='entries'?id:compound);
    }
  }
  function joint(name,rx,ry,rz){
    if(!batches.has(name))return;
    local.position.copy(model.centers[name]);
    local.rotation.set(rx,ry,rz,'YXZ');
    local.updateMatrix();push(name,motion.multiplyMatrices(base,local.matrix));
  }
  return {
    clear(){for(const {mesh} of all)mesh.count=0;},
    add(car,road,tools){
      id=art.index(car);compound=art.compound(car);
      signal=car.braking?lampOn:lampOff;
      const steer=clamp(car.steer??Math.atan((car.k||0)*CAR.wheelbase),-.54,.54);
      const spin=car.rotation??car.distance/CAR.radius;
      const ay=clamp((car.curve??car.k??0)*car.speed*car.speed,-43,43);
      const ax=clamp(car.acceleration??(car.braking?-12:0),-36,18);
      push('shadow',road);
      local.position.set(0,(tools?.lift??0)-.004-Math.min(.011,.0000016*car.speed*car.speed),0);
      local.rotation.set(-.00042*ay,0,.00054*ax,'YXZ');
      local.updateMatrix();base.multiplyMatrices(road,local.matrix);
      push('body',base);
      joint('DRS hinge',0,0,.54*(car.drsOpening??0));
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
        motion.multiply(rotation.makeRotationZ(-spin));
        if(i%2===0)motion.multiply(mirror);
        push(i<2?'front':'rear',motion);
      }
    },
    send(){
      for(const {mesh,row} of all){
        mesh.visible=mesh.count>0;
        if(!mesh.visible)continue;
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        if(row)row.needsUpdate=true;
      }
    }
  };
}

function orient(base,q){
  const a=q.heading-q.roadHeading,c=Math.cos(a),s=Math.sin(a);
  base.position.set(q.x,q.z+.006,-q.y);
  base.rotation.set(Math.atan(q.cross*c-q.slope*s),q.heading,
    Math.atan(q.slope*c+q.cross*s),'YZX');
}

export function mountGhost(scene,container){
  const started=performance.now();
  const {shell,edges,source}=ghostParts();
  const fill=new T.MeshBasicMaterial({color:0x37dced,transparent:true,depthWrite:false});
  const stroke=new T.LineBasicMaterial({color:0xc5fcff,transparent:true,depthWrite:false});
  const car=new T.Mesh(shell,fill);
  car.add(new T.LineSegments(edges,stroke));
  car.visible=false;scene.add(car);
  container.dataset.ghostMesh=source;
  container.dataset.ghostFaces=String(shell.index.count/3);
  container.dataset.ghostEdges=String((edges.index?.count??edges.attributes.position.count)/2);
  container.dataset.ghostMs=String(Math.round(performance.now()-started));
  function draw(q){
    car.visible=!!q?.fade;
    if(!car.visible)return;
    fill.opacity=.22*q.fade;stroke.opacity=.48*q.fade;
    orient(car,q);
  }
  return {draw,dispose(){shell.dispose();edges.dispose();fill.dispose();stroke.dispose();}};
}

// The neutral mesh has neither a roster nor a renderer. Assembly can pause
// in the menu and resume synchronously on the first frame of an early start.
function* neutralGrid(){
  const atlas=gridAtlas();
  const model=yield* gridGeometry(atlas,[.039,.11]);
  model.common=atlas.common;
  return model;
}

export function stageRivals(){
  const work=neutralGrid();
  return {
    model:null,
    advance(){
      if(this.model)return true;
      const step=work.next();
      if(step.done)this.model=step.value;
      return step.done;
    }
  };
}

function parkRivals(model,limit){
  const buffers=new Set(),maps=new Set([model.common,model.carbon]);
  for(const parts of [model.exact,...model.levels]){
    for(const {geo,map} of parts){
      // Release the old renderer's bindings before removing the per-race
      // instance attribute. Its new length depends on the next field size.
      geo.dispose();
      geo.deleteAttribute('sheetRow');
      for(const a of Object.values(geo.attributes))buffers.add(a.array.buffer);
      if(geo.index)buffers.add(geo.index.array.buffer);
      if(map)maps.add(map);
    }
  }
  let bytes=0;
  for(const b of buffers)bytes+=b.byteLength;
  for(const map of maps){
    if(!map)continue;
    map.dispose();
    bytes+=4*map.image.width*map.image.height;
  }
  if(bytes>0&&bytes<=limit)return {model,bytes};
}

export function mountRivals(scene,cars,container,lighting,lacquer,prepared){
  const phase=!prepared?'new':prepared.bytes?'reused':prepared.model?'staged':'partial';
  const start=performance.now();
  const slot=prepared??stageRivals();
  while(!slot.model)slot.advance();
  const {model}=slot;
  const art=gridArtwork(cars,model.common),pose=new T.Object3D();
  const level=(detail,key)=>fleet(scene,cars,detail,art,model,lighting,lacquer,key);
  // Derive both decimated meshes before binding any per-instance sheet
  // rows to the full mesh. Only vertices may participate in the merge.
  const [midMesh,farMesh]=model.levels;
  const close=level(model.exact,'full'),middle=level(midMesh,'mid'),far=level(farMesh,'far');
  let previous='',visible=-1;
  container.dataset.gridTriangles=String(model.triangles);
  container.dataset.gridModels=String(cars.length);
  container.dataset.gridBuild=phase;
  container.dataset.gridMs=String(Math.round(performance.now()-start));
  if(slot.bytes)container.dataset.gridBytes=String(slot.bytes);
  function draw(entries,player){
    close.clear();middle.clear();far.clear();
    let nearby=0,full=0,mid=0,distant=0;
    for(const car of entries??[]){
      const distance=(car.x-player.x)**2+(car.y-player.y)**2;
      if(distance>470**2||car.hidden)continue;
      orient(pose,car);pose.updateMatrix();
      const tools=pitMotion(car.pit);
      if(distance<63**2)nearby++;
      if(distance<36**2||tools&&distance<66**2){
        full++;close.add(car,pose.matrix,tools);
      }else if(distance<104**2){
        mid++;middle.add(car,pose.matrix,tools);
      }else{
        distant++;far.add(car,pose.matrix,tools);
      }
    }
    close.send();middle.send();far.send();
    if(nearby!==visible)container.dataset.nearby=String(visible=nearby);
    const lod=full+'/'+mid+'/'+distant;
    if(lod!==previous)container.dataset.gridDetail=previous=lod;
  }
  return {draw,park:limit=>parkRivals(model,limit)};
}
