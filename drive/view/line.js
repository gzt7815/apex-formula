import * as T from 'three';
import {addGridEffect} from '../track/course-batch.js';
import {guideColor} from '../../src/driving/instructor.js';

// Short split chevrons leave gaps in the braking zone so that paint,
// kerbs and the surface remain visible under the guide.
export function mountLine(scene) {
  const geo=new T.BufferGeometry(),capacity=62*6;
  const indices=[];
  for(let i=0;i<capacity;i+=6)indices.push(i,i+1,i+2,i+2,i+3,i,i+4,i+5,i+2,i+2,i+3,i+4);
  geo.setIndex(indices);
  const xyz=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const rgb=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',xyz);geo.setAttribute('color',rgb);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,opacity:.74,
    depthWrite:false,side:T.DoubleSide,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  addGridEffect(scene,mesh);
  mesh.frustumCulled=false;
  const color=new T.Color(),tones=[];
  let lastLine,lastStart,lastGuide;
  // The points lie on a stationary surface. Only rebuild geometry as the
  // window slides along the track. Brake cues can still change every frame.
  function place(i,p) {
    const c=Math.cos(p.direction),s=Math.sin(p.direction),delta=p.direction-p.heading;
    const dc=Math.cos(delta),ds=Math.sin(delta),cross=p.cross||0;
    const forward=p.slope*dc+cross*ds,lateral=cross*dc-p.slope*ds;
    const vertex=(f,l)=>xyz.setXYZ(i++,p.x+c*f-s*l,p.z+.032+forward*f+lateral*l,-p.y-s*f-c*l);
    vertex(-1.4,-.62);vertex(.66,-.62);vertex(1.38,0);
    vertex(-.68,0);vertex(-1.4,.62);vertex(.66,.62);
  }
  return game=>{
    if(game.guide==='off'||game.guided){mesh.visible=false;return;}
    const {points,step}=game.line;
    const start=2*Math.floor(game.pose.d/step/2);
    const moved=lastStart!==start||lastGuide!==game.guide||lastLine!==game.line;
    let count=0,changed=false;
    for(let j=-1;j<61;j++) {
      const index=start+2*j,p=points[(index+points.length)%points.length];
      if(game.guide==='corners'&&!p.corner)continue;
      if(moved)place(count*6,p);
      const tone=guideColor(game,p,j*2*step);
      if(tones[count]!==tone){
        color.set(tone);
        for(let k=0;k<6;k++)rgb.setXYZ(count*6+k,color.r,color.g,color.b);
        tones[count]=tone;changed=true;
      }
      count++;
    }
    mesh.visible=!!count;
    if(moved){
      lastLine=game.line;lastStart=start;lastGuide=game.guide;
      geo.setDrawRange(0,count*12);xyz.needsUpdate=true;
    }
    if(changed)rgb.needsUpdate=true;
  };
}
