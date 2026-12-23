import * as T from 'three';
import {drops} from './precipitation.js';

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
  const lamp=new T.Vector2();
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
      shader.uniforms.rainLamp={value:lamp};
      const vertex='varying vec3 wetPoint;\n';
      shader.vertexShader=vertex+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwetPoint=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader=vertex+'uniform vec3 horizon; uniform float film; uniform vec2 rainLamp;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',(backdrop?`
          float luma=dot(outgoingLight,vec3(.22,.69,.09));
          vec3 cloud=mix(outgoingLight,vec3(luma)*vec3(.82,.91,1.),.85);
          outgoingLight=mix(cloud*(1.-.39*film),horizon,.29+.51*film);
        `:`
          vec3 ray=normalize(cameraPosition-wetPoint);
          float graze=1.-smoothstep(.02,.48,abs(ray.y));
          vec2 filmUV=wetPoint.xz;
          float ripple=sin(filmUV.x*1.79+sin(filmUV.y*2.7))*.06+sin(filmUV.y*1.21+filmUV.x*.59)*.075;
          float pool=smoothstep(.015,.105,ripple);
          float gloss=film*(.53+.27*pool+ripple)*(.23+.77*graze*graze);
          outgoingLight=mix(outgoingLight*vec3(.57,.64,.72),horizon,gloss*.69);
          // Project the rear lamp through the local road plane. Break the
          // reflection up along the wet asphalt without a second scene pass.
          vec2 rel=wetPoint.xz-rainLamp;
          if(dot(rel,rel)<13.){
            vec2 delta=cameraPosition.xz-rainLamp;
            vec2 sight=delta/max(.01,length(delta));
            float along=dot(sight,rel);
            float across=dot(vec2(sight.y,-sight.x),rel)+ripple*.32;
            float focus=length(delta)*.34/(.34+max(.45,cameraPosition.y-wetPoint.y));
            float width=.052+.092*max(along,0.);
            float strip=exp2(-across*across/(width*width)-2.9*abs(along-focus));
            float fleck=sin(dot(filmUV,vec2(76.2,92.1))+ripple*18.);
            outgoingLight+=vec3(.51,.017,.004)*film*strip*(.56+.29*fleck+ripple);
          }
        `)+'\n#include <opaque_fragment>');
    };
    m.needsUpdate=true;
    restore.push(()=>{m.onBeforeCompile=compile;m.customProgramCacheKey=cache;m.needsUpdate=true;});
  }
  const rain=damp?null:drops(scene,heavy,compact);
  return {shade,draw(session,seconds){
    const s=session.state;
    const tail=s.wheels[2].x-.57;
    lamp.set(s.x+tail*Math.cos(s.heading),-s.y-tail*Math.sin(s.heading));
    rain?.draw(session,seconds);
  },dispose(){
    rain?.dispose();
    for(const undo of restore)undo();
  }};
}
