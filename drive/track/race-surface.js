import * as T from 'three';
import {detailFor} from '../../src/graphics/graphics.js';
import { sun,raceLight } from '../../src/circuits/lighting.js';

// Allocate the race surface once. When a settled event prepares its maps,
// the same canvas, light rig, fog and program cache go to the live drive.
// Only resize to the selected quality when mounting the real camera.
export function raceSurface(track,motion,quality){
  const canvas=document.createElement('canvas');
  const attributes={antialias:detailFor(quality).antialias,stencil:motion!=='off',powerPreference:'high-performance'};
  let context;
  try {context=canvas.getContext('webgl2',{...attributes,alpha:true});} catch {}
  if(!context||context.isContextLost())return null;
  const renderer=new T.WebGLRenderer({canvas,context,...attributes});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.07,455);
  const lighting=raceLight(track.id),night=lighting==='night',dusk=lighting==='dusk';
  const power=night?2.48:dusk?2.53:2.82;
  const key=new T.DirectionalLight(night?0xecf5ff:dusk?0xffc09b:0xfff1df,power);
  key.position.set(...(night?[3,12,4]:dusk?[5.4,3.2,8.8]:sun));
  scene.add(key,new T.HemisphereLight(night?0xcee0ff:0xe3efff,
    night?0x777ca3:dusk?0xab7a78:0x998b83,night?1.77:1.37));
  if(night||dusk){
    const rim=new T.DirectionalLight(0xb9d8ff,night?.87:.58);
    rim.position.set(-4,3,-6);scene.add(rim);
  }
  scene.fog=new T.FogExp2(night?'#26334b':dusk?'#da9e91':'#bdd4e4',track.id==='shanghai'?.0035:night?.0036:.00295);
  return {renderer,canvas,context,lighting,camera,scene,key,power,motion,quality};
}
