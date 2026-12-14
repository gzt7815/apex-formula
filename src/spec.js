// SI units. Prototype calibration, not measured team data.
export const DT = 1 / 240;
export const G = 9.81;
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const unit = x => clamp(x, 0, 1);
export const approach = (x, target, delta) => x + clamp(target - x, -delta, delta);
export const rackTravel=s=>(.083+.375/(1+(s.speed/13)**2))*(s.rackScale??1);
export const aidLevels={off:'关',trace:'微',light:'弱',medium:'中',full:'强'};

export const CAR = Object.freeze({
  mass: 810, wheelbase: 3.58, frontFraction: .455,
  frontTrack: 1.68, rearTrack: 1.59, height: .30, yawInertia: 1190,
  radius: .36, frontInertia: 1.36, rearInertia: 1.72,
  lift: 3.45, drag: .70, aeroFront: .441, rollFront: .486,
  peakSlip: .112, mu: 1.82, loadSensitivity: .102,
  maxBrakeForce: 36500, brakeBias: .565, power: 710000,
  // Road speeds at 12200 rpm. Gears 2–8 are rounded from the public
  // 2025 Spa pole-lap speed/rpm samples. First gear is an estimate.
  gearKph: Object.freeze([108, 130, 162, 194, 228, 265, 304, 346]),
  shiftRPM: 12200, cutRPM: 12800,
});

export const PRESETS = Object.freeze({
  training: Object.freeze({ stability:'full', braking:'medium', abs:true, traction:'full', gearbox:'auto', drs:true, ers:true }),
  beginner: Object.freeze({ stability:'full', braking: 'full', abs: true, traction: 'full', gearbox: 'auto', drs:true, ers:true }),
  standard: Object.freeze({ stability:'medium', braking: 'off', abs: true, traction: 'medium', gearbox: 'auto', drs:false, ers:true }),
  advanced: Object.freeze({ stability:'off', braking: 'off', abs: false, traction: 'medium', gearbox: 'manual', drs:false, ers:false }),
  manual: Object.freeze({ stability:'off', braking: 'off', abs: false, traction: 'off', gearbox: 'manual', drs:false, ers:false }),
});

export function settings(patch = {}, base = PRESETS.standard) {
  if (typeof patch === 'string') {
    if (!Object.hasOwn(PRESETS, patch)) throw RangeError('Unknown driving preset');
    return PRESETS[patch];
  }
  const next = { ...base, ...patch };
  if (Object.keys(next).some(k => !Object.hasOwn(base, k)) ||
      !['off','medium','full'].includes(next.braking) ||
      !Object.hasOwn(aidLevels,next.traction) ||
      !Object.hasOwn(aidLevels,next.stability) ||
      !['manual','auto'].includes(next.gearbox) ||
      ['abs','drs','ers'].some(key => typeof next[key] !== 'boolean'))
    throw RangeError('Invalid driving aid');
  return Object.freeze(next);
}

// Angles in degrees. Positive toe = toe-in, camber is magnitude of negative camber.
const setupRanges = {
  rideFront:[.035,.015,.08], rideRear:[.055,.025,.12], spring:[1,.5,2], damping:[1,.5,2],
  rollFront:[CAR.rollFront,.30,.7], frontWing:[1,.5,1.6], rearWing:[1,.5,1.6],
  camberFront:[3,0,5], camberRear:[1.8,0,5], toeFront:[0,-.4,.4], toeRear:[0,-.4,.4],
  diffPower:[1,0,2], diffCoast:[1,0,2], engineBrake:[1,0,2], radiator:[1,.2,1.6],
  brakePressure:[1,.5,1.15],
};
export function setupFor(values = {}) {
  for (const key of Object.keys(values))
    if (!Object.hasOwn(setupRanges,key)) throw RangeError('Unknown setup: '+key);
  const setup = {};
  for (const [key,[base,min,max]] of Object.entries(setupRanges)) {
    const value = values[key] ?? base;
    if (!Number.isFinite(value) || value<min || value>max) throw RangeError('Invalid setup: '+key);
    setup[key] = value;
  }
  return Object.freeze(setup);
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
