// W3C standard mapping. The chassis uses +left, the browser stick uses +right.
const LB = 4, RB = 5, LT = 6, RT = 7;
const DRS = 0, OVERTAKE = 1;

// Shared by the hardware reader, driver profile and settings preview.
// Button navigation and the physical input trace stay on raw axes.
export const stickDefaults=Object.freeze({deadzone:.08,steeringCurve:1.65});
export const stickDeadzones=Object.freeze([.02,.05,.08,.10,.12,.16]);
export const stickCurves=Object.freeze({1:'线性',1.25:'灵敏',1.4:'均衡',1.65:'细腻',1.85:'柔和'});

function usable(pad) {
  return pad != null && pad.connected !== false && pad.mapping === 'standard'
    && pad.axes?.length > 0 && pad.buttons?.length > RT;
}

const axis=value=>Number.isFinite(value)?Math.min(1,Math.max(-1,value)):0;
function strength(button) {
  const value = button?.value ?? (button?.pressed ? 1 : 0);
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function response(deadzone, exponent) {
  if (!Number.isFinite(deadzone) || deadzone < 0 || deadzone >= 1)
    throw new RangeError('Deadzone must be in [0, 1)');
  if (!Number.isFinite(exponent) || exponent <= 0)
    throw new RangeError('Response exponent must be positive');

  return value => scaleAxis(value,deadzone,exponent);
}
function scaleAxis(value,deadzone,exponent){
  if(!Number.isFinite(value)||Math.abs(value)<=deadzone)return 0;
  const normalized=(Math.min(1,Math.abs(value))-deadzone)/(1-deadzone);
  return Math.sign(value)*normalized**exponent;
}
export function stickOutput(value,profile=stickDefaults){
  return scaleAxis(value,profile.deadzone,profile.steeringCurve);
}

/** Read once per input sample. A shift pulse belongs to one physics tick only. */
export class GamepadDriver {
  #steer;
  #throttle;
  #brake;
  #up = false;
  #down = false;
  #index;
  #id;
  #drs = false;
  #blocked = false;
  #device;
  #lastEffect = -Infinity;
  buttons=0;
  edges=0;
  model='';
  visual=null;
  fresh=false;
  unsupported=false;

  constructor({
    steerDeadzone = stickDefaults.deadzone, triggerDeadzone = 0.01,
    steerExponent = stickDefaults.steeringCurve, throttleExponent = 1, brakeExponent = 1,
  } = {}) {
    this.#steer = response(steerDeadzone, steerExponent);
    this.#throttle = response(triggerDeadzone, throttleExponent);
    this.#brake = response(triggerDeadzone, brakeExponent);
  }

  configure({deadzone,steeringCurve}){
    this.#steer=response(deadzone,steeringCurve);
  }

  /** A null sample clears all inputs. A held paddle must be released on reconnect. */
  read(pad) {
    this.fresh=false;
    if (!usable(pad)) {
      this.visual=null;
      this.buttons=this.edges=0;
      this.model='';
      this.#index = this.#id = undefined;
      this.#up = this.#down = this.#drs = this.#blocked = false;
      this.stopFeedback();
      this.#device = undefined;
      return { steer: 0, throttle: 0, brake: 0, upshift: false, downshift: false,
        drs:false, overtake:false, connected: false };
    }

    const same = this.#index === pad.index && this.#id === pad.id;
    this.model=pad.id||'';
    let buttons=0;
    for(let i=0;i<Math.min(17,pad.buttons.length);i++)
      if(strength(pad.buttons[i])>.54) buttons|=1<<i;
    this.edges=same?buttons & ~this.buttons:0;
    this.buttons=buttons;
    this.fresh=!same;
    const v=this.visual??={};
    v.buttons=buttons;
    v.x=axis(pad.axes[0]);v.y=axis(pad.axes[1]);
    v.rx=axis(pad.axes[2]);v.ry=axis(pad.axes[3]);
    v.lt=strength(pad.buttons[LT]);v.rt=strength(pad.buttons[RT]);
    // Separate make/break thresholds prevent a noisy shoulder button from double shifting.
    const up = strength(pad.buttons[RB]) >= (same && this.#up ? 0.35 : 0.55);
    const down = strength(pad.buttons[LB]) >= (same && this.#down ? 0.35 : 0.55);
    const upshift = same && up && !this.#up && !down;
    const downshift = same && down && !this.#down && !up;
    const drsButton = strength(pad.buttons[DRS])>.5;
    const boost = strength(pad.buttons[OVERTAKE])>.5;
    const drs = same && drsButton && !this.#drs;
    if (!same) {
      this.stopFeedback();
      this.#blocked = boost;
    }
    if (!boost) this.#blocked=false;
    this.#drs=drsButton;
    this.#device=pad.vibrationActuator;
    this.#index = pad.index;
    this.#id = pad.id;
    this.#up = up;
    this.#down = down;

    return {
      steer: this.#steer(-pad.axes[0]),
      throttle: this.#throttle(strength(pad.buttons[RT])),
      brake: this.#brake(strength(pad.buttons[LT])),
      upshift, downshift, drs, overtake:boost && !this.#blocked, connected: true,
    };
  }

  // Call once per display frame. Unsupported devices and denied requests are silent.
  feedback(state, gain=1, now=performance.now()) {
    if (!this.#device?.playEffect) return false;
    if (!Number.isFinite(gain) || gain<=0 || globalThis.document?.hidden) {
      this.stopFeedback();
      return false;
    }
    if (now-this.#lastEffect<32 || !state?.haptics) return false;
    const weakMagnitude = Math.min(1,state.haptics.weak*gain);
    const strongMagnitude = Math.min(1,state.haptics.strong*gain);
    if (Math.max(weakMagnitude,strongMagnitude)<.025) return false;
    this.#lastEffect=now;
    try {
      this.#device.playEffect('dual-rumble',{duration:54,weakMagnitude,strongMagnitude})
        ?.catch(()=>{});
      return true;
    } catch { return false; }
  }

  stopFeedback() {
    if (this.#lastEffect===-Infinity) return;
    this.#lastEffect=-Infinity;
    try { this.#device?.reset?.()?.catch(()=>{}); } catch { /* Device disconnected */ }
  }

  /** Keep the active slot while driving. An explicit index selects one controller. */
  poll(index, source = globalThis.navigator) {
    let pads;
    try {
      pads = source?.getGamepads?.() ?? [];
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      return this.read(null);
    }
    this.unsupported=pads.some(p=>p?.connected!==false&&!!p&&!usable(p))&&!pads.some(usable);
    const slot = index ?? this.#index;
    return this.read(slot == null ? pads.find(usable) : pads[slot]);
  }
}
