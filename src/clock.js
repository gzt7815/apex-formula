import { DT } from './spec.js';

// A frame supplies a held gamepad sample, or a deterministic tick-indexed replay.
// A paddle edge survives frames shorter than one tick, without repeating at low FPS.
export class PhysicsClock {
  constructor(car) {
    this.car = car;
    this.reset();
  }
  reset() {
    this.remainder = this.dropped = 0;
    this.downEdges=0;
    this.pendingUp = this.pendingDown = this.pendingDrs = false;
  }
  advance(seconds, controls = {}, road = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid frame duration');
    const replay = typeof controls === 'function';
    if (replay || controls.connected === false) {
      this.pendingUp = this.pendingDown = this.pendingDrs = false;
      this.downEdges=0;
    }
    else {
      this.pendingDrs ||= !!controls.drs;
      this.pendingUp ||= !!controls.upshift;
      if(controls.upshift)this.downEdges=0;
      if(controls.downshift && !controls.upshift)this.downEdges=Math.min(7,this.downEdges+1);
      this.pendingDown=this.downEdges>0;
    }
    // Do not simulate a long background-tab interruption with stale pedal positions.
    const dt = Math.min(.1, seconds);
    this.dropped += seconds - dt;
    this.remainder += dt;
    const ticks = Math.floor((this.remainder + 1e-12) / DT);
    this.remainder = Math.max(0, this.remainder - ticks * DT);
    const sample = replay ? null : { ...controls, upshift: this.pendingUp, downshift: this.pendingDown, drs:this.pendingDrs };
    for (let i = 0; i < ticks; i++) {
      const s = this.car.state;
      const input = replay ? controls(s.tick) : sample;
      this.car.step(input, typeof road === 'function' ? road(s) : road);
      this.onStep?.(this.car);
      this.pendingUp = this.pendingDrs = false;
      if(this.downEdges)this.downEdges--;
      this.pendingDown=this.downEdges>0;
      if(sample){
        sample.upshift=sample.drs=false;
        sample.downshift=this.pendingDown;
      }
    }
    return ticks;
  }
}
