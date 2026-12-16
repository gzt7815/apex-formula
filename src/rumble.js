const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;

// Keep the engine and shift cues out of the tyre/contact channels used by
// the audio mixer. A steady straight should feel lighter than losing grip.
export function motorLevels(s,gain,shift=false){
  const roll=unit(s.speed/5),power=unit(s.throttle)*unit((s.rpm-3200)/9000);
  const corner=unit((Math.abs(s.yawRate)*s.speed-3)/29);
  // An impact can stop the car within one physics step. Let the impulse
  // reach both motors even if rolling tyre noise is already zero.
  const braking=unit(s.brake),hit=unit(s.impactPulse*1.5);
  const weak=Math.max(unit(s.haptics.weak)*1.25,
    roll*(.18*unit(s.throttle)+.12*power+.17*corner),roll*.24*braking,.75*hit);
  const strong=Math.max(unit(s.haptics.strong)*1.35,hit,roll*.4*braking,
    roll*(.11*power+.12*corner),shift?roll*.78:0);
  return {weak:unit(weak)*unit(gain),strong:unit(strong)*unit(gain)};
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
  #retryAt=0;
  #gear;
  #weak=0;
  #strong=0;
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

  // Multiple input polls can share an actuator update. Keep the strongest
  // short event between submissions, even when a longer frame skips a cut.
  drive(s,gain,now){
    if(!this.#pad)return false;
    if(!unit(gain)||globalThis.document?.hidden||!s?.haptics){
      this.stop();
      return false;
    }
    if(now<this.#retryAt)return false;
    const shifted=s.shiftRemaining>0||this.#gear!=null&&this.#gear!==s.gear;
    this.#gear=s.gear;
    const {weak,strong}=motorLevels(s,gain,shifted);
    this.#strong=Math.max(this.#strong,strong);
    this.#weak=Math.max(this.#weak,weak);
    if(now-this.#last<44||Math.max(this.#weak,this.#strong)<.025)return false;
    const w=this.#weak,h=this.#strong;
    this.#weak=this.#strong=0;
    this.#last=now;
    return this.#send(w,h,h>.45*gain?128:86,now,false);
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
    this.#last=-Infinity;
    this.#retryAt=this.#weak=this.#strong=0;
    this.#gear=undefined;
    if(this.#report==='testing')this.#report='interrupted';
    clearTimeout(this.#timer);
    ++this.#sequence;
    const motor=this.#motor;
    this.#motor=null;
    if(!motor)return;
    try{
      const result=motor.reset?motor.reset():motor.pulse?.(0,0);
      result?.catch?.(()=>{});
    }catch{ /* Device disconnected. Pending effects are finite. */ }
  }
}
