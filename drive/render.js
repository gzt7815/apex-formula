import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCar } from '../model/car.js';
import { compoundInk } from '../model/parts/wheels.js';
import { groundShadow } from './shadow.js';
import { sun } from '../src/lighting.js';
import { cockpitSeat } from './cockpit.js';
import { fitDriver } from '../model/parts/driver.js';
import { buildScenery } from './scenery.js';
import { mountSpray } from './spray.js';
import { mountLine } from './line.js';
import { mountBoards } from './marker.js';
import { createPlanView } from './plan-view.js';
import { displayPose, renderScale } from '../src/chase.js';
import { clamp, CAR } from '../src/spec.js';
import { RIVAL_LIMIT } from '../src/academy-rivals.js';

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
  return (w,compression)=>{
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
function lacquer(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eyeDir=normalize(vViewPosition);
    vec3 paintRay=reflect(-eyeDir,normal)*mat3(viewMatrix);
    float slope=paintRay.y;
    vec3 lightSky=mix(vec3(.61,.71,.83),vec3(.12,.29,.56),smoothstep(.02,.91,slope));
    vec3 coat=mix(vec3(.044,.049,.054),lightSky,smoothstep(-.07,.12,slope));
    float skyStripe=smoothstep(.22,.30,slope)*(1.-smoothstep(.30,.47,slope));
    coat+=vec3(1.,.97,.94)*skyStripe*(.75+.32*paintRay.z);
    float cosine=clamp(dot(eyeDir,normal),0.,1.);
    float fresnel=.023+.5*pow(1.-cosine,5.);
    outgoingLight=mix(outgoingLight*.96,coat,fresnel);
    #include <opaque_fragment>
  `);
}

export function mountCar(scene,vehicle) {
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
      if(m.isMeshPhysicalMaterial)fast.onBeforeCompile=lacquer;
      converted.set(m,fast);
    }
    obj.material=converted.get(m);
  });
  const pillar=body.getObjectByName('Halo centre pillar');
  batchFixed(body,new Set([flap,controls,pilot.driver,pillar]));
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
    soft.transparent=true;soft.depthWrite=false;soft.opacity=.25;
    cover.push({node,original,soft});
  });
  for(const wheel of wheels)wheel.tread=treadShader(wheel.band,wheel.wall,
    compoundInk[vehicle.compound]??compoundInk.medium);
  const place=(s,p,cockpit=false,daylight=1,dt=0)=>{
    if(cockpit!==inside){
      inside=cockpit;
      pilot.head.visible=!inside;
      if(inside&&!seat){
        seat=cockpitSeat(base,body,controls,vehicle);
        batchFixed(seat.hardware,new Set());
        seat.hardware.traverse(node=>{if(node.isMesh)node.renderOrder=-8;});
      }
      seat?.visibility(inside);
      for(const p of cover)p.node.material=inside?p.soft:p.original;
    }
    shadow.update(s.heading,daylight);
    base.position.set(s.x,p.z+.003,-s.y);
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
      wheel.tread(w,crush);
    });
    return seat;
  };
  return place;
}

// Three shared draws for the field: painted panels, running gear and rear
// lamps. Do not instantiate the detailed player model for every training car.
function mountRivals(scene) {
  const box=(x,h,z,w,y,d)=>new T.BoxGeometry(w,y,d).translate(x,h,z);
  const axle=[CAR.wheelbase*(1-CAR.frontFraction),-CAR.wheelbase*CAR.frontFraction];
  const tire=(x,z)=>new T.CylinderGeometry(.355,.355,.34,10).rotateX(Math.PI/2).translate(x,.355,z);
  function batch(parts,material) {
    const geometry=mergeGeometries(parts);
    for(const part of parts)part.dispose();
    const mesh=new T.InstancedMesh(geometry,material,RIVAL_LIMIT);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const paint=batch([
    box(.94,.29,0,2.85,.22,.45),box(-.73,.37,0,2.5,.46,.69),
    box(-.47,.28,0,1.46,.28,1.22),box(-1.06,.65,0,.67,.47,.38),
    box(2.28,.23,0,.39,.13,1.98),box(-2.41,.83,0,.5,.13,1.67),
  ],new T.MeshPhongMaterial({color:0xffffff,shininess:38}));
  const hardware=batch([
    box(-.15,.15,0,4.04,.14,1.18),box(-.15,.65,0,.77,.075,.5),
    box(-2.36,.34,0,.55,.29,.37),box(-2.32,.59,0,.15,.43,.14),
    box(-2.41,.72,-.79,.46,.34,.09),box(-2.41,.72,.79,.46,.34,.09),
    ...axle.flatMap((x,i)=>[-1,1].map(side=>tire(x,side*(i ? .79 : .84)))),
  ],new T.MeshPhongMaterial({color:0x222833,shininess:8}));
  const lamps=batch([box(-2.632,.41,0,.04,.115,.24)],new T.MeshBasicMaterial({color:0xffffff}));
  const meshes=[paint,hardware,lamps];
  const matrix=new T.Object3D(), color=new T.Color();
  matrix.rotation.order='YZX';
  const previousPaint=[];
  return cars=>{
    for(const mesh of meshes) {
      mesh.count=cars?.length??0;
      mesh.visible=mesh.count>0;
    }
    if(!cars?.length)return;
    for(let i=0;i<cars.length;i++) {
      const car=cars[i], a=car.heading-car.roadHeading, c=Math.cos(a), s=Math.sin(a);
      matrix.position.set(car.x,car.z+.006,-car.y);
      matrix.rotation.set(Math.atan(car.cross*c-car.slope*s),car.heading,
        Math.atan(car.slope*c+car.cross*s),'YZX');
      matrix.updateMatrix();
      for(const mesh of meshes)mesh.setMatrixAt(i,matrix.matrix);
      if(previousPaint[i]!==car.color) {
        paint.setColorAt(i,color.set(car.color));
        paint.instanceColor.needsUpdate=true;
        previousPaint[i]=car.color;
      }
      lamps.setColorAt(i,color.setHex(car.braking?0xff522d:0xae331f));
    }
    lamps.instanceColor.needsUpdate=true;
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  };
}

export function createView(container,track,onLost,vehicle,chase='close',route) {
  const canvas=document.createElement('canvas');
  const attributes={antialias:true,powerPreference:'high-performance'};
  let context;
  try {context=canvas.getContext('webgl2',{...attributes,alpha:true});} catch {}
  if(!context || context.isContextLost()) return createPlanView(container,track);
  const renderer=new T.WebGLRenderer({canvas,context,...attributes});
  container.dataset.renderer='3d';
  container.dataset.chase=chase;
  renderer.domElement.setAttribute('aria-label',vehicle.name+' · '+track.name);
  container.append(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.07,455);
  const {sky,updateWalls,sunlight}=buildScenery(scene,track,route),pose=mountCar(scene,vehicle);
  const spray=mountSpray(scene);
  const line=mountLine(scene),boards=mountBoards(scene);
  const gl=renderer.getContext();
  let fence=null;
  // Avoid accumulating several stale views on a busy or software GPU. Never
  // block physics/input waiting for a frame. Camera changes force a redraw.
  function ready() {
    if(!fence) return true;
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence);
    fence=null;
    return true;
  }
  const key=new T.DirectionalLight(0xfff1df,2.82);
  key.position.set(...sun);
  scene.add(key,new T.HemisphereLight(0xe3efff,0x998b83,1.37));
  let traffic;
  let quality='native';
  function resize(width=innerWidth,height=innerHeight){
    camera.aspect=width/height;
    const density=renderScale(width,height,devicePixelRatio,quality);
    renderer.setDrawingBufferSize(width,height,density);
    container.dataset.quality=quality;
  }
  resize();
  function draw(session,mode,_dt,_snap,rivals=session.rivals,remainder=0) {
    const {state:s,pose:p,rig,dt}=displayPose(session,remainder);
    const cockpit=mode===2;
    const daylight=sunlight(p.d,p.offset);
    key.intensity=2.82*daylight;
    const seat=pose(s,p,cockpit,daylight,dt);
    const cars=Array.isArray(rivals)?rivals:rivals?.cars;
    if(cars?.length)traffic??=mountRivals(scene);
    traffic?.(cars);
    updateWalls(session);
    spray(session,canvas.height);
    line(session);
    const {speed:zoom,pitch}=rig;
    const onboard=mode===1,high=mode===3;
    if(cockpit){
      sky.position.copy(camera.position);
      seat.render(renderer,scene,camera,s,rig,_snap);
    }else{
      camera.near=onboard?.075:.45;
      const yaw=onboard?s.heading:rig.yaw;
      const narrow=clamp((.93-camera.aspect)*1.6,0,1);
      const close=!onboard&&!high&&chase==='close';
      // Keep the rear contact patches above the dashboard, including
      // full-lock hairpins and the extra vertical crop on narrow screens.
      const fit=clamp((1.32-camera.aspect)*1.2,0,1);
      const back=onboard?-.24:close?5.20+.15*zoom+1.93*fit:(high?10.9:8.28)+zoom*.16+1.7*narrow;
      const up=onboard?1.16:close?1.56+.57*fit:(high?4.14:2.68)+narrow*.36;
      const height=p.z+up-back*Math.tan(pitch);
      camera.position.set(s.x-back*Math.cos(yaw),height,-s.y+back*Math.sin(yaw));
      const down=(onboard?.076:high?.266:close?.196:.199)+.027*narrow-pitch;
      camera.lookAt(camera.position.x+Math.cos(yaw),height-Math.tan(down),camera.position.z-Math.sin(yaw));
      camera.rotateZ(-rig.cross*(onboard?.88:high?.2:.46));
      camera.fov=(onboard?68:high?54:close?49.8+fit*6:47)+2.3*zoom+9*narrow;
    }
    camera.updateProjectionMatrix();
    boards(session,camera);
    sky.position.copy(camera.position);
    renderer.render(scene,camera);
    if(fence) gl.deleteSync(fence);
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }
  canvas.addEventListener('webglcontextlost',()=>{
    if(!onLost) return;
    canvas.remove();
    onLost();
    renderer.dispose();
  },{once:true});
  return {draw,resize,ready,lost:()=>gl.isContextLost(),
    setQuality(value,width,height){quality=value;resize(width,height);},
    // Only queried on explicit request, never during a normal drive.
    graphicsInfo(){
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,samples:gl.getParameter(gl.SAMPLES),
        calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    }};
}
