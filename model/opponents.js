import * as T from 'three';
import { modelOf } from '../src/generations.js';
import { clamp } from '../src/spec.js';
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

// Depth first, then shade only the closest surface. With ordinary
// transparent triangles the floor, radiators and rear face of each tyre
// would accumulate at every pixel, hiding the actual car silhouette.
const ghostVertex=`
  attribute float part;
  uniform vec3 centres[4];
  uniform float steer,travel;
  varying float role;
  varying vec3 eyeNormal,sight;
  mat2 turn(float a) {
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  void main(){
    int wheel=int(floor(part/8.0))-1;
    role=mod(part,8.0);
    vec3 p=position,n=normal;
    if(wheel>=0){
      vec3 hub=centres[wheel];
      p-=hub;
      mat2 spin=turn(-travel/max(.24,hub.y));
      p.xy=spin*p.xy;
      n.xy=spin*n.xy;
      if(wheel<2){
        mat2 angle=turn(-steer);
        p.xz=angle*p.xz;
        n.xz=angle*n.xz;
      }
      p+=hub;
    }
    vec4 mv=modelViewMatrix*vec4(p,1.0);
    eyeNormal=normalMatrix*n;
    sight=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }`;
const ghostFragment=`
  uniform vec3 coat;
  uniform float fade,brake;
  varying float role;
  varying vec3 eyeNormal,sight;
  void main(){
    vec3 v=normalize(sight),n=normalize(eyeNormal);
    if(!gl_FrontFacing)n=-n;
    vec3 key=normalize(vec3(.58,.83,.36));
    float light=.18+.58*max(dot(n,key),0.0)+.22*max(n.y,0.0);
    float edge=pow(1.0-clamp(dot(v,n),0.0,1.0),3.0);
    float gloss=pow(max(dot(n,normalize(v+key)),0.0),20.0);
    float tyre=1.0-step(.35,abs(role-1.0));
    float shell=1.0-step(.35,abs(role-2.0));
    float lamp=1.0-step(.35,abs(role-3.0));
    float rim=step(3.6,role);
    vec3 tint=mix(vec3(.072,.091,.111),coat,.19+.71*shell+.23*rim);
    vec3 rgb=tint*light*(1.0-.59*tyre);
    rgb+=coat*(.088+.14*shell+edge*(.44+.33*shell))+vec3(.42)*gloss*(1.0-.84*tyre);
    rgb=mix(rgb,vec3(1.0,.12,.055)*(.34+brake),lamp);
    gl_FragColor=vec4(rgb,fade*(.53+.17*shell+.16*edge+.18*lamp));
    #include <colorspace_fragment>
  }`;

export function mountGhost(scene,container,vehicle){
  const started=performance.now();
  const {shell,hubs,source}=ghostParts(vehicle);
  const uniforms={centres:{value:hubs},steer:{value:0},travel:{value:0},brake:{value:0},
    coat:{value:new T.Color()},fade:{value:0}};
  const shader={vertexShader:ghostVertex,fragmentShader:ghostFragment,uniforms,
    transparent:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false};
  const depth=new T.ShaderMaterial({...shader,colorWrite:false,depthWrite:true,blending:T.NoBlending});
  const fill=new T.ShaderMaterial({...shader,depthWrite:false,depthFunc:T.EqualDepth});
  const car=new T.Group(),mask=new T.Mesh(shell,depth),skin=new T.Mesh(shell,fill);
  mask.renderOrder=36;skin.renderOrder=37;
  car.add(mask,skin);
  car.visible=false;scene.add(car);
  container.dataset.ghostMesh=source;
  container.dataset.ghostFaces=String(shell.index.count/3);
  container.dataset.ghostShading='surface';
  container.dataset.ghostAxles=String(hubs.length);
  container.dataset.ghostMs=String(Math.round(performance.now()-started));
  function draw(q){
    car.visible=!!q?.fade;
    if(!car.visible)return;
    uniforms.coat.value.setHex(q.coach?0xffdb9d:0x91d9f3);
    uniforms.fade.value=q.fade;
    uniforms.steer.value=q.steer??0;
    uniforms.brake.value=q.brake??0;
    uniforms.travel.value=q.d;
    orient(car,q);
  }
  return {draw,dispose(){
    scene.remove(car);
    shell.dispose();depth.dispose();fill.dispose();
  }};
}

// The neutral mesh has neither a roster nor a renderer. Assembly can pause
// in the menu and resume synchronously on the first frame of an early start.
function* neutralGrid(vehicle,compact){
  const atlas=gridAtlas();
  const model=yield* gridGeometry(atlas,[.039,.11],vehicle,compact);
  model.common=atlas.common;
  return model;
}

export function gridMatches(vehicle,slot,compact){
  return slot?.chassis===modelOf(vehicle)&&slot.compact===compact;
}

export function stageRivals(vehicle,compact){
  const work=neutralGrid(vehicle,compact);
  return {
    chassis:modelOf(vehicle),compact,model:null,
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
  if(bytes>0&&bytes<=limit)return {chassis:model.layout.id,compact:model.compact,model,bytes};
}

export function mountRivals(scene,cars,container,lighting,lacquer,prepared,vehicle,detail){
  if(!gridMatches(vehicle,prepared,detail.compact))prepared=null;
  const phase=!prepared?'new':prepared.bytes?'reused':prepared.model?'staged':'partial';
  const start=performance.now();
  const slot=prepared??stageRivals(vehicle,detail.compact);
  while(!slot.model)slot.advance();
  const {model}=slot;
  const art=gridArtwork(cars,model.common,model.layout),pose=new T.Object3D();
  const level=(detail,key)=>fleet(scene,cars,detail,art,model,lighting,lacquer,key);
  // Derive both decimated meshes before binding any per-instance sheet
  // rows to the full mesh. Only vertices may participate in the merge.
  const [midMesh,farMesh]=model.levels;
  const close=level(model.exact,'full'),middle=level(midMesh,'mid'),far=level(farMesh,'far');
  let previous='',visible=-1;
  container.dataset.gridChassis=model.layout.id;
  container.dataset.gridTriangles=String(model.triangles);
  container.dataset.gridModels=String(cars.length);
  container.dataset.gridBuild=phase;
  container.dataset.gridMs=String(Math.round(performance.now()-start));
  if(slot.bytes)container.dataset.gridBytes=String(slot.bytes);
  // Each mesh is instanced across the field, so Three cannot reject
  // individual cars. Filter the whole car before writing any wheel or
  // livery rows. A separate mirror pass uses the rear camera's frustum.
  const frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),4);
  function draw(entries,player,camera,rear=false,budget=detail){
    if(camera){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    close.clear();middle.clear();far.clear();
    let nearby=0,full=0,mid=0,distant=0;
    for(const car of entries??[]){
      const distance=(car.x-player.x)**2+(car.y-player.y)**2;
      if(distance>470**2||car.hidden)continue;
      if(distance<63**2)nearby++;
      if(camera){
        bounds.center.set(car.x,car.z+.5,-car.y);
        if(!frustum.intersectsSphere(bounds))continue;
      }
      orient(pose,car);pose.updateMatrix();
      const tools=pitMotion(car.pit);
      if(!rear&&(distance<budget.full**2||tools&&distance<66**2)){
        full++;close.add(car,pose.matrix,tools);
      }else if(distance<(rear?budget.rearMiddle:budget.middle)**2){
        mid++;middle.add(car,pose.matrix,tools);
      }else{
        distant++;far.add(car,pose.matrix,tools);
      }
    }
    close.send();middle.send();far.send();
    if(rear)return;
    if(nearby!==visible)container.dataset.nearby=String(visible=nearby);
    const lod=full+'/'+mid+'/'+distant;
    if(lod!==previous)container.dataset.gridDetail=previous=lod;
  }
  return {draw,park:limit=>parkRivals(model,limit)};
}
