import {equipment,lightRig} from './workshop-room.js';
import {FrameQueue} from '../../src/graphics/frame-times.js';
import {overview,inspectionRatio} from '../../model/studio-pixels.js';
import * as T from 'three';
import {mountExhibit,release} from './exhibit-car.js';
import {texture} from '../../model/parts/studio.js';
import {carLayout} from '../../src/cars/car-layout.js';

const $=id=>document.getElementById(id);
const tau=Math.PI*2;
const label=(text,point)=>({text,point});
function viewsFor(l){
  const [a,b]=l.axles,F=a.x+l.shift,R=b.x+l.shift,A=l.tip+l.shift,B=l.rearEdge+l.shift;
  const center=(A+B)*.5,frame=(A-B)*.564+.093;
  const tail=l.active?.872:l.id==='f2004'?.77:.92;
  const width=q=>Math.round(q*1000);
  return {
    overview:{...overview,
      parts:t=>[label('尾翼负载  '+t.rearWing+'%',[B+.107,tail,l.tailSpan*.66]),
        label('前翼负载  '+t.frontWing+'%',[A-.308,l.low?.164:.215,l.span*.49])]},
    side:{eye:[center,.568,17],aim:[center,.45,0],wide:frame,tall:1.04,
      parts:t=>[label('后部离地  '+t.rideRear+' mm',[R,.044,b.centre]),
        label('前部离地  '+t.rideFront+' mm',[F,.044,a.centre])]},
    front:{eye:[F+9,1.33,0],aim:[F,.415,0],wide:l.low?1.316:1.242,tall:.767,
      parts:t=>[label('前轮外倾  −'+t.camberFront.toFixed(1)+'°',[F,1.94*a.radius,a.centre]),
        label('前部离地  '+t.rideFront+' mm',[A-.204,.118,-l.span*.62])]},
    rear:{eye:[R-9.6,1.221,0],aim:[R,.427,0],wide:l.low?1.31:1.212,tall:.743,
      parts:t=>[label('后轮外倾  −'+t.camberRear.toFixed(1)+'°',[R,1.94*b.radius,-b.centre]),
        label('尾翼负载  '+t.rearWing+'%',[B+.106,tail,l.tailSpan*.63])]},
    plan:{eye:[center,16,.001],aim:[center,.34,0],wide:frame,tall:l.low?1.297:1.224,
      parts:()=>[label('后轮全宽  '+width(b.half*2)+' mm',[R,b.radius*2,-b.centre]),
        label('前轮全宽  '+width(a.half*2)+' mm',[F,a.radius*2,-a.centre])]}
  };
}

// Painted measuring marks use car coordinates. The low-contrast tile
// texture and the reflection both stay anchored to the inspection floor.
function platform(layout){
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
      for(const axle of layout.axles.map(a=>a.x+layout.shift)){
        tick(axle-.016,sign*1.1,.032,.26*sign,'#37baff');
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
    for(const x of [15,531,1162,1894]){
      g.fillStyle='#138aff';g.fillRect(x,354,138,3);
    }
  });
}

function workshop(scene,renderer){
  const echo=new T.WebGLRenderTarget(8,8,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  const viewSize=new T.Vector2(),gloss={value:0};
  const material=new T.MeshBasicMaterial({map:platform(carLayout('apex'))});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{gloss,echoMap:{value:echo.texture},screenPx:{value:viewSize}});
    shader.fragmentShader='uniform sampler2D echoMap; uniform vec2 screenPx; uniform float gloss;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        vec2 screen=gl_FragCoord.xy/screenPx;
        screen.y=1.-screen.y;
        vec3 bounce=textureLod(echoMap,screen,2.5).rgb;
        float cone=1.-smoothstep(.16,.43,length((vMapUv-.5)*vec2(1.,1.34)));
        outgoingLight=outgoingLight*(.46+.53*cone)+bounce*gloss*cone;
        #include <opaque_fragment>
      `);
  };
  const floor=new T.Mesh(new T.PlaneGeometry(16,16).rotateX(-Math.PI/2),material);
  const room=new T.Group();
  const frameRoom=equipment(room,backWall());
  scene.background=new T.Color(0x0a0d10);
  room.add(floor);scene.add(room);
  // The floor samples a soft reflection at mip 2.5. Reuse the actual
  // geometry, colours, maps and lights without compiling a second set
  // of clearcoat, tyre and weave shaders for this small offscreen pass.
  const diffuse=new Map();
  function reflected(material){
    if(!diffuse.has(material)){
      const mat=new T.MeshLambertMaterial({color:material.color,map:material.map,
        side:material.side,transparent:material.transparent,opacity:material.opacity,
        depthWrite:material.depthWrite});
      if(material.emissive)mat.emissive.copy(material.emissive);
      diffuse.set(material,mat);
    }
    return diffuse.get(material);
  }
  const below=new T.PerspectiveCamera(),target=new T.Vector3();
  const paint=(camera,mirror)=>{
    frameRoom(camera);
    renderer.getDrawingBufferSize(viewSize);
    const scale=Math.min(.55,768/viewSize.x);
    echo.setSize(Math.ceil(viewSize.x*scale),Math.ceil(viewSize.y*scale));
    gloss.value=mirror?.161:0;
    if(mirror){
      room.visible=false;
      // Reflect the camera, not the shadow casters. Both passes now
      // see the same body normals and the same cached overhead shadows.
      below.copy(camera);
      below.position.y*=-1;
      camera.getWorldDirection(target);
      target.y*=-1;
      below.lookAt(target.add(below.position));
      below.projectionMatrix.elements[9]*=-1;
      below.projectionMatrixInverse.copy(below.projectionMatrix).invert();
      const originals=[];
      try{
        scene.traverseVisible(mesh=>{
          if(!mesh.isMesh||!mesh.material.isMeshStandardMaterial)return;
          originals.push([mesh,mesh.material]);
          mesh.material=reflected(mesh.material);
        });
        renderer.setRenderTarget(echo);
        renderer.render(scene,below);
      }finally{
        renderer.setRenderTarget(null);
        for(const [mesh,material] of originals)mesh.material=material;
        room.visible=true;
      }
    }
    renderer.render(scene,camera);
  };
  let markings='apex';
  paint.align=layout=>{
    if(markings===layout.id)return;
    markings=layout.id;
    material.map.dispose();
    material.map=platform(layout);
  };
  paint.reset=()=>{
    for(const material of diffuse.values())material.dispose();
    diffuse.clear();
  };
  paint.dispose=()=>{paint.reset();echo.dispose();};
  return paint;
}

function projectLabels(camera,set,W,H,left,top,w,h){
  const anchors=set.map(({point,text})=>{
    const v=new T.Vector3(...point).project(camera);
    return {x:(1+v.x)*W/2-left,y:(1-v.y)*H/2-top,text};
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

export function inspection(canvas,flat,presented){
  let context;
  try{context=canvas.getContext('webgl2',{alpha:true,antialias:true});}catch{}
  const controls=$('inspection-views'),tags=$('inspection-tags');
  if(!context){
    controls.hidden=tags.hidden=true;
    canvas.classList.add('flat');
    return flat(canvas);
  }
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,2,.05,60);
  const render=workshop(scene,renderer);
  const rig=new T.Group();
  scene.add(rig);
  const releaseLighting=lightRig(scene,renderer);
  const home=$('home'),host=$('hero'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const queue=new FrameQueue(context);
  const stop=new AbortController(),listen={signal:stop.signal};
  let views=viewsFor(carLayout('apex'));
  let selected='',drag,tune,appearance='',pending=0,shown=false,dirty=true;
  let prev=0,yaw=0,transition=null,pose=null;
  const clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp;
  function preset(id){
    const shot=views[id],{eye,aim}=shot;
    const dx=eye[0]-aim[0],dy=eye[1]-aim[1],dz=eye[2]-aim[2];
    return {x:aim[0],y:aim[1],z:aim[2],range:Math.hypot(dx,dy,dz),azimuth:Math.atan2(dx,dz)+yaw,
      elevation:Math.atan2(dy,Math.hypot(dx,dz)),tall:shot.tall,wide:shot.wide,drop:id==='plan'?0:overview.drop};
  }
  function cameraPose(time){
    const to=preset(selected);
    if(!transition)return to;
    const u=clamp((time-transition.began)/880,0,1);
    if(u===1){transition=null;return to;}
    const from=transition.from,t=u*u*u*(10-15*u+6*u*u);
    const result={};
    for(const k of Object.keys(to))result[k]=lerp(from[k],to[k],t);
    const a=to.azimuth-from.azimuth;
    result.azimuth=from.azimuth+Math.atan2(Math.sin(a),Math.cos(a))*t;
    // Pull out over the car when switching between either close-up.
    result.wide+=Math.sin(Math.PI*t)*1.5;
    result.tall+=Math.sin(Math.PI*t)*.55;
    return result;
  }
  function schedule(){if(!pending&&shown&&!document.hidden)pending=requestAnimationFrame(draw);}
  function redraw(){dirty=true;schedule();}
  function draw(time){
    pending=0;
    if(!shown||!tune||document.hidden||context.isContextLost())return;
    if(!dirty&&transition&&time-prev<1000/45){schedule();return;}
    if(!queue.ready()){schedule();return;}
    if(presented&&canvas.dataset.azimuth&&!dirty){
      presented();presented=null;
      if(!transition)return;
    }
    const {width:w,height:h,left,top}=host.getBoundingClientRect();
    const W=canvas.clientWidth,H=canvas.clientHeight;
    if(!w||!h||!W||!H)return;
    dirty=false;prev=time;
    pose=cameraPose(time);
    const {x,y,z,range,elevation,azimuth,tall,wide,drop}=pose;
    const r=range*Math.cos(elevation);
    camera.position.set(x+r*Math.sin(azimuth),y+range*Math.sin(elevation),z+r*Math.cos(azimuth));
    camera.lookAt(x,y,z);
    const span=Math.max(tall,wide*h/w);
    camera.fov=2*Math.atan(span/range)*180/Math.PI;
    // The entire viewport sees the same rectilinear projection. The car
    // itself is composed in the free area between the title and controls.
    camera.setViewOffset(w,h,-left,-top-h*drop,W,H);
    camera.updateProjectionMatrix();
    const moving=!!transition||!!drag,ratio=inspectionRatio(W,H,moving);
    if(canvas.width!==Math.floor(W*ratio)||canvas.height!==Math.floor(H*ratio)){
      renderer.setDrawingBufferSize(W,H,ratio);
    }
    tags.hidden=!!yaw||moving;
    render(camera,!moving&&selected!=='plan');
    queue.submit();
    canvas.dataset.azimuth=azimuth.toFixed(4);
    canvas.toggleAttribute('data-moving',moving);
    canvas.dataset.quality=moving?'interactive':'detail';
    if(!tags.hidden)projectLabels(camera,views[selected].parts(tune),W,H,left,top,w,h);
    if(transition||presented)schedule();
  }
  const observer=new ResizeObserver(redraw);
  observer.observe(host);observer.observe(canvas);
  function select(id){
    if(selected===id&&!yaw&&!transition)return;
    transition=pose&&!reduce.matches?{from:pose,began:performance.now()}:null;
    selected=id;drag=null;yaw=0;
    canvas.dataset.view=id;
    if(transition)canvas.setAttribute('data-moving','');
    for(const b of controls.children)b.setAttribute('aria-pressed',String(b.dataset.view===id));
    redraw();
  }
  for(const b of controls.children)b.onclick=()=>select(b.dataset.view);
  select('overview');
  reduce.addEventListener('change',()=>{
    if(reduce.matches&&transition){transition=null;redraw();}
  },listen);
  document.addEventListener('visibilitychange',()=>{
    prev=0;
    if(!document.hidden)redraw();
    else {cancelAnimationFrame(pending);pending=0;}
  },listen);
  window.addEventListener('resize',redraw,listen);
  home.addEventListener('scroll',()=>{if(shown)redraw();},{...listen,passive:true});
  host.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    // Capture the exact visible angle. Never hand the camera over to an
    // automatic orbit, including when a transition is interrupted.
    if(transition){transition=null;redraw();}
    drag={x:e.clientX,start:yaw,id:e.pointerId,azimuth:pose?.azimuth,changed:false};
    host.setPointerCapture(e.pointerId);
  },listen);
  host.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.changed){
      if(Math.abs(e.clientX-drag.x)<2)return;
      drag.changed=true;
      if(selected!=='overview'){
        const current=drag;
        select('overview');transition=null;drag=current;
        drag.start=(current.azimuth??preset('overview').azimuth)-preset('overview').azimuth;
      }
    }
    yaw=drag.start+(drag.x-e.clientX)/Math.max(200,host.clientWidth)*tau;
    redraw();
  },listen);
  host.addEventListener('lostpointercapture',e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;
    redraw();
  },listen);
  host.addEventListener('dblclick',()=>select('overview'),listen);
  return {
    activate(on){
      shown=on;prev=0;
      if(on)redraw();
      else{cancelAnimationFrame(pending);pending=0;transition=null;drag=null;}
    },
    show(car,values){
      tune=values;
      const key=[car.model,car.paint,car.compound].join('/');
      if(appearance!==key){
        appearance=key;
        const layout=carLayout(car);
        views=viewsFor(layout);
        render.align(layout);
        canvas.dataset.chassis=layout.id;
        render.reset();release(rig);rig.clear();
        canvas.dataset.triangles=mountExhibit(rig,car,renderer);
      }
      redraw();
    },
    dispose(){
      shown=false;stop.abort();queue.clear();
      cancelAnimationFrame(pending);observer.disconnect();release(scene);render.dispose();releaseLighting();
      renderer.dispose();renderer.forceContextLoss();
    }
  };
}
