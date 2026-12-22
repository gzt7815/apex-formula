import * as T from 'three';
import {texture,gZone} from '../../model/parts/studio.js';
import {sidewall} from '../../model/parts/wheels.js';

// Camera-side wall modules lift out as a unit like the walls of a film set.
// All visible fixtures stay in the car's world frame when the dolly moves.
export function equipment(room,panelling){
  const aluminium='#5c646c',dark='#15181b',carbon='#080a0c',light='#f1f8ff';
  const shell=new T.BoxGeometry(),cyl=new T.CylinderGeometry(1,1,1,48);
  const steel=new T.MeshPhongMaterial({shininess:25,specular:0x262930});
  const glow=new T.MeshBasicMaterial();
  const rear=new T.MeshBasicMaterial({map:panelling});
  const side=sidewall('medium',512),face=new T.MeshPhongMaterial({map:side.map,shininess:12,specular:0x111111});
  side.dispose();
  const disc=new T.CircleGeometry(.351,56);
  const panel=new T.PlaneGeometry(1,1);
  const loom=new T.MeshPhongMaterial({color:0x090a0c,shininess:38,specular:0x49494b});
  const plate=texture(1024,224,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#434950');sky.addColorStop(.47,'#23272c');sky.addColorStop(1,'#0a0d11');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    gZone(g,452,112,735,96,undefined,true);
    g.fillStyle='#149aff';g.beginPath();g.moveTo(855,38);g.lineTo(881,38);g.lineTo(846,184);g.lineTo(820,184);g.fill();
  });
  const badging=new T.MeshBasicMaterial({map:plate});
  const worktop=texture(1024,384,(g,w,h)=>{
    g.fillStyle='#070b0e';g.fillRect(0,0,w,h);
    g.fillStyle='#d0d9dd';g.font='600 28px monospace';
    g.fillText('GZone Track  /  POWER UNIT',25,44);
    g.fillStyle='#599687';g.fillRect(833,25,154,16);
    for(let i=0;i<4;i++){
      const x=26+i*244;
      g.fillStyle='#13191e';g.fillRect(x,76,228,278);
      g.fillStyle='#404a51';g.fillRect(x,76,228,3);
      for(let j=0;j<7;j++){
        const y=105+j*35;
        g.fillStyle='#8999a3';g.fillRect(x+13,y,45,6);
        g.fillStyle='#37434a';g.fillRect(x+76,y-1,130,8);
        g.fillStyle=(j+i)%5?'#7da4a9':'#208dff';
        g.fillRect(x+76,y-1,65+53*Math.sin(j*71+i),8);
      }
    }
  });
  const lcd=new T.MeshBasicMaterial({map:worktop});
  const walls=[],m=new T.Matrix4(),q=new T.Quaternion(),p=new T.Vector3(),s=new T.Vector3();
  function wall(i){
    const root=new T.Group(),draws=new Map();
    const angle=i*Math.PI/2,range=i%2?6:4.78,nx=Math.sin(angle),nz=Math.cos(angle);
    root.position.set(-nx*range,0,-nz*range);
    root.rotation.y=angle;
    const width=(i%2?4.78:6);
    const piece=(g,mat,x,y,z,w,h,d,col,spin=0)=>{
      const key=g.id+'-'+mat.id;
      if(!draws.has(key))draws.set(key,[g,mat,[]]);
      q.setFromAxisAngle(new T.Vector3(1,0,0),spin);
      m.compose(p.set(x,y,z),q,s.set(w,h,d));
      draws.get(key)[2].push([m.clone(),new T.Color(col)]);
    };
    const box=(x,y,z,w,h,d,c,lit=false)=>piece(shell,lit?glow:steel,x,y,z,w,h,d,c);
    const tube=(x,y,z,r,h,c)=>piece(cyl,steel,x,y,z,r,h,r,c,Math.PI/2);
    piece(panel,rear,0,2.45,0,2*width,4.91,1,0xffffff);
    box(0,3.26,.16,2*width,.2,.39,dark);
    box(0,3.19,.36,2*width,.038,.075,light,true);
    box(0,.13,.043,2*width,.17,.12,'#292b2f');
    for(const x of [-width+.19,0,width-.19]){
      box(x,1.62,.12,.16,3.24,.19,aluminium);
      box(x,1.62,.24,.125,3.23,.089,dark);
      box(x,1.95,.29,.029,2.23,.012,'#bbdff0',true);
      box(x,3.65,.85,.19,.26,1.8,dark);
      box(x,3.51,1.16,.087,.014,.94,light,true);
    }
    for(const a of [-1,1]){
      const x=a*width*.57;
      box(x,3.43,.84,width*.97,.095,1.43,dark);
      for(const dz of [.57,.92,1.24]){
        box(x,3.379,dz,width*.91,.025,.088,light,true);
        box(x,3.388,dz,width*.93,.028,.16,'#596975',true);
      }
      box(x,3.47,1.576,width*.97,.14,.042,aluminium);
    }
    const rack=i%2===0?-width*.59:width*.54;
    for(const sign of [-1,1]){
      box(rack+sign*1.36,.92,.69,.052,1.72,.074,aluminium);
      box(rack+sign*1.36,.92,1.14,.048,1.72,.074,aluminium);
    }
    for(const y of [.57,1.39]){
      for(const z of [.59,1.13])box(rack,y-.36,z,2.88,.055,.065,aluminium);
      for(let j=0;j<3;j++){
        const x=rack+(j-1)*.863;
        tube(x,y,.85,.356,.384,'#111113');
        piece(disc,face,x,y,1.045,1,1,1,'#b0b1b4');
        tube(x,y,1.047,.234,.02,'#191b1f');
        tube(x,y,1.066,.125,.059,'#474c50');
        tube(x,y,1.098,.058,.014,carbon);
      }
    }
    const desk=-rack;
    box(desk,.55,.72,3.2,1.07,.77,'#292e32');
    box(desk,1.105,.705,3.35,.057,.93,'#808891');
    for(const dx of [-1.05,0,1.05]){
      const x=desk+dx;
      for(let j=0;j<5;j++){
        const y=.21+j*.17;
        box(x,y,1.114,1,.153,.042,dark);
        box(x,y+.044,1.143,.954,.019,.019,aluminium);
        box(x+.359,y,1.141,.076,.022,.015,'#8f9294');
      }
      box(x,1.32,.82,.05,.42,.16,carbon);
      box(x,1.635,.82,.973,.475,.066,carbon);
      piece(panel,lcd,x,1.64,.855,.931,.428,1,'#c8d0dd');
      box(x+.422,1.413,.863,.012,.012,.01,'#83efbd',true);
      box(x,1.154,.982,.52,.035,.194,dark);
    }
    if(i%2===0)piece(panel,badging,rack,2.525,.35,2.75,.603,1,'#a9aeb4');
    for(const x of [desk-1.9,rack+.84]){
      const path=new T.CatmullRomCurve3([new T.Vector3(x-.24,3.48,1.22),new T.Vector3(x-.19,2.7,1.23),
        new T.Vector3(x,2.48,1.27),new T.Vector3(x+.24,2.69,1.22),new T.Vector3(x+.25,3.47,1.2)]);
      root.add(new T.Mesh(new T.TubeGeometry(path,20,.019,6),loom));
    }
    for(const [g,mat,instances] of draws.values()){
      const mesh=new T.InstancedMesh(g,mat,instances.length);
      instances.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c);});
      root.add(mesh);
    }
    room.add(root);
    walls.push({root,nx,nz,range});
  }
  for(let i=0;i<4;i++)wall(i);
  return camera=>{
    for(const {root,nx,nz,range} of walls){
      root.visible=nx*camera.position.x+nz*camera.position.z>1.2-range;
    }
  };
}

// Capture the broad light boxes and narrow inspection lamps once. Unlike
// screen-space gradients these highlights slide over curved paint and fall
// off differently on bare metal, lacquer, tyre rubber and the woven floor.
export function lightRig(scene,renderer){
  const studio=new T.Scene(),shape=new T.BoxGeometry(),lamps=[];
  studio.background=new T.Color(.033,.04,.049);
  function panel(x,y,z,w,h,d,colour,energy){
    const paint=new T.MeshBasicMaterial({color:new T.Color(colour).multiplyScalar(energy)});
    lamps.push(paint);
    const block=new T.Mesh(shape,paint);
    block.position.set(x,y,z);block.scale.set(w,h,d);
    studio.add(block);
  }
  for(const sign of [-1,1]){
    panel(0,3,sign*1.35,7,.1,.73,0xf1f6ff,2.9);
    for(const z of [.86,1.92])panel(0,2.97,z*sign,7.4,.07,.11,0xf4f7fe,11);
    panel(sign*4,1.1,0,.1,1.8,3,0xc5d8eb,1.27);
    panel(sign*4,2.11,0,.1,.17,4,0xeff9ff,8.1);
    panel(0,.36,sign*4.2,6,.57,.11,0xe7f3ff,.61);
    for(const x of [-3.1,-.9,3.1])panel(x,1.6,sign*4,.13,2.65,.12,0xe1edff,7.5);
    panel(-3,.22,sign*4,2.1,.07,.12,0x167aff,2.45);
  }
  const pmrem=new T.PMREMGenerator(renderer);
  const reflection=pmrem.fromScene(studio,.012,.1,16,{size:128});
  scene.environment=reflection.texture;
  scene.environmentIntensity=.88;
  pmrem.dispose();shape.dispose();
  for(const paint of lamps)paint.dispose();
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=.99;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const key=new T.DirectionalLight(0xf6faff,2.35);
  key.position.set(2.4,6.2,2.2);
  key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-3.75,right:3.75,top:3.75,bottom:-3.75,near:.5,far:14});
  key.shadow.bias=-.0001;
  key.shadow.normalBias=.004;
  const rim=new T.DirectionalLight(0xd6eaff,1.85);
  rim.position.set(-2.5,2.5,-4.2);
  scene.add(key,rim,new T.HemisphereLight(0xf1f3fa,0x495b77,.66));
  return ()=>{key.shadow.dispose();reflection.dispose();};
}
