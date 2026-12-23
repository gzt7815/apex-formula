import { CAR, G, DT, clamp, REAR_PEAK_RATIO } from './spec.js';
import { applySuspension } from './chassis.js';
import { contactGrip } from './thermal.js';

// Quasi-static pitch/roll with filtered ground forces. Positive ay loads the right.
// Preserve axle totals even when the inside wheel unloads completely.
export function loadWheels(s, grip = 1) {
  const C=s.spec??CAR;
  const mass = s.mass ?? C.mass;
  // Normal gravity and the centripetal component into the banked road.
  // The in-plane component of gravity is handled in advanceBody.
  const bank=s.bank||0;
  const normal=G*Math.cos(bank)*Math.cos(s.grade||0)+s.u*s.yawRate*Math.sin(bank);
  const weight=mass*clamp(normal,G*.5,G*1.65);
  const total = weight + s.downforce;
  const rollFront = s.setup?.rollFront ?? C.rollFront;
  const front = clamp(weight * C.frontFraction - mass*s.transferX * C.height / C.wheelbase
    + s.downforce * (s.aeroFront ?? C.aeroFront), 0, total);
  for (let i = 0; i < 4; i++) {
    const w = s.wheels[i];
    const axle = w.front ? front : total - front;
    const share = w.front ? rollFront : 1 - rollFront;
    const transfer = mass * C.height * s.transferY * share / (2 * w.y);
    w.load = clamp(axle * .5 - transfer, 0, axle);
    const surface = typeof grip === 'number' ? grip : grip?.[i];
    w.grip = Number.isFinite(surface) ? clamp(surface, 0, 1.5) : 1;
  }
  if (s.suspension) applySuspension(s);
  for (let i = 0; i < 4; i++) {
    const w = s.wheels[i];
    const tireGrip = s.compound ? contactGrip(s, w) : 1;
    w.capacity = peakForce(w.load, w.grip * tireGrip,C) * (w.front ? .99 : 1.012);
  }
}

export function peakForce(load, grip,C=CAR) {
  return load * grip * C.mu * (Math.max(600, load) / 2200) ** (-C.loadSensitivity);
}

// Combined-slip brush approximation. q=1 at the peak; sliding dissipates
// energy but offers less force. Both axes share one elliptical force budget.
export function envelope(q) {
  return q < 1 ? q * (2 - q) : .74 + .26 / (1 + .52 * (q - 1) ** 2);
}

export function tireForces(w, slip, sideRatio) {
  const kx = slip / CAR.peakSlip;
  const ky = sideRatio / (w.front ? .110 : REAR_PEAK_RATIO);
  const q = Math.sqrt(kx * kx + ky * ky);
  const scale = q > 0 ? w.capacity * envelope(q) / q : 0;
  w.fx = kx * scale;
  w.fy = ky * scale * 1.045;
  w.demand = q;
}

// Integrate wheel momentum on shorter substeps where the tire is stiff
// relative to wheel inertia. Brake friction may hold a wheel, never reverse it.
export function integrateWheel(w, vx, vy, drive, brake, abs) {
  const r=w.radius??CAR.radius;
  const base = Math.max(3.5, Math.abs(vx));
  const lateral = -vy / base;
  const gain = 2 * w.capacity * r * r / (w.inertia * base * CAR.peakSlip);
  const n = Math.max(2, Math.ceil(gain * DT / .85));
  const h = DT / (n * w.inertia);
  const absEnabled = abs && brake > 0 && Math.abs(vx) > 2;
  const cornerCost = Math.min(.86, Math.abs(lateral) * 6);
  const target = .099 * (1 - .55 * cornerCost);
  let sumX = 0, sumY = 0, sumTorque = 0, slipPower = 0, brakePower = 0;
  for (let j = 0; j < n; j++) {
    const slip = (r * w.omega - vx) / base;
    tireForces(w, slip, lateral);
    let applied = brake;
    if (absEnabled) {
      // Pressure controller targets slip; extra cornering demands reserve lateral grip.
      const error = target + slip * Math.sign(vx);
      const limit = w.capacity * r * Math.max(0, 1 - .54 * cornerCost ** 2 + 4.5 * error);
      // Account for residual driveline braking before adding hydraulic pressure.
      const dragTorque = Math.max(0, -drive * Math.sign(vx));
      applied = Math.min(brake, Math.max(0, limit - dragTorque));
    }
    // Contact-patch dissipation is distinct from work done on a rotating disc.
    // A locked tyre scrubs the road while its stationary disc no longer heats.
    slipPower += Math.max(0, w.fx * slip * base - w.fy * vy);
    const omega = w.omega;
    const free = omega + (drive - w.fx * r) * h;
    w.omega = Math.sign(free) * Math.max(0, Math.abs(free) - applied * h);
    sumX += w.fx;
    sumY += w.fy;
    const actual = Math.min(applied, Math.abs(free) / h);
    sumTorque += actual;
    brakePower += actual * .5 * (Math.abs(omega) + Math.abs(w.omega));
  }
  w.fx = sumX / n;
  w.fy = sumY / n;
  w.usage = w.capacity ? Math.hypot(w.fx, w.fy / 1.045) / w.capacity : 0;
  w.slip = (w.omega * r - vx) / base;
  w.angle = Math.atan(lateral);
  w.rotation += w.omega * DT;
  w.locked = Math.abs(vx) > 2 && Math.abs(r * w.omega) < .1 * Math.abs(vx);
  w.spinning = !w.front && w.slip > .15 && w.omega * r > 2;
  w.driveTorque = drive;
  w.brakeTorque = sumTorque / n;
  w.slipPower = slipPower / n;
  w.brakePower = brakePower / n;
  w.absActive = absEnabled && w.brakeTorque < brake * .995;
}
