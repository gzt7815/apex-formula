import * as T from 'three';
import {addGridEffect} from '../track/course-batch.js';

export function mountSpray(scene) {
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(384*3),3).setUsage(T.DynamicDrawUsage);
  const info=new T.BufferAttribute(new Float32Array(384*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('info',info);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{height:{value:0}},
    vertexShader:`
      attribute vec4 info;
      uniform float height;
      varying vec3 particle;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(info.x*height*.5*projectionMatrix[1][1]/max(.1,-p.z),1.,256.);
        particle=info.yzw;
      }`,
    fragmentShader:`
      varying vec3 particle;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float fade=particle.x;
        bool dust=particle.y>1.5;
        float k=particle.z;
        vec3 col=mix(vec3(.38,.235,.095),vec3(.95,.78,.48),k);
        if(particle.y>2.5)col=mix(vec3(.63,.74,.8),vec3(.91,.96,1.),k);
        else if(particle.y<.5){
          col=mix(vec3(.105,.21,.037),vec3(.58,.79,.12),k);
          p.x=(p.x+(k-.5)*p.y*1.7)*2.7;
        }
        float mask=dust?.31*pow(max(0.,1.-dot(p,p)),2.):1.-smoothstep(.63,1.,length(p));
        gl_FragColor=vec4(col,mask*fade);
      }`
  });
  const spray=new T.Points(geometry,material);
  spray.frustumCulled=false;
  addGridEffect(scene,spray);
  let count;
  function write(a,x,y,z,u) {
    pos.setXYZ(count,x,z,-y);
    info.setXYZW(count++,a.size*(a.water||a.dust?1+3*u:1),1-u*u,a.water?3:a.dust?2:a.gravel?1:0,a.tint);
  }
  return (session,height)=>{
    count=0;
    session.spray.sample(session.state.time,write);
    spray.visible=count>0;
    if(!count) return;
    material.uniforms.height.value=height;
    geometry.setDrawRange(0,count);
    pos.needsUpdate=info.needsUpdate=true;
  };
}
