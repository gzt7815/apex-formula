import {buttonRate,decodeButton} from '../../src/button-cues.js';
import {assets} from '../startup/assets.js';
import {muted,unlockContext} from './audio-session.js';

// One binding for the whole document. Both the garage and the pause
// sheet are replaced between drives. The recording taps only the motor.
export function buttonSounds(){
  const buffers=new Map();
  let level,voice,last=-Infinity;
  function silence(){
    if(!voice)return;
    const {source,gain}=voice,now=source.context.currentTime;
    voice=null;
    gain.gain.setTargetAtTime(0,now,.003);
    source.stop(now+.014);
  }
  function play(kind){
    if(!level||muted||document.hidden||!document.hasFocus())return;
    const time=performance.now();
    if(kind==='move'&&time-last<85)return;
    try{
      const ctx=unlockContext();
      // Do not queue gamepad presses for the next browser audio unlock.
      if(!ctx||ctx.state!=='running'&&navigator.userActivation?.isActive===false)return;
      let buffer=buffers.get(kind);
      if(!buffer){
        const samples=decodeButton(assets().audio.buttons[kind]);
        buffer=ctx.createBuffer(1,samples.length,buttonRate);
        buffer.copyToChannel(samples,0);
        buffers.set(kind,buffer);
      }
      silence();
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;
      gain.gain.value=level;
      source.connect(gain).connect(ctx.destination);
      source.onended=()=>{
        source.disconnect();gain.disconnect();
        if(voice?.source===source)voice=null;
      };
      source.start();
      voice={source,gain};
      last=time;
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
  }};
}
