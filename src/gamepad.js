// W3C standard mapping. The chassis uses +left, the browser stick uses +right.
const LB = 4, RB = 5, LT = 6, RT = 7;

function usable(pad) {
  return pad != null && pad.connected !== false && pad.mapping === 'standard'
    && pad.axes?.length > 0 && pad.buttons?.length > RT;
}

function strength(button) {
  const value = button?.value ?? (button?.pressed ? 1 : 0);
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function response(deadzone, exponent) {
  if (!Number.isFinite(deadzone) || deadzone < 0 || deadzone >= 1)
    throw new RangeError('Deadzone must be in [0, 1)');
  if (!Number.isFinite(exponent) || exponent <= 0)
    throw new RangeError('Response exponent must be positive');

  return value => {
    if (!Number.isFinite(value) || Math.abs(value) <= deadzone) return 0;
    const normalized = (Math.min(1, Math.abs(value)) - deadzone) / (1 - deadzone);
    return Math.sign(value) * normalized ** exponent;
  };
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

  constructor({
    steerDeadzone = 0.05, triggerDeadzone = 0.01,
    steerExponent = 1.4, throttleExponent = 1, brakeExponent = 1,
  } = {}) {
    this.#steer = response(steerDeadzone, steerExponent);
    this.#throttle = response(triggerDeadzone, throttleExponent);
    this.#brake = response(triggerDeadzone, brakeExponent);
  }

  /** A null sample clears all inputs. A held paddle must be released on reconnect. */
  read(pad) {
    if (!usable(pad)) {
      this.#index = this.#id = undefined;
      this.#up = this.#down = false;
      return { steer: 0, throttle: 0, brake: 0, upshift: false, downshift: false, connected: false };
    }

    const same = this.#index === pad.index && this.#id === pad.id;
    // Separate make/break thresholds prevent a noisy shoulder button from double shifting.
    const up = strength(pad.buttons[RB]) >= (same && this.#up ? 0.35 : 0.55);
    const down = strength(pad.buttons[LB]) >= (same && this.#down ? 0.35 : 0.55);
    const upshift = same && up && !this.#up && !down;
    const downshift = same && down && !this.#down && !up;
    this.#index = pad.index;
    this.#id = pad.id;
    this.#up = up;
    this.#down = down;

    return {
      steer: this.#steer(-pad.axes[0]),
      throttle: this.#throttle(strength(pad.buttons[RT])),
      brake: this.#brake(strength(pad.buttons[LT])),
      upshift, downshift, connected: true,
    };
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
    const slot = index ?? this.#index;
    return this.read(slot == null ? pads.find(usable) : pads[slot]);
  }
}
