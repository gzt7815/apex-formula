import {TurboSix} from '../src/v6-audio.js';

// One browser audio session from the menu through to the grid. Muting a
// test visit must also suppress audio unlocks and late worker callbacks.
export const muted=new URLSearchParams(location.search).get('mute')==='1';
const revision=document.querySelector('meta[name=revision]').content;
let context;
export function unlockContext(){
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(muted||!Audio||document.hidden)return;
  try{
    context??=new Audio({latencyHint:'interactive'});
    if(context.state!=='running')context.resume().catch(()=>{});
    return context;
  }catch{return null;}
}

// Load the matching processor from the deployed revision. Keep game audio
// isolated from system volume and fade the output whenever play stops.
export function soundEngine() {
  let ctx,out,node,voice,current,playing=false,last=-1,stop;
  function fallback(){
    const rate=ctx.sampleRate;
    voice=new TurboSix(rate);
    const buffer=ctx.createScriptProcessor(1024,0,1);
    buffer.onaudioprocess=e=>{
      if(playing)voice.render(e.outputBuffer.getChannelData(0));
    };
    buffer.connect(out);
  }
  function unlock(){
    const unlocked=unlockContext();
    if(!unlocked||ctx)return;
    ctx=unlocked;
    out=ctx.createGain();
    out.gain.value=0;
    out.connect(ctx.destination);
    if(!ctx.audioWorklet){fallback();return;}
    ctx.audioWorklet.addModule('./src/v6-audio.js?revision='+revision).then(()=>{
      node=new AudioWorkletNode(ctx,'apex-turbo-six',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]});
      node.connect(out);
      if(playing && current)node.port.postMessage(current);
    }).catch(()=>{fallback();if(playing && current)voice.drive(current);});
  }
  function mix(s,play){
    if(!ctx)return;
    const on=play && s.fuel>0 && s.damage.engine<1;
    if(on!==playing){
      playing=on;
      out.gain.setTargetAtTime(on?.79:0,ctx.currentTime,.015);
      clearTimeout(stop);
      if(!on)stop=setTimeout(()=>{node?.port.postMessage(null);voice?.reset();},100);
      last=-1;
    }
    if(!on || last===s.tick)return;
    last=s.tick;
    const grit=Math.min(1,.16*s.haptics.weak+.38*s.haptics.strong+Math.min(1,(s.surfaceDrag||0)*3)*.64);
    current={rpm:s.rpm,gear:s.gear,throttle:s.throttle,brake:s.brake,speed:s.speed,grit,
      enginePower:s.enginePower,tc:s.aids.tcActive};
    node?.port.postMessage(current);
    voice?.drive(current);
  }
  return {unlock,mix};
}
