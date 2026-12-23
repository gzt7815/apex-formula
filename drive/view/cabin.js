import * as T from 'three';
import {group,texture,patch,rod,path,oval,box,mix,S} from '../../model/parts/studio.js';
import {carLayout} from '../../src/cars/car-layout.js';
import {haloLine,rimPoint} from '../../model/parts/body.js';

const finish=(color,shine=24,specular=0x252c36,map=null)=>new T.MeshPhongMaterial({
  color,side:T.DoubleSide,map,shininess:shine,specular
});
function weave(){
  // A paired twill with alternating tow direction. Real metre UVs keep the
  // pattern the same size on the side panels and on the inside of the hoop.
  const map=texture(384,384,g=>{
    const tile=12;
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const across=(x+y)%4<2;
      g.save();g.translate((x+.5)*tile,(y+.5)*tile);
      if(across)g.rotate(Math.PI*.5);
      const fill=g.createLinearGradient(0,-6,0,6);
      fill.addColorStop(0,'#1b222b');
      fill.addColorStop(.29,across?'#484e59':'#333942');
      fill.addColorStop(.69,across?'#393f49':'#2a3039');
      fill.addColorStop(1,'#191e27');
      g.fillStyle=fill;g.fillRect(-6,-6,12,12);
      for(let n=-5;n<6;n+=3){g.fillStyle='#cfe0fb16';g.fillRect(-6,n,12,1);}
      g.restore();
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(2.25,2.25);
  return map;
}
function scaled(mesh,x,y){
  const uv=mesh.geometry.attributes.uv;
  for(let k=0;k<uv.count;k++)uv.setXY(k,x*uv.getX(k),y*uv.getY(k));
  return mesh;
}

export function fitCabin(body,hardware,vehicle){
  const cabin=group(body,'Cockpit liner');
  const {modern,low,drop}=carLayout(vehicle);
  cabin.position.y=-drop;
  // The close halo, pad and seams use their own sample counts. Keep the
  // same endpoints, button positions and sight lines on smaller buffers.
  const compact=!!body.userData.compact;
  cabin.userData.driving=false;
  hardware.userData.driving=compact;
  const steps=(n,f)=>compact?f:n;
  if(low)return cabin; // The MP4/4 has a dedicated open tub and trim.
  const carbon=finish(0xffffff,43,0x313640,weave());
  const padMap=texture(128,128,(g,w,h)=>{
    g.fillStyle='#1d232b';g.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
      g.fillStyle='#303744';g.fillRect(x+(y%8)/2,y,2,1);
      g.fillStyle='#0c1117';g.fillRect(x+(y%8)/2,y+1,1,2);
    }
  });
  padMap.wrapS=padMap.wrapT=T.RepeatWrapping;
  const alcantara=finish(0xffffff,9,0x171d25,padMap);
  const light=finish(0xc4cfda,69,0x666c76),rubber=finish(0x11141a,18,0x1d2029);
  const alloy=finish(0x505b68,62,0x8a94a1),paint=finish(vehicle.paint,54,0x515961);
  const inset=finish(0x05070c,12,0x0b1018);
  const bolt=(o,x,y,z,r=.0026)=>{
    rod(o,rubber,[x,y,z],[x-.0007,y,z],1.33*r,1.24*r,18);
    rod(o,alloy,[x-.0006,y,z],[x-.0013,y,z],r,r*.88,18);
    rod(o,inset,[x-.0013,y,z],[x-.0016,y,z],.51*r,.49*r,6);
  };

  if(modern){
    // Swept inward-facing shell. Build a transverse frame from the rail's
    // tangent instead of twisting the fibres through the centre joint.
    const hoop=new T.CatmullRomCurve3(haloLine().map(p=>new T.Vector3(...p)));
    function arc(u,a,r){
      const p=hoop.getPointAt(u),t=hoop.getTangentAt(u);
      const side=new T.Vector3(-t.z,0,t.x).normalize();
      const up=new T.Vector3().crossVectors(side,t).normalize();
      return p.addScaledVector(side,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a)).toArray();
    }
    const band=(mat,from,to,r)=>scaled(patch(cabin,mat,steps(112,72),steps(14,10),(u,v)=>
      arc(.09+.82*u,mix(from,to,v),r)),7.5,Math.abs(to-from)*.208);
    band(carbon,-1.93,1.28,.0284);
    band(rubber,-1.44,-1.21,.0289);
    band(paint,.77,.865,.02893);
    for(const side of S){
      for(const u of [.037,.23]){
        const row=Array.from({length:13},(_,i)=>arc(.5+side*u,-1.19+.142*i,.029));
        path(cabin,rubber,row,.0009,1,6);
      }
      // The V-shaped shoulders join the upper support, clear of the vanishing point.
      scaled(patch(cabin,carbon,steps(18,14),steps(10,8),(u,v)=>{
        const width=.011+.091*u*u;
        return [.371+.023*(1-u)-.03*v-.023*u*u*v,.785+.057*u+.017*v,side*(width*v)];
      }),.7,.8);
      const [x,y,z]=arc(.5+side*.057,-.59,.0288);
      bolt(cabin,x-.0008,y,z,.0039);
    }
    // Small alignment paint on the hoop, plus a machined foot where the
    // centre pillar meets the nose. The line of sight between stays open.
    scaled(patch(cabin,paint,3,16,(u,v)=>arc(.496+.008*u,-1.18+.94*v,.0292)),1,1);
    oval(cabin,carbon,[.448,.678,0],[.061,.015,.041]);
    for(const s of S)bolt(cabin,.408,.683,.024*s,.0032);
  }

  // Replace the hard ends of the lateral pads with moulded, rolled edges.
  // The soft surface and its seam follow the same section all the way into
  // the cowl, and are fixed to the car rather than to the steering wheel.
  for(const side of S){
    const rim=x=>rimPoint(x,side);
    const pad=(u,v)=>{
      const x=mix(-.151,.249,u),[,y,z]=rim(x);
      const fade=1-u*u*u;
      const a=mix(-1.08,1.66,v);
      return [x,y-.009+.013*fade+(.012+.021*fade)*Math.sin(a),
        z-side*((.008+.017*fade)*Math.cos(a)+.001)];
    };
    scaled(patch(cabin,alcantara,steps(50,32),steps(22,14),pad),3.6,1.25);
    for(const [v,mat,r] of [[.42,rubber,.0025],[.47,alloy,.00085],[.86,paint,.0024]]){
      const n=steps(26,14);
      path(cabin,mat,Array.from({length:n},(_,i)=>pad(i/(n-1),v)),r,.96,steps(8,6));
    }
    for(let j=0;j<28;j++){
      const a=pad(.08+j*.031,.55),b=pad(.095+j*.031,.55);
      a[2]-=side*.0006;b[2]-=side*.0006;
      rod(cabin,light,a,b,.00049,.00049,5);
    }
    scaled(patch(cabin,carbon,steps(56,32),steps(10,6),(u,v)=>{
      const x=mix(-.151,.352,u),[,y,z]=rim(x);
      return [x,y-.193+.198*v,z-side*(.002+.004*(1-v)+.003*Math.sin(v*Math.PI))];
    }),3,1.45);
    const samples=steps(30,17);
    const edge=Array.from({length:samples},(_,i)=>{
      const [x,y,z]=rim(.032+.326*i/(samples-1));return [x,y+.001,z-side*.004];
    });
    scaled(path(cabin,carbon,edge,.012,.81,steps(14,10)),2.62,.58);
    // Thin painted cowl strip and two contrasting alignment marks.
    path(cabin,paint,edge.map(([x,y,z])=>[x,y+.007,z-side*.006]),.0024,1,7);
    for(const x of [.146,.262]){
      const [,y,z]=rim(x);
      rod(cabin,alloy,[x,y+.007,z],[x,y+.011,z],.004,.004,14);
      rod(cabin,inset,[x,y+.011,z],[x,y+.0115,z],.0022,.002,6);
    }

    // Raised guards, milled collars and thumb wheels around the existing
    // controls. Rotation and the driver's hands use the same column pivot.
    for(const level of [1,0,-1]){
      const y=.016+.029*level,z=side*(level===0?.091:.088);
      rod(hardware,alloy,[-.019,y,z],[-.0236,y,z],.012,.0112,28);
      rod(hardware,rubber,[-.0236,y,z],[-.0244,y,z],.0105,.0102,28);
    }
    for(const y of [-.019,.053])bolt(hardware,-.0214,y,side*.068);
    const z=side*.089;
    rod(hardware,alloy,[-.023,-.052,z],[-.023,-.029,z],.008,.008,20);
    for(let j=0;j<8;j++){
      const y=-.051+j*.0028;
      rod(hardware,j===4?paint:rubber,[-.023,y,z],[-.023,y+.0018,z],.009,.009,14);
    }
    box(hardware,alloy,[-.024,.017,side*.063],[.009,.076,.0028]);
    for(const j of [0,1,2,3]){
      const y=.032-j*.009;
      box(hardware,j<2?light:paint,[-.020,y,side*.072],[.002,.003,.006]);
    }
  }
  box(hardware,rubber,[-.026,.016,0],[.005,.079,.128]);
  box(hardware,alloy,[-.027,.055,0],[.003,.0018,.128]);
  for(let i=-1;i<=1;i++){
    const z=i*.05;
    for(let j=0;j<18;j++){
      const a=j*Math.PI/9;
      rod(hardware,rubber,[-.031,-.046+Math.cos(a)*.013,z+Math.sin(a)*.013],
        [-.038,-.046+Math.cos(a)*.012,z+Math.sin(a)*.012],.00098,.0008,5);
    }
  }
  return cabin;
}
