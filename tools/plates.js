// Asset compiler for the Pages job. Draw only the seven isolated
// liveries into a detached canvas. Never open or initialise the game.
import * as T from 'three';
import {overview} from '../model/studio-pixels.js';
import {garage,silver} from '../src/garage.js';
import {lightRig} from '../drive/workshop-room.js';
import {mountExhibit,release} from '../drive/exhibit-car.js';
import {referenceShell} from '../model/grid-geometry.js';

// Both transparent surfaces and hard edges can refer to the original
// positions. Retain their order and full Float32 precision in the asset.
export function ghostOutline(){
  const mesh=referenceShell(),edges=new T.EdgesGeometry(mesh,55);
  const vertices=mesh.attributes.position,points=edges.attributes.position;
  const key=(a,i)=>a.getX(i)+','+a.getY(i)+','+a.getZ(i);
  const lookup=new Map();
  for(let i=0;i<vertices.count;i++)lookup.set(key(vertices,i),i);
  const lines=Array.from({length:points.count},(_,i)=>lookup.get(key(points,i)));
  if(vertices.count>65535||lines.includes(undefined))throw Error('Invalid reference vertex');
  return {positions:Array.from(vertices.array),faces:Array.from(mesh.index.array),lines};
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
  const cars=[{...garage[0],...silver},...garage];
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
