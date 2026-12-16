import * as T from 'three';
import { motionExposure } from '../src/chase.js';
import { clamp } from '../src/spec.js';

// Sample the current image, not a history buffer. No previous lap, camera
// or steering position can bleed through on a cut. Both side strips read
// the original resolved image before either strip writes to the screen.
const vertexShader=`
  uniform float side, band, cutoff;
  uniform vec2 focus;
  varying vec2 vUv, vRay;
  varying float vEdge;
  void main(){
    vec2 screen=vec2(side*(1.-band)+position.x*band,position.y);
    gl_Position=vec4(screen,cutoff,1.);
    vUv=uv;
    vRay=(screen*.5+.5-focus)/vec2(band,1.);
    vEdge=side*position.x*.5+.5;
  }`;

const fragmentShader=`
  uniform sampler2D frame;
  uniform float exposure;
  varying vec2 vUv, vRay;
  varying float vEdge;
  void main(){
    float edge=smoothstep(.015,.98,vEdge);
    vec2 travel=vRay*edge*exposure;
    // Symmetric taps keep the lane boundaries centred. Stable sub-pixel
    // offsets break up the repeated images of thin posts and fence wires.
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    vec3 original=texture2D(frame,vUv).rgb;
    vec3 streak=vec3(0.);
    for(int i=0;i<4;i++){
      vec2 offset=travel*((float(i)+.5+.72*jitter)*.125);
      streak+=texture2D(frame,vUv-offset).rgb+texture2D(frame,vUv+offset).rgb;
    }
    gl_FragColor=vec4(mix(original,streak*.125,.82),1.);
  }`;

// Dynamic objects draw into the normal depth buffer and leave a stencil
// mark on their visible samples. This also protects rivals in side-by-side
// racing, wheel LCD, live mirrors, guidance arrows and the pit crew.
function protect(root){
  root.traverse(node=>{
    if(!node.material)return;
    const materials=Array.isArray(node.material)?node.material:[node.material];
    for(const material of materials){
      material.stencilWrite=true;
      material.stencilRef=1;
      material.stencilZPass=T.ReplaceStencilOp;
    }
  });
}

export function speedBlur(renderer,world,mode){
  if(mode==='off'||!renderer.getContext().getContextAttributes()?.stencil)return null;
  // Everything already in the scene is static scenery. New children are
  // vehicles, lights, service equipment and race information.
  const sceneryCount=world.children.length;
  let marked=sceneryCount,seenCabin=false;
  const overlay=new T.Scene(),screen=new T.Camera(),geometry=new T.PlaneGeometry(2,2);
  const forward=new T.Vector4(),focus=new T.Vector2();
  const exposure={value:0},band={value:0},cutoff={value:0};
  const strips=[-1,1].map(side=>{
    const frame={value:null};
    const material=new T.ShaderMaterial({
      uniforms:{frame,exposure,band,cutoff,focus:{value:focus},side:{value:side}},
      vertexShader,fragmentShader,toneMapped:false,depthWrite:false,
      // Draw only over nearby scenery. The sky and distant detail fail
      // this reversed depth comparison. No depth texture or readback.
      depthTest:true,depthFunc:T.GreaterDepth,
      stencilWrite:true,stencilFunc:T.EqualStencilFunc,stencilRef:0
    });
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    overlay.add(mesh);
    return {frame,side,origin:new T.Vector2()};
  });
  renderer.compile(overlay,screen);
  function resize(width,height){
    const span=Math.ceil(width*.325);
    band.value=span/width;
    for(const {frame,side,origin} of strips){
      frame.value?.dispose();
      const texture=frame.value=new T.FramebufferTexture(span,height);
      texture.minFilter=texture.magFilter=T.LinearFilter;
      origin.x=side<0?0:width-span;
    }
  }
  function prepare(seat){
    while(marked<world.children.length)protect(world.children[marked++]);
    // The cabin and mirror panes are attached lazily inside the existing
    // car hierarchy on the first switch to the driver's perspective.
    if(seat&&!seenCabin){
      seenCabin=true;
      for(let i=sceneryCount;i<marked;i++)protect(world.children[i]);
    }
  }
  function draw(camera,s,rig,service){
    const amount=motionExposure(s,mode,service);
    const width=renderer.domElement.width;
    if(!(amount*width>1))return;
    const direction=s.heading+s.sideslip;
    forward.set(Math.cos(direction),Math.tan(rig.pitch),-Math.sin(direction),0)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    if(forward.w<=.1)return;
    focus.set(clamp(.5+.5*forward.x/forward.w,.34,.66),clamp(.5+.5*forward.y/forward.w,.28,.74));
    exposure.value=Math.min(amount,(mode==='strong'?112:78)/width);
    const projection=camera.projectionMatrix.elements;
    cutoff.value=projection[14]/58-projection[10];
    for(const {origin,frame} of strips)renderer.copyFramebufferToTexture(frame.value,origin);
    const clear=renderer.autoClear,reset=renderer.info.autoReset;
    renderer.autoClear=renderer.info.autoReset=false;
    try{renderer.render(overlay,screen);}
    finally{renderer.autoClear=clear;renderer.info.autoReset=reset;}
  }
  return {resize,prepare,draw};
}
