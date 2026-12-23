import { CAR as base, G, unit, clamp, rackTravel } from './spec.js';
import { peakForce } from './tires.js';

// Driver aid for combined braking and steering. Use the velocity of the
// rear contact patches to unwind lock before the chassis rotates too far.
// There is no reference to the course, no direct yaw force or pose edit.
export function stabilize(s,request,level,driverBrake) {
  const a=s.aids;
  a.rearBrake=1;
  a.stabilizing=false;
  if(level==='off' || s.u<5) return request;
  const full=level==='full';
  const [,,rl,rr]=s.wheels;
  const slip=.5*(rl.angle+rr.angle);
  const lateral=Math.abs(slip);
  // Very late steering corrections can prolong a slide. Trade a little
  // rear brake force for cornering capacity before the slide develops.
  const gain=full?1:level==='medium'?.56:level==='light'?.36:.24;
  const rack=rackTravel(s);
  const brake=unit(Math.max(s.brake,driverBrake)*3);
  const speed=unit((s.u-5)/9);
  const overlap=brake*unit(Math.max(Math.abs(request)*rack,Math.abs(s.steerAngle))/.04)*speed;
  const rear=unit((lateral-(full?.041:.054))/.052)*speed;
  if(overlap===0 && rear===0) return request;
  // The rear axle is unloaded on the brakes. Trade some rear retardation
  // for side force. Front brakes still do their normal work.
  const loss=Math.max(rear,unit((-Math.min(rl.slip,rr.slip)-.035)/.08));
  a.rearBrake=1-gain*unit(.44*overlap+.55*loss*brake+.24*rear);
  const reserve=1-.31*brake;
  const lock=Math.atan((s.spec??base).wheelbase*(16+.0029*s.u*s.u)*reserve/(s.u*s.u+45))+.011;
  let target=request*rack;
  if(target*slip>=0 || lateral<.025){
    const limit=clamp(target,-lock,lock);
    target+=(limit-target)*overlap*gain;
  }
  const unwind=gain*rear*clamp(slip*1.36,-.17,.17);
  // Leave deliberate opposite lock in the player's hands.
  if(request*slip>=0 || Math.abs(target)<Math.abs(unwind))
    target-=unwind*(request*slip<0?1-Math.abs(target/unwind):1);
  a.stabilizing=a.rearBrake<.88 || Math.abs(target-request*rack)>.005;
  return clamp(target/rack,-1,1);
}

// Estimate corner entry speed from the predicted lateral grip, including
// speed-dependent downforce. Radius is the magnitude, in metres.
export function entrySpeed(radius, grip = 1, density = 1,C=base) {
  let lo = 0, hi = 110;
  for (let i = 0; i < 16; i++) {
    const v = (lo + hi) / 2;
    const perWheel = (C.mass * G + C.lift * density * v * v) / 4;
    const available = .82 * 4 * peakForce(perWheel,grip,C) / C.mass;
    if (v * v <= radius * available) lo = v;
    else hi = v;
  }
  return lo;
}

// The future track supplies distance to entry, then zero through the corner.
// No preview means no autonomous pedal commands. No steering or velocity edits.
export function planBraking(state, corners, level, roadGrip, trafficSpeed=Infinity) {
  const C=state.spec??base;
  const out = state.aids;
  out.autoBrake = 0;
  out.targetSpeed = null;
  out.throttleLimit = 1;
  out.traffic = false;
  if (level === 'off' || state.u < 0) return;
  const sampled = Array.isArray(roadGrip) || ArrayBuffer.isView(roadGrip)
    ? Math.min(...roadGrip) : roadGrip;
  const surface = Number.isFinite(sampled) ? clamp(sampled, 0, 1.5) : 1;
  const decel = Math.max(.05, surface) * 12.5;
  let limit = Infinity, feedForward = 0;
  for (const c of corners??[]) {
    if (!Number.isFinite(c.radius) || c.radius <= 0 ||
        !Number.isFinite(c.distance) || c.distance < 0) continue;
    const grip = Number.isFinite(c.grip) ? clamp(c.grip, 0, 1.5) : surface;
    const target = entrySpeed(c.radius,grip,state.relativeDensity,C);
    const remaining = Math.max(0, c.distance - state.speed * .23);
    const allowed = Math.sqrt(target ** 2 + 2 * decel * remaining);
    if (allowed < limit) {
      limit = allowed;
      feedForward = remaining > 0 ? decel : 0;
    }
  }
  if (Number.isFinite(trafficSpeed) && trafficSpeed>=0 && trafficSpeed<limit) {
    limit=trafficSpeed;
    feedForward=0;
    out.traffic=state.speed>limit+1.4;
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
  const gain=full?1:level==='medium'?.65:level==='light'?.35:.13;
  const reserve = Math.sqrt(1 - Math.min(.96, (lateral * (5+6*gain)) ** 2));
  const surplus = .32-.285*gain;
  const error = slip - (.27-.186*gain);
  const limit = (a.capacity + b.capacity) * (s.spec??base).radius * Math.max(0,
    (reserve + surplus) - Math.max(0, error) * (2+4*gain));
  return Math.min(requested, limit);
}
