import * as T from 'three';
import {CAR} from '../src/spec.js';
import {starterPosition,pitPose} from '../src/pit-lane.js';
import {pitMotion} from '../src/pit-motion.js';
import {compoundInk} from '../model/parts/wheels.js';

const dark=0x1b2431,carbon=0x0e1118,steel=0xa2b1ba,white=0xf4f7f8,shoe=0x131820;
const front=CAR.wheelbase*(1-CAR.frontFraction);
const up=new T.Vector3(0,1,0),dir=new T.Vector3();
const ink=new T.Color(),normal=new T.Object3D();
const frame=new T.Object3D(),local=new T.Object3D();
const pi=Math.PI;

function starter(scene,track){
  const p=track.at(starterPosition(track));
  const lens=new T.InstancedMesh(new T.CircleGeometry(.157,16).rotateY(-pi/2),
    new T.MeshBasicMaterial({color:0xff3022,toneMapped:false}),15);
  lens.name='Start gantry • red columns';lens.frustumCulled=false;
  for(let i=0;i<15;i++){
    const y=(2-Math.floor(i/3))*.85;
    normal.position.set(p.x-y*p.s-.717*p.c,
      p.z+(p.cross??0)*y+5.43-.412*(i%3),-p.y-y*p.c+.717*p.s);
    normal.rotation.set(0,p.heading,0);
    normal.updateMatrix();
    lens.setMatrixAt(i,normal.matrix);
  }
  scene.add(lens);
  return n=>{lens.count=n*3;lens.visible=!!n;};
}

// A crouching three-person wheel team per corner and two jack operators.
// Batch articulated parts by geometry, including when two cars double up.
function crewKit(scene){
  const parts=[];
  function batch(name,g,max,gloss=8){
    const material=new T.MeshPhongMaterial({color:0xffffff,shininess:gloss,specular:gloss>20?0x636473:0x10151b});
    const mesh=new T.InstancedMesh(g,material,max);
    mesh.name=name;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;mesh.visible=false;parts.push(mesh);scene.add(mesh);
    return mesh;
  }
  const cap=batch('Service • helmets and hands',new T.SphereGeometry(.5,10,7),350,18);
  const glass=batch('Service • visors',new T.SphereGeometry(.5,10,5),40,84);
  const box=batch('Service • boots, trim, tools',new T.BoxGeometry(),370);
  const tube=batch('Service • suits and air tools',new T.CylinderGeometry(.46,.5,1,8),620);
  const floor=batch('Service • contact',new T.CircleGeometry(.5,12).rotateX(-pi/2),68);
  const rubber=batch('Service • wheel sets',new T.CylinderGeometry(.36,.36,1,26).rotateX(pi/2),18);
  const ring=batch('Service • compound',new T.RingGeometry(.282,.309,26),34);
  const cover=batch('Service • wheel covers',new T.CircleGeometry(.235,20),34,34);

  function submit(g,c){
    local.updateMatrix();local.matrix.premultiply(frame.matrix);
    const i=g.count++;
    g.setMatrixAt(i,local.matrix);
    g.setColorAt(i,ink.set(c));
  }
  function shape(g,c,x,y,z,a,b,d,heading=0,lean=0){
    local.position.set(x,y,z);
    local.scale.set(a,b,d);
    local.rotation.set(0,heading,lean,'YXZ');
    submit(g,c);
  }
  function rod(c,a,b,r,w=r){
    dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const len=dir.length();
    if(len<.001)return;
    local.position.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
    local.scale.set(r,len+.019,w);
    local.quaternion.setFromUnitVectors(up,dir.multiplyScalar(1/len));
    submit(tube,c);
  }

  function operator(suit,x,z,fx,fz,reach,high,hands,lean=.19){
    const yaw=Math.atan2(-fz,fx);
    const at=(a,h,b)=>[x+a*fx-b*fz,h,z+a*fz+b*fx];
    const hip=.477+high*.33,body=hip+.328,forward=lean+.08*reach;
    shape(floor,0x3c424c,x,.055,z,.95,1,.615,yaw);
    shape(cap,dark,x,hip-.04,z,.31,.28,.401,yaw);
    rod(suit,at(0,hip,0),at(forward,body+.08,0),.344,.405);
    shape(box,dark,...at(.04,hip+.038,0),.287,.074,.376,yaw,-.46);
    shape(cap,suit,...at(forward,body+.047,0),.283,.215,.482,yaw);
    shape(box,white,...at(forward-.159,body-.044,0),.021,.069,.236,yaw,-.5);
    const head=body+.262;
    shape(cap,dark,...at(forward+.058,head-.042,0),.315,.272,.295,yaw,-.30);
    shape(cap,suit,...at(forward+.051,head+.019,0),.318,.268,.298,yaw,-.30);
    shape(glass,0x203441,...at(forward+.132,head-.031,0),.223,.109,.288,yaw,-.39);
    shape(box,white,...at(forward+.06,head+.149,.006),.115,.018,.064,yaw,-.3);
    for(const s of [-1,1]){
      const h=at(0,hip,s*.125);
      const knee=at(s>0?.171:.214,s>0?.133+high*.34:.384+high*.136,s*.211);
      const boot=at(s>0?-.241:.145,.076,s*.204);
      rod(dark,h,knee,.176);rod(dark,knee,boot,.143);
      shape(cap,carbon,...knee,.165,.188,.151,yaw);
      shape(box,shoe,...boot,.244,.112,.136,yaw);
      shape(box,0x4b535b,...at(s>0?-.222:.167,.045,s*.204),.257,.034,.143,yaw);
      const shoulder=at(forward-.015,body+.045,s*.224);
      const hand=hands[s>0?1:0];
      const elbow=at(forward-.046+reach*.194,body-.201,s*(.311+.035*reach));
      rod(suit,shoulder,elbow,.145);rod(dark,elbow,hand,.112);
      shape(cap,suit,...shoulder,.172,.167,.165,yaw);
      shape(cap,carbon,...hand,.118,.135,.122,yaw);
    }
  }

  function spare(x,z,y,width,tyre){
    shape(rubber,0x24252a,x,y,z,1,1,width);
    shape(floor,0x434954,x,.059,z,.85,1,width+.064);
    for(const s of [-1,1]){
      const w=z+s*(width*.5+.002),r=s<0?pi:0;
      shape(ring,compoundInk[tyre]??white,x,y,w,1,1,1,r);
      shape(cover,0x12151d,x,y,w,1,1,1,r);
      shape(cap,steel,x,y,w,.087,.087,.03);
    }
  }

  function corner(suit,x,sgn,z,breadth,stop,m){
    const drift=(1-m.ready)*1.76+m.gone*.55;
    const rest=(1-m.inPlace)*.38+drift;
    const out=sgn*(z+.635+rest);
    const y=.36+m.lift;
    const away=m.oldAway,aligned=m.newAligned;
    const off=x-.93*away,on=x+.93*(1-aligned);
    const freshZ=sgn*(z+m.newSide+rest);
    if(m.oldVisible)spare(off,out,y,breadth,stop.oldCompound);
    if(m.newVisible)spare(on,freshZ,y,breadth,stop.compound);

    const tubeHeight=y+.014,back=m.air*.79+rest+m.clear*.59;
    const nose=1.019+back,end=nose+.39;
    const gun=(a,l,h=0)=>[x+a,tubeHeight+h,l*sgn];
    rod(steel,gun(0,nose),gun(0,nose+.14),.073);
    rod(0x515b69,gun(0,nose+.097),gun(0,end),.149);
    rod(suit,gun(0,nose+.138),gun(0,end-.089),.156);
    rod(carbon,gun(0,end-.09),gun(0,end,-.177),.06);
    rod(carbon,gun(.128,end-.24),gun(-.128,end-.24),.04);
    rod(carbon,gun(0,end,-.177),[x+.12,.087,sgn*(end+.087)],.026);
    const mid=[x+.48,.066,sgn*(end+.37)],tip=[x+.78,.064,sgn*2.56];
    rod(carbon,[x+.12,.087,sgn*(end+.087)],mid,.024);rod(carbon,mid,tip,.024);
    operator(suit,x,sgn*(1.799+back),0,-sgn,1-m.air,0,
      [gun(-sgn*.115,end-.24),gun(sgn*.046,end,-.09)],.23);

    // Hands leave the rim before the new wheel advances towards the hub.
    const unload=Math.min(1,m.slide/.635+away*6);
    const oldGrip=sgn*(z+.26+unload*.412+rest);
    const freshGrip=sgn*(z+.29+m.newSide*.55+rest+m.clear*.33);
    const h=y+.07;
    operator(suit,x-.74-away*.31,sgn*(1.696+rest+away*.31),.365,-sgn*.931,
      1-away,.19,[[off-.322,h-.026,oldGrip],[off-.207,h+.21,oldGrip]],.25);
    const fit=1-m.clear;
    operator(suit,x+.91-.248*aligned,sgn*(1.918+rest+m.clear*.29-.249*aligned),-.339,-sgn*.941,
      fit,.22,[[on+.308,h,freshGrip],[on+.19,h+.22,freshGrip]],.23);
  }

  function jack(suit,front,sign,m){
    const side=-sign,axis=front?1:-1;
    const clear=front?m.clear:Math.max(1-m.rearJack,m.clear);
    const base=front?3.09:-2.492;
    const slide=side*(clear*1.92+(1-m.ready)*1.85);
    const px=base+axis*(.31+.21*clear),y=.115+m.lift;
    const handle=px+.65*axis;
    const at=(x,h,z=0)=>[x,h,slide+z];
    const height=.83-m.rise*.295;
    rod(steel,at(px,.106),at(base,y),.117,.24);
    rod(suit,at(px,.11),at(handle,height),.058);
    rod(steel,at(handle,height,-.238),at(handle,height,.238),.047);
    for(const s of [-1,1]){
      rod(carbon,at(px,.124,s*.224),at(px,.124,s*.122),.163);
      rod(steel,at(px,.124,s*.132),at(px,.124,s*.231),.062);
    }
    operator(suit,handle+.482*axis,slide, -axis,0,.7,.6-.316*m.rise,
      [at(handle,height,.163),at(handle,height,-.163)],.138);
  }

  function station(c,m) {
    const stop=c.pit;
    const p=stop.stall??=pitPose(stop.track,stop.box,stop.box);
    frame.position.set(p.x,p.z,-p.y);
    frame.rotation.set(Math.atan(p.cross??0),p.heading,Math.atan(p.slope),'YZX');
    frame.updateMatrix();
    for(const sign of [-1,1]){
      corner(c.color,front,sign,CAR.frontTrack*.5,.31,stop,m);
      corner(c.color,front-CAR.wheelbase,sign,CAR.rearTrack*.5,.405,stop,m);
    }
    jack(c.color,true,stop.cfg.side,m);
    jack(c.color,false,stop.cfg.side,m);
  }
  return {
    begin(){for(const part of parts)part.count=0;},
    station,
    finish(){
      for(const part of parts){
        part.visible=part.count>0;
        if(!part.visible)continue;
        part.instanceMatrix.needsUpdate=true;
        part.instanceColor.needsUpdate=true;
      }
    }
  };
}

export function pitEquipment(scene,track,container){
  const lamps=starter(scene,track);
  let crew=null,last=-1;
  return (race,player)=>{
    lamps(race.lights||0);
    const active=[];
    for(const c of race.entries){
      if(!c.pit||c.hidden)continue;
      const motion=pitMotion(c.pit);
      if(!motion)continue;
      const r=(c.x-player.x)**2+(c.y-player.y)**2;
      if(r>76**2)continue;
      active.push({c,r,motion});
    }
    // Only the two nearest teams need fully animated helmets, limbs and
    // wheels. Other cars still lift and swap compounds on their own clocks.
    if(active.length){
      crew??=crewKit(scene);
      active.sort((a,b)=>a.r-b.r);
    }
    if(active.length!==last){
      container.dataset.serviceTeams=Math.min(2,active.length);
      last=active.length;
    }
    if(!crew)return;
    crew.begin();
    for(let i=0;i<Math.min(2,active.length);i++)crew.station(active[i].c,active[i].motion);
    crew.finish();
  };
}
