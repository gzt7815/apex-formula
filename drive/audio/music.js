import {muted,unlockContext} from './audio-session.js';
import {assets} from '../startup/assets.js';

const level={off:0,soft:.28,normal:.56};
export function menuMusic(home,preference){
  // Dynamic import resolves relative to a split chunk, Worker to the page.
  // Both paths must use the published game's base (including its subfolder).
  const url=new URL(assets().audio.music,document.baseURI);
  let ctx,worker,score,source,gain,began=0,position=0;
  let ready=false,loading=false,away=document.hidden,watching=false;
  const events=new AbortController(),{signal}=events;
  const enabled=()=>!muted&&!signal.aborted&&!away&&!watching&&ready&&level[preference]>0;
  function play(){
    if(!enabled()||!score||source)return;
    source=ctx.createBufferSource();
    source.buffer=score;source.loop=true;
    gain=ctx.createGain();
    gain.gain.value=0;
    gain.gain.setTargetAtTime(level[preference],ctx.currentTime,.21);
    source.connect(gain).connect(ctx.destination);
    began=ctx.currentTime-position;
    source.start(ctx.currentTime,position);
  }
  function fade(duration){
    if(!source)return;
    const old=source,output=gain,now=ctx.currentTime;
    position=(now-began)%score.duration;
    output.gain.setTargetAtTime(0,now,duration/6);
    // Keep the retiring graph alive during scene construction and tear it
    // down even if a backgrounded browser delays the ended notification.
    function release(){
      clearTimeout(timer);
      old.onended=null;
      old.disconnect();output.disconnect();
    }
    const timer=setTimeout(release,duration*1000+160);
    old.onended=release;
    old.stop(now+duration);
    source=gain=null;
  }
  function receive({channels,rate}){
    loading=false;
    worker?.terminate();worker=null;
    if(signal.aborted)return;
    score=ctx.createBuffer(2,channels[0].length,rate);
    score.copyToChannel(channels[0],0);
    score.copyToChannel(channels[1],1);
    play();
  }
  async function fallback(){
    worker?.terminate();worker=null;
    // Older mobile browsers may support Web Audio without module workers.
    try{
      const {scoreRate,renderScore}=await import(url.href);
      if(enabled())receive({channels:renderScore(),rate:scoreRate});
    }catch{}finally{loading=false;}
  }
  function start(){
    if(!enabled())return;
    const unlocked=unlockContext();
    if(!unlocked||loading||source)return;
    ctx=unlocked;
    if(score){play();return;}
    loading=true;
    try{
      worker=new Worker(url,{type:'module'});
      worker.onmessage=e=>receive(e.data);
      worker.onerror=fallback;
    }catch{fallback();}
  }
  function gesture(e){
    if(!e.isTrusted||e.ctrlKey||e.metaKey||e.altKey||e.repeat||document.hidden)return;
    ready=true;away=false;start();
  }
  function pause(){away=true;fade(.09);}
  function resume(){
    if(document.hidden||!document.hasFocus()){pause();return;}
    away=false;start();
  }
  function setLevel(value){
    if(value===preference)return;
    preference=value;
    if(!level[value])fade(.11);
    else if(source)gain.gain.setTargetAtTime(level[value],ctx.currentTime,.055);
    else start();
  }
  function stop(){
    events.abort();
    worker?.terminate();worker=null;
    fade(.24);score=null;
  }
  // Bubble after menu actions so starting a drive as the first interaction
  // never creates a music worker, even on a slow phone.
  home.addEventListener('click',gesture,{signal});
  addEventListener('keydown',gesture,{signal});
  addEventListener('blur',pause,{signal});
  addEventListener('focus',resume,{signal});
  addEventListener('pagehide',pause,{signal});
  addEventListener('pageshow',resume,{signal});
  document.addEventListener('visibilitychange',resume,{signal});
  // Preserve the selected music level and position during replays.
  const dialog=document.getElementById('dispatch');
  function media(){
    const video=dialog.open&&dialog.querySelector('video');
    const on=!!video&&!video.paused&&!video.ended;
    if(on===watching)return;
    watching=on;
    if(watching)fade(.1);else resume();
  }
  for(const event of ['play','pause','ended','emptied','close'])dialog.addEventListener(event,media,{capture:true,signal});
  return {stop,setLevel};
}
