import * as T from 'three';
import {gZone} from '../../model/parts/wordmark.js';
import {mountCar} from '../view/vehicle-view.js';
import {pitEquipment} from '../view/pit-crew.js';
import {pitMotion} from '../../src/race/pit-motion.js';
import {pitBox,pitPose} from '../../src/circuits/pit-lane.js';
import {compoundLabel,PitStop,changeSeconds} from '../../src/race/pit-service.js';
import {DT} from '../../src/physics/spec.js';
import {carLayout} from '../../src/cars/car-layout.js';
import {FormulaCar} from '../../src/physics/vehicle.js';
import {compoundInk} from '../../model/parts/wheels.js';

const $=id=>document.getElementById(id);
const clamp=t=>Math.min(1,Math.max(0,t));
function boxFloor(team){
  // One texture/draw for the concrete, expansion seams, worn wheel tracks,
  // painted alignment marks and the numbered team's service apron.
  const plate=document.createElement('canvas');
  const w=plate.width=1536,h=plate.height=1024,g=plate.getContext('2d');
  const teamInk='#'+new T.Color(team).getHexString();
  g.fillStyle='#454d58';g.fillRect(0,0,w,h);
  let seed=240;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<96000;i++){
    g.fillStyle=i%2?'#11172439':'#fafaff13';
    g.fillRect(w*random(),h*random(),random()*2+.5,random()+.8);
  }
  g.translate(w/2,h/2);g.scale(w/18,h/12);
  const line=(x,y,a,b,col)=>{g.fillStyle=col;g.fillRect(x-a/2,y-b/2,a,b);};
  for(let i=-4;i<=4;i++){
    line(i*2,0,.017,12,'#26303a');
    line(i*2+.018,0,.012,12,'#77818b');
  }
  for(const s of [-1,1]){
    line(0,3.42*s,18,.4,teamInk);line(0,3.16*s,18,.04,'#dce4eb');
    line(0,4.77*s,18,2.29,'#17222b77');
    line(.18,1.53*s,5.92,.065,'#d7dbe1');
    for(const x of [-1.63,1.95]){
      line(x,1.281*s,.116,.44,'#ffc736');
      line(x,1.083*s,.49,.058,'#ffda54');
    }
    for(let i=0;i<145;i++){
      const k=random();
      line(0,(.614+k*.412)*s,18,.005+.017*random(),'#0b0f1619');
    }
    for(let j=-3;j<=3;j++)
      line(j*2.5,2.79*s,1.45,.031,'#c3d1e555');
  }
  line(3.15,0,.12,3.1,'#ffcb35');line(-2.7,0,.044,3.1,'#e5e6e9');
  gZone(g,.14,-2.21,3.52,.46,'#edf5ff',true);
  const map=new T.CanvasTexture(plate);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(3,3);map.anisotropy=4;
  return map;
}
function studio(canvas,track,car,anchor) {
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!gl)return plan(canvas,car);
  const side=$('race-service');side.dataset.view='wide';
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.1,55);
  const pose=mountCar(scene,car);
  const {axles,shift}=carLayout(car);
  const service=pitEquipment(scene,track,$('race-service'),car);
  const stage=new T.Group();
  stage.position.set(anchor.x,anchor.z,-anchor.y);
  stage.rotation.set(Math.atan(anchor.cross??0),anchor.heading,Math.atan(anchor.slope),'YZX');
  scene.add(stage);
  scene.background=new T.Color(0x171d23);
  const floor=new T.Mesh(new T.PlaneGeometry(54,36).rotateX(-Math.PI/2),
    new T.MeshLambertMaterial({map:boxFloor(car.accent)}));
  stage.add(floor);
  const lamp=(x,y,z,power,color)=>{
    const key=new T.DirectionalLight(color,power);key.position.set(x,y,z);scene.add(key);
  };
  lamp(2,6,4,2.1,0xfff5e6);lamp(-4,2,-4,1.54,0xc8e8ff);
  scene.add(new T.HemisphereLight(0xfffcfb,0x96afbc,1.57));
  stage.updateMatrixWorld();
  const target=new T.Vector3(),eye=new T.Vector3();
  return {
    three:true,
    draw(field,state,q,m,angle){
      service(field,state);
      pose(state,q,false,1,0,m);
      const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
      const scale=Math.min(2,devicePixelRatio*1.18);
      if(canvas.width!==Math.floor(w*scale)||canvas.height!==Math.floor(h*scale))
        renderer.setSize(w*scale,h*scale,false);
      camera.aspect=w/h;
      const pan=m.x*.39,t=clamp(m.t),arc=t*t*(3-2*t);
      const sign=field.player.pit.cfg.side;
      const yaw=.39-.61*arc-.025*m.x,r=9.18+.94*(1-m.inPlace);
      const across=sign*Math.min(1.2,Math.abs(m.x)*.18);
      let vertical;
      if(angle==='hub'){
        // Look across the leading tyre shoulder, above the gunner's wrist
        // and between the two carriers. No camera shake or depth blur.
        eye.set(2.46,2.14,3.14*sign);
        target.set(shift+axles[0].x,axles[0].radius+.17,(axles[0].centre+.24)*sign);
        vertical=Math.max(.818,1.38/camera.aspect);
      }else if(angle==='rail'){
        eye.set(-4.39,2.28,3.84*sign);
        target.set(shift+axles[1].x,axles[1].radius+.22,(axles[1].centre+.165)*sign);
        vertical=Math.max(1.10,2.02/camera.aspect);
      }else{
        eye.set(Math.sin(yaw)*r+pan,5.39+.71*Math.sin(Math.PI*t)**2,Math.cos(yaw)*r*sign+across);
        target.set(.18+pan,.52,across);
        vertical=Math.max(2.81,5.35/camera.aspect);
      }
      camera.fov=2*Math.atan(vertical/eye.distanceTo(target))*180/Math.PI;
      eye.applyMatrix4(stage.matrixWorld);target.applyMatrix4(stage.matrixWorld);
      camera.position.copy(eye);camera.lookAt(target);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    },
    dispose(){
      const materials=new Set(),geo=new Set();
      scene.traverse(node=>{
        if(!node.isMesh)return;
        geo.add(node.geometry);materials.add(node.material);
        if(node.isInstancedMesh)node.dispose();
      });
      for(const g of geo)g.dispose();
      for(const m of materials){m.map?.dispose();m.dispose();}
      renderer.dispose();renderer.forceContextLoss();
    }
  };
}

// Devices without WebGL still see the four wheel changes at the same instant.
function plan(canvas,car){
  const g=canvas.getContext('2d');
  return {draw(field,state,q,m){
    const w=canvas.width=canvas.clientWidth*2,h=canvas.height=canvas.clientHeight*2;
    g.save();g.translate(w*.5,h*.5);
    const scale=Math.min(w/10,h/6.4);g.scale(scale,scale);
    for(const z of [-1.62,1.62]){
      g.fillStyle='#c8d0d9';g.fillRect(-3,z,6,.038);
      for(const x of [1.95,-1.63]){
        g.fillStyle='#f2c844';g.fillRect(x-.06,z>0?z-.38:z,.12,.4);
        for(const dx of [-.69,0,.69]){
          g.fillStyle=dx===0?car.accent:'#758493';
          g.beginPath();g.arc(x+dx,z*(1.34+.23*m.clear),.217,0,Math.PI*2);g.fill();
        }
      }
    }
    const wheel=(x,z,tyre)=>{
      g.fillStyle='#11151d';g.fillRect(x-.36,z-.19,.72,.38);
      g.fillStyle=compoundInk[tyre];g.fillRect(x-.36,z+.125,.72,.04);
    };
    const stop=field.player.pit;
    const hubs=m.wheels.map((w,i)=>({w,z:i%2?1:-1,x:i<2?1.95:-1.63}));
    for(const {x,z,w} of hubs){
      if(w.newVisible)wheel(x+w.newX,z*(.825+w.newZ),stop.compound);
      if(w.oldVisible)wheel(x+w.oldX,z*(.825+w.oldZ),stop.oldCompound);
    }
    g.translate(m.x,0);g.fillStyle=car.accent;g.fillRect(-2.35,-.47,4.45,.94);
    g.fillRect(1.2,-.18,1.71,.36);g.fillRect(2.5,-.966,.43,1.93);g.fillRect(-2.34,-.61,.34,1.22);
    g.fillStyle='#0c1827';g.fillRect(-.31,-.27,.63,.54);
    for(const {x,z,w} of hubs)if(!w.vacant)wheel(x,z*(.825+w.slide),state.compound);
    g.restore();
  },dispose(){}};
}

export function serviceDemo(config,track,car){
  const root=$('race-service'),host=$('race-stage'),toggle=$('race-rehearse');
  const canvas=document.createElement('canvas');
  const player={grid:config.slot,compound:config.compound,color:car.accent};
  const x=pitBox(player.grid),anchor=pitPose(track,x,x);
  const next=player.compound==='medium'?'hard':'medium';
  const field={player,entries:[player],lights:0};
  const vehicle=new FormulaCar({model:car.model,compound:player.compound});
  let handle=0,stop=null,previous=0,debt=0,paused=false,finished=false;
  $('race-track').hidden=true;root.hidden=false;
  toggle.textContent='返回地图';toggle.setAttribute('aria-pressed','true');
  host.replaceChildren(canvas);
  const view=studio(canvas,track,{...car,compound:player.compound},anchor);
  const play=$('service-pause'),rate=$('service-rate'),cam=$('service-camera'),expand=$('service-expand');
  const event=$('race-event'),locks=[...$('service-locks').children];
  const cameras=[['wide','全景'],['hub','前轮特写'],['rail','后桥特写']];
  const rates=[1,.5,.25];
  let camera=0,tempo=0;
  cam.hidden=!view.three;
  cam.textContent=cameras[0][1];rate.textContent='1×';
  function zoom(on){
    event.toggleAttribute('data-theatre',on);
    expand.setAttribute('aria-pressed',String(on));
    expand.textContent=on?'缩小':'放大';
    if(on)root.scrollIntoView({block:'nearest'});
  }
  cam.onclick=()=>{
    camera=(camera+1)%cameras.length;
    root.dataset.view=cameras[camera][0];cam.textContent=cameras[camera][1];
    render();
  };
  rate.onclick=()=>{
    tempo=(tempo+1)%rates.length;
    rate.textContent=rates[tempo]+'×';
  };
  expand.onclick=()=>zoom(!event.hasAttribute('data-theatre'));
  function restart(){
    finished=paused=false;previous=debt=0;
    player.speed=6.8;player.x=anchor.x;player.y=anchor.y;
    player.distance=track.length+x-6;
    player.offset=pitPose(track,x-6,x).offset;
    stop=player.pit=new PitStop(track,player,track.length,next);
    vehicle.reset(0);
    play.textContent='暂停';
    cancelAnimationFrame(handle);
    handle=requestAnimationFrame(frame);
  }
  function render(){
    const state=vehicle.state,q=stop.pose,m=pitMotion(stop);
    state.x=player.x=q.x;state.y=player.y=q.y;state.heading=q.heading;
    view.draw(field,state,{...q,heading:q.roadHeading},m,cameras[camera][0]);
    for(const [i,w] of m.wheels.entries()){
      const status=w.lock===1?'locked':w.spinning?'gun':w.vacant?'open':'waiting';
      if(locks[i].dataset.state!==status){
        locks[i].dataset.state=status;
        locks[i].title=['左前','右前','左后','右后'][i]+({locked:'已锁定',gun:'风炮作业',open:'已卸轮',waiting:'待锁定'})[status];
      }
    }
    const label=finished?'换胎完成':stop.departed?'驶离车位':!stop.inBox?'对准停车线':
      m.t<.16?'顶起赛车':m.t<.34?'卸下'+compoundLabel[stop.oldCompound]:
      m.t<.62?'装上'+compoundLabel[next]:m.t<.82?'锁紧轮母':'落车放行';
    root.dataset.step=finished?'finished':stop.phase;
    root.dataset.tyre=state.compound;
    $('service-stage').textContent=label;
    $('service-clock').textContent=Math.min(changeSeconds,stop.wait).toFixed(2)+' s';
  }
  function frame(now){
    if(paused||finished)return;
    debt+=previous&&!document.hidden?Math.min(.125,(now-previous)*.001)*rates[tempo]:0;
    previous=now;
    while(debt>=DT&&!finished){
      debt-=DT;
      stop.advance(DT);
      const s=vehicle.state;
      s.speed=stop.speed;
      s.steerAngle=stop.steer;
      if(stop.changed)vehicle.changeTires({compound:stop.compound,tireTemp:78});
      for(const wheel of s.wheels){
        wheel.omega=s.speed/wheel.radius;
        wheel.rotation+=DT*wheel.omega;
        wheel.steer=wheel.front?stop.steer:0;
      }
      if(stop.x>x+4)finished=true;
    }
    render();
    if(finished)play.textContent='重播';
    else handle=requestAnimationFrame(frame);
  }
  play.onclick=()=>{
    if(finished){restart();return;}
    paused=!paused;previous=0;
    play.textContent=paused?'继续':'暂停';
    if(paused)cancelAnimationFrame(handle);
    else handle=requestAnimationFrame(frame);
  };
  const observer=new ResizeObserver(()=>{if(paused||finished)render();});
  observer.observe(canvas);
  restart();
  return ()=>{
    cancelAnimationFrame(handle);observer.disconnect();
    play.onclick=cam.onclick=rate.onclick=expand.onclick=null;
    zoom(false);
    view.dispose();host.replaceChildren();root.hidden=true;$('race-track').hidden=false;
    toggle.textContent='换胎演示';toggle.setAttribute('aria-pressed','false');
  };
}
