import {TiltWheel,screenRoll,tiltRanges,tiltSettings,tiltTravel} from '../../src/controls/tilt.js';
import {saveProfile} from '../../src/controls/preferences.js';

const $=id=>document.getElementById(id);
const orientation=()=>screen.orientation?.angle??window.orientation??0;

export function tiltFields(panel,profile,onChange){
  panel.append($('tilt-fields').content.cloneNode(true));
  const sliders=panel.querySelectorAll('input'),reset=panel.querySelector('button');
  const result=panel.querySelector('.tilt-result');
  function refresh(saved=true){
    for(const slider of sliders){
      const v=profile[slider.name],value=v+(slider.name==='tiltSensitivity'?'%':'°');
      slider.value=v;
      slider.nextElementSibling.textContent=value;
      slider.setAttribute('aria-valuetext',value);
    }
    reset.disabled=Array.from(sliders).every(s=>profile[s.name]===tiltRanges[s.name].initial);
    const lock=profile.tiltDeadZone+tiltTravel(profile.tiltSensitivity);
    result.textContent='左右各 '+profile.tiltDeadZone+'° 内直行 · 转到 '+Math.round(lock*10)/10+'° 满舵'+
      (saved?'':' · 仅本次有效');
  }
  function change(){
    const saved=saveProfile(profile);
    refresh(saved);
    onChange(saved);
  }
  for(const slider of sliders){
    const {min,max,step}=tiltRanges[slider.name];
    Object.assign(slider,{min,max,step});
    slider.oninput=()=>{
      profile[slider.name]=slider.valueAsNumber;
      change();
    };
  }
  reset.onclick=()=>{Object.assign(profile,tiltSettings());change();};
  refresh();
}

export function tiltControl(input,profile,redraw,signal) {
  const wheel=new TiltWheel(profile),button=$('tilt'),toggle=$('tilt-mode'),note=$('tilt-status');
  tiltFields($('pause-tilt'),profile,()=>wheel.configure(profile));
  const api=window.DeviceOrientationEvent;
  let state='buttons',attempt=0,reading=null,angle=orientation(),last=0,previous=0;
  let waiting,hide,flatSince=0;
  function say(text){
    clearTimeout(hide);
    note.textContent=text;
    if(text)hide=setTimeout(()=>note.textContent='',2600);
  }
  function show(next){
    state=$('hud').dataset.tilt=next;
    const active=next==='active',busy=next==='request'||next==='center';
    button.disabled=busy;
    button.querySelector('span').textContent=active?'回正':busy?'拿稳手机':'体感转向';
    button.setAttribute('aria-label',active?'以当前握姿重新校准方向':'开启体感转向');
    toggle.textContent=next==='buttons'?'开启体感转向':'切换到左右键';
    toggle.setAttribute('aria-pressed',String(active));
    redraw();
  }
  function remember(value){
    try{localStorage.setItem('apex.tilt',value?'1':'0');}catch{}
  }
  function stop(reason=''){
    attempt++;
    clearTimeout(waiting);
    removeEventListener('deviceorientation',receive);
    reading=null;wheel.reset();previous=flatSince=0;
    if(reason)remember(false);
    show('buttons');say(reason);
  }
  function calibrate(){
    angle=orientation();reading=null;wheel.reset();previous=flatSince=0;
    clearTimeout(waiting);
    show('center');
    waiting=setTimeout(()=>stop('请抬起手机再试，暂用左右键'),2600);
  }
  function receive(event){
    if(document.hidden)return;
    if(angle!==orientation())calibrate();
    const now=performance.now();
    reading=screenRoll(event.beta,event.gamma,angle);
    if(reading==null){
      flatSince||=now;
      return;
    }
    flatSince=0;last=now;
    if(state==='center'){
      clearTimeout(waiting);
      wheel.reset(reading);remember(true);
      show('active');say('向弯道一侧转动手机');
    }
    wheel.sample(reading);
  }
  async function enable(){
    if(!api||!window.isSecureContext){stop('无法读取方向，已保留左右键');return;}
    const ticket=++attempt;
    show('request');
    try{
      // Safari requires the permission call inside a trusted tap.
      if(typeof api.requestPermission==='function'){
        const answer=await api.requestPermission();
        if(ticket!==attempt)return;
        if(answer!=='granted'){stop('未获方向权限，可用左右键');return;}
      }
      calibrate();
      addEventListener('deviceorientation',receive,{signal});
    }catch{if(ticket===attempt)stop('无法开启体感，可用左右键');}
  }
  button.onclick=()=>{
    if(state!=='active'){enable();return;}
    if(reading==null){calibrate();return;}
    wheel.reset(reading);redraw();say('方向已回正');
  };
  toggle.onclick=()=>{
    if(state==='buttons')enable();
    else{remember(false);stop();}
  };
  function reorient(){
    if(state==='active'||state==='center')calibrate();
  }
  screen.orientation?.addEventListener?.('change',reorient,{signal});
  addEventListener('orientationchange',reorient,{signal});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)reorient();
  },{signal});
  signal.addEventListener('abort',()=>{
    attempt++;
    clearTimeout(waiting);clearTimeout(hide);
  },{once:true});
  show('buttons');
  try{
    if(input.touch&&localStorage.getItem('apex.tilt')==='1'&&
      (!api?.requestPermission||navigator.userActivation?.isActive))enable();
  }catch{}
  return {
    wheel,
    update(now){
      if(!input.touch){
        if(state!=='buttons')stop();
        return false;
      }
      if(state!=='active')return false;
      if(angle!==orientation()){calibrate();return false;}
      // Ignore an isolated null sample. If readings stay invalid or stop
      // during a turn, smoothly level the view before restoring buttons.
      // A quiet centred device may legitimately only report changes.
      if(!flatSince&&now-last>1500&&Math.abs(wheel.target)>wheel.deadZone)flatSince=last+1500;
      if(flatSince&&now-flatSince>100)wheel.sample(null);
      if(flatSince&&now-flatSince>500){
        stop('方向信号中断，已切回左右键');return false;
      }
      const old=wheel.roll;
      wheel.update(previous?Math.min(.08,(now-previous)/1000):0);
      previous=now;
      if(old!==wheel.roll)redraw();
      return true;
    }
  };
}
