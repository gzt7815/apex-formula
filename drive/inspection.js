import * as T from 'three';
import {FormulaCar} from '../src/vehicle.js';
import {mountCar} from './render.js';
import {texture,apex} from '../model/parts/studio.js';

const $=id=>document.getElementById(id);
const tau=Math.PI*2;
const label=(text,point)=>({text,point});
const views={
  overview:{eye:[4.9,2.44,7.68],aim:[.36,.47,0],wide:3.31,tall:1.42,
    parts:t=>[label('尾翼负载  '+t.rearWing+'%',[-2.07,.96,.45]),label('前翼负载  '+t.frontWing+'%',[2.82,.3,.72])]},
  front:{eye:[5.85,1.07,2.5],aim:[1.96,.36,.04],wide:1.73,tall:.83,
    parts:t=>[label('前轮外倾  −'+t.camberFront.toFixed(1)+'°',[1.97,.69,.81]),label('前部离地  '+t.rideFront+' mm',[2.96,.12,-.65])]},
  rear:{eye:[-5.72,1.48,-2.14],aim:[-1.68,.46,0],wide:1.79,tall:.89,
    parts:t=>[label('后轮外倾  −'+t.camberRear.toFixed(1)+'°',[-1.64,.69,-.78]),label('尾翼负载  '+t.rearWing+'%',[-2.15,.94,.43])]},
  plan:{eye:[.34,10,.001],aim:[.34,.34,0],wide:3.24,tall:1.45,
    parts:()=>[label('后轮  405 mm',[-1.63,.4,-.78]),label('前轮  305 mm',[1.95,.4,-.83])]}
};

// Painted measuring marks use car coordinates. The low-contrast tile
// texture and the reflection both stay anchored to the inspection floor.
function platform(){
  return texture(2048,2048,(g,w,h)=>{
    g.fillStyle='#181b1f';g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=128)for(let j=0;j<h;j+=128){
      g.fillStyle=(i+j)%256?'#1f2328':'#202429';g.fillRect(i+1,j+1,127,127);
      g.fillStyle='#31363a';g.fillRect(i+1,j+1,126,1);
      g.fillStyle='#0b0e11';g.fillRect(i+1,j+127,126,1);
    }
    const sheen=g.createRadialGradient(1040,984,60,1024,1024,711);
    sheen.addColorStop(0,'#93a6b44d');sheen.addColorStop(.5,'#91a3b328');sheen.addColorStop(1,'#030407c7');
    g.fillStyle=sheen;g.fillRect(0,0,w,h);
    let seed=3177;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<50000;i++){
      g.fillStyle=i%2?'#ffffff08':'#00000013';g.fillRect(524+rand()*1000,546+rand()*1000,rand()*3,1);
    }
    g.translate(1024,1024);g.scale(128,128);
    const tick=(x,y,l,b,c)=>{g.fillStyle=c;g.fillRect(x,y,l,b);};
    for(const sign of [-1,1]){
      tick(-2.68,1.26*sign,6.01,.008,'#b1b9bf8c');
      tick(-2.68,1.32*sign,6.01,.006,'#111416');
      for(let i=-26;i<=33;i++)tick(.1*i,1.26*sign,.008,(i%5?.028:.075)*sign,'#a9b3bd8a');
      for(const x of [-2.68,3.33]){
        tick(x-.009,1.26*sign,.018,-.33*sign,'#ebeef4ad');
        tick(x,1.26*sign,(x>0?-.29:.29),.017*sign,'#ebeef4ad');
      }
      for(const axle of [-1.63,1.95]){
        tick(axle-.016,sign*1.1,.032,.26*sign,'#e6753e');
        tick(axle-.15,sign*1.38,.3,.017,'#9099a5');
      }
      for(let k=0;k<14;k++)tick(-4.1+.105*k,sign*1.98,.056,.023,'#77808979');
      for(const x of [-4.7,4.9])tick(x,-3.9,.023,7.8,'#aab8c050');
    }
  });
}

// A real wall behind the bay, with workshop cupboards, brushed shutters,
// recessed strip lighting and perforated air intakes.
function backWall(){
  return texture(2048,512,(g,w,h)=>{
    g.fillStyle='#090b0e';g.fillRect(0,0,w,h);
    function band(x,y,width,height,from,to){
      const gradient=g.createLinearGradient(x,y,x,y+height);
      gradient.addColorStop(0,from);gradient.addColorStop(1,to);
      g.fillStyle=gradient;g.fillRect(x,y,width,height);
    }
    for(let i=0;i<16;i++){
      const x=i*128;
      band(x+2,32,123,445,'#0e1013','#24282c');
      band(x+3,380,122,99,'#1a1d20','#090a0b');
      for(let j=0;j<5;j++){
        g.fillStyle='#090b0d';g.fillRect(x+7,385+j*17,112,14);
        band(x+7,387+j*17,111,11,'#222529','#14171a');
        g.fillStyle='#50565a';g.fillRect(x+33,387+j*17,61,2);
      }
      for(let k=0;k<4;k++){
        g.fillStyle='#0c0e10';g.fillRect(x+25,312+k*7,79,5);
        g.fillStyle='#35393f';g.fillRect(x+25,317+k*7,79,1);
      }
      g.fillStyle='#a8b6ba38';g.fillRect(x+6,365,114,2);
      g.fillStyle='#07090b';g.fillRect(x,473,128,33);
      g.fillStyle='#2f3639';g.fillRect(x,483,128,3);
    }
    for(const x of [160,770,1520]){
      band(x-30,57,408,447,'#040507','#090c0f');
      for(let y=83;y<487;y+=12)band(x,y,350,11,'#303439','#15181c');
      for(const l of [x-19,x+367]){
        g.shadowColor='#b8dcff';g.shadowBlur=19;
        g.fillStyle='#94b4c9';g.fillRect(l,232,3,197);g.shadowBlur=0;
      }
    }
    apex(g,1333,278,170,36,'#7b8186');
    for(const x of [15,531,1162,1894]){
      g.fillStyle='#c95d21';g.fillRect(x,354,138,3);
    }
  });
}

function workshop(scene,renderer){
  const echo=new T.WebGLRenderTarget(8,8,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  const viewSize=new T.Vector2();
  const material=new T.MeshBasicMaterial({map:platform()});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{echoMap:{value:echo.texture},screenPx:{value:viewSize}});
    shader.fragmentShader='uniform sampler2D echoMap; uniform vec2 screenPx;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        vec2 screen=gl_FragCoord.xy/screenPx;
        vec3 bounce=textureLod(echoMap,screen,2.5).rgb;
        float cone=1.-smoothstep(.16,.43,length((vMapUv-.5)*vec2(1.,1.34)));
        outgoingLight=outgoingLight*(.46+.53*cone)+bounce*.161*cone;
        #include <opaque_fragment>
      `);
  };
  const floor=new T.Mesh(new T.PlaneGeometry(16,16).rotateX(-Math.PI/2),material);
  const wall=new T.Mesh(new T.PlaneGeometry(18,4.5),new T.MeshBasicMaterial({map:backWall()}));
  const room=new T.Group(),angle=new T.Group();
  wall.position.set(0,2.25,-4.9);angle.add(wall);room.add(floor,angle);scene.add(room);
  const paint=(camera,rig,mirror)=>{
    angle.rotation.y=Math.atan2(camera.position.x,camera.position.z);
    renderer.getDrawingBufferSize(viewSize);
    const scale=Math.min(.55,768/viewSize.x);
    echo.setSize(Math.ceil(viewSize.x*scale),Math.ceil(viewSize.y*scale));
    room.visible=false;
    rig.scale.y=-1;
    renderer.setRenderTarget(echo);
    if(mirror)renderer.render(scene,camera);
    else renderer.clear();
    renderer.setRenderTarget(null);
    rig.scale.y=1;room.visible=true;
    renderer.render(scene,camera);
  };
  paint.dispose=()=>echo.dispose();
  return paint;
}

function release(root){
  const meshes=new Set(),maps=new Set(),materials=new Set();
  root?.traverse(o=>{
    if(!o.isMesh)return;
    meshes.add(o.geometry);materials.add(o.material);if(o.material.map)maps.add(o.material.map);
  });
  for(const obj of [...meshes,...materials,...maps])obj.dispose();
}

function projectLabels(camera,set,w,h){
  const anchors=set.map(({point,text})=>{
    const v=new T.Vector3(...point).project(camera);
    return {x:(1+v.x)*w/2,y:(1-v.y)*h/2,text};
  }).sort((a,b)=>a.x-b.x);
  const nodes=$('inspection-tags').children;
  for(const [i,{x,y,text}] of anchors.entries()){
    const item=nodes[i],line=item.firstElementChild;
    item.lastElementChild.textContent=text;
    // The label stays in negative space. Its indicator always terminates
    // at the real component, including after the aspect ratio changes.
    const u=T.MathUtils.clamp(x+(i===0?42:-42),73,w-73),v=23;
    const delta=Math.hypot(y-v,x-u);
    item.hidden=y<34||x<8||x>w-8||y>h-4;
    item.style.left=u+'px';item.style.top=v+'px';
    line.style.width=delta+'px';line.style.transform='rotate('+Math.atan2(y-v,x-u)+'rad)';
  }
}

export function inspection(canvas,flat){
  let context;
  try{context=canvas.getContext('webgl2',{alpha:true,antialias:true});}catch{}
  const controls=$('inspection-views'),tags=$('inspection-tags');
  if(!context){
    controls.hidden=tags.hidden=true;
    return flat(canvas);
  }
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,2,.05,60);
  const render=workshop(scene,renderer);
  const rig=new T.Group();
  scene.add(rig);
  function lamp(x,y,z,power,color){
    const key=new T.DirectionalLight(color,power);
    key.position.set(x,y,z);scene.add(key);
  }
  lamp(3,6,3,2.15,0xfff4e8);
  lamp(-3,2,-4,3.8,0xddefff);
  lamp(1,1,-5,1.1,0xffd3b7);
  scene.add(new T.HemisphereLight(0xe2e5e7,0x3e4047,1.46));
  let selected='overview',yaw=0,drag,tune,appearance='',pending=0;
  function draw(){
    pending=0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!tune)return;
    const shot=views[selected],aim=new T.Vector3(...shot.aim);
    const axis=new T.Vector3(...shot.eye).sub(aim);
    if(yaw)axis.applyAxisAngle(new T.Vector3(0,1,0),yaw);
    camera.aspect=w/h;
    const lead=selected==='plan'?0:Math.min(.046,18/h);
    const half=Math.max(shot.tall,shot.wide/camera.aspect);
    camera.fov=2*Math.atan(half/axis.length())*180/Math.PI;
    camera.position.copy(aim).add(axis);
    camera.lookAt(aim);
    camera.setViewOffset(w,h,0,-h*lead,w,h);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2,Math.max(1,devicePixelRatio)*1.4,2304/w));
    renderer.setSize(w,h,false);
    tags.hidden=!!yaw||!!drag;
    render(camera,rig,!drag&&selected!=='plan');
    if(!tags.hidden)projectLabels(camera,shot.parts(tune),w,h);
  }
  function redraw(){pending||=requestAnimationFrame(draw);}
  const observer=new ResizeObserver(redraw);
  observer.observe(canvas);
  function select(id){
    selected=id;drag=null;yaw=0;
    canvas.dataset.view=id;
    for(const b of controls.children)b.setAttribute('aria-pressed',String(b.dataset.view===id));
    redraw();
  }
  for(const b of controls.children)b.onclick=()=>select(b.dataset.view);
  select('overview');
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    if(selected!=='overview')select('overview');
    drag={x:e.clientX,start:yaw,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    yaw=drag.start+(drag.x-e.clientX)/Math.max(200,canvas.clientWidth)*tau;
    redraw();
  });
  canvas.addEventListener('lostpointercapture',e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;
    if(Math.abs(yaw)<.035)yaw=0;
    redraw();
  });
  canvas.addEventListener('dblclick',()=>select('overview'));
  return {
    show(car,values){
      tune=values;
      const key=[car.id,car.wing,car.nose,car.compound].join('/');
      if(appearance!==key){
        appearance=key;
        release(rig);rig.clear();
        const pose=mountCar(rig,car,'workshop');
        pose(new FormulaCar({compound:car.compound,setup:car.setup}).state,{z:0,slope:0,heading:0});
      }
      if(!canvas.closest('[hidden]'))redraw();
    },
    dispose(){
      cancelAnimationFrame(pending);observer.disconnect();release(scene);render.dispose();
      renderer.dispose();renderer.forceContextLoss();
    }
  };
}
