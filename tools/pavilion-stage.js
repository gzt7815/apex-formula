import * as T from 'three';
import {lightRig} from '../drive/garage/workshop-room.js';
import {mountExhibit,release} from '../drive/garage/exhibit-car.js';
import {garage} from '../src/garage.js';

// These frames are part of the release compiler. The first paint does not
// need a WebGL context. Every visible part still comes from the driving car.
function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}

const lenses={
  pavilion:{eye:[5.56,2.16,-8.97],target:[.28,.495,0],centre:[.635,.51],limits:[.666,.54]},
  rear:    {eye:[-6.55,1.24,-1.37],target:[-.93,.51,0],centre:[.662,.501],limits:[.583,.56]},
  cockpit: {eye:[-.41,2.34,-1.67],target:[.44,.68,0],centre:[.677,.494],span:1.26}
};

// Fit the silhouette of the actual assembly, including wing tips. A flat
// bounding box at the origin can crop the near endplate on long lenses.
function frame(camera,rig,shade,lens){
  const {eye,target,centre,limits}=lens;
  camera.position.set(...eye);camera.lookAt(...target);camera.updateMatrixWorld();
  rig.updateMatrixWorld(true);
  const b=new T.Box2(),p=new T.Vector3(),matrix=new T.Matrix4();
  if(limits)rig.traverseVisible(m=>{
    if(!m.isMesh||m===shade)return;
    const pos=m.geometry.attributes.position;
    matrix.multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld);
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(matrix);
      p.multiplyScalar(-1/p.z);
      b.expandByPoint(p);
    }
  });
  const centreRay=limits?b.getCenter(new T.Vector2()):new T.Vector2();
  const size=limits?b.getSize(new T.Vector2()):null;
  const height=limits?Math.max(size.y/limits[1],size.x/limits[0]/camera.aspect)
    :lens.span/camera.position.distanceTo(new T.Vector3(...target));
  camera.fov=2*Math.atan(height*.5)*180/Math.PI;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=2*centreRay.x/(height*camera.aspect)+1-2*centre[0];
  camera.projectionMatrix.elements[9]=2*centreRay.y/height+2*centre[1]-1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// Shoot the reflection from under the floor. Its projection retains the
// contact patches and reveals the underside of each wing in perspective.
function reflection(renderer,scene,camera,g,w,h,strength){
  const other=camera.clone();
  other.position.y=-camera.position.y;
  other.rotation.setFromQuaternion(camera.quaternion,'YXZ');
  other.rotation.x*=-1;
  other.projectionMatrix.elements[9]*=-1;
  other.projectionMatrixInverse.copy(other.projectionMatrix).invert();
  renderer.render(scene,other);
  const glass=canvas(w,h);
  glass.save();glass.translate(0,h);glass.scale(1,-1);
  glass.filter='blur('+w*.0023+'px)';
  glass.drawImage(renderer.domElement,0,0);
  glass.restore();
  glass.globalCompositeOperation='destination-in';
  const fade=glass.createLinearGradient(0,h*.47,0,h);
  fade.addColorStop(0,'#000');fade.addColorStop(.5,'#0008');fade.addColorStop(1,'#0000');
  glass.fillStyle=fade;glass.fillRect(0,0,w,h);
  g.globalAlpha=strength;g.drawImage(glass.canvas,0,0);g.globalAlpha=1;
}

export function covers(){
  const rig=new T.Group(),scene=new T.Scene(),camera=new T.PerspectiveCamera(23,16/9,.04,60);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const close=lightRig(scene,renderer);
  scene.add(rig);mountExhibit(rig,garage[0],renderer);
  const shade=rig.children[0].children.find(m=>m.isMesh&&m.geometry.type==='PlaneGeometry');
  const result={};
  try{
    for(const [shot,lens] of Object.entries(lenses)){
      const w=2880,h=w*9/16;
      renderer.setSize(w,h,false);
      const g=canvas(w,h);
      architecture(g,w,h,shot);
      frame(camera,rig,shade,lens);
      shade.visible=false;
      renderer.toneMappingExposure=1.025;
      if(shot!=='cockpit')reflection(renderer,scene,camera,g,w,h,.55);
      shade.visible=true;
      renderer.render(scene,camera);
      g.drawImage(renderer.domElement,0,0);
      if(shot==='cockpit'){
        const mask=g.createLinearGradient(0,0,w*.6,0);
        mask.addColorStop(0,'#041021fa');mask.addColorStop(.38,'#041021df');mask.addColorStop(1,'#04102100');
        g.fillStyle=mask;g.fillRect(0,0,w,h);
      }
      result[shot]=g.canvas.toDataURL('image/png').split(',')[1];
    }
    return result;
  }finally{release(rig);close();renderer.dispose();}
}

function architecture(g,w,h,shot){
  let state=1777;
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  }
  g.save();g.scale(w,h);
  const ramp=(x,y,u,v,stops)=>{
    const light=g.createLinearGradient(x,y,u,v);
    for(const [key,c] of stops)light.addColorStop(key,c);
    return light;
  };
  const fill=(c,x=0,y=0,width=1,height=1)=>{
    g.fillStyle=c;g.fillRect(x,y,width,height);
  };
  function panel(c,...points){
    g.beginPath();g.fillStyle=c;
    for(const [x,y] of points)g.lineTo(x,y);
    g.closePath();g.fill();
  }
  function pool(x,y,rx,ry,col){
    g.save();g.translate(x,y);g.scale(rx,ry);
    const l=g.createRadialGradient(0,0,0,.02,0,0,1);
    l.addColorStop(0,col);l.addColorStop(1,'#0000');
    fill(l,-1,-1,2,2);g.restore();
  }
  if(shot==='cockpit'){
    fill(ramp(.13,.62,.83,.09,[[0,'#030d22'],[.61,'#446a96'],[.94,'#c7e3ff'],[1,'#f3faff']]));
    pool(.56,.72,.73,.44,'#0b1932');
    g.restore();return;
  }
  // A long clear opening in a concrete wall. Haze reduces contrast at
  // each ridge. Every angle has a distinct vanishing point and sill.
  const rear=shot==='rear',x=rear?.32:.386,y=rear?.53:.506;
  fill(ramp(0,.06,0,.55,[[0,'#395e91'],[.34,'#a5c7ec'],[.63,'#e6f4ff'],[1,'#93aecb']]));
  for(let d=0;d<5;d++){
    const points=[[0,.6]],colour=['#c1daf6','#9ab9db','#799ac3','#53759e','#304d72'][d];
    let rough=0;
    for(let i=0;i<=1920;i++){
      const s=i/1920,theta=s*5.8+d*4.73+(rear?2.9:0);
      rough=.93*rough+(random()-.5)*.00097;
      const t=y-.186+d*.039+.038*Math.sin(theta)+.018*Math.sin(2.16*theta)
        +.004*Math.sin(7*theta)+.002*Math.cos(17*theta)+rough;
      points.push([s,t]);
    }
    panel(colour,...points,[1,.6]);
  }
  pool(.815,.356,.61,.268,'#f0fcffb0');
  panel(ramp(0,.04,0,.25,[[0,'#030c1a'],[.77,'#0c192d'],[1,'#162c4c']]),
    [0,0],[1,0],[1,.135],[x,.253],[0,.253]);
  for(let i=0;i<4;i++){
    const offset=i*.012;
    panel('#030c198a',[x,.245-offset*.46],[1,.117-offset],[1,.119-offset],[x,.246-offset*.46]);
  }
  // Recessed electric-blue strips run along the roof reveal. Reflect the
  // jamb light on the floor, behind the car's real mirrored geometry.
  panel('#137aff',[x,.247],[1,.127],[1,.133],[x,.253]);
  panel('#85dfff',[x,.251],[1,.131],[1,.132],[x,.252]);
  panel(ramp(x-.042,0,x,0,[[0,'#263d63'],[1,'#6f91bc']]),[x-.038,.214],[x,.253],[x,y],[x-.038,y+.012]);
  fill(ramp(0,0,x,0,[[0,'#050e1d'],[.75,'#0b1932'],[1,'#1c3657']]),0,0,x-.038,y+.013);
  for(const dx of [.115,.247,x-.039]){
    fill('#03102277',dx,0,.0009,y+.01);
    fill('#b8dcff1e',dx+.0009,0,.0007,y+.01);
  }
  for(let i=0;i<3;i++)fill('#02102a55',0,.118+i*.163,x-.039,.001);
  // Polished stone floor. A diffuse sky reflection, expansion joints and
  // the displaced pool of sun from the right establish depth at wheel level.
  const horizon=y+.012;
  fill(ramp(0,y,0,1,[[0,'#3a5475'],[.119,'#6486a7'],[.41,'#445d80'],[.8,'#132740'],[1,'#050d1c']]),0,horizon,1,.51);
  panel('#142c4a',[0,horizon],[x-.038,horizon],[x,y],[1,y-.022],[1,horizon]);
  panel('#8eafd6',[x,y],[1,y-.023],[1,horizon],[x-.038,horizon]);
  pool(.811,.559,.48,.365,'#c0e3ffad');
  panel(ramp(.77,.6,.86,.82,[[0,'#badbff5c'],[1,'#7194e009']]),[x,y],[1,y-.021],[1,.73],[.01,.895]);
  fill('#1299ff',x-.003,.253,.003,y-.253);
  pool(x,y,.081,.15,'#318fff80');
  panel(ramp(0,y,0,.87,[[0,'#53caff99'],[1,'#0066ff00']]),
    [x-.004,y],[x,y],[x-.079,.89],[x-.107,.89]);
  for(const d of [-1.6,-.76,-.23,.35,1.78]){
    const k=.69+.14*d;
    panel('#0b143153',[k,horizon],[k+d,1],[k+d+.0014,1]);
    panel('#c5e2fa33',[k,horizon],[k+d+.0014,1],[k+d+.0023,1]);
  }
  for(const h of [.032,.112,.318])fill('#07162b42',0,horizon+h,1,.0005+h*.002);
  fill(ramp(.026,.43,.61,.716,[[0,'#050e1df9'],[.405,'#081327ea'],[.74,'#0c1c3641'],[1,'#09172a00']]),0,horizon,1,.54);
  fill(ramp(0,0,.52,0,[[0,'#020813bd'],[.44,'#04102161'],[1,'#030b1b00']]));
  g.restore();
  // Fine aggregate with a slight horizontal grain at grazing angles.
  const block=g.getImageData(0,0,w,h),pixels=block.data;
  for(let j=0;j<h;j++){
    let noise=0;
    for(let i=0;i<w;i++){
      const off=(j*w+i)*4,stone=j>h*horizon,contrast=stone?1.65:i<w*x?1.05:.31;
      noise=noise*.91+(random()-.5)*1.8;
      const v=(noise+random()*4-2)*contrast;
      for(let c=off;c<off+3;c++)pixels[c]+=v;
    }
  }
  g.putImageData(block,0,0);
}
