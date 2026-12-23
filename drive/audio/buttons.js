import {buttonRate,decodeButton} from '../../src/button-cues.js';
import {assets} from '../startup/assets.js';
import {muted,unlockContext} from './audio-session.js';

// One binding for the whole document. Both the garage and the pause
// sheet are replaced between drives. The recording taps only the motor.
export function buttonSounds(){
  const buffers=new Map(),playing=new Set();
  let level,last=-Infinity,generation=0,passFile,decoding,pass;
  function silence(){
    generation++;
    for(const {source,gain} of playing){
      const now=source.context.currentTime;
      gain.gain.setTargetAtTime(0,now,.007);
      source.stop(now+.035);
    }
    playing.clear();
  }
  function strike(ctx,buffer,when){
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const voice={source,gain};
    source.buffer=buffer;
    gain.gain.value=level;
    const delay=when===undefined?0:Math.max(0,ctx.currentTime-when);
    if(delay>.01){
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.linearRampToValueAtTime(level,ctx.currentTime+.008);
    }
    source.connect(gain).connect(ctx.destination);
    source.onended=()=>{
      source.disconnect();gain.disconnect();playing.delete(voice);
    };
    source.start(when??0,delay);
    playing.add(voice);
  }
  function play(kind){
    if(!level||muted||document.hidden||!document.hasFocus())return;
    const time=performance.now();
    if(kind==='move'&&time-last<85)return;
    try{
      const ctx=unlockContext();
      // Do not queue gamepad presses for the next browser audio unlock.
      if(!ctx||ctx.state!=='running'&&navigator.userActivation?.isActive===false)return;
      const name=kind==='start'?'select':kind;
      let buffer=buffers.get(name);
      if(!buffer){
        const samples=decodeButton(assets().audio.buttons[name]);
        buffer=ctx.createBuffer(1,samples.length,buttonRate);
        buffer.copyToChannel(samples,0);
        buffers.set(name,buffer);
      }
      silence();
      const start=ctx.currentTime;
      strike(ctx,buffer);
      last=time;
      // Decode once, on an unlocked context. The switch always plays
      // immediately, even if the extra stereo file isn't available.
      decoding??=passFile.then(data=>data&&ctx.decodeAudioData(data))
        .then(audio=>pass=audio).catch(()=>null);
      if(kind==='start'){
        const ticket=generation,when=start+.055;
        if(pass)return strike(ctx,pass,when);
        decoding.then(audio=>{
          // Late downloads must never start a pass on the grid or after
          // a pause. Keep the engine sweep aligned with the switch.
          if(!audio||ticket!==generation||ctx.state==='closed'||document.hidden||
            !document.hasFocus()||ctx.currentTime-when>.20||performance.now()-time>350)return;
          strike(ctx,audio,when);
        }).catch(()=>{});
      }
    }catch{} // Audio may be unavailable. Never block the button action.
  }
  // An activation is shared by mouse, touch, keyboard and controller.
  // Capture before navigation removes its target. Never fire on a swipe,
  // auto-focus, a held pedal or a shortcut to a hidden pause control.
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('button');
    if(!b||b.closest('[hidden],[inert],:disabled'))return;
    if(!b.closest('#home,#dispatch,#menu,#academy-result')&&b.id!=='pause')return;
    // A qualifying entry may ask for a name first. Its final action,
    // and the volume preview, choose their sound after validation.
    if(b.matches('#button-pref,#driver-save,#launch,[id$="-launch"],.flying'))return;
    if(b.matches('#restart,#fly-start'))play('start');
    else if(b.matches('.pit-back,#hub-open,#driver-later,#sheet-close,.dispatch-bar button,#backHome,#review-close,#academy-return'))play('back');
    else if(b.matches('[data-page],[data-car],[data-track],.ignite,.vehicle-select,[aria-haspopup],#choose-car,#track-open,#race-track,#rank-track,#tune-open,#pause,#review-open'))play('select');
    else play('tap');
  },true);
  document.addEventListener('cancel',e=>{if(e.target.matches?.('dialog'))play('back');},true);
  document.addEventListener('input',e=>{if(e.target.matches?.('#home input[type=range],#menu input[type=range]'))play('move');},true);
  addEventListener('blur',silence);
  addEventListener('pagehide',silence);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)silence();});
  return {play,setLevel(value){
    level=value==='normal'?1:value==='soft'?.46:0;
    if(!level)silence();
    else if(!muted)passFile??=fetch(assets().audio.flyby,{priority:'low'})
      .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
  }};
}
