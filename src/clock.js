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
    this.pendingUp = this.pendingDown = this.pendingDrs = false;
  }
  advance(seconds, controls = {}, road = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid frame duration');
    const replay = typeof controls === 'function';
    if (replay || controls.connected === false) this.pendingUp = this.pendingDown = this.pendingDrs = false;
    else {
      this.pendingDrs ||= !!controls.drs;
      this.pendingUp ||= !!controls.upshift;
      this.pendingDown ||= !!controls.downshift;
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
      this.pendingUp = this.pendingDown = this.pendingDrs = false;
      if (sample) sample.upshift = sample.downshift = sample.drs = false;
    }
    return ticks;
  }
}
