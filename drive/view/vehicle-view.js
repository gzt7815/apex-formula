import * as T from 'three';
import {detailFor} from '../../src/graphics/graphics.js';
import {cockpitPrefix} from '../../src/graphics/mesh-grid.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCar } from '../../model/car.js';
import { compoundInk,sidewall } from '../../model/parts/wheels.js';
import { telemetryCar } from './telemetry-car.js';
import { groundShadow } from './shadow.js';
import { cockpitSeat } from './cockpit.js';
import { fitDriver } from '../../model/parts/driver.js';
import {carLayout} from '../../src/cars/car-layout.js';
import { clamp } from '../../src/physics/spec.js';

// Merge fixed meshes across assemblies, never across a moving pivot.
function batchFixed(root,pivots,inside=null) {
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert();
  const groups=new Map();
  function collect(parent) {
    for(const child of parent.children) {
      if(pivots.has(child)) continue;
      if(child.isMesh) {
        const key=child.material.uuid+(child.geometry.index?'i':'f');
        if(!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(child);
      } else collect(child);
    }
  }
  collect(root);
  for(const meshes of groups.values()) {
    if(meshes.length<2) continue;
    const g=mergeGeometries(meshes.map(m=>m.geometry.applyMatrix4(
      new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld))));
    const mesh=new T.Mesh(g,meshes[0].material);
    if(inside&&g.index&&!mesh.material.transparent){
      const count=cockpitPrefix(g.attributes.position.array,g.index.array);
      if(count<g.index.count){
        // The status panel shares these buffers. Restore the original
        // range after every draw, even with the cockpit still selected.
        const full=g.drawRange.count;
        mesh.onBeforeRender=()=>{if(inside())g.drawRange.count=count;};
        mesh.onAfterRender=()=>{g.drawRange.count=full;};
      }
    }
    root.add(mesh);
    for(const mesh of meshes) {mesh.removeFromParent();mesh.geometry.dispose();}
  }
}

// Crown and sidewall share a contact patch. The shoulder follows the
// loaded tyre even where it crosses a material seam. All values originate
// in the corresponding wheel, including the angle stored at lock-up.
function treadShader(band,wall,ink,pattern) {
  const motion={value:0},dirt={value:0};
  const contact={value:new T.Vector4()},damage={value:new T.Vector4()};
  const compound={value:new T.Color(ink)},radius={value:.36};
  const deform=`
    vec3 transformed=vec3(position);
    float height=dot(position.xy,contact.xy);
    float patchLoad=smoothstep(.69*tyreRadius,.973*tyreRadius,-height);
    transformed.xy+=contact.xy*max(0.,-height-contact.z);
    transformed.z+=patchLoad*(contact.w+sign(position.z)*(tyreRadius-contact.z)*.32);
  `;
  const crown=`
    vec4 texel=texture2D(map,vMapUv);
    float shoulder=abs(vMapUv.y-.5);
    float edge=smoothstep(.36,.46,shoulder);
    float scuffs=1.-texel.a;
    float wear=smoothstep(.01,.92,damage.x);
    float blisters=smoothstep(.0,.44,damage.y);
    float scar=1.-smoothstep(.014,.037,abs(fract(vMapUv.x-damage.w+.5)-.5));
    float wornPatch=scar*(1.-edge)*smoothstep(.001,.24,damage.z);
    vec3 band=texel.rgb;
    ${pattern?`
    // Channels follow the rotating contact band. The full wet has wider
    // lateral cuts and a larger void ratio than the intermediate.
    float breadth=${pattern==='wet'?'.122':'.074'};
    float lateral=abs(fract(vMapUv.x*54.+shoulder*2.8)-.5);
    float channel=abs(fract(shoulder*6.1+.37)-.5);
    float groove=1.-smoothstep(breadth,breadth+.04,min(lateral,channel));
    band*=1.-groove*(1.-edge)*.81;
    band+=vec3(.003,.005,.007)*(1.-groove);
    `:''}
    band*=1.+wear*(.42-.22*edge)+blisters*.4;
    band*=1.-smoothstep(.8-.66*wear-.2*blisters,1.,scuffs)*(.13+.58*wear+.42*blisters);
    band+=wornPatch*vec3(.038,.034,.032)*(1.-.7*scuffs);
    float polish=.019+.004*edge-.007*smoothstep(.46,.5,shoulder);
    vec3 rolling=vec3(polish)*vec3(1.01,1.,1.04)*(1.+.18*wear);
    band=mix(band,rolling,motion*.93);
    diffuseColor.rgb*=mix(band,vec3(.23,.15,.067),.66*dirt);
  `;
  const side=`
    vec3 rubber=texture2D(map,vMapUv).rgb;
    float r=length(vMapUv-.5);
    float mark=smoothstep(.392,.407,r)*(1.-smoothstep(.422,.438,r));
    vec3 blurred=mix(vec3(.018,.017,.019),tyreInk*.67,mark);
    diffuseColor.rgb*=mix(mix(rubber,blurred,.86*motion),vec3(.13,.084,.032),.25*dirt);
  `;
  for(const mesh of [band,wall]){
    const isWall=mesh===wall;
    mesh.material=mesh.material.clone();
    mesh.material.customProgramCacheKey=()=>isWall?'wheel-wall':'wheel-crown'+(pattern??'');
    mesh.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{motion,dirt,contact,damage,tyreInk:compound,tyreRadius:radius});
      shader.vertexShader='uniform vec4 contact;uniform float tyreRadius;\n'+shader.vertexShader.replace('#include <begin_vertex>',deform);
      shader.fragmentShader='uniform float motion, dirt; uniform vec4 damage; uniform vec3 tyreInk;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',isWall?side:crown);
    };
  }
  return (w,compression,tyre)=>{
    if(tyre)compound.value.set(compoundInk[tyre]);
    const sign=w.y>0?1:-1,spin=sign*w.rotation;
    radius.value=w.radius;
    contact.value.set(Math.sin(spin),Math.cos(spin),w.radius-compression,
      sign*clamp(w.fy/600000,-.014,.014));
    motion.value=clamp((Math.abs(w.omega)-8)/78,0,1);
    damage.value.set(w.wear,w.blister,w.flatSpot,.75-sign*w.flatAngle/(2*Math.PI));
    dirt.value=w.dirt;
  };
}

// The single-sample clear coat is analytic: horizon, sky and a broad band
// of reflected light. It follows the world normal, without another scene pass.
export function lacquer(shader,lighting){
  const night=lighting==='night',dusk=lighting==='dusk';
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eyeDir=normalize(vViewPosition);
    vec3 paintRay=reflect(-eyeDir,normal)*mat3(viewMatrix);
    float slope=paintRay.y;
    vec3 lightSky=mix(${night?'vec3(.033,.05,.108),vec3(.005,.009,.021)':
      dusk?'vec3(1.,.38,.21),vec3(.054,.115,.26)':'vec3(.61,.71,.83),vec3(.12,.29,.56)'},smoothstep(.02,.91,slope));
    vec3 coat=mix(vec3(.044,.049,.054),lightSky,smoothstep(-.07,.12,slope));
    float skyStripe=smoothstep(.22,.30,slope)*(1.-smoothstep(.30,.47,slope));
    ${night?`float lamp=smoothstep(.66,.98,cos(11.*atan(paintRay.x,paintRay.z)));
      coat+=vec3(.73,.86,1.)*skyStripe*(.24+1.56*lamp);`:
      'coat+=vec3(1.,.97,.94)*skyStripe*(.75+.32*paintRay.z);'}
    float cosine=clamp(dot(eyeDir,normal),0.,1.);
    float fresnel=.023+.5*pow(1.-cosine,5.);
    outgoingLight=mix(outgoingLight*.96,coat,fresnel);
    #include <opaque_fragment>
  `);
}

export function mountCar(scene,vehicle,lighting='day',portraitRenderer=null,preparedBody=null,detail=detailFor()) {
  // Keep suspension and wheel pivots for the loaded pose in the garage,
  // but use the exhibition surfaces, perforated rims and steering links.
  const base=new T.Group(),body=preparedBody??createCar({driving:lighting!=='workshop',articulated:true,vehicle,compact:detail.compact});
  const layout=carLayout(vehicle),{shift,spec}=layout;
  const shadow=groundShadow(layout),shade=shadow.mesh;
  scene.add(base);
  base.add(body,shade);
  // Align the CG to the physics wheelbase. Keep independent rolling hubs
  // in the road frame so that sprung heave and pitch don't lift the tyres.
  shade.position.x=body.position.x=shift;
  const wheels=['Front left','Front right','Rear left','Rear right'].map(name=>{
    const wheel=body.getObjectByName(name), upright=body.getObjectByName(name+' upright');
    const steer=new T.Group(),roll=new T.Group();
    steer.position.copy(wheel.position);
    upright.position.copy(wheel.position).negate();
    wheel.position.set(0,0,0);
    steer.position.x+=shift;
    base.add(steer);
    steer.add(upright,roll);
    roll.add(wheel); // mirrored wheel sits inside the rolling axle
    const wall=wheel.children.find(o=>o.material?.name==='Tyre sidewall');
    return {steer,roll,wall,band:wheel.getObjectByName('Contact band')};
  });
  const flap=body.getObjectByName('DRS hinge');
  const frontFlap=body.getObjectByName('Front flap');
  const controls=body.getObjectByName('Display and controls');
  const pilot=lighting==='workshop'?null:fitDriver(body,controls,vehicle.paint,vehicle.number,detail.compact);
  // Static studio PBR materials share a lighter shader on track.
  const converted=new Map();
  base.traverse(obj=>{
    const m=obj.material;
    if(lighting==='workshop'||!m?.isMeshStandardMaterial)return;
    if(!converted.has(m)) {
      const fast=new T.MeshPhongMaterial({color:m.color,map:m.map,side:m.side,
        specular:new T.Color().setScalar(m.name==='carbon'?.008:m.isMeshPhysicalMaterial?.047:m.roughness>.79?.006:
          m.roughness>.6?.025:.026+.19*m.metalness),
        shininess:Math.max(4,96*(1-m.roughness)),transparent:m.transparent,
        depthWrite:m.depthWrite,alphaTest:m.alphaTest,emissive:m.emissive,
        forceSinglePass:m.transparent,
        emissiveIntensity:m.emissiveIntensity,polygonOffset:m.polygonOffset,
        polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits});
      if(m.isMeshPhysicalMaterial){
        fast.onBeforeCompile=shader=>lacquer(shader,lighting);
        fast.customProgramCacheKey=()=>'paint-'+lighting;
      }
      converted.set(m,fast);
    }
    obj.material=converted.get(m);
    obj.material.name=m.name;
  });
  const pillar=body.getObjectByName('Halo centre pillar');
  const bolsters=body.getObjectByName('Outer headrest pads');
  let seat=null,inside=false;
  batchFixed(body,new Set([flap,frontFlap,controls,pilot?.driver,pillar,bolsters]),detail.compact?()=>inside:null);
  batchFixed(bolsters,new Set());
  // Keep moving joints independent, but submit a single batch per finish
  // on each assembly. Draw the nearby opaque shell before the landscape.
  batchFixed(controls,new Set());
  if(pilot)batchFixed(pilot.head,new Set());
  for(const {steer,roll,band,wall} of wheels){
    batchFixed(steer,new Set([roll]));
    batchFixed(roll,new Set([band,wall]));
  }
  base.traverse(obj=>{if(obj.isMesh&&!obj.material.transparent)obj.renderOrder=-4;});
  controls.traverse(obj=>{if(obj.isMesh)obj.renderOrder=-7;});
  controls.rotation.order='ZXY';
  const cover=[];
  pillar?.traverse(node=>{
    if(!node.material)return;
    const original=node.material;
    const soft=original.clone();
    soft.color.setHex(0x121924);
    soft.transparent=true;soft.depthWrite=false;soft.opacity=.27;
    cover.push({node,original,soft});
  });
  if(portraitRenderer)telemetryCar(portraitRenderer,base,shade);
  for(const wheel of wheels)wheel.tread=treadShader(wheel.band,wheel.wall,
    compoundInk[vehicle.compound]??compoundInk.medium,vehicle.weather?vehicle.compound:null);
  let fitted=vehicle.compound??'medium';
  const maps=new Map([[fitted,wheels[0].wall.material.map]]);
  const place=(s,p,cockpit=false,daylight=1,dt=0,tools=null)=>{
    // Both mirrored sidewalls, including the stationary compound lettering,
    // and the motion-blurred rings must change on the same simulation step.
    let tyre=null;
    if(s.compound&&s.compound!==fitted){
      tyre=fitted=s.compound;
      if(!maps.has(fitted)){
        const material=sidewall(fitted,1536,spec.rim,layout.id);
        maps.set(fitted,material.map);material.dispose();
      }
      for(const {roll} of wheels)roll.traverse(m=>{
        if(m.material?.name==='Tyre sidewall')m.material.map=maps.get(fitted);
      });
    }
    if(cockpit!==inside){
      inside=cockpit;
      if(pilot)pilot.head.visible=!inside;
      bolsters.visible=!inside; // the driver sees the stitched full-resolution liner
      if(inside&&!seat){
        seat=cockpitSeat(base,body,controls,vehicle,detail);
        batchFixed(seat.hardware,new Set());
        batchFixed(seat.cabin,new Set());
        seat.cabin.traverse(node=>{if(node.isMesh)node.renderOrder=-6;});
        seat.hardware.traverse(node=>{if(node.isMesh)node.renderOrder=-8;});
      }
      seat?.visibility(inside);
      for(const p of cover)p.node.material=inside?p.soft:p.original;
    }
    shadow.update(s.heading,daylight);
    const lift=tools?.lift??0;
    base.position.set(s.x,p.z+.003+lift,-s.y);
    shade.position.y=.022-lift;
    const a=s.heading-p.heading,c=Math.cos(a),sn=Math.sin(a),cross=p.cross??0;
    base.rotation.set(Math.atan(cross*c-p.slope*sn),s.heading,
      Math.atan(p.slope*c+cross*sn),'YZX');
    const compression=s.wheels.reduce((total,w)=>total+w.staticTravel*.25,0);
    body.position.y=s.suspension.heave-compression;
    body.rotation.set(s.roll,0,s.pitch);
    if(flap)flap.rotation.z=(layout.active?.405:.54)*s.drsOpening;
    if(frontFlap)frontFlap.rotation.z=.34*s.frontOpening;
    controls.rotation.x=-s.steerAngle*5.3;
    pilot?.pose(s);
    wheels.forEach((wheel,i)=>{
      const w=s.wheels[i];
      const crush=w.grounded?clamp(w.load/(w.tireRate||310000),0,.019):0;
      wheel.steer.position.y=w.radius+(w.grounded?w.roadHeight-crush:w.hubHeight);
      wheel.steer.rotation.y=w.steer;
      wheel.roll.rotation.z=-w.rotation-w.omega*dt;
      const work=tools?.wheels[i];
      wheel.roll.visible=!work?.vacant;
      wheel.roll.position.z=(i%2?1:-1)*(work?.slide??0);
      wheel.tread(w,crush,tyre);
    });
    return seat;
  };
  return place;
}
