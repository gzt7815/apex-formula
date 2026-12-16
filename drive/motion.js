import * as T from 'three';
import { motionExposure } from '../src/chase.js';
import { clamp } from '../src/spec.js';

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
    float ground=smoothstep(.035,.52,-vRay.y);
    float inside=vBand.y*(1.-.73*ground);
    float edge=smoothstep(.02+.23*inside,.93-.27*ground,vBand.x);
    float sweep=.86+.44*ground-.34*smoothstep(.06,.40,vRay.y);
    vec2 travel=vRay*(edge*sweep*(1.-.78*inside)*exposure);
    // Symmetric taps keep the lane boundaries centred. Stable sub-pixel
    // offsets break up the repeated images of thin posts and fence wires.
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    vec3 original=texture2D(frame,vUv).rgb;
    // Taper both ends of the shutter to keep a crisp core on fine paint
    // lines, using the same eight neighbouring samples at every quality.
    vec3 streak=vec3(0.);
    for(int i=0;i<4;i++){
      vec2 offset=travel*((float(i)+.5+.88*jitter)*.125);
      float weight=.155-.02*float(i);
      streak+=weight*(texture2D(frame,vUv-offset).rgb+texture2D(frame,vUv+offset).rgb);
    }
    gl_FragColor=vec4(mix(original,streak,.80+.08*ground),1.);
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
      float edge=smoothstep(.35+.14*inner,.94,abs(screenX));
      float nearWire=smoothstep(1./38.,1./13.,gl_FragCoord.w);
      float span=1.+wireSweep.z*nearWire*edge*(1.-.78*inner);
      diffuseColor*=textureGrad(map,vMapUv,dFdx(vMapUv)*span,dFdy(vMapUv));
    `);
  };
  return sweep;
}

export function speedBlur(renderer,world,mode,brakeBoards,fence){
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
    vertexShader,fragmentShader,toneMapped:false,depthWrite:false,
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
  function draw(camera,s,rig){
    // The next cockpit mirror pass runs before prepare(). Leave it sharp.
    wire.z=0;
    if(!exposure.value)return;
    const direction=s.heading+s.sideslip;
    forward.set(Math.cos(direction),Math.tan(rig.pitch),-Math.sin(direction),0)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    if(forward.w<=.1)return;
    focus.set(clamp(.5+.5*forward.x/forward.w,.34,.66),clamp(.5+.5*forward.y/forward.w,.28,.74));
    const projection=camera.projectionMatrix.elements;
    cutoff.value=projection[14]/38-projection[10];
    renderer.copyFramebufferToTexture(frame.value);
    const clear=renderer.autoClear,reset=renderer.info.autoReset;
    renderer.autoClear=renderer.info.autoReset=false;
    try{renderer.render(overlay,screen);}
    finally{renderer.autoClear=clear;renderer.info.autoReset=reset;}
  }
  return {resize,prepare,draw};
}
