// Asset compiler for the Pages job. Draw only the isolated
// liveries into a detached canvas. Never open or initialise the game.
import * as T from 'three';
import {overview} from '../model/studio-pixels.js';
import {garage,orangeFinish} from '../src/garage.js';
import {lightRig} from '../drive/garage/workshop-room.js';
import {mountExhibit,release} from '../drive/garage/exhibit-car.js';
import {referenceShell} from '../model/grid-geometry.js';

export {covers} from './pavilion-stage.js';

// Keep the optional reference cheap to stream. Quantisation is finer than
// 0.13 mm. Store every wheel pivot and the surface normal, no wireframe.
export function ghostOutlines(){
  const models=new Map(garage.map(car=>[car.model??'sf25',car]));
  return [...models].map(([id,car])=>{
    const {shell,hubs}=referenceShell(car);
    const {position,normal,part}=shell.attributes;
    const n=position.count,faces=shell.index.count;
    if(n>65535||!n)throw Error('Ghost vertex count '+id+' '+n);
    const buffer=new ArrayBuffer(60+10*n+faces*2);
    new Uint32Array(buffer,0,3).set([0x41505832,n,faces]);
    new Float32Array(buffer,12,12).set(hubs.flatMap(h=>h.toArray()));
    const p=new Int16Array(buffer,60,n*3),a=new Int8Array(buffer,60+n*6,n*3);
    for(let i=0;i<n*3;i++){
      if(!Number.isFinite(position.array[i])||Math.abs(position.array[i])>=4)
        throw Error('Invalid ghost position '+id);
      p[i]=Math.round(position.array[i]*8192);
      a[i]=Math.round(Math.max(-1,Math.min(normal.array[i],1))*127);
    }
    new Uint8Array(buffer,60+9*n,n).set(part.array);
    new Uint16Array(buffer,60+10*n,faces).set(shell.index.array);
    shell.dispose();
    let data='';
    const bytes=new Uint8Array(buffer);
    for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {id,n,faces,bytes:btoa(data)};
  });
}

export function plates(){
  const {wide,tall,eye,aim}=overview,width=Math.round(600*wide),height=Math.round(600*tall);
  const distance=new T.Vector3(...eye).distanceTo(new T.Vector3(...aim));
  const fov=2*Math.atan(tall/distance)*180/Math.PI;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(fov,wide/tall,.05,60);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(width,height,false);
  const close=lightRig(scene,renderer);
  camera.position.set(...eye);
  camera.lookAt(...aim);
  const cars=[{...garage[0],...orangeFinish},...garage];
  try{
    return cars.map(car=>{
      const rig=new T.Group();
      scene.add(rig);
      mountExhibit(rig,car,renderer);
      renderer.render(scene,camera);
      const rgba=renderer.domElement.toDataURL('image/png').split(',')[1];
      scene.remove(rig);
      release(rig);
      return {id:car.id,paint:car.paint,rgba};
    });
  }finally{
    close();
    renderer.dispose();
  }
}
