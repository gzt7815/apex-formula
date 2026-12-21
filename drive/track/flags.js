import * as T from 'three';
import {hostCountry} from '../../src/calendar.js';

// Only the selected host's licensed SVG is fetched. Both sides belong
// to one continuously folded piece of cloth, lit along the folds.
export function flagCloth(track,Batch){
  const iso=hostCountry[track.id];
  if(!iso)return null;
  const fabric=new Batch();
  const revision=document.querySelector('meta[name=revision]').content;
  const image=new Image();
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=384;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=track.theme;ctx.fillRect(0,0,512,384);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  image.onload=()=>{ctx.drawImage(image,0,0,512,384);map.needsUpdate=true;};
  image.src='./flags/'+iso+'.svg?revision='+revision;
  return {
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
