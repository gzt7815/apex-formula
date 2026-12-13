import { CAR as C, DT, unit, clamp } from './spec.js';
import { limitDrive } from './assists.js';

export const roadRPM = (gear, speed) => C.shiftRPM * speed * 3.6 / C.gearKph[gear - 1];
export function initialGear(speed) {
  let gear = 1;
  while (gear < 8 && roadRPM(gear, speed) >= C.shiftRPM) gear++;
  return gear;
}

export function powertrain(s, controls, aids) {
  const rolling = Math.max(0, s.u);
  const left = s.wheels[2], right = s.wheels[3];
  const drivenSpeed = Math.max(0, .5 * C.radius * (left.omega + right.omega));
  // Wheel spin alone should not cause a run of upshifts, or lockup a run of downshifts.
  const shiftSpeed = Math.min(drivenSpeed, rolling * 1.045);
  s.shiftRemaining = Math.max(0, s.shiftRemaining - DT);
  s.shiftRejected = false;
  if (!s.shiftRemaining) {
    const auto = aids.gearbox === 'auto';
    const up = auto ? roadRPM(s.gear, shiftSpeed) >= C.shiftRPM : controls.upshift;
    const down = auto ? s.gear > 1 && roadRPM(s.gear - 1, rolling) < 10500 : controls.downshift;
    if (!!up !== !!down) {
      const to = s.gear + (up ? 1 : -1);
      if (to >= 1 && to <= 8 && (up || roadRPM(to, Math.max(drivenSpeed, rolling)) < C.cutRPM)) {
        s.gear = to;
        s.shiftRemaining = .082;
      } else s.shiftRejected = true;
    }
  }
  // Clutch slip at launch; bounded torque map with a power plateau and soft limiter.
  const rpm = roadRPM(s.gear, drivenSpeed);
  s.rpm = Math.max(3500 + 3300 * s.throttle, rpm);
  const ratio = C.shiftRPM / C.gearKph[s.gear - 1] * 3.6;
  const vmax = C.gearKph[s.gear - 1] / 3.6;
  const force = Math.min(18500 * C.gearKph[0] / C.gearKph[s.gear - 1],
    C.power / Math.max(drivenSpeed, vmax * .5));
  const cut = unit((C.cutRPM - rpm) / 420);
  const request = force * C.radius * s.throttle * cut * (s.shiftRemaining > .04 ? .18 : 1);
  const drive = limitDrive(s, request, aids.traction);
  s.aids.tcActive = drive < request - 1;
  // Disengage at low driven-wheel speed. Engine braking cannot drive a locked
  // wheel backwards; ABS can request a further reduction on a slippery surface.
  const clutch = Math.min(1, rolling / 6, drivenSpeed / 6);
  const relief = aids.abs && s.brake > 0
    ? unit((Math.min(left.slip, right.slip) + .18) / .08) : 1;
  const coast = (1 - s.throttle) * clutch * ratio * 2.1 * relief;
  const torque = drive - coast;
  // Viscous limited-slip coupling transfers torque from the faster wheel.
  const coupling = clamp((left.omega - right.omega) * (9 + drive * .0025),
    -100 - drive * .27, 100 + drive * .27);
  left.driveTorque = torque * .5 - coupling;
  right.driveTorque = torque * .5 + coupling;
}