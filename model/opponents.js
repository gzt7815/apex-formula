import * as T from 'three';
import { modelOf } from '../src/cars/generations.js';
import { fleet } from './grid-instances.js';
import { pitMotion } from '../src/race/pit-motion.js';
import { gridAtlas, gridArtwork } from './rival-markings.js';
import { gridGeometry } from './grid-geometry.js';
import { ghostParts } from './ghost-outline.js';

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
  let staged=false;
  function draw(q,prime=false){
    if(prime&&!q?.fade){
      // Warm both transparent passes behind the loading screen without
      // leaving a phantom car on the empty start line.
      car.visible=staged=true;
      mask.frustumCulled=skin.frustumCulled=false;
      shell.setDrawRange(0,0);
      return;
    }
    if(staged){
      mask.frustumCulled=skin.frustumCulled=true;
      shell.setDrawRange(0,Infinity);
      staged=false;
    }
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
  const model=yield* gridGeometry(atlas,compact?[.055,.135]:[.039,.11],vehicle,compact);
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
  let previous='',visible=-1,prime=true,primeRear=true;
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
    const prepare=rear?primeRear:prime;
    close.send(prepare&&!rear);middle.send(prepare);far.send(prepare);
    if(rear){primeRear=false;return;}
    prime=false;
    if(nearby!==visible)container.dataset.nearby=String(visible=nearby);
    const lod=full+'/'+mid+'/'+distant;
    if(lod!==previous)container.dataset.gridDetail=previous=lod;
  }
  return {draw,park:limit=>parkRivals(model,limit)};
}
