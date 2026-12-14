import * as T from 'three';
import {mountCar} from './render.js';
import {pitEquipment} from './pit-crew.js';
import {pitMotion} from '../src/pit-motion.js';
import {pitBox,pitPose} from '../src/pit-lane.js';
import {compoundLabel,PitStop,changeSeconds} from '../src/pit-service.js';
import {CAR,DT} from '../src/spec.js';
import {FormulaCar} from '../src/vehicle.js';
import {compoundInk} from '../model/parts/wheels.js';

const $=id=>document.getElementById(id);
const clamp=t=>Math.min(1,Math.max(0,t));
function studio(canvas,track,car,anchor) {
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!gl)return plan(canvas,car);
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.1,55);
  const pose=mountCar(scene,car);
  const service=pitEquipment(scene,track,$('race-service'));
  const stage=new T.Group();
  stage.position.set(anchor.x,anchor.z,-anchor.y);
  stage.rotation.set(Math.atan(anchor.cross??0),anchor.heading,Math.atan(anchor.slope),'YZX');
  scene.add(stage);
  const floor=new T.Mesh(new T.PlaneGeometry(72,60).rotateX(-Math.PI/2),
    new T.MeshLambertMaterial({color:0x343d47}));
  stage.add(floor);
  const lamp=(x,y,z,power,color)=>{
    const key=new T.DirectionalLight(color,power);key.position.set(x,y,z);scene.add(key);
  };
  lamp(2,6,4,2.1,0xfff5e6);lamp(-4,2,-4,1.54,0xc8e8ff);
  scene.add(new T.HemisphereLight(0xfffcfb,0x96afbc,1.57));
  const geo=new T.BoxGeometry(1,.001,1);
  const palette=new Map();
  function stripe(x,z,w,d,c){
    if(!palette.has(c))palette.set(c,new T.MeshBasicMaterial({color:c}));
    const mark=new T.Mesh(geo,palette.get(c));mark.position.set(x,.008,z);mark.scale.set(w,1,d);stage.add(mark);
  }
  for(let i=-8;i<=8;i++)stripe(i*2,0,.012,30,0x3d4851);
  for(const s of [-1,1]){
    stripe(0,3.2*s,27,.15,car.paint);stripe(0,3.6*s,27,.025,0xabbac7);
    stripe(.1,1.53*s,5.94,.063,0xc3c7ca);
    for(const x of [-1.63,1.95])stripe(x,1.277*s,.116,.431,0xfbd460);
  }
  stripe(3.15,0,.12,3.1,0xfbd460);
  stage.updateMatrixWorld();
  const target=new T.Vector3(),eye=new T.Vector3();
  return {
    draw(field,state,q,m){
      service(field,state);
      pose(state,q,false,1,0,m);
      const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
      const scale=Math.min(2,devicePixelRatio);
      if(canvas.width!==Math.floor(w*scale)||canvas.height!==Math.floor(h*scale))
        renderer.setSize(w*scale,h*scale,false);
      camera.aspect=w/h;
      const pan=.56*(1-m.inPlace)*Math.sign(m.x);
      const yaw=-.36+.62*clamp(m.t),r=10.8;
      eye.set(Math.sin(yaw)*r+pan,7.32,Math.cos(yaw)*r).applyMatrix4(stage.matrixWorld);
      target.set(.37+pan,.45,0).applyMatrix4(stage.matrixWorld);
      camera.position.copy(eye);camera.lookAt(target);
      camera.fov=2*Math.atan(Math.max(3.05,5.09/camera.aspect)/r)*180/Math.PI;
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
    for(const z of [-1,1])for(const x of [1.95,-1.63]){
      if(m.newVisible)wheel(x+.93*(1-m.newAligned),z*(.825+m.newSide),stop.compound);
      if(m.oldVisible)wheel(x-.93*m.oldAway,z*1.46,stop.oldCompound);
    }
    g.translate(m.x,0);g.fillStyle=car.accent;g.fillRect(-2.35,-.47,4.45,.94);
    g.fillRect(1.2,-.18,1.71,.36);g.fillRect(2.5,-.966,.43,1.93);g.fillRect(-2.34,-.61,.34,1.22);
    g.fillStyle='#0c1827';g.fillRect(-.31,-.27,.63,.54);
    if(!m.vacant)for(const z of [-1,1])for(const x of [1.95,-1.63])wheel(x,z*(.825+m.slide),state.compound);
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
  const vehicle=new FormulaCar({compound:player.compound});
  let handle=0,stop=null,previous=0,debt=0,paused=false,finished=false;
  $('race-track').hidden=true;root.hidden=false;
  toggle.textContent='返回地图';toggle.setAttribute('aria-pressed','true');
  host.replaceChildren(canvas);
  const view=studio(canvas,track,{...car,compound:player.compound},anchor);
  const play=$('service-pause');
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
    view.draw(field,state,{...q,heading:q.roadHeading},m);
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
    debt+=previous&&!document.hidden?Math.min(.125,(now-previous)*.001):0;
    previous=now;
    while(debt>=DT&&!finished){
      debt-=DT;
      stop.advance(DT);
      const s=vehicle.state;
      s.speed=stop.speed;
      if(stop.changed)vehicle.changeTires({compound:stop.compound,tireTemp:78});
      for(const wheel of s.wheels){
        wheel.omega=s.speed/CAR.radius;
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
    cancelAnimationFrame(handle);observer.disconnect();play.onclick=null;
    view.dispose();host.replaceChildren();root.hidden=true;$('race-track').hidden=false;
    toggle.textContent='换胎演示';toggle.setAttribute('aria-pressed','false');
  };
}
