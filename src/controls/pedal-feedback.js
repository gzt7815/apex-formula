import {CAR,G,unit} from '../physics/spec.js';

// The tyre solver peaks at demand=1, including the lateral share. Estimate
// where the front axle runs out of longitudinal force at this load, bias,
// brake temperature and setup. This is a light cue on top of the pedal
// curve, not a limiter. A locking inside wheel is felt separately as scrub.
function frontLimit(s,bias){
  let available=0,requested=0;
  for(let i=0;i<2;i++){
    const w=s.wheels[i];
    if(w.grounded)available+=Math.sqrt(Math.max(0,w.capacity**2-(w.fy/1.045)**2));
    requested+=.5*(s.spec??CAR).maxBrakeForce*bias*s.setup.brakePressure*w.brakeEfficiency;
  }
  return requested>0?unit(available/requested):1;
}

// Collect short contacts at the solver rate, then mix a single controller
// frame. Never feed actuator state back into the raw stick or pedal trace.
export class PedalFeedback {
  constructor(){this.clear();}
  clear(){
    this.last=-Infinity;
    this.gear=undefined;
    this.bottomed=false;
    this.weak=this.strong=0;
    this.abs=this.tc=false;
    this.limit=null;
  }
  capture(s,bias){
    const rolling=unit(s.speed/5);
    let weak=0,strong=0;
    const limit=frontLimit(s,bias);
    this.limit=this.limit==null?limit:this.limit+.06*(limit-this.limit);
    for(const w of s.wheels){
      if(!w.grounded)continue;
      const load=Math.sqrt(unit(w.load/(s.loadMass*G*.25)));
      // Ribs are modelled in metres by the circuit, so the same feature
      // passes faster at higher speed. Avoid a buzz on smooth asphalt.
      const bump=unit(Math.abs(w.roadVelocity)*.8);
      if(w.material==='kerb'){
        strong=Math.max(strong,load*(.25+.36*unit(w.roadHeight/.05)+.26*bump));
        weak=Math.max(weak,load*(.1+.27*bump));
      }else if(w.material==='grass'){
        weak=Math.max(weak,load*(.32+.32*bump));
      }else if(w.material==='gravel'){
        strong=Math.max(strong,load*(.35+.4*bump));
        weak=Math.max(weak,load*(.22+.2*bump));
      }
      // The fast motor carries front scrub, the heavy one rear breakaway.
      const slip=Math.abs(w.slip)/CAR.peakSlip;
      const edge=unit((Math.max(slip,w.demand)-.76)/.48);
      const scrub=load*(w.locked?1:w.spinning?.9:.72*edge);
      if(w.front)weak=Math.max(weak,scrub);
      else strong=Math.max(strong,scrub);
      if(!w.front&&w.spinning)weak=Math.max(weak,.42*load);
      this.abs ||= w.absActive;
    }
    this.tc ||= s.aids.tcActive;
    if(this.gear!=null&&s.gear!==this.gear)strong=Math.max(strong,.20);
    if(s.floorContact&&!this.bottomed)strong=Math.max(strong,.24+.18*unit(s.floorLoad/3500));
    this.gear=s.gear;
    this.bottomed=s.floorContact;
    this.weak=Math.max(this.weak,rolling*weak);
    this.strong=Math.max(this.strong,rolling*strong);
  }
  sample(now,profile,pad){
    if(now-this.last<1000/60-.05)return;
    this.last=now;
    const frame={
      weak:this.weak*profile.vibration,strong:this.strong*profile.vibration,
      brakeForce:profile.brakeForce,throttleForce:profile.throttleForce,
      brakeLimit:this.limit??1,
      abs:this.abs&&pad.lt>.01,tc:this.tc&&pad.rt>.01,
    };
    this.weak=this.strong=0;
    this.abs=this.tc=false;
    return frame;
  }
}
