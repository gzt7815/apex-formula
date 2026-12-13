import { CAR as C, G, unit, clamp } from './spec.js';
import { peakForce } from './tires.js';

// Estimate corner entry speed from the predicted lateral grip, including
// speed-dependent downforce. Radius is the magnitude, in metres.
export function entrySpeed(radius, grip = 1) {
  let lo = 0, hi = 110;
  for (let i = 0; i < 16; i++) {
    const v = (lo + hi) / 2;
    const perWheel = (C.mass * G + C.lift * v * v) / 4;
    const available = .82 * 4 * peakForce(perWheel, grip) / C.mass;
    if (v * v <= radius * available) lo = v;
    else hi = v;
  }
  return lo;
}

// The future track supplies distance to entry, then zero through the corner.
// No preview means no autonomous pedal commands. No steering or velocity edits.
export function planBraking(state, corners, level, roadGrip) {
  const out = state.aids;
  out.autoBrake = 0;
  out.targetSpeed = null;
  out.throttleLimit = 1;
  if (level === 'off' || !corners?.length || state.u < 0) return;
  const sampled = Array.isArray(roadGrip) || ArrayBuffer.isView(roadGrip)
    ? Math.min(...roadGrip) : roadGrip;
  const surface = Number.isFinite(sampled) ? clamp(sampled, 0, 1.5) : 1;
  const decel = Math.max(.05, surface) * 12.5;
  let limit = Infinity, feedForward = 0;
  for (const c of corners) {
    if (!Number.isFinite(c.radius) || c.radius <= 0 ||
        !Number.isFinite(c.distance) || c.distance < 0) continue;
    const grip = Number.isFinite(c.grip) ? clamp(c.grip, 0, 1.5) : surface;
    const target = entrySpeed(c.radius, grip);
    const remaining = Math.max(0, c.distance - state.speed * .23);
    const allowed = Math.sqrt(target ** 2 + 2 * decel * remaining);
    if (allowed < limit) {
      limit = allowed;
      feedForward = remaining > 0 ? decel : 0;
    }
  }
  if (!Number.isFinite(limit)) return;
  const error = state.speed - limit;
  const strength = level === 'full' ? 1 : .57;
  out.targetSpeed = limit;
  out.throttleLimit = 1 - strength * unit((error + 2.6) / 2.5);
  const desired = feedForward * unit((error + 1.2) / 1.2) + Math.max(0, 4 * error);
  const coast = C.drag * state.speed ** 2 / C.mass + 1.3;
  out.autoBrake = strength * unit((desired - coast) * C.mass / C.maxBrakeForce);
}

// Torque is constrained, never the car's actual slip, yaw or speed.
// Full TC reserves more sideways grip and intervenes sooner than medium TC.
export function limitDrive(s, requested, level) {
  const a = s.wheels[2], b = s.wheels[3];
  if (level === 'off' || requested <= 0) return requested;
  const full = level === 'full';
  const slip = Math.max(a.slip, b.slip);
  const lateral = Math.max(Math.abs(a.angle), Math.abs(b.angle));
  const reserve = Math.sqrt(1 - Math.min(.96, (lateral * (full ? 11 : 8)) ** 2));
  const surplus = full ? .035 : .13;
  const error = slip - (full ? .084 : .149);
  const limit = (a.capacity + b.capacity) * C.radius * Math.max(0,
    (reserve + surplus) - Math.max(0, error) * (full ? 6.0 : 4.1));
  return Math.min(requested, limit);
}