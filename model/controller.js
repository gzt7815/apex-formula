import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Front outline and control layout traced in a common coordinate system,
// based on the supplied GameSir photograph. +Z faces the driver.
const face=[[47,12,'A',0x987cd9],[58,23,'B',0xec626f],[36,23,'X',0x27bfae],[46,34,'Y',0xffce39]];
const sticks=[[-45,23],[25,-1]];
const ink=0x10192b, shell=0xc6d1e0, seam=0x5c6f8b, rim=0xf1f7ff;
function contour(path){
  path.moveTo(-28,44);
  path.bezierCurveTo(-49,44,-56,41,-62,26);
  path.bezierCurveTo(-68,11,-76,-29,-69,-41);
  path.bezierCurveTo(-66,-47,-58,-50,-53,-45);
  path.lineTo(-39,-25);
  path.bezierCurveTo(-36,-21,-33,-19,-27,-19);
  path.lineTo(27,-19);
  path.bezierCurveTo(33,-19,36,-21,39,-25);
  path.lineTo(53,-45);
  path.bezierCurveTo(58,-50,66,-47,69,-41);
  path.bezierCurveTo(76,-29,68,11,62,26);
  path.bezierCurveTo(56,41,49,44,28,44);
  path.lineTo(-28,44);
  path.closePath();
  return path;
}
const active=(v,i)=>!!(v.buttons&(1<<i));
const material=(color,roughness=.54,metalness=.09)=>new T.MeshStandardMaterial({color,roughness,metalness});
function model(gl,canvas){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-87,87,63,-63,1,800);
  const render=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  camera.position.set(0,93,420);camera.lookAt(0,2,0);
  const steps=[];
  const root=new T.Group();scene.add(root);
  const mesh=(shape,m,x,y,z,parent=root)=>{
    const o=new T.Mesh(shape,m);parent.add(o);o.position.set(x,y,z);return o;
  };
  const light=(x,y,z,c,i)=>{
    const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);
  };
  scene.add(new T.HemisphereLight(0xf5faff,0x8b9dbb,1.35));
  light(-26,50,55,0xfff6ee,1.92);light(68,60,-7,0xc4e4ff,2.52);
  light(-20,-69,18,0x7393cf,.56);
  const cyl=(r,h,x,y,z,m,parent)=>{
    const o=mesh(new T.CylinderGeometry(r,r,h,44),m,x,y,z,parent);o.rotation.x=Math.PI/2;return o;
  };
  const torus=(r,w,x,y,z,m,parent)=>mesh(new T.TorusGeometry(r,w,9,48),m,x,y,z,parent);
  const round=(w,h,d,r,x,y,z,m,parent)=>mesh(new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z,parent);
  const text=(label,x,y,z,w,h,parent=root,colour='#fff')=>{
    const c=document.createElement('canvas');
    c.width=Math.ceil(96*w/h);c.height=96;
    const g=c.getContext('2d');
    g.fillStyle=colour;g.textAlign='center';g.textBaseline='middle';
    g.font='900 78px Arial, sans-serif';g.fillText(label,c.width/2,53,c.width*.96);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    return mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z,parent);
  };
  const lamp=(node,level,colour=0x02efe4)=>{
    node.material.emissive.setHex(colour);node.material.emissiveIntensity=level;
  };
  const body=(z,depth,bevel,color)=>{
    const geo=new T.ExtrudeGeometry(contour(new T.Shape()),{depth,bevelSegments:8,bevelSize:bevel,bevelThickness:bevel,curveSegments:18});
    const attr=geo.attributes.position;
    // Round the face into the grips. Retain a flat, recessed button deck.
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),y=attr.getY(i),tip=Math.max(0,-y-14)/40;
      attr.setZ(i,attr.getZ(i)-tip*tip*10-1.38*(x/76)**2);
    }
    geo.computeVertexNormals();return mesh(geo,material(color,.51,.15),0,0,z);
  };
  body(-10,5,6,0x596a87);
  body(-4,1,6.1,0x33455b);
  body(.2,3,6.2,shell);
  for(const side of [-1,1]){
    const left=side<0,x=side*41.5;
    const trigger=round(20,17,14,4.2,x,49,-13,material(0x2b3b52));
    const bumper=round(25,10,11,3.25,x,48,1,material(0x52647d));
    bumper.rotation.z=-side*.105;
    trigger.rotation.z=-side*.12;
    steps.push(v=>{
      const t=left?v.lt:v.rt,pressed=active(v,left?4:5);
      trigger.position.y=49-4.3*t;trigger.rotation.x=-.36*t;
      bumper.position.y=48-(pressed?2.2:0);lamp(bumper,pressed?1:0,0xffb542);
      lamp(trigger,t*1.25,left?0xff452e:0x33e5aa);
    });
  }
  for(const [i,[x,y]] of sticks.entries()){
    cyl(14.5,2,x,y,9.4,material(seam));
    torus(13.83,1.08,x,y,10.3,material(rim,.3));
    cyl(12.95,1.15,x,y,10.5,material(ink));
    const collar=torus(12.1,.65,x,y,11.25,material(0x8294ab));
    const mover=new T.Group();mover.position.set(x,y,10.6);root.add(mover);
    cyl(6.6,6,0,0,2.6,material(ink),mover);
    const ring=[[.01,4.4],[8.2,4.4],[10,5.9],[10.55,7.1],[10.55,9.3],[9.9,10.5],[8.6,11.1],[7.5,10.8],[6.2,10.25],[4.4,9.55],[.01,9.4]];
    const cap=mesh(new T.LatheGeometry(ring.map(([r,z])=>new T.Vector2(r,z)),52),material(0x38485c,.78),0,0,0,mover);
    cap.rotation.x=Math.PI/2;
    torus(9.6,.44,0,0,10.52,material(0x708299),mover);
    const mark=cyl(1.65,.36,0,0,9.61,material(0xc0d7eb),mover);
    steps.push(v=>{
      const dx=i?v.rx:v.x,dy=i?v.ry:v.y,pressed=active(v,10+i);
      mover.rotation.set(.27*dy,.27*dx,0,'YXZ');
      mover.position.set(x+dx*3.1,y-dy*3.1,pressed?8.8:10.6);
      lamp(collar,Math.min(1,Math.hypot(dx,dy))*1.15);
      lamp(mark,pressed?1:.05);lamp(cap,pressed?.54:0);
    });
  }
  const cross=new T.Group();cross.position.set(-20,-1,11.1);root.add(cross);
  cyl(14.8,2,-20,-1,9.25,material(ink));
  torus(14.5,.73,-20,-1,10.14,material(rim));
  cyl(13.8,2.1,0,0,.56,material(seam),cross);
  round(9,9,2.2,.85,0,0,2,material(0x52617d),cross);
  const directions=[[0,1],[0,-1],[-1,0],[1,0]];
  directions.forEach(([x,y],j)=>{
    const key=round(x?8.6:9.1,x?9.1:8.6,2.8,1.13,x*8.65,y*8.65,2.5,material(0x667a95),cross);
    key.rotation.set(.14*y,-.14*x,0);
    const pit=cyl(1.03,.32,x*10.3,y*10.3,4.2,material(0xb4c4dd),cross);
    steps.push(v=>{lamp(key,active(v,12+j)?.94:0);lamp(pit,active(v,12+j)?1:0);});
  });
  steps.push(v=>{
    cross.rotation.set(.13*(active(v,13)-active(v,12)),.13*(active(v,15)-active(v,14)),0);
  });
  face.forEach(([x,y,label,c],i)=>{
    cyl(6.65,1.6,x,y,9,material(ink));
    const glow=torus(6.65,.7,x,y,9.95,material(seam));
    const key=new T.Group();key.position.set(x,y,10);root.add(key);
    const cap=cyl(5.94,3.35,0,0,1.54,material(c,.31),key);
    torus(5.42,.58,0,0,3.07,material(c,.26),key);
    text(label,0,0,3.87,10,11.5,key,'#102439');
    steps.push(v=>{
      const held=active(v,i);
      key.position.z=held?8.1:10;key.scale.setScalar(held?1.045:1);
      lamp(glow,held?1.5:0);lamp(cap,held?.86:0,c);
    });
  });
  for(const [i,x,y,a,label] of [[8,-15,37,.37,'−'],[9,19,37,-.37,'≡'],[-1,2,28,0,'○'],[-2,2,-13,0,'M']]){
    const capsule=round(i>0?5.5:11,i>0?10.8:5.8,3.2,1.58,x,y,10.45,material(0x536881));
    capsule.rotation.z=a;
    text(label,0,0,1.73,5,5,capsule).rotation.z=-a;
    if(i>=0)steps.push(v=>{lamp(capsule,active(v,i)?.93:0);capsule.position.z=active(v,i)?9.1:10.45;});
  }
  const home=cyl(5.25,2.6,2,40.7,10.7,material(0x6883a4));
  torus(5.5,.75,2,40.7,11.9,material(0xbfffeb,.26));
  text('G',2,40.7,12.6,8,9);
  steps.push(v=>lamp(home,active(v,16)?1.7:.12));
  text('GAMESIR',2,20,9.85,27,5.9,root,'#425671');
  return {draw(v){for(const fn of steps)fn(v);render.render(scene,camera);},
    destroy(){
      scene.traverse(o=>{if(o.isMesh){o.material.map?.dispose();o.material.dispose();o.geometry.dispose();}});
      render.dispose();render.forceContextLoss();
    }};
}

// A lightweight projection of the same profile for the Canvas track view.
function flat(canvas) {
  const g=canvas.getContext('2d');
  if(!g)return {draw(){},destroy(){}};
  const shell=contour(new Path2D());
  const disk=(x,y,r,colour,edge='#12233d',w=1)=>{
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=colour;g.fill();
    g.lineWidth=w;g.strokeStyle=edge;g.stroke();
  };
  const label=(x,y,t,color,size)=>{
    g.save();g.translate(x,y);g.scale(1,-1);g.font='bold '+size+'px Arial';
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(t,0,.2);g.restore();
  };
  return {draw(v){
    const k=canvas.width/174;
    g.setTransform(k,0,0,-k,canvas.width/2,canvas.height*.52);
    g.clearRect(-89,-65,178,135);
    for(const side of [-1,1]){
      const x=42*side;
      g.fillStyle=active(v,side<0?4:5)?'#ffbd41':'#4a6484';
      g.beginPath();g.roundRect(x-12,42,24,13,4);g.fill();
      const t=side<0?v.lt:v.rt;
      g.fillStyle=t>.01?(side<0?'#ff6c58':'#46e69e'):'#27384e';
      g.beginPath();g.roundRect(x-10,51-4*t,20,8,3);g.fill();
    }
    const grad=g.createLinearGradient(-10,55,5,-61);
    grad.addColorStop(0,'#e2efff');grad.addColorStop(1,'#79869d');
    g.strokeStyle='#687891';g.lineWidth=12;g.stroke(shell);
    g.strokeStyle=grad;g.lineWidth=9;g.stroke(shell);g.fillStyle=grad;g.fill(shell);
    for(const [i,[x,y]] of sticks.entries()){
      disk(x,y,14,inkCSS,'white',1);
      disk(x+(i?v.rx:v.x)*6,y-(i?v.ry:v.y)*6,10,active(v,10+i)?'#25d1b7':'#36485e','#7696b0',1.5);
    }
    disk(-20,-1,14,'#556885','#173044');
    [[0,1],[0,-1],[-1,0],[1,0]].forEach(([x,y],i)=>{
      g.fillStyle=active(v,12+i)?'#50f6e9':'#8299b2';g.fillRect(-24.5+x*7.4,-5.5+y*7.4,9,9);
    });
    face.forEach(([x,y,name,color],i)=>{
      disk(x,y,6,'#'+color.toString(16).padStart(6,'0'),active(v,i)?'#73fff2':inkCSS,active(v,i)?2:1);
      label(x,y,name,inkCSS,8);
    });
    disk(2,40,5,active(v,16)?'#46eeee':'#73859c','#afffee');label(2,40,'G','#fff',6);
    for(const side of [-1,1])disk(2+side*17,35,3.6,active(v,side<0?8:9)?'#17c9ae':'#64768f');
    label(2,21,'GAMESIR',inkCSS,5.3);
    label(2,-12,'M',inkCSS,5);
  },destroy(){}};
}
const inkCSS='#0d2038';
export function gameSirModel(mount) {
  let canvas,view,current;
  const init=(use3D=true)=>{
    canvas=document.createElement('canvas');
    canvas.width=522;canvas.height=378;canvas.setAttribute('aria-hidden','true');
    mount.replaceChildren(canvas);
    let gl;
    try{gl=use3D&&canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});}catch{}
    if(gl){
      try{
        view=model(gl,canvas);
        canvas.addEventListener('webglcontextlost',()=>{
          if(canvas.isConnected){init(false);if(current)view.draw(current);}
        },{once:true});
        mount.dataset.view='3d';return;
      }catch{init(false);return;}
    }
    view=flat(canvas);mount.dataset.view='flat';
  };
  init();
  return {draw(v){current=v;view.draw(v);},destroy(){canvas.remove();view.destroy();}};
}
