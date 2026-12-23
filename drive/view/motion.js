import * as T from 'three';
import { motionExposure } from '../../src/graphics/chase.js';
import { clamp } from '../../src/physics/spec.js';

// Sample the current image, not a history buffer. No previous lap, camera
// or steering position can bleed through on a cut. Resolve the MSAA image
// once for both strips, then send the two rectangles in a single draw.
const vertexShader=`
  uniform float cutoff;
  uniform float turn;
  uniform vec2 focus;
  varying vec2 vUv, vRay, vBand;
  void main(){
    gl_Position=vec4(position.xy,cutoff,1.);
    vUv=position.xy*.5+.5;
    vRay=vUv-focus;
    // Each strip sits entirely to one side of the car. A left turn opens
    // a wider clear area over the left apex without softening the right.
    vBand=vec2((abs(position.x)-.35)/.65,max(0.,-sign(position.x)*turn));
  }`;

const fragmentShader=`
  uniform sampler2D frame;
  uniform float exposure;
  varying vec2 vUv, vRay, vBand;
  void main(){
    // Strongest flow on the tarmac passing beside the wheels. Leave more
    // of the approach in focus on the inside, tapering toward the ground.
    float ground=smoothstep(.0,.39,-vRay.y);
    float inside=vBand.y*(1.-.70*ground);
    float edge=smoothstep(.21*inside,.73-.24*ground,vBand.x);
    float sweep=1.05+.36*ground-.32*smoothstep(.06,.45,vRay.y);
    float strength=edge*sweep*(1.-.80*inside)*exposure;
    vec2 travel=vRay*strength;
    // Shorten the forward half of the shutter at the frame boundary.
    // Redistribute its unused length inwards instead of repeating the last
    // pixel of the guardrail, or darkening the screen with a vignette.
    vec2 margin=mix(vUv,1.-vUv,step(vec2(0.),travel));
    vec2 available=margin/max(abs(travel),vec2(.00001));
    float bias=min(.0,min(available.x,available.y)-.5);
    // Stratified taps with a fixed interleaved offset. The outer pair
    // samples the full streak and the central taps retain its direction.
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    vec3 original=texture2D(frame,vUv).rgb;
    vec3 streak=vec3(0.);
    for(int i=0;i<PAIRS;i++){
      float f=float(i);
      float dt=(f+.5+.94*jitter)/(2.*float(PAIRS));
      float weight=(1.+.36*(1.-(2.*f+1.)/float(PAIRS)))/(2.*float(PAIRS));
      streak+=weight*(texture2D(frame,vUv+travel*(bias-dt)).rgb+
                       texture2D(frame,vUv+travel*(bias+dt)).rgb);
      jitter=fract(jitter+1.118034)-.5;
    }
    gl_FragColor=vec4(mix(original,streak,.84+.11*smoothstep(.01,.115,strength)),1.);
  }`;

// Dynamic objects draw into the normal depth buffer and leave a stencil
// mark on their visible samples. This also protects rivals in side-by-side
// racing, wheel LCD, live mirrors, guidance arrows and the pit crew.
function keepSharp(material){
  material.stencilWrite=true;
  material.stencilRef=1;
  material.stencilZPass=T.ReplaceStencilOp;
}

function protect(root){
  root.traverse(node=>{
    if(!node.material)return;
    const materials=Array.isArray(node.material)?node.material:[node.material];
    for(const material of materials)keepSharp(material);
  });
}

// Wire is transparent and writes no depth. With sky behind it, the main
// pass correctly rejects the sky but misses the wires. Widen just the
// fence texture's horizontal sampling footprint in its existing draw.
function filterWire(fence){
  const sweep=new T.Vector3();
  fence.onBeforeCompile=shader=>{
    shader.uniforms.wireSweep={value:sweep};
    shader.fragmentShader='uniform vec3 wireSweep;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float screenX=gl_FragCoord.x*wireSweep.x-1.;
      float inner=max(0.,-sign(screenX)*wireSweep.y);
      float edge=smoothstep(.35+.14*inner,.81,abs(screenX));
      float nearWire=smoothstep(1./64.,1./20.,gl_FragCoord.w);
      float span=1.+wireSweep.z*nearWire*edge*(1.-.78*inner);
      diffuseColor*=textureGrad(map,vMapUv,dFdx(vMapUv)*span,dFdy(vMapUv));
    `);
  };
  // A settled event may already have linked the plain fence shader.
  fence.needsUpdate=true;
  return sweep;
}

export function speedBlur(renderer,world,mode,brakeBoards,fence,pairs){
  if(mode==='off'||!renderer.getContext().getContextAttributes()?.stencil)return null;
  const wire=filterWire(fence);
  for(const sign of brakeBoards)keepSharp(sign);
  // Everything already in the scene is static scenery. New children are
  // vehicles, lights, service equipment and race information.
  const sceneryCount=world.children.length;
  let marked=sceneryCount,seenCabin=false;
  const overlay=new T.Scene(),screen=new T.Camera(),geometry=new T.BufferGeometry();
  // Leave the central 35% out of the mesh entirely. Coordinates are in
  // clip space, so even odd-sized drawing buffers map to pixel centres.
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -1,-1,0, -.35,-1,0, -.35,1,0, -1,1,0,
    .35,-1,0, 1,-1,0, 1,1,0, .35,1,0
  ],3));
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const forward=new T.Vector4(),focus=new T.Vector2();
  const exposure={value:0},turn={value:0},frame={value:null},cutoff={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{frame,exposure,turn,cutoff,focus:{value:focus}},
    defines:{PAIRS:pairs},vertexShader,fragmentShader,toneMapped:false,depthWrite:false,
    // Draw only over nearby scenery. The sky and distant detail fail
    // this reversed depth comparison. No depth texture or readback.
    depthTest:true,depthFunc:T.GreaterDepth,
    stencilWrite:true,stencilFunc:T.EqualStencilFunc,stencilRef:0
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  overlay.add(mesh);
  renderer.compile(overlay,screen);
  function resize(width,height){
    if(frame.value?.image.width===width&&frame.value.image.height===height)return;
    frame.value?.dispose();
    const texture=frame.value=new T.FramebufferTexture(width,height);
    texture.minFilter=texture.magFilter=T.LinearFilter;
    // Allocate with the main surface, before speed first opens the shutter.
    renderer.initTexture(texture);
  }
  function prepare(seat,s,rig,service){
    const width=renderer.domElement.width;
    const amount=motionExposure(s,mode,service,width);
    exposure.value=amount*width>1?amount:0;
    turn.value=rig.turn;
    wire.set(2/width,rig.turn,Math.min(18,exposure.value*width*.23));
    while(marked<world.children.length)protect(world.children[marked++]);
    // The cabin and mirror panes are attached lazily inside the existing
    // car hierarchy on the first switch to the driver's perspective.
    if(seat&&!seenCabin){
      seenCabin=true;
      for(let i=sceneryCount;i<marked;i++)protect(world.children[i]);
    }
  }
  let first=true;
  function draw(camera,s,rig){
    // The next cockpit mirror pass runs before prepare(). Leave it sharp.
    wire.z=0;
    if(first){
      first=false;
      if(!exposure.value){
        // Bind the screen quad with no fragments or framebuffer copy.
        geometry.setDrawRange(0,0);
        try{submit();}finally{geometry.setDrawRange(0,Infinity);}
        return;
      }
    }
    if(!exposure.value)return;
    const direction=s.heading+s.sideslip;
    forward.set(Math.cos(direction),Math.tan(rig.pitch),-Math.sin(direction),0)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    if(forward.w<=.1)return;
    focus.set(clamp(.5+.5*forward.x/forward.w,.34,.66),clamp(.5+.5*forward.y/forward.w,.28,.74));
    const projection=camera.projectionMatrix.elements;
    cutoff.value=projection[14]/(mode==='strong'?78:60)-projection[10];
    renderer.copyFramebufferToTexture(frame.value);
    submit();
  }
  function submit(){
    const clear=renderer.autoClear,reset=renderer.info.autoReset;
    renderer.autoClear=renderer.info.autoReset=false;
    try{renderer.render(overlay,screen);}
    finally{renderer.autoClear=clear;renderer.info.autoReset=reset;}
  }
  return {resize,prepare,draw};
}
