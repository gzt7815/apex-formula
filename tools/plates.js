// Asset compiler for the Pages job. Draw only the seven isolated
// liveries into a detached canvas. Never open or initialise the game.
import * as T from 'three';
import {garage,silver} from '../src/garage.js';
import {lightRig} from '../drive/workshop-room.js';
import {mountExhibit,release} from '../drive/exhibit-car.js';

export function plates(width,height){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(17.6,width/height,.1,26);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(width,height,false);
  const close=lightRig(scene,renderer);
  camera.position.set(7.65,1.85,4.82);
  camera.lookAt(.48,.48,0);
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
