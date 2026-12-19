import * as T from 'three';
import {CAR} from '../src/spec.js';
import {starterPosition,pitPose} from '../src/pit-lane.js';
import {pitMotion} from '../src/pit-motion.js';
import {uniform,serviceWheels} from './service-parts.js';

const dark=0x1b2431,carbon=0x0e1118,steel=0xa2b1ba,white=0xf4f7f8,shoe=0x131820;
const front=CAR.wheelbase*(1-CAR.frontFraction);
const up=new T.Vector3(0,1,0),dir=new T.Vector3();
const ink=new T.Color(),normal=new T.Object3D();
const frame=new T.Object3D(),local=new T.Object3D();
const pi=Math.PI;
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
const length=Math.hypot;
// Analytic two-link join. Project the bend guide off the hand-to-shoulder
// axis, then use the cosine rule so the elbow follows both end effectors.
function hinge(a,b,pole,upper,lower){
  const axis=b.map((v,i)=>v-a[i]);
  const span=Math.max(.0001,length(...axis));
  const n=axis.map(v=>v/span);
  const centre=(upper*upper-lower*lower+span*span)/(2*span);
  const k=pole.reduce((sum,v,i)=>sum+v*n[i],0);
  const normal=pole.map((v,i)=>v-k*n[i]);
  const lift=Math.sqrt(Math.max(0,upper*upper-centre*centre))/Math.max(.001,length(...normal));
  return a.map((v,i)=>v+centre*n[i]+lift*normal[i]);
}
// The extra lip, radiused shoulder and rounded tread should line up with
// the tyre coming off the car at the frame it passes to a handler.
function carcass(){
  const section=[[.235,-.46],[.296,-.5],[.335,-.467],[.355,-.419],
    [.36,-.368],[.36,.368],[.355,.419],[.335,.467],[.296,.5],[.235,.46]];
  return new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),36).rotateX(pi/2);
}
function contactPatch(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const g=c.getContext('2d'),r=g.createRadialGradient(48,48,0,48,48,48);
  r.addColorStop(0,'rgba(0,0,0,.76)');r.addColorStop(.48,'rgba(0,0,0,.37)');
  r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,96,96);
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false});
}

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

// A crouching three-person wheel team per corner with two jack operators and two chassis steadies.
// Batch articulated parts by geometry, including when two cars double up.
function crewKit(scene){
  const parts=[];
  function batch(name,g,max,gloss=8,finish=null){
    const material=finish??new T.MeshPhongMaterial({color:0xffffff,shininess:gloss,specular:gloss>20?0x636473:0x10151b});
    const mesh=new T.InstancedMesh(g,material,max);
    mesh.name=name;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;mesh.visible=false;parts.push(mesh);scene.add(mesh);
    return mesh;
  }
  const kit=uniform(batch),tyres=serviceWheels(batch);
  const cap=batch('Service • joints and gloves',new T.SphereGeometry(.5,10,7),960,14);
  const box=batch('Service • suit trim and equipment',new T.BoxGeometry(),1040);
  const tube=batch('Service • tools and couplings',new T.CylinderGeometry(.45,.5,1,12),1216);
  const alloy=batch('Service • machined alloy',new T.CylinderGeometry(.5,.5,1,24),258,58);
  const floor=batch('Service • contact',new T.PlaneGeometry().rotateX(-pi/2),160,0,contactPatch());
  const rubber=batch('Service • wheel sets',carcass(),16);
  const ring=batch('Service • rim lip',new T.TorusGeometry(.242,.003,5,40),32,42);
  const nut=batch('Service • splined centre lock',new T.CylinderGeometry(.5,.5,1,12),64,82);
  const rotor=batch('Service • carbon rotor',new T.RingGeometry(.082,.17,48),16,26);
  const vent=batch('Service • rotor cooling slots',new T.BoxGeometry(),416);
  const led=batch('Service • four clearances and release light',new T.SphereGeometry(.5,12,6),40,0,
    new T.MeshBasicMaterial({toneMapped:false}));

  function submit(g,c){
    local.updateMatrix();local.matrix.premultiply(frame.matrix);
    if(g.count>=g.instanceMatrix.count)throw new RangeError('Exceeded pit instance budget: '+g.name);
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
  function rod(c,a,b,r,w=r,mesh=tube){
    dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const len=dir.length();
    if(len<.001)return;
    local.position.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
    local.scale.set(r,len+.019,w);
    local.quaternion.setFromUnitVectors(up,dir.multiplyScalar(1/len));
    submit(mesh,c);
  }

  function operator(suit,fx,fz,hands,high,reach,step=0,kneel=false){
    // Arm targets live on the actual tool or tyre. Rotate the shoulders to
    // the job, sort the two holds so the forearms can never cross.
    const yaw=Math.atan2(-fz,fx);
    const centre=mix(...hands,.5);
    if((hands[1][2]-hands[0][2])*fx<(hands[1][0]-hands[0][0])*fz)hands.reverse();
    const forward=.158+.166*reach;
    const arch=Math.sqrt(.456**2-forward**2),lean=-Math.atan2(forward,arch);
    // Set the hips from the limiting wrist, so a low gun socket never pulls
    // a forearm out of its sleeve. The tools themselves stay on the spindle.
    let hip=.415+high*.394,span=.565+.116*reach;
    for(let i=0;i<2;i++){
      const dx=hands[i][0]-centre[0],dz=hands[i][2]-centre[2];
      const lateral=dz*fx-dx*fz-(i?.211:-.211),ahead=dx*fx+dz*fz;
      const free=.654**2-lateral**2;
      hip=Math.min(hip,hands[i][1]+Math.sqrt(Math.max(.01,free-(.452-forward+ahead)**2))-arch);
      hip=Math.max(.366,hip);
      span=Math.min(span,forward-.01-ahead+Math.sqrt(Math.max(.014,free-(hip+arch-hands[i][1])**2)));
    }
    const x=centre[0]-span*fx,z=centre[2]-span*fz;
    const at=(a,h,b)=>[x+a*fx-b*fz,h,z+a*fz+b*fx];
    const body=hip+arch;
    const bridge=at(forward,body,0);
    shape(floor,white,x,.055,z,1.44,1,1.05,yaw);
    shape(cap,dark,x,hip-.018,z,.319,.25,.38,yaw);
    const centreline=at(forward*.5,(body+hip)*.5,0);
    shape(kit.torso,white,...centreline,1,1,1,yaw,lean);
    shape(kit.yoke,suit,...centreline,1,1,1,yaw,lean);
    shape(kit.belt,0x101418,...centreline,1,1,1,yaw,lean);
    shape(box,carbon,...at(-.107,hip+.128,-.124),.071,.16,.094,yaw,lean);
    shape(box,steel,...at(-.144,hip+.137,-.124),.012,.025,.07,yaw,lean);
    rod(carbon,bridge,at(forward+.055,body+.125,0),.195);
    const tilt=-.18-.49*reach;
    const head=(a,h,b=0)=>at(forward+.095+a*Math.cos(tilt)-h*Math.sin(tilt),
      body+.213+a*Math.sin(tilt)+h*Math.cos(tilt),b);
    shape(kit.helmet,suit,...head(0,0),1,1,1,yaw,tilt);
    shape(kit.visor,white,...head(0,0),1,1,1,yaw,tilt);
    shape(kit.chin,0x1d2329,...head(0,0),1,1,1,yaw,tilt);
    for(const s of [-1,1]){
      shape(box,carbon,...head(.026,.137,s*.036),.084,.012,.018,yaw,tilt-.12);
      shape(cap,carbon,...head(-.028,-.016,s*.139),.096,.095,.026,yaw,tilt);
      shape(cap,steel,...head(-.028,-.016,s*.151),.048,.047,.013,yaw,tilt);
      shape(cap,carbon,...head(-.028,-.016,s*.158),.021,.021,.009,yaw,tilt);
      shape(box,carbon,...head(.179,-.095,s*.027),.009,.017,.034,yaw,tilt);
      const h=at(0,hip,s*.129);
      const down=kneel&&s<0;
      const slide=s*Math.sin(step)*.088;
      const heel=down?-.207:.02+.114*s+slide;
      const ankle=at(heel,.138+.058*Math.max(0,s*Math.cos(step))*Math.min(1,Math.abs(step)),s*.21);
      const knee=down?at(.184,.142,s*.206):hinge(h,ankle,
        [fx*.75-fz*.42*s,.018,fz*.75+fx*.42*s],.405,.39);
      rod(dark,h,knee,.193,.173,kit.sleeve);rod(0x252c36,knee,ankle,.151,.16,kit.sleeve);
      shape(cap,dark,...h,.196,.186,.18,yaw);
      shape(cap,carbon,...knee,.184,.193,.173,yaw);
      shape(cap,0x303848,knee[0]+fx*.057,knee[1],knee[2]+fz*.057,.103,.145,.147,yaw);
      rod(suit,mix(knee,ankle,.62),mix(knee,ankle,.77),.15);
      const boot=at(heel+.032,ankle[1]-.024,s*.21);
      shape(kit.boot,shoe,...boot,1,1,1,yaw);
      shape(box,0x2f3946,boot[0]+.047*fx,boot[1]-.099,boot[2]+.047*fz,.294,.023,.132,yaw);
      shape(floor,white,boot[0],.054,boot[2],.49,1,.301,yaw);
      const shoulder=at(forward-.009,body,s*.211);
      const hand=hands[s>0?1:0];
      const elbow=hinge(shoulder,hand,
        [-.62*fx-.82*s*fz,-.82,-.62*fz+.82*s*fx],.337,.325);
      rod(0x272d35,shoulder,elbow,.152,.155,kit.sleeve);
      shape(cap,suit,...shoulder,.173,.171,.179,yaw);
      rod(suit,shoulder,mix(shoulder,elbow,.36),.161);
      rod(white,mix(shoulder,elbow,.44),mix(shoulder,elbow,.48),.158);
      shape(cap,dark,...elbow,.14,.143,.14,yaw);
      rod(dark,elbow,hand,.127,.126,kit.sleeve);
      rod(suit,mix(elbow,hand,.44),mix(elbow,hand,.72),.131);
      rod(carbon,mix(elbow,hand,.76),hand,.117);
      shape(cap,carbon,...hand,.126,.124,.11,yaw);
      for(let finger=-1;finger<3;finger++)
        shape(box,0x262d35,hand[0]+fx*.043,hand[1]+.023*(finger-.5),hand[2]+fz*.043,.053,.019,.086,yaw,.21);
      shape(cap,shoe,hand[0]+fz*s*.038,hand[1]+.027,hand[2]-fx*s*.038,.116,.045,.042,yaw,-.35);
      shape(cap,0x536270,hand[0]-fx*.037,hand[1]+.016,hand[2]-fz*.037,.052,.077,.065,yaw);
    }
  }

  function spare(x,z,y,width,tyre,spin,suit){
    shape(rubber,0x242327,x,y,z,1,1,width);
    shape(floor,white,x,.055,z,.95,1,width+.19);
    for(const s of [-1,1]){
      const w=z+s*(width*.5+.002),r=s<0?pi:0;
      shape(tyres.wall(tyre),white,x,y,w,1,1,.87,r,spin*s);
      shape(tyres.face(suit),white,x,y,w-.005*s,1,1,1,r,spin*s);
      shape(ring,steel,x,y,w,1,1,1,r);
      rod(0x36383a,[x,y,w-.006*s],[x,y,w+.01*s],.099,.099,nut);
      rod(0xc3a271,[x,y,w+.01*s],[x,y,w+.019*s],.083,.083,nut);
      shape(cap,carbon,x,y,w+.033*s,.048,.048,.013);
    }
  }
  // The brake shroud, disc, calliper and threaded spindle stay on the hub.
  // Bring them into view while the old rim is still sliding on its axle.
  function brakes(x,y,z,s,suit){
    const at=(a,h,d)=>[x+a,y+h,(z+d)*s];
    const toward=s<0?pi:0;
    rod(0x15181e,at(0,0,-.169),at(0,0,-.082),.423,.423,alloy);
    shape(rotor,0x666462,...at(0,0,-.06),1,1,1,toward);
    rod(0x373b46,at(0,0,-.084),at(0,0,-.038),.166,.166,alloy);
    rod(steel,at(0,0,-.053),at(0,0,.068),.093,.093,alloy);
    for(let i=0;i<3;i++)
      rod(0x85745d,at(0,0,.069+i*.016),at(0,0,.077+i*.016),.084,.084,nut);
    rod(0x27262c,at(0,0,.093),at(0,0,.116),.057,.057,nut);
    for(let i=0;i<36;i++){
      const a=i*pi/18,r=i%2?.138:.151;
      shape(vent,carbon,...at(r*Math.cos(a),r*Math.sin(a),-.062),.022,.006,.008,0,a+.42);
      if(i%6===0)shape(vent,steel,...at(.07*Math.cos(a),.07*Math.sin(a),-.03),.023,.023,.041,0,a);
    }
    shape(box,0x262a32,...at(-.161,0,-.041),.077,.196,.085);
    shape(box,suit,...at(-.16,0,.006),.054,.146,.012);
    for(const h of [-.061,.061])shape(cap,steel,...at(-.162,h,.018),.019,.019,.012);
  }
  function hose(from,to,slack){
    let last=from;
    for(let i=1;i<=14;i++){
      const t=i/14,p=mix(from,to,t);
      p[0]+=slack*Math.sin(pi*t);
      p[1]=.079+(from[1]-.079)*(1-t)**6+(to[1]-.079)*t**6;
      rod(i===1||i===13?0x9aa6ac:0x171a20,last,p,i===1?.034:.024);
      last=p;
    }
  }
  function corner(suit,x,sgn,z,width,stop,m,index){
    const w=m.wheels[index];
    const rest=(1-m.inPlace)*.48+(1-m.ready)*1.25+m.gone*.49;
    const y=.36+m.lift;
    const away=w.oldAway,aligned=w.newAligned;
    const off=x+w.oldX,on=x+w.newX;
    const oldZ=z+w.oldZ+rest+.38*m.clear;
    const newZ=z+w.newZ+rest;
    const oldY=y+(.378-y)*away;
    const newY=.379+(y-.379)*aligned;
    if(w.oldVisible)spare(off,sgn*oldZ,oldY,width,stop.oldCompound,away*2.54,suit);
    if(w.newVisible)spare(on,sgn*newZ,newY,width,stop.compound,(aligned-1)*2.63,suit);

    if(w.vacant||w.slide>.019)brakes(x,y,z,sgn,suit);
    const raise=.108*w.release+.045*w.air;
    const nose=1.004+rest+.736*w.air+.498*w.release,end=nose+.388;
    const effect=w.spinning?.003*Math.sin(m.t*443):0;
    const gun=(a,l,h=0)=>[x+a+effect,y+raise+h,l*sgn];
    rod(steel,gun(0,nose-.021),gun(0,nose+.13),.074,.074,alloy);
    rod(0x373942,gun(0,nose-.029),gun(0,nose+.042),.099,.099,nut);
    // Index the socket witness mark with the running impact gun.
    const a=sgn*(w.spinning?m.t*150:.62);
    shape(vent,0xe7c269,...gun(.05*Math.cos(a),nose,.05*Math.sin(a)),.009,.018,.06,0,a);
    for(let i=0;i<3;i++)rod(i===1?0xffb23e:0x565f66,gun(0,nose+.063+i*.015),
      gun(0,nose+.067+i*.015),.095,.095,alloy);
    rod(carbon,gun(0,nose+.089),gun(0,end),.142);
    rod(suit,gun(0,nose+.12),gun(0,end-.088),.152);
    rod(0x596370,gun(0,end-.097),gun(0,end-.065),.149,.149,alloy);
    for(let i=0;i<6;i++){
      const a=i*pi/3;
      shape(vent,0x262831,...gun(.072*Math.cos(a),nose+.208,.072*Math.sin(a)),.009,.022,.088,0,a);
    }
    shape(box,steel,...gun(0,end-.128,-.094),.025,.054,.034);
    rod(carbon,gun(0,end-.09),gun(0,end,-.177),.063);
    rod(carbon,gun(.138,end-.24),gun(-.138,end-.24),.049);
    rod(steel,gun(0,end,-.179),gun(0,end+.04,-.211),.038);
    shape(led,w.lock===1?0x8dff9a:w.spinning?0xffcd3c:0x641e1a,
      ...gun(0,end+.013),.044,.044,.025);
    hose(gun(0,end+.04,-.215),[x+.42,.084,sgn*3.2],.52);
    operator(suit,0,-sgn,[gun(-sgn*.107,end-.24),gun(sgn*.012,end,-.105)],
      .02+.27*w.release,.973-.24*w.release,0,true);

    // Grip the shoulder rather than the centre of the rubber. Old and new
    // wheel handlers work on opposite edges of the tyre and take a step
    // away before the gun comes back in to seat the nut.
    const carry=(dir,cx,cy,cz,progress,withdraw)=>{
      const grip=(dx,h,depth)=>[cx+dir*(dx+.29*withdraw),
        cy+h-.061*withdraw,sgn*(cz+depth+.465*withdraw)];
      const far=grip(.316,.148,width*.17),near=grip(.114,.331,-width*.12);
      const reach=.94-.24*progress-.19*withdraw;
      const a=.71-.265*progress;
      operator(suit,-dir*a,-sgn*Math.sqrt(1-a*a),[far,near],
        .39+.17*progress+.13*withdraw,reach,progress*pi*2);
    };
    carry(-1,off,oldY,oldZ,away,0);
    carry(1,on,newY,newZ,1-aligned,w.release);
  }

  function jack(suit,front,sign,m){
    const axis=front?1:-1,ready=front?m.frontJack:m.rearJack;
    const clear=1-(1-m.clear)*ready;
    const base=front?3.015:-2.47;
    const slide=-sign*((front?2.04:1.88)*clear+(1-m.ready)*.53);
    const roll=axis*(.321*clear+(front?0:Math.min(0,m.x)*-.79*ready));
    const px=base+axis*.316+roll,y=.093+m.lift;
    const handle=px+axis*(.511+.199*m.rise);
    const at=(x,h,z=0)=>[x,h,slide+z];
    const height=.854-m.rise*.276;
    const twist=clear*.48*sign;
    shape(floor,white,px,.057,slide,.99,1,.7);
    shape(box,carbon,...at(base+roll,y),.206,.082,.297);
    for(const k of [-1,1]){
      shape(box,suit,...at(base+roll,y+.042,k*.113),.181,.026,.047);
      rod(0x45515b,at(px,.08,k*.128),at(base+roll,y,k*.115),.041);
      rod(0x82878c,at(px,.113,k*.128),at(handle,height,twist+k*.061),.033);
      rod(steel,at(px,.127,k*.236),at(px,.127,k*.245),.099,.099,alloy);
    }
    rod(0x272f34,at(px,.117,-.1),at(px,.117,.1),.123,.123,alloy);
    rod(0xd2b27a,at(px+axis*.13,.223,twist*.22),at(px-axis*.129,y+.034),.06,.06,alloy);
    rod(steel,at(px,.106),at(base+roll,y),.12,.27);
    rod(suit,at(px,.11),at(handle,height,twist),.066);
    rod(steel,at(px+axis*.18,.288,twist*.29),at(px-axis*.207,y),.039);
    rod(steel,at(handle,height,twist-.242),at(handle,height,twist+.242),.052);
    for(const s of [-1,1]){
      rod(carbon,at(px,.127,s*.224),at(px,.127,s*.112),.182);
      rod(steel,at(px,.127,s*.127),at(px,.127,s*.236),.069);
      rod(carbon,at(handle,height,twist+s*.115),at(handle,height,twist+s*.242),.059);
    }
    operator(suit,-axis,0,[at(handle,height,twist+.183),at(handle,height,twist-.183)],
      .812-.397*m.rise,.68+.144*m.rise,(front?-1:1)*clear*2*pi);
  }
  function releaseLight(m,side){
    // Visible to the driver. All four nuts have to be secured, both
    // jacks removed AND a gap in traffic granted by the pit controller.
    // Keep the lower row above the halo at the driver's seated eye height.
    const x=4.27,h=2.49,z=-side*2.722;
    rod(dark,[x,.05,z],[x,h,z],.097);
    rod(steel,[x,h-.63,z],[x,h,z*.61],.05);
    rod(dark,[x,h,z],[x,h,0],.085);
    rod(steel,[x,h,0],[x,h-.28,0],.063);
    shape(box,carbon,x,h-.34,0,.17,.341,.792);
    for(let j=0;j<4;j++)
      shape(led,m.wheels[j].lock===1?0x51ffc0:0x5a3121,x-.094,h-.466,(j-1.5)*.111,.023,.041,.061);
    for(const s of [-1,1]){
      shape(led,m.green?0x56ff90:0xff2318,x+s*.092,h-.313,0,.057,.179,.179);
      for(const k of [-1,1])
        shape(led,m.green?0x58ff9c:0xff3222,x+s*.092,h-.313,k*.23,.043,.114,.114);
    }
  }

  // Roll-aways, compressor manifolds and timing equipment stand behind the
  // crew, against the garage-side paint stripe, clear of the through lane.
  function equipment(suit,s,m){
    for(const sign of [-1,1]){
      const x=sign*3.61,at=(u,h,d)=>[x+u,h,s*d];
      shape(floor,white,...at(0,.057,3.67),2.22,1,1.15);
      for(const k of [-1,1]){
        rod(shoe,at(.49*k,.12,3.377),at(.49*k,.12,3.46),.174,.174,alloy);
        rod(steel,at(.49*k,.12,3.355),at(.49*k,.12,3.38),.086,.086,alloy);
      }
      shape(box,0x171e25,...at(0,.625,3.68),1.2,.89,.553);
      shape(box,steel,...at(0,1.073,3.68),1.24,.041,.585);
      for(let j=0;j<6;j++){
        shape(box,j<4?0x303642:suit,...at(0,.305+j*.135,3.393),1.13,.124,.032);
        shape(box,steel,...at(0,.345+j*.135,3.366),.97,.017,.041);
      }
      if(sign>0){
        for(let i=0;i<3;i++){
          const b=i*.231-.24;
          rod(i?dark:steel,at(b,1.12,3.68),at(b,1.54,3.68),.194,.194,alloy);
          shape(cap,steel,...at(b,1.541,3.68),.185,.125,.185);
          rod(0xd7b363,at(b,1.58,3.68),at(b,1.693,3.68),.045,.045,alloy);
          shape(box,0xf6bc34,...at(b,1.68,3.68),.102,.022,.064);
        }
      }else{
        rod(carbon,at(0,1.1,3.74),at(0,1.62,3.74),.05);
        shape(box,carbon,...at(0,1.52,3.68),1.03,.53,.068);
        shape(box,0x1f343f,...at(0,1.52,3.64),.967,.467,.028);
        for(let j=0;j<4;j++){
          shape(box,0x7793a4,...at(-.26,1.68-j*.1,3.621),.31,.028,.01);
          shape(box,m.wheels[j].lock===1?0x62f1bb:0xff8b37,...at(.21,1.68-j*.1,3.621),.28,.047,.01);
        }
      }
      const hoseX=sign>0?front:front-CAR.wheelbase;
      const inlet=[hoseX+.42,.084,3.2*s];
      hose(inlet,at(0,.52,3.402),-.42);
      rod(0x212632,[inlet[0],.084,-3.2*s],[sign*5.86,.084,-3.2*s],.021);
      rod(0x212632,[sign*5.86,.084,-3.2*s],[sign*5.86,.084,3.2*s],.021);
      rod(0x212632,[sign*5.86,.084,3.2*s],at(0,.24,3.413),.021);
    }
  }

  function station(c,m) {
    const stop=c.pit;
    const p=stop.stall??=pitPose(stop.track,stop.box,stop.box);
    frame.position.set(p.x,p.z,-p.y);
    frame.rotation.set(Math.atan(p.cross??0),p.heading,Math.atan(p.slope),'YZX');
    frame.updateMatrix();
    for(const sign of [-1,1]){
      const index=sign>0?1:0;
      corner(c.color,front,sign,.82,.36,stop,m,index);
      corner(c.color,front-CAR.wheelbase,sign,.775,.45,stop,m,index+2);
      const reach=m.inPlace*(1-m.clear),hold=m.rise;
      const brace=(x,h)=>[x,.66+m.lift+h+.14*(1-hold),sign*(.66+.93*(1-reach))];
      operator(c.color,0,-sign,[brace(.005,0),brace(.399,-.016)],.84-.39*reach,.45+.45*reach,pi*(1-reach));
    }
    jack(c.color,true,stop.cfg.side,m);
    jack(c.color,false,stop.cfg.side,m);
    releaseLight(m,stop.cfg.side);
    equipment(c.color,-stop.cfg.side,m);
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
      container.dataset.mechanics=16*Math.min(2,active.length);
      last=active.length;
    }
    if(!crew)return;
    crew.begin();
    for(let i=0;i<Math.min(2,active.length);i++)crew.station(active[i].c,active[i].motion);
    crew.finish();
  };
}
