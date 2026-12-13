import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { apex } from './parts/studio.js';
import { createCar } from './car.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const $=id=>document.getElementById(id);
function drawLogo(dark) {
  const g=$('wordmark').getContext('2d');
  g.clearRect(0,0,564,120);
  apex(g,282,60,564,120,dark?'#fff':'#141518');
}

function contacts() {
  const canvas=document.createElement('canvas');
  canvas.width=1536;
  canvas.height=1024;
  const g=canvas.getContext('2d');
  g.translate(768,512);
  g.scale(170,170);
  function patch(x,z,a,b,alpha) {
    g.save();g.translate(x,z);g.scale(a,b);
    const grad=g.createRadialGradient(0,0,0,0,0,1);
    for(const [p,v] of [[0,1],[.34,.8],[.63,.36],[.9,.035],[1,0]])
      grad.addColorStop(p,'rgba(13,13,16,'+alpha*v+')');
    g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
  }
  patch(-.08,0,3.95,1.9,.24);
  patch(-.25,0,2.8,1.28,.63);
  patch(-.44,0,2.2,1.05,.85);
  patch(2.44,0,.65,1.38,.32);
  patch(2.54,0,.36,1.15,.29);
  for (const sign of [-1,1]) {
    for(const [x,z,r] of [[1.49,.82,.18],[-2.09,.775,.225]]) {
      patch(x,sign*z,.56,.54,.38);
      patch(x,sign*z,.29,r*1.6,.75);
      patch(x,sign*z,.13,r*1.29,.98);
    }
  }
  const p=new T.Mesh(new T.PlaneGeometry(1536/170,1024/170),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false
  }));
  p.rotation.x=-Math.PI/2;
  p.position.y=-.001;
  return p;
}

async function start(){
  drawLogo(false);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  const scene=new T.Scene(), hero=new T.PerspectiveCamera(28,1,.035,120);
  const ortho=new T.OrthographicCamera(-4,4,2,-2,.01,65);
  let camera=hero;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=.92;
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-label','可旋转的 SF-25 赛车模型，APEX 27 号原创涂装');
  $('studio').append(canvas);

  const room=new RoomEnvironment();
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(room,.035).texture;
  pmrem.dispose(); room.dispose();
  scene.environmentIntensity=.87;
  scene.environmentRotation.y=1.13;
  const key=new T.DirectionalLight(0xfff6ed,1.96);
  key.position.set(3.5,7,-3.4);
  key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-3.9,right:3.9,top:3.9,bottom:-3.9,near:.5,far:17});
  key.shadow.bias=-.00011;
  key.shadow.normalBias=.005;
  const rim=new T.DirectionalLight(0xe5edff,1.85);rim.position.set(-2,3,5);
  const flood=new T.HemisphereLight(0xf1f8ff,0xd0c4b4,.41);
  scene.add(key,rim,flood);
  const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({opacity:.064,depthWrite:false}));
  floor.rotation.x=-Math.PI/2; floor.position.y=-.003;floor.receiveShadow=true;
  const car=createCar();
  scene.add(floor,contacts(),car);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;
  controls.enableDamping=false;
  controls.maxPolarAngle=Math.PI/2;
  controls.minPolarAngle=.000001;
  controls.minZoom=.55;
  controls.maxZoom=6;
  controls.rotateSpeed=.68;
  controls.zoomSpeed=.76;
  controls.autoRotateSpeed=1.25;
  controls.minDistance=1.25;
  controls.zoomToCursor=true;
  controls.target.set(.03,.435,0);
  // yaw (from -Z towards +X), elevation, frame width, frame height.
  const views=[[37,17.4,6.42,4.16],[0,0,6.75,2.65],[90,0,3.65,2.05],[-90,0,3.65,2.05],[180,90,6.85,3.25]];
  const buttons=[...document.querySelectorAll('[data-view]')];
  let chosen=0,dirty=true,previous=0;
  function active(n) {
    chosen=n;
    document.querySelector('.identity').hidden=(n!==0);
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
  }
  function spin(on){
    controls.autoRotate=on;
    if (on) active(-1);
    $('turn').setAttribute('aria-pressed',String(on));
    invalidate();
  }
  function select(n) {
    spin(false);
    active(n);
    const [angle,pitch,w,h]=views[n];
    const azimuth=angle*Math.PI/180, elevation=pitch*Math.PI/180;
    const frameHeight=Math.max(w*(hero.aspect<1?.95:1)/hero.aspect,h);
    camera=n===0?hero:ortho;
    controls.object=camera;
    camera.zoom=1;
    if (camera===ortho) {
      ortho.top=frameHeight/2;
      ortho.bottom=-ortho.top;
      ortho.right=ortho.top*hero.aspect;
      ortho.left=-ortho.right;
    }
    camera.updateProjectionMatrix();
    const d=n===0?frameHeight/(2*Math.tan(hero.fov*Math.PI/360)):8;
    controls.target.set(n===0?.52:0,n===0?.36:.51,n===0?-.19:0);
    camera.position.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),
      -Math.cos(azimuth)*Math.cos(elevation)).multiplyScalar(d).add(controls.target);
    controls.maxDistance=Math.max(14,d*1.8);
    controls.update();
    invalidate();
  }
  function resize(){
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio,1.35),2,3000/innerWidth));
    renderer.setSize(innerWidth,innerHeight);
    hero.aspect=innerWidth/innerHeight;
    hero.updateProjectionMatrix();
    ortho.right=ortho.top*hero.aspect;
    ortho.left=-ortho.right;
    ortho.updateProjectionMatrix();
    if(chosen>=0) select(chosen);
    else invalidate();
  }
  // Render on demand. No permanent animation loop when the car is stationary.
  let request=0;
  function invalidate(){
    dirty=true;
    if(!request) request=requestAnimationFrame(paint);
  }
  function paint(now){
    if(controls.autoRotate) controls.update(Math.min((now-previous)/1000,.065));
    previous=now;
    if(dirty || controls.autoRotate) renderer.render(scene,camera);
    dirty=false;
    request=controls.autoRotate?requestAnimationFrame(paint):0;
    if($('loading')) $('loading').remove();
  }
  buttons.forEach((b,i)=>b.onclick=()=>select(i));
  controls.addEventListener('start',()=>{spin(false);active(-1)});
  controls.addEventListener('change',invalidate);
  $('turn').onclick=()=>spin(!controls.autoRotate);
  $('reset').onclick=()=>select(0);
  let clearNotice;
  $('export').onclick=async()=>{
    const button=$('export');
    button.disabled=true;
    clearTimeout(clearNotice);
    $('notice').textContent='正在导出模型…';
    try {
      const binary=await new GLTFExporter().parseAsync(car,{binary:true,onlyVisible:true});
      const url=URL.createObjectURL(new Blob([binary],{type:'model/gltf-binary'}));
      const a=document.createElement('a');
      a.download='APEX-SF25-27.glb';
      a.href=url;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      $('notice').textContent='';
    } catch (error) {
      console.error(error);
      $('notice').textContent='模型导出失败，请重试';
      clearNotice=setTimeout(()=>$('notice').textContent='',4000);
    } finally { button.disabled=false; }
  };
  $('screen').onclick=async()=>{
    try { if(document.fullscreenElement) await document.exitFullscreen();else await document.documentElement.requestFullscreen(); }
    catch { $('screen').hidden=true; }
  };
  if(!document.fullscreenEnabled) $('screen').remove();
  $('light').onclick=()=>{
    const dark=document.body.classList.toggle('dark');
    drawLogo(dark);
    $('light').innerHTML=dark?'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></svg>':'<svg viewBox="0 0 24 24"><path d="M20.8 14.1a9 9 0 0 1-10.9-11 9 9 0 1 0 10.9 11Z"/></svg>';
    scene.environmentIntensity=dark?.58:.87;
    key.intensity=dark?1.38:1.96;
    rim.intensity=dark?2.55:1.85;
    floor.material.opacity=dark?.16:.064;
    invalidate();
  };
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat) return;
    if(e.code==='Space'&&e.target.tagName==='BUTTON') return;
    const id={KeyL:'light',KeyR:'reset',KeyF:'screen',Space:'turn'}[e.code];
    if(id){e.preventDefault();$(id)?.click();}
    if(/^[1-5]$/.test(e.key)) select(Number(e.key)-1);
  });
  addEventListener('resize',resize);
  resize();
}

start().catch(err=>{
  console.error(err);
  $('loading').textContent='无法显示 3D 模型，请用支持 WebGL 2 的浏览器打开。';
});