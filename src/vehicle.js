import { CAR as C, G, DT, approach, clamp, unit, settings, createWheel } from './spec.js';
import { loadWheels, integrateWheel } from './tires.js';
import { initialGear, roadRPM, powertrain } from './powertrain.js';
import { planBraking } from './assists.js';

const finite = x => Number.isFinite(x) ? x : 0;

function pedalsAndSteering(s, input, assists, road) {
  planBraking(s, road.corners, assists.braking, road.grip ?? 1);
  const brake = Math.max(unit(finite(input.brake)), s.aids.autoBrake);
  const throttle = Math.min(unit(finite(input.throttle)), s.aids.throttleLimit);
  s.brake = approach(s.brake, brake, DT * 14);
  s.throttle = approach(s.throttle, throttle * (1 - s.brake), DT * 11);
  // Speed-sensitive rack travel still permits exceeding front tire peak slip.
  const range = .083 + .375 / (1 + (s.speed / 13) ** 2);
  const target = range * clamp(finite(input.steer), -1, 1);
  s.steerAngle = approach(s.steerAngle, target, DT * (range * 5.8 + .4));
}

function advanceBody(s, fx, fy, torque) {
  // Load transfer follows tire force, not the drag force applied through the CG.
  s.transferX += (fx / C.mass - s.transferX) * (1 - Math.exp(-DT / .052));
  s.transferY += (fy / C.mass - s.transferY) * (1 - Math.exp(-DT / .075));
  const drag = C.drag * s.speed;
  s.ax = (fx - drag * s.u) / C.mass - .016 * G * Math.tanh(s.u);
  s.ay = (fy - drag * s.v) / C.mass;
  const du = s.u + s.ax * DT, dv = s.v + s.ay * DT;
  const dyaw = (s.yawRate + .5 * torque / C.yawInertia * DT) * DT;
  s.yawRate += torque / C.yawInertia * DT;
  // Rotate the velocity into the new body frame without introducing kinetic energy.
  s.u = Math.cos(dyaw) * du + Math.sin(dyaw) * dv;
  s.v = Math.cos(dyaw) * dv - Math.sin(dyaw) * du;
  s.heading += dyaw;
  if (Math.hypot(s.u, s.v) < .025 && Math.abs(s.yawRate) < .015 && !s.throttle &&
      s.wheels.every(w => Math.abs(w.omega) < .25)) {
    s.u = s.v = s.yawRate = s.ax = s.ay = 0;
    for (const w of s.wheels) w.omega = 0;
  }
  const c = Math.cos(s.heading), sn = Math.sin(s.heading);
  s.x += (c * s.u - sn * s.v) * DT;
  s.y += (sn * s.u + c * s.v) * DT;
  s.speed = Math.hypot(s.u, s.v);
  s.distance += s.speed * DT;
  s.time = ++s.tick * DT;
  s.sideslip = Math.atan2(s.v, Math.max(.1, Math.abs(s.u)));
}

export class FormulaCar {
  constructor({ speed = 0, assists = 'standard', brakeBias = C.brakeBias } = {}) {
    this.assists = settings(assists);
    this.setBrakeBias(brakeBias);
    this.reset(speed);
  }

  setAssists(patch) { this.assists = settings(patch, this.assists); }

  setBrakeBias(front) {
    if (!Number.isFinite(front) || front < .45 || front > .7)
      throw RangeError('Brake bias must be a front fraction from 0.45 to 0.70');
    this.brakeBias = front;
  }

  reset(speed = 0) {
    if (!(Number.isFinite(speed) && speed >= 0 && speed <= 110))
      throw RangeError('Initial speed must be 0..110 m/s');
    const gear = initialGear(speed);
    this.state = {
      tick: 0, time: 0, distance: 0, x: 0, y: 0, heading: 0, yawRate: 0,
      speed, u: speed, v: 0, ax: 0, ay: 0, sideslip: 0, transferX: 0, transferY: 0,
      steerAngle: 0, throttle: 0, brake: 0, downforce: C.lift * speed ** 2,
      gear, rpm: Math.max(3500, roadRPM(gear, speed)), shiftRemaining: 0, shiftRejected: false,
      wheels: Array.from({ length: 4 }, (_, i) => createWheel(i, speed)),
      aids: { absActive: false, tcActive: false, autoBrake: 0, targetSpeed: null, throttleLimit: 1 },
    };
    loadWheels(this.state);
    return this.state;
  }

  step(input = {}, road = {}) {
    const s = this.state;
    pedalsAndSteering(s, input, this.assists, road);
    s.downforce = C.lift * Math.max(0, s.u) ** 2;
    loadWheels(s, road.grip);
    powertrain(s, input, this.assists);
    let fx = 0, fy = 0, torque = 0;
    s.aids.absActive = false;
    for (const w of s.wheels) {
      // Partial Ackermann geometry. Contact velocity = CG velocity + yaw cross offset.
      w.steer = w.front ? Math.atan2(Math.tan(s.steerAngle),
        1 - .64 * w.y * Math.tan(s.steerAngle) / C.wheelbase) : 0;
      const c = Math.cos(w.steer), sn = Math.sin(w.steer);
      const u = s.u - s.yawRate * w.y, v = s.v + s.yawRate * w.x;
      const bias = w.front ? this.brakeBias : 1 - this.brakeBias;
      const brake = .5 * C.maxBrakeForce * s.brake * bias * C.radius;
      integrateWheel(w, u * c + v * sn, -u * sn + v * c, w.driveTorque, brake, this.assists.abs);
      s.aids.absActive ||= w.absActive;
      const x = c * w.fx - sn * w.fy, y = sn * w.fx + c * w.fy;
      fx += x;
      fy += y;
      torque += w.x * y - w.y * x;
    }
    advanceBody(s, fx, fy, torque);
    return s;
  }
}