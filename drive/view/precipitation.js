import * as T from 'three';
import {addGridEffect} from '../track/course-batch.js';

export function exposed(session){
  const tunnel=session.track.tunnel;
  return !(tunnel&&session.pose.d>tunnel[0]&&session.pose.d<tunnel[1])&&!(session.guided?.pose.depth>2);
}

// A wrapping volume in world metres. Only the end of each exposure moves
// with the car. Depth testing keeps rain behind the body, halo and walls.
export function drops(scene,heavy,compact){
  const n=Math.round((heavy?10800:4300)*(compact?.70:1));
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
        float exposure=.011+.010*position.x;
        vec3 streak=(velocity-wind)*exposure*tail;
        vec3 point=cameraPosition+local+streak;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
        alpha=amount*(.58+position.y*.42)*(1.-.71*tail)
          *smoothstep(1.1,3.2,distanceToEye)*(1.-smoothstep(10.,17.,distanceToEye));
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
      const {state:s,pose}=session;
      rain.visible=exposed(session);
      uniforms.clock.value+=Math.min(.09,seconds);
      uniforms.amount.value=(heavy?.67:.48)*(reduce?.55:1);
      uniforms.velocity.value.set(s.speed*Math.cos(s.heading),s.speed*pose.slope,-s.speed*Math.sin(s.heading));
    },
    dispose(){rain.removeFromParent();geometry.dispose();material.dispose();}
  };
}

