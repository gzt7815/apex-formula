import * as T from 'three';
import {mountCar} from './render.js';
import {apex} from '../model/parts/studio.js';
import {garage,levels} from '../src/garage.js';
import {venues,venue} from '../src/venues.js';
import {FormulaCar} from '../src/vehicle.js';
import {challengeFor,challenges,groups} from '../src/academy.js';
import {lessons,lessonNotes} from '../src/instructor.js';
import {techniqueTargets} from '../src/coach-data.js';

export const guides={full:'全程',corners:'仅弯道',off:'关闭'};
export const cycle=(obj,key)=>{
  const list=Object.keys(obj);
  return list[(list.indexOf(key)+1)%list.length];
};
const $=id=>document.getElementById(id);
export function mapPath(track) {
  const pts=[];
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(let d=0;d<track.length;d+=6){
    const p=track.at(d),a=p.x,b=-p.y;
    x=Math.min(a,x);y=Math.min(b,y);right=Math.max(a,right);bottom=Math.max(b,bottom);
    pts.push(a.toFixed(1)+' '+b.toFixed(1));
  }
  const pad=Math.max(right-x,bottom-y)*.07;
  return {d:'M'+pts.join('L')+'Z',viewBox:[x-pad,y-pad,right-x+pad*2,bottom-y+pad*2].join(' ')};
}

function preview(canvas) {
  let gl;
  try {gl=canvas.getContext('webgl2',{alpha:true,antialias:true});} catch {}
  if(!gl) {
    const ctx=canvas.getContext('2d');
    return {show(car){
      if(!ctx) return;
      canvas.width=1000;canvas.height=410;
      ctx.translate(500,210);ctx.scale(140,140);ctx.rotate(-.1);
      ctx.fillStyle='#070d15';
      for(const x of [-1.8,1.8]) for(const z of [-.8,.8]) ctx.fillRect(x-.38,z-.2,.76,.4);
      ctx.fillRect(2.4,-1,.36,2);ctx.fillRect(-2.6,-.8,.32,1.6);
      ctx.fillStyle=car.accent;ctx.fill(new Path2D('M-2.45 -.3L-.3 -.8H.55L1.3 -.25L2.6 -.1V.1L1.3 .25L.55 .8H-.3L-2.45 .3Z'));
      ctx.fillStyle='#131e28';ctx.fillRect(-.35,-.23,.71,.46);
      ctx.fillStyle='white';ctx.beginPath();ctx.arc(-.1,0,.16,0,7);ctx.fill();
    },dispose(){}};
  }
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  let scene;
  const camera=new T.PerspectiveCamera();
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h || !scene) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio*1.3,2));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.fov=2*Math.atan(Math.max(1.53,3.62/camera.aspect)/8.7)*180/Math.PI;
    camera.position.set(5.15,2.24,6.93);
    camera.lookAt(.35,.43,0);
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  const observer=new ResizeObserver(draw);
  observer.observe(canvas);
  function release(){
    const materials=new Set();
    scene?.traverse(o=>{if(o.isMesh){o.geometry.dispose();materials.add(o.material);}});
    for(const m of materials){m.map?.dispose();m.dispose();}
  }
  return {show(car){
    release();
    scene=new T.Scene();
    const pose=mountCar(scene,car);
    pose(new FormulaCar().state,{z:0,slope:0,heading:0});
    const lamp=(x,y,z,light,color)=>{
      const key=new T.DirectionalLight(color,light);
      key.position.set(x,y,z);scene.add(key);
    };
    lamp(2,4,3,2.1,0xfff5e6);lamp(-3,2,-4,3.4,0xc5e2ff);
    scene.add(new T.HemisphereLight(0xffffff,0x748098,1.6));
    draw();
  },dispose(){
    observer.disconnect();release();scene=null;
    renderer.dispose();renderer.forceContextLoss();
  }};
}

export function lobby(input,start) {
  const params=new URLSearchParams(location.search);
  const requested=challengeFor(params.get('lesson'));
  const carIndex=Math.max(0,garage.findIndex(v=>v.id===params.get('car')));
  const trackIndex=Math.max(0,venues.findIndex(v=>v.id===params.get('track')));
  const freeTrack=venues[trackIndex].id;
  const home=$('home');
  const loading=$('loading');
  const ride=params.get('drive')==='1';
  if(params.has('drive')){
    const clean=new URL(location.href);
    clean.searchParams.delete('drive');
    history.replaceState(null,'',clean);
  }
  // A result button can go straight to the next rolling start. Refresh and
  // shared lesson URLs still return to the brief rather than starting a run.
  if(requested&&ride){
    const course=venue(requested.venue??freeTrack);
    home.remove();
    loading.hidden=false;
    loading.textContent='正在载入'+course.name+'…';
    start({car:garage[carIndex],track:course,freeTrack,mode:'beginner',guide:'full',challenge:requested,lesson:'coach',handoff:true});
    return;
  }
  const tracks=venues.map(v=>venue(v.id));
  home.hidden=false;
  apex($('brand').getContext('2d'),235,50,470,100,'#ffffff');
  let car=garage[carIndex],track=tracks[trackIndex],mode='beginner',guide='full',lesson='free';
  let selection=requested??challenges[0],group=selection.group,school=false;
  const view=preview($('display'));
  function button(parent,text,fn){
    const b=document.createElement('button');
    b.innerHTML=text;b.onclick=fn;
    $(parent).append(b);
    return b;
  }
  function active(id,n) {
    Array.from($(id).children).forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
  }
  function chooseCar(i){
    car=garage[i];
    home.style.setProperty('--team',car.accent);
    $('modelName').textContent=car.name;
    $('carNumber').textContent=car.number;
    $('carNote').innerHTML='<b>'+car.role+'</b>'+car.note;
    active('cars',i);
    view.show(car);
  }
  garage.forEach((v,i)=>{
    const b=button('cars','<b>'+v.name+'</b><span>'+v.role+'</span>',()=>chooseCar(i));
    b.style.setProperty('--team',v.accent);
  });
  tracks.forEach((v,i)=>{
    const {d,viewBox}=mapPath(v);
    const svg='<svg aria-hidden="true" viewBox="'+viewBox+'"><path d="'+d+'"/></svg>';
    const title=svg+'<span>'+v.name+'</span><small>'+(v.length/1000).toFixed(3)+' km　'+v.turnCount+' 弯</small>';
    const b=button('tracks',title,()=>{track=v;active('tracks',i);});
    b.title=venues[i].place+' · '+venues[i].description;
    b.dataset.track=v.id;
  });
  for(const [name,label] of Object.entries(lessons))button('lessons',label,()=>{
    lesson=name;
    if(lesson!=='free')guide='full';
    setup();
  }).dataset.lesson=name;
  function setup(){
    active('lessons',Object.keys(lessons).indexOf(lesson));
    $('lessonNote').textContent=lessonNotes[lesson];
    $('lineChoice').disabled=lesson==='demo'||lesson==='follow';
    $('levelChoice').disabled=lesson==='demo';
    $('levelName').textContent=levels[mode][0];
    $('levelNote').textContent=levels[mode][1];
    if(lesson==='demo'){
      $('levelName').textContent='教练接管';
      $('levelNote').textContent='自动转向、制动和换挡，示范圈不计成绩。';
    }
    $('lineName').textContent=guides[guide];
  }
  $('levelChoice').onclick=()=>{mode=cycle(levels,mode);setup();};
  $('lineChoice').onclick=()=>{guide=cycle(guides,guide);setup();};
  function trainingTrack(item){return tracks.find(t=>t.id===item.venue)??track;}
  function selectChallenge(item){
    selection=item;
    const layout=trainingTrack(item);
    $('academy-venue').textContent=layout.name+'  ·  '+(item.tag??(item.manual?'手动拨挡':'滚动出发'));
    $('academy-name').textContent=item.name;
    $('academy-goal').textContent=item.skill;
    $('academy-criteria').textContent=techniqueTargets(item);
    for(const b of $('academy-lessons').children)b.setAttribute('aria-pressed',String(b.dataset.challenge===item.id));
  }
  function completed(item){
    try{return !!localStorage.getItem('apex.academy.'+item.id);}catch{return false;}
  }
  function showGroup(value,focus=false){
    group=value;
    for(const b of $('academy-groups').children)b.setAttribute('aria-pressed',String(b.dataset.group===value));
    const g=groups.find(v=>v.id===value);
    $('academy-lessons').replaceChildren();
    const items=challenges.filter(v=>v.group===value);
    $('academy-group-note').textContent=g.subtitle+' · 已通过 '+items.filter(completed).length+' / '+items.length;
    for(const item of items){
      let score=0;
      try{score=Number(localStorage.getItem('apex.medals.'+item.id));}catch{}
      const badge=score>=1&&score<=3?'★'.repeat(score):'✓';
      const b=button('academy-lessons',item.name+(completed(item)?'<span aria-label="已通过">'+badge+'</span>':''),()=>selectChallenge(item));
      b.dataset.challenge=item.id;
    }
    selectChallenge(items.includes(selection)?selection:items[0]);
    if(focus)$('academy-groups').querySelector('[data-group="'+value+'"]').focus();
  }
  groups.forEach(g=>{
    const b=button('academy-groups',g.title,()=>showGroup(g.id,true));
    b.dataset.group=g.id;
  });
  function showAcademy(value){
    school=value;
    $('entry').hidden=value;
    $('academy-portal').hidden=!value;
    $('academy-open').setAttribute('aria-expanded',String(value));
    $('academy-open').textContent=value?'自由驾驶':'驾驶学院';
    if(value)showGroup(group);
  }
  $('academy-open').onclick=()=>showAcademy(!school);
  if(requested || params.has('academy'))showAcademy(true);
  $('gallery').onclick=()=>{location.hash='showroom';};
  input.change=()=>{
    const k=input.keys;
    $('device').textContent=input.driver.unsupported?'手柄未映射 · 请切到 XInput':input.active?'手柄已接管':'键盘 / 触控';
    $('goKey').textContent=k.go+'　→';
    $('homeHelp').textContent=input.active?'左摇杆 / 十字键 选择　'+k.go+' 确认　'+k.pause+' 开始驾驶':'Tab 选择　Enter 确认　Esc 暂停';
  };
  input.change();
  setup();active('tracks',trackIndex);chooseCar(carIndex);
  $('loading').hidden=true;
  const timer=setInterval(()=>{
    if(document.hidden) return;
    input.poll();
    const primary=school?$('academy-launch'):$('launch');
    if(input.press(9)) primary.click();
    else if(input.active) input.navigate(home,primary,()=>school&&showAcademy(false));
  },20);
  function enter(e){
    if(e.code==='Enter' && !e.repeat && e.target.tagName!=='BUTTON') (school?$('academy-launch'):$('launch')).click();
  }
  addEventListener('keydown',enter);
  function launch(challenge=null){
    const course=challenge?trainingTrack(challenge):track;
    removeEventListener('keydown',enter);
    clearInterval(timer);
    input.change=()=>{};
    view.dispose();
    home.remove();
    $('loading').hidden=false;
    $('loading').textContent='正在载入'+course.name+'…';
    start({car,track:course,freeTrack:track.id,mode:challenge?'beginner':lesson==='demo'?'beginner':mode,guide,challenge,lesson});
  }
  $('launch').onclick=()=>launch();
  $('academy-launch').onclick=()=>launch(selection);
}
