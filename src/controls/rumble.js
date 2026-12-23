const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;

const quiet=Object.freeze({weak:0,strong:0});

// Only current tyre contact drives the pad. The audio mix carries impacts,
// wheel slip and decaying events that can outlast a change of surface.
export function motorLevels(s,gain){
  const level=unit(s?.speed/5)*unit(gain);
  if(!level||!s.wheels)return quiet;
  let kerbs=0,grass=0;
  for(const wheel of s.wheels){
    if(!wheel?.grounded)continue;
    if(wheel.material==='kerb')kerbs++;
    else if(wheel.material==='grass')grass++;
  }
  if(!kerbs&&!grass)return quiet;
  // Kerbs favour the heavy motor, grass the faster one.
  const weak=grass ? .46+.08*grass : .28+.05*kerbs;
  const strong=kerbs ? .68+.08*kerbs : .12+.04*grass;
  return {weak:level*unit(weak),strong:level*unit(strong)};
}

// Sample every physics tick, not only the last one before the next paint.
// A grounded contact can last less than one browser poll. Give it a short
// attack window so a USB motor can spin up, without retriggering on tarmac.
export class SurfacePulse {
  constructor(){this.clear();}
  clear(){
    this.weak=this.strong=0;
    this.until=-Infinity;this.lastPoll=null;
    this.dirty=this.touched=this.live=false;
    this.duration=96;
  }
  capture(s){
    if(!s.speed)return;
    const {weak,strong}=motorLevels(s,1);
    this.live=!!(weak||strong);
    if(this.live){
      if(!this.dirty)this.weak=this.strong=0;
      this.weak=Math.max(this.weak,weak);
      this.strong=Math.max(this.strong,strong);
      this.dirty=true;
    }
  }
  sample(now){
    const first=this.dirty&&(!this.touched||(this.strong>this.weak)!==this.heavy);
    if(this.dirty)this.heavy=this.strong>this.weak;
    const interval=this.lastPoll==null?0:now-this.lastPoll;
    // Cover the next expected poll only while at least one wheel remains
    // grounded on the verge. A passed-over rib gets just one short pulse.
    // A stalled renderer can leave 500–830 ms between actual pad polls.
    // Bridge that interval only on a wheel that is still in contact.
    // Stop/reset can preempt the effect and an unplugged loop stays finite.
    this.duration=this.dirty&&this.live?Math.max(96,Math.min(1000,Math.ceil(1.2*interval+18))):96;
    this.touched=this.dirty;
    if(this.dirty){
      // Keep one short dropout (a rib lifting a wheel) from stopping
      // and immediately restarting both motors during sustained contact.
      this.until=Math.max(this.until,now+(first?64:28));
      this.dirty=false;
    }else if(now>=this.until)this.clear();
    this.lastPoll=now;
    return this;
  }
}

// Some browsers expose only a single pulse motor. Older implementations
// expose no effects list at all, even when dual-rumble is supported.
function output(pad,pulseOnly=false){
  if(!pad)return;
  const main=pad.vibrationActuator;
  const dual=m=>typeof m?.playEffect==='function'&&
    (!m.effects?.length||m.effects.includes('dual-rumble'));
  if(!pulseOnly&&dual(main))return {motor:main,dual:true};
  const others=pad.hapticActuators;
  if(!pulseOnly){
    const motor=others?.find(dual);
    if(motor)return {motor,dual:true};
  }
  const motor=typeof main?.pulse==='function'?main:others?.find(m=>typeof m?.pulse==='function');
  if(motor)return {motor,dual:false};
}

export class Rumble {
  #pad;
  #motor;
  #pulseOnly=false;
  #sequence=0;
  #last=-Infinity;
  #heavy;
  #retryAt=0;
  #timer;
  #report='ready';

  connect(pad,same){
    if(!same&&this.#pad){
      this.stop();
      this.#pulseOnly=false;
      this.#report='ready';
    }
    this.#pad=pad;
  }

  get status(){
    if(!this.#pad)return 'disconnected';
    if(!output(this.#pad,this.#pulseOnly))return 'unsupported';
    return this.#report;
  }

  drive(s,gain,now,pulse){
    if(!this.#pad)return false;
    const {weak,strong}=globalThis.document?.hidden||!s?.speed ? quiet :
      pulse ? {weak:pulse.weak*unit(gain),strong:pulse.strong*unit(gain)} : motorLevels(s,gain);
    // Stop before rate limiting. A brief return to asphalt must cancel the
    // current effect and invalidate any pending single-motor fallback.
    if(Math.max(weak,strong)<.025){
      if(this.#motor)this.#cut();
      return false;
    }
    // A transition directly from grass to a kerb (or vice versa) must
    // reach the other motor even inside the steady-surface refresh limit.
    const heavy=strong>weak;
    if(now<this.#retryAt||(now-this.#last<55&&heavy===this.#heavy)||pulse&&!pulse.touched)return false;
    this.#heavy=heavy;
    this.#last=now;
    return this.#send(weak,strong,pulse?.duration??96,now,false);
  }

  test(gain){
    if(!unit(gain)||!this.#pad||globalThis.document?.hidden||this.#report==='testing')return false;
    this.stop();
    this.#pulseOnly=false;
    this.#report='testing';
    this.#timer=setTimeout(()=>{this.stop();this.#report='timeout';},1400);
    return this.#send(.84*unit(gain),unit(gain),440,performance.now(),true);
  }

  #send(weak,strong,duration,now,testing){
    const seq=++this.#sequence;
    const target=output(this.#pad,this.#pulseOnly);
    const finish=status=>{
      if(seq!==this.#sequence)return;
      clearTimeout(this.#timer);
      this.#report=status;
      if(status==='failed'||status==='unsupported')this.#retryAt=now+2000;
    };
    if(!target){finish('unsupported');return false;}
    const {motor,dual}=target;
    this.#motor=motor;
    const rejected=()=>{
      if(seq!==this.#sequence)return false;
      if(dual&&output(this.#pad,true)){
        this.#pulseOnly=true;
        return this.#send(weak,strong,duration,now,testing);
      }
      finish('failed');
      return false;
    };
    try{
      const result=dual?motor.playEffect('dual-rumble',{startDelay:0,duration,
        weakMagnitude:weak,strongMagnitude:strong}):motor.pulse(Math.max(weak,strong),duration);
      Promise.resolve(result).then(value=>{
        if(seq!==this.#sequence)return;
        if(value===false)return rejected();
        if(!testing)return finish('ready');
        finish(value==='complete'||value===true?'complete':value==='preempted'?'interrupted':'sent');
      },rejected);
      return true;
    }catch{return rejected();}
  }

  stop(){
    this.#retryAt=0;
    this.#cut();
  }

  #cut(){
    this.#last=-Infinity;
    if(this.#report==='testing')this.#report='interrupted';
    clearTimeout(this.#timer);
    ++this.#sequence;
    const motor=this.#motor;
    this.#motor=null;
    if(!motor)return;
    try{
      const result=motor.reset ? motor.reset() : motor.pulse ? motor.pulse(0,0)
        : motor.playEffect('dual-rumble',{startDelay:0,duration:0,weakMagnitude:0,strongMagnitude:0});
      result?.catch?.(()=>{});
    }catch{ /* Device disconnected. Pending effects are finite. */ }
  }
}
