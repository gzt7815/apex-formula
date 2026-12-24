import {$} from '../hud/labels.js';

// One listener lifetime per stint. A key edge samples the physics clock
// before changing the held set, even between two render frames.
export function bindDrivingInput({signal,input,session,keys,touches,slides,held,edge,advance,
  blocked,isPaused,lessons,togglePause,clips,canFly,startAgain,menuDefault,flipPad,cycleSpeed,cycleLine,unlock}){
  const driveKeys=['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','KeyX','KeyQ','KeyE'];
  addEventListener('keydown',e=>{
    if(blocked()||e.isComposing||e.ctrlKey||e.altKey||e.metaKey) return;
    if(lessons().report){lessons().key(e);return;}
    if((e.code==='Escape'||e.code==='KeyP') && !e.repeat) {togglePause(true);return;}
    if(e.code==='KeyB'&&!e.repeat){e.preventDefault();clips.toggle();return;}
    if(e.code==='KeyF'&&!e.repeat&&canFly()){e.preventDefault();startAgain(true);return;}
    if(isPaused()){input.arrow(e,$('menu'),menuDefault());return;}
    if(session.paddock&&!e.repeat){
      if(e.code==='KeyV')$('status-toggle').click();
      if(e.code==='KeyJ'&&!session.race)$('ghost-toggle').click();
      if(e.code==='KeyI')$('pit-call').click();
      if(e.code==='KeyT')$('pit-cycle').click();
      if(session.paddock.player.requested){
        if(e.code==='BracketLeft')$('pit-earlier').click();
        if(e.code==='BracketRight')$('pit-later').click();
      }
    }
    if(e.code==='KeyH' && !e.repeat){flipPad();return;}
    if(lessons().demo){
      input.arrow(e,$('academy-demo'),$('academy-demo-try'));
      if(e.code==='KeyV' && !e.repeat)cycleSpeed();
      if(driveKeys.includes(e.code) && !(e.code==='Space'&&e.target.tagName==='BUTTON'))e.preventDefault();
      if(!e.repeat)$({KeyC:'camera',KeyM:'sound',KeyR:'recover'}[e.code])?.click();
      return;
    }
    if(driveKeys.includes(e.code)){
      e.preventDefault();
      if(!e.repeat) {
        advance();
        keys.add(e.code);
        edge(e.code);
        unlock();
      }
    }
    if(!e.repeat && e.code==='KeyL')cycleLine();
    if(!e.repeat) $({KeyC:'camera',KeyM:'sound',KeyR:'recover',KeyG:'gearbox'}[e.code])?.click();
  },{signal});
  addEventListener('keyup',e=>{if(keys.has(e.code)) advance();keys.delete(e.code);},{signal});
  const buttons=[...$('touch').querySelectorAll('[data-input]')];
  function highlight(){
    for(const b of buttons)b.classList.toggle('held',held(b.dataset.input));
  }
  for(const b of buttons){
    b.onpointerdown=e=>{
      if(isPaused()||lessons().demo||lessons().report)return;
      e.preventDefault();advance();b.setPointerCapture(e.pointerId);
      edge(b.dataset.input);
      touches.set(e.pointerId,b.dataset.input);b.classList.add('held');
      unlock();
    };
    // The gas finger owns its pedal until lift-off. Sliding to either
    // system adds a second command, just like pressing with another finger.
    if(b.dataset.input==='KeyW')b.onpointermove=e=>{
      if(!touches.has(e.pointerId))return;
      const code=document.elementFromPoint(e.clientX,e.clientY)?.closest('#touch-systems button')?.dataset.input;
      if(slides.get(e.pointerId)===code)return;
      advance();
      if(code){slides.set(e.pointerId,code);edge(code);}
      else slides.delete(e.pointerId);
      highlight();
    };
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>{
      if(!touches.has(e.pointerId))return;
      advance();touches.delete(e.pointerId);slides.delete(e.pointerId);
      highlight();
    };
  }
}
