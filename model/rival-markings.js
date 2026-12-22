import * as T from 'three';
import {texture,title} from './parts/studio.js';
import {helmetWrap} from './parts/racewear.js';
import {sidewall,hubFace,compoundInk} from './parts/wheels.js';

// One UV row per entry, independent of position in the race, visibility or
// LOD. These patches are the actual contoured panels of the player's car.
const panels={
  'Rear identity':[6,5,738,116],
  'Endplate serial':[6,134,297,112],
  'Nose number':[313,129,133,122],
  'Fin number':[455,132,142,116],
  'Endplate number':[605,132,139,116],
  'Helmet wrap':[752,5,492,246],
  'Rim cover':[1254,5,246,246]
};
const width=1504,height=256,tyres=Object.keys(compoundInk);
const shortName=name=>name==='林澈'?'LIN':name==='卢昱'?'LU':name||'GZONE';
const accent=['#f3fdff','#ffdb92','#cdeeff','#ed452f','#323537','#efbefe',
  '#ffeded','#14364b','#1e3652','#ecff73','#741d4f'];

function drawEntry(g,car,i,id){
  const number=String(car.number??i+1).padStart(2,'0'),paint=car.color??'#d9e3e9';
  const ink=new T.Color(paint),dark='#10151d',white='#fcfcfa';
  const contrast=.213*ink.r+.715*ink.g+.072*ink.b>.41?dark:white;
  g.save();g.translate(0,i*height);
  const block=(panel,fn)=>{
    const [x,y,w,h]=panels[panel];
    g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();
    fn(w,h);g.restore();
  };
  block('Rear identity',(w,h)=>{
    g.fillStyle=dark;g.fillRect(0,0,w,h);
    g.transform(1,0,-.27,1,19,0);
    g.fillStyle=paint;g.fillRect(-24,0,182,h);g.fillRect(w-88,0,118,h);
    g.fillStyle=accent[i%accent.length];g.fillRect(168,0,10,h);
    g.fillRect(w-108,0,14,h);g.fillRect(w-129,0,7,h);
    title(g,number,79,h/2,112,87,contrast,false);
    title(g,shortName(car.name),395,h/2,377,84,white,false);
  });
  block('Endplate serial',(w,h)=>title(g,'GZ / '+number,w*.5,h*.5,w*.86,h*.79,contrast));
  block('Endplate number',(w,h)=>title(g,number,w*.5,h*.5,w*.85,h*.8,contrast));
  block('Fin number',(w,h)=>title(g,number,w*.5,h*.5,w*.83,h*.84,white));
  block('Nose number',(w,h)=>{
    title(g,number,w*.51,h*.53,w*.82,h*.85,contrast===white?dark:white);
    title(g,number,w*.48,h*.48,w*.82,h*.85,contrast);
  });
  block('Helmet wrap',(w,h)=>{
    const map=helmetWrap(paint,number);
    g.drawImage(map.image,0,0,w,h);map.dispose();
  });
  block('Rim cover',(w,h)=>{
    const face=hubFace({orange:{color:ink}},id);
    g.drawImage(face.map.image,0,0,w,h);face.map.dispose();face.dispose();
  });
  g.restore();
}

function remap(uv,[x,y,w,h],W,H){
  for(let i=0;i<uv.count;i++)uv.setXY(i,(x+w*uv.getX(i))/W,1-(y+h*(1-uv.getY(i)))/H);
}

// The mechanical labels and UVs are independent of who lines up on the
// grid. Only this atlas can accompany an unoccupied set of chassis parts.
export function gridAtlas(){
  const common=texture(2048,2048,()=>{}),regions=new Map();
  const g=common.image.getContext('2d');
  return {
    common,
    map(geo,material){
      const artwork=panels[material.name],uv=geo.attributes.uv;
      if(artwork){
        remap(uv,artwork,width,height);return 'entries';
      }
      if(material.name==='Tyre sidewall')return 'walls';
      const map=material.map;
      if(!map)return null;
      // Many mechanical stencils share the same texture and drawing pass.
      if(!regions.has(map)){
        const i=regions.size;
        if(i>=64)throw Error('Grid atlas full');
        const rect=[(i%8)*256+3,(i>>3)*256+3,250,250];
        g.drawImage(map.image,...rect);regions.set(map,rect);
      }
      remap(uv,regions.get(map),2048,2048);
      return 'common';
    }
  };
}

export function gridArtwork(cars,common,layout){
  const ids=new Map(cars.map((c,i)=>[c.id,i]));
  const rows=cars.length;
  const entries=texture(width,height*rows,g=>cars.forEach((car,i)=>drawEntry(g,car,i,layout.id)));
  const walls=texture(512,512*tyres.length,g=>tyres.forEach((compound,i)=>{
    const mat=sidewall(compound,512,layout.spec.rim,layout.id);
    g.drawImage(mat.map.image,0,512*i);mat.map.dispose();mat.dispose();
  }));
  const colors=cars.map((car,i)=>({
    orange:new T.Color(car.color??'#dde5ea'),ember:new T.Color(accent[i%accent.length])
  }));
  return {
    colors,
    index:car=>ids.get(car.id)??0,
    compound:car=>Math.max(0,tyres.indexOf(car.compound??'medium')),
    entries,walls,common,
    bind(mesh,key,count){
      const size=key==='entries'?rows:tyres.length;
      const row=new T.InstancedBufferAttribute(new Float32Array(count),1);
      row.setUsage(T.DynamicDrawUsage);
      mesh.geometry.setAttribute('sheetRow',row);
      mesh.material.customProgramCacheKey=()=>'racing-sheet-'+size;
      mesh.material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float sheetRow;\n'+shader.vertexShader.replace(
          '#include <uv_vertex>','#include <uv_vertex>\nvMapUv.y=(vMapUv.y+'+(size-1)+'.0-sheetRow)/'+size+'.0;');
      };
      return row;
    }
  };
}
