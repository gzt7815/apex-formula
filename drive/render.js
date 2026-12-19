import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCar } from '../model/car.js';
import { pitMotion } from '../src/pit-motion.js';
import { pitEquipment } from './pit-crew.js';
import { compoundInk,sidewall } from '../model/parts/wheels.js';
import { telemetryCar } from './telemetry-car.js';
import { groundShadow } from './shadow.js';
import { sun,raceLight } from '../src/lighting.js';
import { cockpitSeat } from './cockpit.js';
import { fitDriver } from '../model/parts/driver.js';
import { buildScenery } from './scenery.js';
import { mountSpray } from './spray.js';
import { mountLine } from './line.js';
import { mountBoards } from './marker.js';
import { createPlanView } from './plan-view.js';
import { chaseFraming, displayPose, renderScale } from '../src/chase.js';
import { AdaptiveResolution,FrameQueue } from '../src/frame-times.js';
import { speedBlur } from './motion.js';
import { clamp, CAR } from '../src/spec.js';
import { mountGhost,mountRivals } from '../model/opponents.js';

// Merge fixed meshes across assemblies, never across a moving pivot.
function batchFixed(root,pivots) {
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
    root.add(new T.Mesh(g,meshes[0].material));
    for(const mesh of meshes) {mesh.removeFromParent();mesh.geometry.dispose();}
  }
}

// Crown and sidewall share a contact patch. The shoulder follows the
// loaded tyre even where it crosses a material seam. All values originate
// in the corresponding wheel, including the angle stored at lock-up.
function treadShader(band,wall,ink) {
  const motion={value:0},dirt={value:0};
  const contact={value:new T.Vector4()},damage={value:new T.Vector4()};
  const compound={value:new T.Color(ink)};
  const deform=`
    vec3 transformed=vec3(position);
    float height=dot(position.xy,contact.xy);
    float patchLoad=smoothstep(.25,.35,-height);
    transformed.xy+=contact.xy*max(0.,-height-contact.z);
    transformed.z+=patchLoad*(contact.w+sign(position.z)*(.36-contact.z)*.32);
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
    mesh.material.customProgramCacheKey=()=>isWall?'wheel-wall':'wheel-crown';
    mesh.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{motion,dirt,contact,damage,tyreInk:compound});
      shader.vertexShader='uniform vec4 contact;\n'+shader.vertexShader.replace('#include <begin_vertex>',deform);
      shader.fragmentShader='uniform float motion, dirt; uniform vec4 damage; uniform vec3 tyreInk;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',isWall?side:crown);
    };
  }
  return (w,compression,tyre)=>{
    if(tyre)compound.value.set(compoundInk[tyre]);
    const sign=w.y>0?1:-1,spin=sign*w.rotation;
    contact.value.set(Math.sin(spin),Math.cos(spin),CAR.radius-compression,
      sign*clamp(w.fy/600000,-.014,.014));
    motion.value=clamp((Math.abs(w.omega)-8)/78,0,1);
    damage.value.set(w.wear,w.blister,w.flatSpot,.75-sign*w.flatAngle/(2*Math.PI));
    dirt.value=w.dirt;
  };
}

// The single-sample clear coat is analytic: horizon, sky and a broad band
// of reflected light. It follows the world normal, without another scene pass.
function lacquer(shader,lighting){
  if(lighting==='workshop'){
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeDir=normalize(vViewPosition);
      vec3 paintRay=reflect(-eyeDir,normal)*mat3(viewMatrix);
      vec2 roof=abs(paintRay.xz)/max(.03,paintRay.y);
      float strips=(1.-smoothstep(.035,.13,abs(roof.y-.56)))*(1.-smoothstep(1.,1.48,roof.x));
      float flank=pow(max(0.,1.-abs(paintRay.y-.27)),32.)*smoothstep(.22,.94,abs(paintRay.x));
      vec3 coat=mix(vec3(.065),vec3(.125,.133,.155),smoothstep(-.06,.12,paintRay.y))
        +vec3(.94,.99,1.)*(strips*4.6+flank*2.2)+vec3(1.,.49,.24)*pow(max(0.,-paintRay.x),32.);
      float fresnel=.032+.52*pow(1.-clamp(dot(eyeDir,normal),0.,1.),4.);
      outgoingLight=mix(outgoingLight,coat,fresnel);
      #include <opaque_fragment>
    `);
    return;
  }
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

export function mountCar(scene,vehicle,lighting='day',portraitRenderer=null) {
  const base=new T.Group(), body=createCar({driving:true,vehicle});
  const shadow=groundShadow(),shade=shadow.mesh;
  scene.add(base);
  base.add(body,shade);
  // Align the CG to the physics wheelbase. Keep independent rolling hubs
  // in the road frame so that sprung heave and pitch don't lift the tyres.
  const shift=CAR.wheelbase*(1-CAR.frontFraction)-1.49;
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
  const controls=body.getObjectByName('Display and controls');
  const pilot=fitDriver(body,controls,vehicle.paint,vehicle.number);
  // Static studio PBR materials share a lighter shader on track.
  const converted=new Map();
  base.traverse(obj=>{
    const m=obj.material;
    if(!m?.isMeshStandardMaterial) return;
    if(!converted.has(m)) {
      const fast=new T.MeshPhongMaterial({color:m.color,map:m.map,side:m.side,
        specular:new T.Color().setScalar(m.isMeshPhysicalMaterial?.047:m.roughness>.79?.006:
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
  batchFixed(body,new Set([flap,controls,pilot.driver,pillar,bolsters]));
  batchFixed(bolsters,new Set());
  // Keep moving joints independent, but submit a single batch per finish
  // on each assembly. Draw the nearby opaque shell before the landscape.
  batchFixed(controls,new Set());
  batchFixed(pilot.head,new Set());
  for(const {steer,roll,band,wall} of wheels){
    batchFixed(steer,new Set([roll]));
    batchFixed(roll,new Set([band,wall]));
  }
  base.traverse(obj=>{if(obj.isMesh&&!obj.material.transparent)obj.renderOrder=-4;});
  controls.traverse(obj=>{if(obj.isMesh)obj.renderOrder=-7;});
  controls.rotation.order='ZXY';
  let seat=null,inside=false;
  const cover=[];
  pillar.traverse(node=>{
    if(!node.material)return;
    const original=node.material;
    const soft=original.clone();
    soft.color.setHex(0x121924);
    soft.transparent=true;soft.depthWrite=false;soft.opacity=.27;
    cover.push({node,original,soft});
  });
  if(portraitRenderer)telemetryCar(portraitRenderer,base,shade);
  for(const wheel of wheels)wheel.tread=treadShader(wheel.band,wheel.wall,
    compoundInk[vehicle.compound]??compoundInk.medium);
  let fitted=vehicle.compound??'medium';
  const maps=new Map([[fitted,wheels[0].wall.material.map]]);
  const place=(s,p,cockpit=false,daylight=1,dt=0,tools=null)=>{
    // Both mirrored sidewalls, including the stationary compound lettering,
    // and the motion-blurred rings must change on the same simulation step.
    let tyre=null;
    if(s.compound&&s.compound!==fitted){
      tyre=fitted=s.compound;
      if(!maps.has(fitted)){
        const material=sidewall(fitted);
        maps.set(fitted,material.map);material.dispose();
      }
      for(const {roll} of wheels)roll.traverse(m=>{
        if(m.material?.name==='Tyre sidewall')m.material.map=maps.get(fitted);
      });
    }
    if(cockpit!==inside){
      inside=cockpit;
      pilot.head.visible=!inside;
      bolsters.visible=!inside; // the driver sees the stitched full-resolution liner
      if(inside&&!seat){
        seat=cockpitSeat(base,body,controls,vehicle);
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
    flap.rotation.z=.54*s.drsOpening;
    controls.rotation.x=-s.steerAngle*5.3;
    pilot.pose(s);
    wheels.forEach((wheel,i)=>{
      const w=s.wheels[i];
      const crush=w.grounded?clamp(w.load/(w.tireRate||310000),0,.019):0;
      wheel.steer.position.y=CAR.radius+(w.grounded?w.roadHeight-crush:w.hubHeight);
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

export function createView(container,track,onLost,vehicle,chase='close',route,quality='native',motion='standard') {
  const canvas=document.createElement('canvas');
  const attributes={antialias:true,stencil:motion!=='off',powerPreference:'high-performance'};
  let context;
  try {context=canvas.getContext('webgl2',{...attributes,alpha:true});} catch {}
  if(!context || context.isContextLost()) return createPlanView(container,track);
  const renderer=new T.WebGLRenderer({canvas,context,...attributes});
  container.dataset.renderer='3d';
  container.dataset.chase=chase;
  renderer.domElement.setAttribute('aria-label',vehicle.name+' · '+track.name);
  container.append(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.07,455);
  const {sky,updateWalls,sunlight,brakeBoards,fence}=buildScenery(scene,track,route);
  // Survey batches live in world coordinates. Wall deflection edits their
  // vertices, not their transforms. Avoid re-composing the whole circuit
  // for every frame and again for the mirrors. The sky follows the camera.
  scene.updateMatrixWorld(true);
  scene.matrixAutoUpdate=false;
  for(const part of scene.children)if(part!==sky)part.traverse(node=>{node.matrixAutoUpdate=false;});
  const blur=speedBlur(renderer,scene,motion,brakeBoards,fence);
  const activeMotion=blur?motion:'off';
  container.dataset.motion=activeMotion;
  const pose=mountCar(scene,vehicle,raceLight(track.id),renderer);
  const spray=mountSpray(scene);
  const service=track.pitLane?pitEquipment(scene,track,container):null;
  const line=mountLine(scene),boards=mountBoards(scene);
  const gl=renderer.getContext();
  const frames=new FrameQueue(gl);
  const lighting=raceLight(track.id),night=lighting==='night',dusk=lighting==='dusk';
  const power=night?2.48:dusk?2.53:2.82;
  const key=new T.DirectionalLight(night?0xecf5ff:dusk?0xffc09b:0xfff1df,power);
  key.position.set(...(night?[3,12,4]:dusk?[5.4,3.2,8.8]:sun));
  scene.add(key,new T.HemisphereLight(night?0xcee0ff:0xe3efff,
    night?0x777ca3:dusk?0xab7a78:0x998b83,night?1.77:1.37));
  if(night||dusk){
    const rim=new T.DirectionalLight(0xb9d8ff,night?.87:.58);
    rim.position.set(-4,3,-6);scene.add(rim);
  }
  let traffic,reference;
  let resolution,width,height,density,lenses;
  function setBuffer(){
    const next=renderScale(width,height,devicePixelRatio,quality,resolution.step);
    if(next===density)return;
    density=next;
    frames.clear();
    renderer.setDrawingBufferSize(width,height,density);
    blur?.resize(canvas.width,canvas.height);
  }
  function resize(w=innerWidth,h=innerHeight){
    width=Math.max(1,w);height=Math.max(1,h);
    camera.aspect=width/height;
    // The cockpit owns its own projection. All other views hold their
    // chosen distance and lens through acceleration, braking and turns.
    lenses=[chase,'roof',null,'high'].map(view=>view&&chaseFraming(view,camera.aspect));
    resolution=new AdaptiveResolution();
    density=null;
    setBuffer();
    container.dataset.quality=quality;
  }
  function complete(now){
    if(frames.completed&&resolution.complete(now,quality==='auto'))setBuffer();
  }
  resize();
  function draw(session,mode,_dt,_snap,rivals=session.rivals,remainder=0,handRoll=0) {
    if(_snap)frames.clear();
    const {state:s,pose:p,rig,dt}=displayPose(session,remainder);
    const cockpit=mode===2;
    const depth=session.guided?.pose.depth??0;
    const daylight=sunlight(p.d,p.offset)*(1-.74*clamp((depth-3.8)/2.85,0,1));
    key.intensity=power*daylight;
    service?.(session.paddock??session.race,s);
    const tools=pitMotion(session.guided);
    const seat=pose(s,p,cockpit,daylight,dt,tools);
    const cars=Array.isArray(rivals)?rivals:rivals?.cars;
    if(cars?.length)traffic??=mountRivals(scene,cars,container,lighting,lacquer);
    traffic?.(cars,s);
    const ghost=session.ghost?.car;
    if(ghost?.fade)reference??=mountGhost(scene);
    reference?.(ghost);
    container.toggleAttribute('data-ghost',!!ghost?.fade);
    updateWalls(session);
    spray(session,canvas.height);
    line(session);
    const {pitch}=rig;
    const onboard=mode===1,high=mode===3;
    if(cockpit){
      sky.position.copy(camera.position);
      seat.render(renderer,scene,camera,s,rig,_snap,session);
    }else{
      camera.near=onboard?.075:.45;
      // In chase views swing out over the fast lane, away from the garage
      // awning. The same physical clock drives camera, crew and release.
      // Onboard views stay with the driver throughout the stop.
      const shot=!onboard&&tools?tools.shot:0;
      const travel=tools?.t??0;
      const pan=travel*travel*(3-2*travel);
      const yaw=onboard?s.heading:rig.yaw+shot*(session.guided?.cfg.side??0)*(.94+.344*pan);
      const {back:reach,height:heightAbove,down:tilt,fov,narrow}=lenses[mode];
      const confined=clamp(depth/4,0,1);
      const baseReach=reach+(Math.min(reach,5.65)-reach)*confined;
      const baseUp=heightAbove+(Math.min(heightAbove,2.06)-heightAbove)*confined;
      const back=baseReach+(7.1+.28*pan-baseReach)*shot;
      const up=baseUp+(4.49+1.81*narrow-.68*pan-baseUp)*shot;
      const height=p.z+up-back*Math.tan(pitch);
      camera.position.set(s.x-back*Math.cos(yaw),height,-s.y+back*Math.sin(yaw));
      const follow=tilt-pitch;
      const down=follow+(Math.atan2(up-.36,Math.max(.1,back))-pitch-follow)*shot;
      camera.lookAt(camera.position.x+Math.cos(yaw),height-Math.tan(down),camera.position.z-Math.sin(yaw));
      if(!onboard&&depth>0){
        const behind=session.guided.behind(back);
        const w=confined*confined*(3-2*confined);
        const u=camera.position.x+(behind.x-camera.position.x)*w;
        const v=camera.position.z+(-behind.y-camera.position.z)*w;
        const h=height+(behind.z+up-height)*w;
        const aim=height-Math.tan(down)*back;
        camera.position.set(u,h,v);
        camera.lookAt(s.x,aim+(p.z+.50-aim)*w,-s.y);
      }
      camera.rotateZ(-rig.cross*(onboard?.88:high?.2:.46));
      camera.fov=fov;
      camera.fov+=shot*(Math.max(44,Math.atan(4.89/(8*camera.aspect))*360/Math.PI)-camera.fov);
    }
    // Roll the camera with the handset so the world turns the other way
    // on its screen. Render all four corners, without cropping or zooming.
    if(handRoll)camera.rotateZ(handRoll);
    camera.updateProjectionMatrix();
    boards(session,camera);
    sky.position.copy(camera.position);
    blur?.prepare(seat,s,rig,!!session.guided);
    renderer.render(scene,camera);
    blur?.draw(camera,s,rig);
    frames.submit();
  }
  canvas.addEventListener('webglcontextlost',()=>{
    if(!onLost) return;
    canvas.remove();
    onLost();
    renderer.dispose();
  },{once:true});
  return {draw,resize,motion:container.dataset.motion,ready:pipeline=>frames.ready(pipeline),complete,lost:()=>gl.isContextLost(),
    get completed(){return frames.completed;},
    suspend:()=>resolution.suspend(),
    frameInfo:()=>({width:canvas.width,height:canvas.height,fps:resolution.fps}),
    setQuality(value,width,height){quality=value;resize(width,height);},
    // Only queried on explicit request, never during a normal drive.
    graphicsInfo(){
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,samples:gl.getParameter(gl.SAMPLES),
        calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    }};
}
