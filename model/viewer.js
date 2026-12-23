import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gZone } from './parts/studio.js';
import {garage,blueFinish,hasBlueFinish} from '../src/cars/garage.js';
import {generations} from '../src/cars/generations.js';
import {carLayout} from '../src/cars/car-layout.js';
import { contacts } from './contacts.js';
import { createCar } from './car.js';
import { inspectionRatio } from './studio-pixels.js';

// Keep the separate full-screen showroom out of the playable landing page.
document.querySelector('style').textContent=APEX_STUDIO_CSS;
document.body.innerHTML=APEX_STUDIO_HTML;
const $=id=>document.getElementById(id);
function drawLogo(dark) {
  const g=$('wordmark').getContext('2d');
  g.clearRect(0,0,928,120);
  gZone(g,464,60,928,120,dark?undefined:'#102039',true);
}

async function start(){
  document.body.classList.add('dark');
  drawLogo(true);
  const params=new URLSearchParams(location.search);
  const vehicle={...(garage.find(c=>c.id===params.get('car'))??garage[0])};
  if(vehicle.id==='apex'){
    if(hasBlueFinish())Object.assign(vehicle,blueFinish);
  }
  const info=generations[vehicle.model],layout=carLayout(vehicle);
  const id=info.type.replace(/[^a-z0-9]/gi,'');
  document.title=vehicle.name+' · GZone Track 赛车展厅';
  $('series').textContent=info.make.toUpperCase()+'  /  '+info.year;
  $('model-title').textContent=info.type;
  const number=document.createElement('span');
  number.textContent=vehicle.number;
  $('model-title').append(number);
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
  canvas.dataset.chassis=vehicle.model;
  canvas.setAttribute('aria-label','可旋转的 '+info.type+' 赛车模型，GZone Track '+vehicle.number+' 号原创涂装');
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
  const car=createCar({vehicle});
  scene.add(floor,contacts(layout),car);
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
  const views=[[37,17.4,6.42,4.16],[0,0,6.75,2.65],[90,0,3.65,2.05],[-90,0,3.65,2.05],[180,90,6.85,3.25],[-33,15,6.73,3.13],[90,5.67,4.09,2.49]];
  const buttons=[...document.querySelectorAll('[data-view]')];
  let chosen=0,dirty=true,previous=0,opposite=false;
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
    const reverse=opposite&&[0,1,5].includes(n);
    const azimuth=(reverse?180-angle:angle)*Math.PI/180, elevation=pitch*Math.PI/180;
    const frameHeight=Math.max(w*(hero.aspect<1?.95:1)/hero.aspect,h);
    camera=n===0||n===6?hero:ortho;
    hero.fov=n===6?11.19:28;
    controls.object=camera;
    camera.zoom=1;
    if (camera===ortho) {
      ortho.top=frameHeight/2;
      ortho.bottom=-ortho.top;
      ortho.right=ortho.top*hero.aspect;
      ortho.left=-ortho.right;
    }
    camera.updateProjectionMatrix();
    const d=camera===hero?frameHeight/(2*Math.tan(hero.fov*Math.PI/360)):8;
    const centre=(layout.tip+layout.rearEdge)/2;
    controls.target.set(n===0?.52:centre,n===0?.36:n===6?.46:.51,n===0?(reverse?.19:-.19):0);
    camera.position.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),
      -Math.cos(azimuth)*Math.cos(elevation)).multiplyScalar(d).add(controls.target);
    controls.maxDistance=Math.max(14,d*1.8);
    controls.update();
    invalidate();
  }
  function resize(){
    canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';
    hero.aspect=innerWidth/innerHeight;
    hero.updateProjectionMatrix();
    ortho.right=ortho.top*hero.aspect;
    ortho.left=-ortho.right;
    ortho.updateProjectionMatrix();
    if(chosen>=0) select(chosen);
    else invalidate();
  }
  // Render on demand. No permanent animation loop when the car is stationary.
  let request=0,dragging=false;
  function invalidate(){
    dirty=true;
    if(!request) request=requestAnimationFrame(paint);
  }
  function paint(now){
    if(controls.autoRotate) controls.update(Math.min((now-previous)/1000,.065));
    previous=now;
    if(dirty || controls.autoRotate){
      const ratio=inspectionRatio(innerWidth,innerHeight,controls.autoRotate||dragging);
      if(canvas.width!==Math.floor(innerWidth*ratio)||canvas.height!==Math.floor(innerHeight*ratio))
        renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
      renderer.render(scene,camera);
    }
    dirty=false;
    request=controls.autoRotate?requestAnimationFrame(paint):0;
    if($('loading')) $('loading').remove();
  }
  buttons.forEach((b,i)=>b.onclick=()=>select(i));
  controls.addEventListener('start',()=>{dragging=true;spin(false);active(-1);});
  controls.addEventListener('end',()=>{dragging=false;invalidate();});
  controls.addEventListener('change',invalidate);
  $('turn').onclick=()=>spin(!controls.autoRotate);
  function flank(value){
    opposite=value;
    document.querySelector('.identity').classList.toggle('reverse',value);
    $('flank').setAttribute('aria-pressed',String(value));
  }
  $('flank').onclick=()=>{
    // Move the camera to the other side. Geometry, text and the driver's
    // gear lever stay on their actual side of the chassis.
    flank(!opposite);
    select([0,1,5].includes(chosen)?chosen:1);
  };
  $('reset').onclick=()=>{flank(false);select(0);};
  let clearNotice;
  $('export').onclick=async()=>{
    const button=$('export');
    button.disabled=true;
    clearTimeout(clearNotice);
    $('notice').textContent='正在导出模型…';
    try {
      const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');
      const binary=await new GLTFExporter().parseAsync(car,{binary:true,onlyVisible:true});
      const url=URL.createObjectURL(new Blob([binary],{type:'model/gltf-binary'}));
      const a=document.createElement('a');
      a.download='GZone-Track-'+id+'-'+vehicle.number+'.glb';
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
  function setLight(dark){
    document.body.classList.toggle('dark',dark);
    drawLogo(dark);
    $('light').innerHTML=dark?'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></svg>':'<svg viewBox="0 0 24 24"><path d="M20.8 14.1a9 9 0 0 1-10.9-11 9 9 0 1 0 10.9 11Z"/></svg>';
    scene.environmentIntensity=dark?.58:.87;
    key.intensity=dark?1.38:1.96;
    rim.intensity=dark?2.55:1.85;
    floor.material.opacity=dark?.16:.064;
    invalidate();
  }
  $('light').onclick=()=>setLight(!document.body.classList.contains('dark'));
  setLight(true);
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat) return;
    if(e.code==='Space'&&e.target.tagName==='BUTTON') return;
    const id={KeyL:'light',KeyV:'flank',KeyR:'reset',KeyF:'screen',Space:'turn'}[e.code];
    if(id){e.preventDefault();$(id)?.click();}
    if(/^[1-7]$/.test(e.key)) select(Number(e.key)-1);
  });
  addEventListener('resize',resize);
  resize();
}

start().catch(err=>{
  console.error(err);
  $('loading').textContent='无法显示 3D 模型，请用支持 WebGL 2 的浏览器打开。';
});
