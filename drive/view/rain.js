import * as T from 'three';
import {addGridEffect} from '../track/course-batch.js';

// A wrapping volume in world metres. Only the end of each exposure moves
// with the car. Depth testing keeps rain behind the body, halo and walls.
function drops(scene,heavy,compact){
  const n=(heavy?7200:2500)*(compact?.6:1);
  const geometry=new T.BufferGeometry(),points=new Float32Array(6*n);
  const end=new Float32Array(2*n);
  let seed=517;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<n;i++){
    for(let j=0;j<3;j++)points[6*i+j]=points[6*i+3+j]=random();
    end[2*i+1]=1;
  }
  geometry.setAttribute('position',new T.BufferAttribute(points,3));
  geometry.setAttribute('tail',new T.BufferAttribute(end,1));
  const uniforms={clock:{value:0},velocity:{value:new T.Vector3()},amount:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute float tail;
      uniform float clock,amount;
      uniform vec3 velocity;
      varying float alpha;
      void main(){
        vec3 box=vec3(36.,15.,36.);
        vec3 wind=vec3(1.7,-8.1-position.z*3.,.7);
        vec3 local=mod(position*box+wind*clock-cameraPosition,box)-.5*box;
        float distanceToEye=length(local);
        float exposure=.009+.009*position.x;
        vec3 streak=(velocity-wind)*exposure*tail;
        vec3 point=cameraPosition+local+streak;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
        alpha=amount*(.5+position.y*.5)*(1.-.84*tail)
          *smoothstep(1.1,3.2,distanceToEye)*(1.-smoothstep(9.,17.,distanceToEye));
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){ gl_FragColor=vec4(.82,.91,1.,alpha); }
    `
  });
  const rain=new T.LineSegments(geometry,material);
  rain.frustumCulled=false;
  rain.renderOrder=40;
  addGridEffect(scene,rain);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    draw(session,seconds){
      const {state:s,pose,track}=session;
      const tunnel=track.tunnel;
      const inside=tunnel&&pose.d>tunnel[0]&&pose.d<tunnel[1];
      rain.visible=!inside&&!(session.guided?.pose.depth>2);
      uniforms.clock.value+=Math.min(.09,seconds);
      uniforms.amount.value=(heavy?.54:.36)*(reduce?.55:1);
      uniforms.velocity.value.set(s.speed*Math.cos(s.heading),s.speed*pose.slope,-s.speed*Math.sin(s.heading));
    },
    dispose(){rain.removeFromParent();geometry.dispose();material.dispose();}
  };
}

// The survey can be parked and driven again in the dry. Restore every
// changed material before it is handed back, including its shader cache key.
export function rainScene(surface,sky,weather,compact){
  const {scene,lighting,key}=surface;
  const heavy=weather==='heavy',damp=weather==='damp',night=lighting==='night';
  const shade=heavy?.70:damp?.91:.81;
  const water=heavy?1:damp?.32:.63;
  const horizon=new T.Color(night?0x354358:heavy?0x8393a4:damp?0xa9bdcd:0x94a9bc);
  scene.fog.color.copy(horizon);
  scene.fog.density=heavy?.006:damp?.0036:.0046;
  key.color.lerp(new T.Color(0xd7e7ff),.77);
  const restore=[],seen=new Set();
  for(const mesh of scene.children){
    const m=mesh.material;
    if(!m?.isMeshBasicMaterial||seen.has(m))continue;
    seen.add(m);
    const color=m.color.clone();
    restore.push(()=>m.color.copy(color));
    const backdrop=mesh===sky,road=m.map?.userData.courseLayer==='asphalt';
    if(!backdrop&&!road){
      m.color.multiply(new T.Color(shade*.91,shade*.965,shade*1.03));
      continue;
    }
    const compile=m.onBeforeCompile,cache=m.customProgramCacheKey;
    m.customProgramCacheKey=()=>backdrop?'overcast':'wet-road';
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer);
      shader.uniforms.horizon={value:horizon};
      shader.uniforms.film={value:water};
      const vertex='varying vec3 wetPoint;\n';
      shader.vertexShader=vertex+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwetPoint=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader=vertex+'uniform vec3 horizon; uniform float film;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',(backdrop?`
          float luma=dot(outgoingLight,vec3(.22,.69,.09));
          vec3 cloud=mix(outgoingLight,vec3(luma)*vec3(.82,.91,1.),.85);
          outgoingLight=mix(cloud*(1.-.39*film),horizon,.34+.32*film);
        `:`
          vec3 ray=normalize(cameraPosition-wetPoint);
          float graze=1.-smoothstep(.02,.48,abs(ray.y));
          vec2 filmUV=wetPoint.xz;
          float ripple=sin(filmUV.x*1.79+sin(filmUV.y*2.7))*.06+sin(filmUV.y*1.21+filmUV.x*.59)*.075;
          float gloss=film*(.67+ripple)*(.19+.81*graze*graze);
          outgoingLight=mix(outgoingLight*vec3(.59,.67,.78),horizon,gloss*.64);
        `)+'\n#include <opaque_fragment>');
    };
    m.needsUpdate=true;
    restore.push(()=>{m.onBeforeCompile=compile;m.customProgramCacheKey=cache;m.needsUpdate=true;});
  }
  const rain=damp?null:drops(scene,heavy,compact);
  return {shade,draw:rain?.draw,dispose(){
    rain?.dispose();
    for(const undo of restore)undo();
  }};
}
