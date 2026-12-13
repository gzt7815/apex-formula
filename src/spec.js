// SI units. Prototype calibration, not measured team data.
export const DT = 1 / 240;
export const G = 9.81;
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const unit = x => clamp(x, 0, 1);
export const approach = (x, target, delta) => x + clamp(target - x, -delta, delta);

export const CAR = Object.freeze({
  mass: 810, wheelbase: 3.58, frontFraction: .455,
  frontTrack: 1.68, rearTrack: 1.59, height: .30, yawInertia: 1190,
  radius: .36, frontInertia: 1.36, rearInertia: 1.72,
  lift: 3.45, drag: .70, aeroFront: .441, rollFront: .486,
  peakSlip: .112, mu: 1.82, loadSensitivity: .102,
  maxBrakeForce: 36500, brakeBias: .565, power: 710000,
  gearKph: Object.freeze([114, 149, 186, 221, 255, 288, 321, 355]),
  shiftRPM: 12200, cutRPM: 12800,
});

export const PRESETS = Object.freeze({
  beginner: Object.freeze({ braking: 'full', abs: true, traction: 'full', gearbox: 'auto' }),
  standard: Object.freeze({ braking: 'off', abs: true, traction: 'medium', gearbox: 'auto' }),
  advanced: Object.freeze({ braking: 'off', abs: false, traction: 'medium', gearbox: 'manual' }),
  manual: Object.freeze({ braking: 'off', abs: false, traction: 'off', gearbox: 'manual' }),
});

export function settings(patch = {}, base = PRESETS.standard) {
  if (typeof patch === 'string') {
    if (!Object.hasOwn(PRESETS, patch)) throw RangeError('Unknown driving preset');
    return PRESETS[patch];
  }
  const next = { ...base, ...patch };
  if (Object.keys(next).some(k => !Object.hasOwn(base, k)) ||
      !['off','medium','full'].includes(next.braking) ||
      !['off','medium','full'].includes(next.traction) ||
      !['manual','auto'].includes(next.gearbox) || typeof next.abs !== 'boolean')
    throw RangeError('Invalid driving aid');
  return Object.freeze(next);
}

export function createWheel(i, speed) {
  const front = i < 2;
  return {
    front, x: CAR.wheelbase * (front ? 1 - CAR.frontFraction : -CAR.frontFraction),
    y: (i % 2 ? -.5 : .5) * (front ? CAR.frontTrack : CAR.rearTrack),
    inertia: front ? CAR.frontInertia : CAR.rearInertia,
    omega: speed / CAR.radius, rotation: 0, load: 0, grip: 1, capacity: 0,
    slip: 0, angle: 0, steer: 0, fx: 0, fy: 0, usage: 0, demand: 0,
    locked: false, spinning: false, absActive: false, brakeTorque: 0, driveTorque: 0,
  };
}
