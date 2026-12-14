import * as T from 'three';

// A field shares one texture and one draw call. The car index, not the
// current race position or its slot in a dynamic instance group, owns a row.
function atlas(cars){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=128*cars.length;
  const g=canvas.getContext('2d');
  const dark='#101821',white='#fffdf8';
  g.textAlign='center';g.textBaseline='middle';
  cars.forEach((car,i)=>{
    const number=car.number??String(i+1).padStart(2,'0');
    const color=car.color,ink=new T.Color(color);
    const contrast=.213*ink.r+.715*ink.g+.072*ink.b>.41?dark:white;
    const name=car.name==='林澈'?'LIN':car.name==='卢昱'?'LU':car.name??'APEX';
    const alt=i%3===1;
    g.save();g.translate(0,i*128);
    const sweep=(x,w,c)=>{
      g.fillStyle=c;g.beginPath();
      g.moveTo(x,0);g.lineTo(x+w,0);g.lineTo(x+w-40,128);g.lineTo(x-40,128);
      g.closePath();g.fill();
    };
    g.fillStyle=alt?color:dark;g.fillRect(0,0,1024,128);
    sweep(-4,192,alt?dark:color);
    sweep(198,9,white);
    sweep(695,110,alt?dark:color);
    sweep(660,21,alt?dark:color);
    sweep(643,8,white);
    g.font='italic 1000 104px Arial, sans-serif';
    g.fillStyle=alt?white:contrast;g.fillText(number,84,67,138);
    g.fillStyle=alt?contrast:white;
    g.save();g.translate(426,66);g.scale(1.36,1);
    g.fillText(name,0,0,300);g.restore();
    // A separate number panel for the outer faces of the wings.
    g.fillStyle=color;g.fillRect(768,0,256,128);
    sweep(812,18,dark);sweep(985,26,dark);
    g.fillStyle=contrast;g.fillText(number,895,68,150);
    const light=g.createLinearGradient(0,0,0,128);
    light.addColorStop(0,'#eefaff4d');light.addColorStop(.28,'#ffffff00');
    light.addColorStop(.88,'#00000030');light.addColorStop(1,'#06081375');
    g.fillStyle=light;g.fillRect(0,0,1024,128);
    g.restore();
  });
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function markings(){
  const result=[];
  const rect=(a,b,c,d,x=4,u=762,v=125,y=3)=>result.push({points:[a,b,c,d],uv:[[x,v],[u,v],[u,y],[x,y]]});
  rect([-2.358,.758,-.599],[-2.358,.758,.599],[-2.438,.931,.599],[-2.438,.931,-.599]);
  for(const s of [-1,1]){
    for(const [x,z,y,w,h] of [[-2.19,.649,.764,.302,.199],[2.616,.995,.181,.37,.19]]){
      const p=(dir,k)=>[x+dir*w*.5*s,y+k*h*.5,z*s];
      rect(p(-1,-1),p(1,-1),p(1,1),p(-1,1),776,1016);
    }
    // Follow the two outer facets of the rounded undercut, including the
    // centre crease. A single plane here would bisect the sidepod.
    const rings=[[-.83,.145,.404,.278,.414],[-.39,.175,.524,.347,.454],
      [.03,.231,.545,.352,.455],[.43,.331,.549,.309,.476]];
    const side=(i,j)=>{
      const [x,b,t,w,z]=rings[i],r=j*Math.PI/8;
      const v=Math.sign(j)*Math.abs(Math.sin(r))**.62;
      return [x,(t+b+v*(t-b))*.5,s*(z+w*Math.cos(r)**.62+.003)];
    };
    const u=i=>4+(762-4)*(s>0?i:3-i)/3;
    for(let i=0;i<3;i++)for(let j=-1;j<1;j++){
      rect(side(i,j),side(i+1,j),side(i+1,j+1),side(i,j+1),u(i),u(i+1),64-j*61,64-(j+1)*61);
    }
  }
  return result;
}

export function rivalMarkings(scene,cars){
  const faces=markings(),n=4*faces.length*cars.length;
  const pos=new T.BufferAttribute(new Float32Array(3*n),3);
  pos.setUsage(T.DynamicDrawUsage);
  const uv=new T.BufferAttribute(new Float32Array(2*n),2),indices=[];
  for(let j=0;j<n;j+=4)indices.push(j,j+1,j+2,j,j+2,j+3);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',pos);geometry.setAttribute('uv',uv);
  geometry.setIndex(indices);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:atlas(cars),
    toneMapped:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  mesh.frustumCulled=false;mesh.name='Opponent race numbers and livery';
  scene.add(mesh);
  const p=new T.Vector3(),ids=new Map(cars.map((c,i)=>[c.id,i]));
  let count=0;
  return {
    clear(){count=0;},
    add(car,matrix){
      const row=ids.get(car.id);
      if(row==null)return;
      for(const face of faces)for(let i=0;i<4;i++){
        p.fromArray(face.points[i]).applyMatrix4(matrix);
        pos.setXYZ(count,p.x,p.y,p.z);
        const [u,v]=face.uv[i];
        uv.setXY(count++,u/1024,1-(row+v/128)/cars.length);
      }
    },
    send(){
      mesh.visible=count>0;
      if(!count)return;
      geometry.setDrawRange(0,count/4*6);
      pos.needsUpdate=uv.needsUpdate=true;
    }
  };
}
