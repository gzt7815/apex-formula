import * as T from 'three';
import {lineColor} from '../src/racing-line.js';

// Short split chevrons leave gaps in the braking zone so that paint,
// kerbs and the surface remain visible under the guide.
export function mountLine(scene) {
  const geo=new T.BufferGeometry(),capacity=62*12;
  const xyz=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const rgb=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',xyz);geo.setAttribute('color',rgb);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,opacity:.74,
    depthWrite:false,side:T.DoubleSide,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  scene.add(mesh);
  mesh.frustumCulled=false;
  const color=new T.Color();
  let count;
  function vertex(p,f,l) {
    const c=Math.cos(p.direction),s=Math.sin(p.direction),delta=p.direction-p.heading;
    const z=p.z+.032+p.slope*(f*Math.cos(delta)-l*Math.sin(delta))+(p.cross||0)*(l*Math.cos(delta)+f*Math.sin(delta));
    xyz.setXYZ(count,p.x+c*f-s*l,z,-p.y-s*f-c*l);
    rgb.setXYZ(count++,color.r,color.g,color.b);
  }
  return game=>{
    count=0;
    if(game.guide!=='off') {
      const {points,step}=game.line;
      const start=2*Math.floor(game.pose.d/step/2);
      for(let j=-1;j<61;j++) {
        const index=start+2*j,p=points[(index+points.length)%points.length];
        if(game.guide==='corners' && !p.corner) continue;
        color.set(lineColor(p,game.state.speed,j*2*step,game.state.aids.autoBrake));
        for(const side of [-.62,.62]) {
          vertex(p,-1.4,side);vertex(p,.66,side);vertex(p,1.38,0);
          vertex(p,1.38,0);vertex(p,-.68,0);vertex(p,-1.4,side);
        }
      }
    }
    mesh.visible=!!count;
    geo.setDrawRange(0,count);xyz.needsUpdate=rgb.needsUpdate=true;
  };
}
