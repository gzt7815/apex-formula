import {unlockContext,closeContext} from './audio-session.js';
import {assets} from '../startup/assets.js';
import {waterNoise} from './water.js';

// Both audio paths share the exact processor delivered with this engine.
// Only the fallback needs to evaluate it on the main thread.
export function soundEngine() {
  let ctx,out,node,voice,current,buffer,playing=false,last=-1,stop,disposed=false;
  let ready=Promise.resolve(),water;
  async function fallback(url){
    const {TurboSix}=await import(url);
    if(disposed)return;
    const rate=ctx.sampleRate;
    voice=new TurboSix(rate);
    if(playing&&current)voice.drive(current);
    buffer=ctx.createScriptProcessor(1024,0,1);
    buffer.onaudioprocess=e=>{
      if(playing)voice.render(e.outputBuffer.getChannelData(0));
    };
    buffer.connect(out);
  }
  function unlock(){
    if(disposed)return;
    const unlocked=unlockContext();
    if(!unlocked||ctx)return ready;
    ctx=unlocked;
    out=ctx.createGain();
    out.gain.value=0;
    out.connect(ctx.destination);
    ready=connect().catch(error=>console.warn('赛车声音无法启动',error));
    return ready;
  }
  async function connect(){
    let url;
    try{
      url=URL.createObjectURL(new Blob([APEX_MOTOR_SOURCE],{type:'text/javascript'}));
      await attach(url);
    }catch{
      // A browser that blocks script blobs needs the ordinary module as
      // well. Use the same source already published for the live checks.
      if(disposed)return;
      const source=new URL(assets().audio.motor,document.baseURI);
      await attach(source.href);
    }finally{
      if(url)URL.revokeObjectURL(url);
    }
  }
  async function attach(url){
    let timeout;
    try{
      if(!ctx.audioWorklet)return await fallback(url);
      const expiry=new Promise((_,reject)=>{timeout=setTimeout(reject,8000);});
      await Promise.race([ctx.audioWorklet.addModule(url),expiry]);
      if(disposed)return;
      node=new AudioWorkletNode(ctx,'apex-turbo-six',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]});
      node.connect(out);
      if(playing && current)node.port.postMessage(current);
    }catch(error){
      if(!ctx.audioWorklet)throw error;
      if(!disposed)await fallback(url);
    }finally{
      clearTimeout(timeout);
    }
  }
  function mix(s,play){
    if(disposed||!ctx)return;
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
    if(s.compound==='inter'||s.compound==='wet'){
      water??=waterNoise(ctx,out);
      water.mix(s);
    }
    const grit=Math.min(1,.16*s.haptics.weak+.38*s.haptics.strong+Math.min(1,(s.surfaceDrag||0)*3)*.64);
    current={rpm:s.rpm,gear:s.gear,throttle:s.throttle,brake:s.brake,speed:s.speed,grit,
      enginePower:s.enginePower,tc:s.aids.tcActive,
      cylinders:s.spec.cylinders,induction:s.spec.induction,shiftRPM:s.spec.shiftRPM,
      // The manual gearbox is already unloading the engine in the power
      // model. Preserve its exhaust note through the longer torque gap.
      shiftTime:s.spec.induction==='twin'?0:Math.max(.018,s.spec.upTime*.305)};
    node?.port.postMessage(current);
    voice?.drive(current);
  }
  function dispose(){
    disposed=true;
    water?.dispose();
    clearTimeout(stop);
    if(buffer){buffer.onaudioprocess=null;buffer.disconnect();}
    node?.disconnect();node?.port.close();out?.disconnect();
    closeContext();
  }
  // Branch off the final game mix only for the lifetime of a recording.
  function capture(){
    if(!out||disposed||!ctx?.createMediaStreamDestination)return;
    const tap=ctx.createMediaStreamDestination();
    out.connect(tap);
    return {track:tap.stream.getAudioTracks()[0],detach(){
      if(!disposed)out.disconnect(tap);
      tap.stream.getTracks().forEach(track=>track.stop());
    }};
  }
  return {unlock,mix,dispose,capture};
}
