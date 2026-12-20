import * as T from 'three';
import {lightRig} from '../drive/workshop-room.js';
import {mountExhibit,release} from '../drive/exhibit-car.js';
import {garage} from '../src/garage.js';

// These frames are part of the release compiler. The first paint does not
// need a WebGL context. Every visible part still comes from the driving car.
function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}

const lenses={
  intro:   {eye:[8.9,1.09,0],target:[0,.49,0],centre:[.5,.519],limits:[.85,.663]},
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
  rig.getObjectByName('Driver').visible=false;
  const result={};
  try{
    for(const [shot,lens] of Object.entries(lenses)){
      const w=shot==='intro'?2048:2880,h=w*9/16;
      renderer.setSize(w,h,false);
      const g=canvas(w,h);
      architecture(g,w,h,shot);
      frame(camera,rig,shade,lens);
      shade.visible=false;
      renderer.toneMappingExposure=shot==='intro'?1.21:1.025;
      if(shot!=='cockpit')reflection(renderer,scene,camera,g,w,h,shot==='intro'?.31:.55);
      shade.visible=true;
      renderer.render(scene,camera);
      g.drawImage(renderer.domElement,0,0);
      if(shot==='cockpit'){
        const mask=g.createLinearGradient(0,0,w*.6,0);
        mask.addColorStop(0,'#0c0b0afa');mask.addColorStop(.38,'#0c0b0adf');mask.addColorStop(1,'#0c0b0a00');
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
  if(shot==='intro'){
    fill('#030303');
    pool(.5,.53,.54,.49,'#373737');
    pool(.5,.82,.5,.16,'#4b4b49');
    g.restore();return;
  }
  if(shot==='cockpit'){
    fill(ramp(.13,.62,.83,.09,[[0,'#121210'],[.61,'#6a6963'],[.94,'#dfd9cc'],[1,'#fff6e8']]));
    pool(.56,.72,.73,.44,'#22211e');
    g.restore();return;
  }
  // A long clear opening in a concrete wall. Haze reduces contrast at
  // each ridge. Every angle has a distinct vanishing point and sill.
  const rear=shot==='rear',x=rear?.32:.386,y=rear?.53:.506;
  fill(ramp(0,.06,0,.55,[[0,'#938e84'],[.34,'#d7d1c7'],[.63,'#f6f0e5'],[1,'#cbbead']]));
  for(let d=0;d<5;d++){
    const points=[[0,.6]],colour=['#ded9ce','#c7c5ba','#b5b3a9','#98998e','#77796d'][d];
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
  pool(.815,.356,.61,.268,'#fff6e2bc');
  panel(ramp(0,.04,0,.25,[[0,'#0d0d0c'],[.77,'#1c1b19'],[1,'#292724']]),
    [0,0],[1,0],[1,.135],[x,.253],[0,.253]);
  for(let i=0;i<4;i++){
    const offset=i*.012;
    panel('#0808078a',[x,.245-offset*.46],[1,.117-offset],[1,.119-offset],[x,.246-offset*.46]);
  }
  panel('#484742',[x,.25],[1,.13],[1,.133],[x,.253]);
  panel(ramp(x-.042,0,x,0,[[0,'#49453e'],[1,'#a39c8f']]),[x-.038,.214],[x,.253],[x,y],[x-.038,y+.012]);
  fill(ramp(0,0,x,0,[[0,'#0b0b0a'],[.75,'#22211e'],[1,'#3e3b36']]),0,0,x-.038,y+.013);
  for(const dx of [.115,.247,x-.039]){
    fill('#13120e77',dx,0,.0009,y+.01);
    fill('#eeeadc14',dx+.0009,0,.0007,y+.01);
  }
  for(let i=0;i<3;i++)fill('#0c0c0b55',0,.118+i*.163,x-.039,.001);
  // Polished stone floor. A diffuse sky reflection, expansion joints and
  // the displaced pool of sun from the right establish depth at wheel level.
  const horizon=y+.012;
  fill(ramp(0,y,0,1,[[0,'#79786e'],[.119,'#8d8a81'],[.41,'#64635e'],[.8,'#343331'],[1,'#171715']]),0,horizon,1,.51);
  panel('#35332e',[0,horizon],[x-.038,horizon],[x,y],[1,y-.022],[1,horizon]);
  panel('#99968c',[x,y],[1,y-.023],[1,horizon],[x-.038,horizon]);
  pool(.811,.559,.48,.365,'#eee6d6a8');
  panel(ramp(.77,.6,.86,.82,[[0,'#fcefd15c'],[1,'#c2b89d09']]),[x,y],[1,y-.021],[1,.73],[.01,.895]);
  for(const d of [-1.6,-.76,-.23,.35,1.78]){
    const k=.69+.14*d;
    panel('#17161553',[k,horizon],[k+d,1],[k+d+.0014,1]);
    panel('#d7d1c933',[k,horizon],[k+d+.0014,1],[k+d+.0023,1]);
  }
  for(const h of [.032,.112,.318])fill('#14131029',0,horizon+h,1,.0005+h*.002);
  fill(ramp(.026,.43,.61,.716,[[0,'#0b0b0af9'],[.405,'#100f0dea'],[.74,'#1a181541'],[1,'#15151500']]),0,horizon,1,.54);
  fill(ramp(0,0,.52,0,[[0,'#070706bd'],[.44,'#0c0b0a61'],[1,'#0a090800']]));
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
