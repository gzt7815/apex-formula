import {motorLevels} from './rumble.js';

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
