import * as T from 'three';
import {hostCountry} from '../../src/circuits/calendar.js';
import {courseFlags} from '../startup/survey-store.js';
import {assets} from '../startup/assets.js';

// Decode only a circuit we are building. Keep the small menu emblem as a
// fallback, and never request a late replacement after the first draw.
export async function flagImage(track){
  const small=assets().emblems[hostCountry[track.id]];
  for(const src of [courseFlags[track.source],small]){
    if(!src?.startsWith('data:image/webp;base64,'))continue;
    const image=new Image();
    image.src=src;
    try{await image.decode();return image;}catch{}
  }
  return null;
}

export function flagCloth(image,Batch){
  if(!image)return null;
  const fabric=new Batch(),map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.needsUpdate=true;
  return {
    map,
    add(point,width,phase){
      const at=(u,v)=>point(width*u,-width*(.75*v+.081*u*u),
        width*(Math.sin(9*u+phase)*.057+.057)*u);
      for(let i=0;i<10;i++){
        const a=i/10,b=a+.1;
        const light=.81+.16*Math.cos(9*(a+.05)+phase);
        fabric.quad(at(a,1),at(b,1),at(b,0),at(a,0),new T.Color(light,light,light),b,1,a,0);
      }
    },
    attach(scene){
      fabric.mesh(scene,new T.MeshBasicMaterial({side:T.DoubleSide,map,vertexColors:true}));
    }
  };
}
