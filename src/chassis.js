import { CAR as base, DT, G, approach, clamp, unit } from './spec.js';

// SI units. Wheel rates, damping and aero coefficients are game calibration.
// Keep the planar solver's equilibrium loads. Integrate only vertical departures
// from that equilibrium: four hubs, sprung heave, nose-up pitch and left-up roll.
const FRONT_RATE = 365000, REAR_RATE = 415000;
const FRONT_HUB = 21, REAR_HUB = 24;
const SUBSTEPS = 2, H = DT / SUBSTEPS;
const speed = v => Number.isFinite(v) ? clamp(v, -100, 100) : 0;

export function initChassis(s) {
  const C=s.spec??base;
  s.suspension = {
    heave: 0, heaveRate: 0, pitch: 0, pitchRate: 0, roll: 0, rollRate: 0,
  };
  s.pitch = s.roll = s.floorLoad = 0;
  s.rideFront = s.setup.rideFront;
  s.rideRear = s.setup.rideRear;
  s.floorContact = false;
  s.floorLoss = 0;
  s.airYaw = s.dirtyAir = s.tow = s.dragY = 0;
  s.dragX = C.drag * s.u * s.u;
  s.cooling = 1;
  s.aeroFront = C.aeroFront;
  s.drs = s.drsAvailable = s.drsButton = s.pilotWing = false;
  s.drsOpening = s.frontOpening = 0;
  for (const w of s.wheels) {
    w.previousRoad = w.roadHeight = 0;
    w.hubHeight = w.hubVelocity = 0;
    w.travel = w.staticTravel = w.springLoad = 0;
    w.grounded = true;
  }
}

function rearFlap(s, input, road, assists) {
  // The ticket was sampled at detection. Re-evaluating the live gap here would
  // wrongly withdraw permission from a driver who already overtook the leader.
  const kind=(s.spec??base).wing;
  const ticket=kind==='active'&&!road.energyMap?.fixedWing||kind==='drs'&&(road.drsEligible??s.drsTicket);
  s.drsAvailable = !s.drsBlocked && road.drsZone === true && ticket === true
    && s.damage.rearWing < .75 && (kind!=='active'||s.damage.frontWing<.75);
  const edge = !!input.drs && !s.drsButton;
  s.drsButton = !!input.drs;
  if (!s.drsAvailable || s.brake > 0 || input.brake > 0) s.drs = s.pilotWing = false;
  else if (assists.drs) {
    // Even with auto-opening enabled, a deliberate press in the zone can
    // request the wing at partial throttle. Never latch a pre-zone tap.
    if(edge && !s.drs)s.pilotWing=true;
    s.drs=(s.pilotWing ? input.throttle>.16 : input.throttle>.75) && Math.abs(s.steerAngle)<.085;
    if(!s.drs)s.pilotWing=false;
  }
  else if (edge) s.drs = !s.drs;
  // Command closes immediately; actual flap travels faster on release.
  s.drsOpening = approach(s.drsOpening, s.drs ? 1 : 0, DT / (s.drs ? .13 : .055));
  s.frontOpening=kind==='active'?s.drsOpening:0;
}

function wake(s, leader) {
  const gap = leader?.gap;
  if (!Number.isFinite(gap) || gap < 0 || s.u <= 0) {
    s.tow = s.dirtyAir = 0;
  } else {
    const offset = Number.isFinite(leader.offset) ? leader.offset : 0;
    const strength = unit(s.u / 30);
    // A narrow, longer momentum deficit lowers drag. The broader turbulent
    // wake disturbs the front wing and floor most at close range.
    s.tow = strength * Math.exp(-gap / 71 - (offset / (1.25 + gap * .009)) ** 2);
    s.dirtyAir = strength * Math.exp(-gap / 32 - (offset / (2.04 + gap * .016)) ** 2);
  }
  s.cooling = (1 - .31 * s.dirtyAir) * (s.relativeDensity??1)**.8;
}

export function updateAero(s, input, road, assists) {
  const C=s.spec??base;
  rearFlap(s, input, road, assists);
  wake(s, road.leader);
  const { setup, damage } = s;
  const u = s.u - speed(road.windX), v = s.v - speed(road.windY);
  const airflow = Math.hypot(u, v);
  const density = s.relativeDensity??1;
  s.airYaw = Math.atan2(v, Math.max(.1, Math.abs(u)));
  const yaw = v * v / (u * u + v * v + 1);
  // Previous-step clearances close the aero/suspension loop without a solve
  // for the current downforce. Reference is the clean, level loaded platform.
  const df = s.rideFront - (.035 - s.downforce * C.aeroFront / (2 * FRONT_RATE));
  const dr = s.rideRear - (.055 - s.downforce * (1 - C.aeroFront) / (2 * REAR_RATE));
  const rake = dr - df;
  const clearance = Math.min(s.rideFront, s.rideRear);
  const stall = unit((.012 - clearance) / .012);
  const platform = clamp(1 - 4.3 * df - 3.4 * dr - 56 * rake * rake, .53, 1.12);
  // Finite separation/reattachment time avoids toggling floor stall every tick
  // as the suspension unloads on very soft, low setups.
  s.floorLoss += (.66 * stall * stall - s.floorLoss) * DT / .026;
  const floor = .54 * platform * (1 - s.floorLoss) * (1 - .73 * damage.floor)
    * (1 - .28 * s.dirtyAir) / (1 + 6 * yaw);
  const front = .21 * setup.frontWing * (1-.41*s.frontOpening) * (1 - .91 * damage.frontWing)
    * (1 - .44 * s.dirtyAir) / (1 + 2 * yaw);
  const rear = .25 * setup.rearWing * (1 - .89 * damage.rearWing)
    * (1 - .47 * s.drsOpening) * (1 - .14 * s.dirtyAir) / (1 + 1.35 * yaw);
  const floorBias = (C.aeroFront - .21) / .54 + clamp(.87 * rake, -.055, .055);
  s.aeroFront = (front + floor * floorBias) / (front + rear + floor);
  s.downforce = density * C.lift * Math.max(0, u) ** 2 * (front + rear + floor);
  const cd = .47 + .14 * setup.frontWing * (1-.5*s.frontOpening) + .39 * setup.rearWing * (1 - .42 * s.drsOpening)
    + .048 * damage.floor + .026 * damage.frontWing + .034 * damage.rearWing;
  s.dragX = density * C.drag * airflow * u * cd * (1 - .24 * s.tow);
  s.dragY = density * C.drag * airflow * v * (1 + 1.4 * yaw);
}

function prepareCorner(s, w) {
  const C=s.spec??base;
  const rate = w.front ? FRONT_RATE : REAR_RATE;
  const damage = unit(w.damage ?? 0);
  w.springRate = rate * s.setup.spring * (1 - .25 * damage);
  w.damperRate = (w.front ? 3900 : 4400) * s.setup.damping * (1 - .56 * damage);
  w.tireRate = (w.front ? 295000 : 325000) * (1 - .32 * damage);
  // Setup heights include the static weight of the car, not aero compression.
  const rest = .5 * s.mass * G * (w.front ? C.frontFraction : 1 - C.frontFraction);
  w.equilibrium = w.load;
  w.staticTravel = (w.load - rest) / w.springRate;
  const road = Number.isFinite(w.roadHeight) ? clamp(w.roadHeight,-.3,.3) : 0;
  w.roadVelocity = clamp((road - w.previousRoad) / DT, -4, 4);
  w.previousRoad = road;
}

function hubStep(b, w) {
  const body = b.heave + w.x * b.pitch + w.y * b.roll;
  const velocity = b.heaveRate + w.x * b.pitchRate + w.y * b.rollRate;
  const compression = w.hubHeight - body;
  const rate = w.hubVelocity - velocity;
  const stop = Math.max(0, compression - .031) + Math.min(0, compression + .041);
  const force = w.springRate * (compression + 2.2 * stop)
    + w.damperRate * (rate < 0 ? 1.16 : .84) * rate;
  w.travel = w.staticTravel + compression;
  w.springLoad = w.equilibrium + force;

  // The tire can push but never pull the track. A detached wheel travels
  // freely until the contact patch reaches the surface again.
  const normal = w.equilibrium + w.tireRate * (w.previousRoad - w.hubHeight);
  w.load = normal <= 0 ? 0 : Math.max(0, normal + 620 * (w.roadVelocity - w.hubVelocity));
  w.grounded = w.load > 0;
  w.hubVelocity += H * (w.load - w.springLoad) / (w.front ? FRONT_HUB : REAR_HUB);
  w.hubHeight += H * w.hubVelocity;
  return force;
}

function floorPad(b, axle, clearance) {
  // A central skid block supports the car when the plank bottoms. Wheel
  // loads then fall as the body rises, rather than adding artificial grip.
  if (clearance >= 0) return 0;
  const rate = b.heaveRate + b.pitchRate * axle.x;
  return clamp(-clearance * 1050000 - rate * 7600, 0, 26000);
}

export function applySuspension(s) {
  const C=s.spec??base;
  const b = s.suspension, w = s.wheels;
  for (let i = 0; i < 4; i++) prepareCorner(s, w[i]);
  const fl = w[0], fr = w[1], rl = w[2], rr = w[3];
  const front = (fl.staticTravel + fr.staticTravel) * .5;
  const rear = (rl.staticTravel + rr.staticTravel) * .5;
  const groundF = .5 * (fl.previousRoad + fr.previousRoad);
  const groundR = .5 * (rl.previousRoad + rr.previousRoad);
  const sprung = s.mass - 2 * (FRONT_HUB + REAR_HUB);

  for (let n = 0; n < SUBSTEPS; n++) {
    s.rideFront = s.setup.rideFront - front + b.heave + fl.x * b.pitch - groundF;
    s.rideRear = s.setup.rideRear - rear + b.heave + rl.x * b.pitch - groundR;
    const padF = floorPad(b, fl, s.rideFront);
    const padR = floorPad(b, rl, s.rideRear);
    s.floorLoad = padF + padR;
    let fz = s.floorLoad, pitch = fl.x * padF + rl.x * padR, roll = 0;
    for (let i = 0; i < 4; i++) {
      const force = hubStep(b, w[i]);
      fz += force;
      pitch += force * w[i].x;
      roll += force * w[i].y;
    }
    b.heaveRate += H * fz / sprung;
    b.pitchRate += H * pitch / (sprung * 1.72);
    b.rollRate += H * roll / (sprung * .38);
    b.heave += H * b.heaveRate;
    b.pitch += H * b.pitchRate;
    b.roll += H * b.rollRate;
  }
  s.pitch = b.pitch + (rear - front) / C.wheelbase;
  s.roll = b.roll + .5 * ((fr.staticTravel - fl.staticTravel) / C.frontTrack
    + (rr.staticTravel - rl.staticTravel) / C.rearTrack);
  s.floorContact = s.rideFront < 0 || s.rideRear < 0;
  s.dragX += .19 * s.floorLoad * Math.tanh(s.u);
}
