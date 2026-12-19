import { CAR as C, DT, unit, clamp } from './spec.js';
import { limitDrive } from './assists.js';

// 2025 FIA Technical Regulations 5.2 / 5.3. The counters measure energy at
// the store. Exhaust recovery is separate from the per-lap MGU-K allowance.
const STORE = 4e6, OUT_PER_LAP = 4e6, IN_PER_LAP = 2e6;
const K_WATTS = 120000, K_NM = 200, RAD_PER_RPM = Math.PI / 30;
const K_EFF = .95, FUEL_J_PER_KG = 43e6, ICE_EFF = .47;

function checked(value, lo, hi, name) {
  if (!Number.isFinite(value) || value < lo || value > hi)
    throw RangeError(name + ' must be in ' + lo + '..' + hi);
  return value;
}

export function initPower(s, { fuel=10, charge=1, engineTemp=92 } = {}) {
  s.fuel = checked(fuel, 0, 110, 'fuel (kg)');
  s.mass = s.loadMass = 800 + s.fuel;
  s.engineTemp = checked(engineTemp, -40, 200, 'engineTemp (C)');
  s.engineDerate = 1;
  s.fuelFlow = s.enginePower = 0;
  s.charge = checked(charge, 0, 1, 'charge');
  s.ersMode = 'off';
  s.ersLap = s.lap;
  s.ersIn = s.ersOut = s.ersExhaustLap = 0;
  s.ersPower = s.exhaustRecovery = 0;
  s.ersUnlocked = s.speed > 0;
  s.engineBrakeTorque = s.diffTorque = 0;
  s.downshiftAge=10;
  s.shiftBusy=false;
  s.downQueue=[];
  for (const w of s.wheels) {
    w.frictionTorque = w.regenTorque = 0;
  }
}

// Manual commands override the automatic strategy. At low charge the
// automatic map leaves a reserve available for a deliberate pass.
function deployment(s, controls, automatic) {
  s.ersMode = 'off';
  if (s.speed >= 100 / 3.6) s.ersUnlocked = true;
  if (!s.ersUnlocked || s.throttle < .32 || s.brake > .02 || !s.fuel ||
      s.damage.engine >= 1 || s.damage.gearbox >= 1) return 0;
  const mode = controls.overtake ? 'overtake' : controls.ers;
  if (mode === 'overtake' || mode === 'hotlap' || mode === 'medium') {
    s.ersMode = mode;
    return mode === 'overtake' ? 1 : mode === 'hotlap' ? .88 : .56;
  }
  if (!automatic || mode === 'off' || s.charge <= .15) return 0;
  // Spend the limited per-lap allowance earlier on each acceleration.
  // At the top of a long straight it buys less time. Manual overtake
  // remains available at any speed allowed by the electrical system.
  const taper = unit((88.5 - s.speed) / 16);
  if (taper > 0) s.ersMode = 'medium';
  return .90 * taper * unit((s.charge - .15) / .22) * unit((s.throttle - .32) / .52);
}

// Calibrated lumped coolant model. Air starvation in traffic and the
// radiator setting change heat rejection. Cooling restores thermal power
// headroom, but cannot repair wear sustained above the damage threshold.
function thermal(s) {
  const thermostat = .12 + .88 * unit((s.engineTemp - 76) / 19);
  const air = (.007 + .034 * unit(s.speed / 80) * s.cooling) * s.setup.radiator;
  const rejection = air * thermostat * (s.engineTemp - s.airTemp);
  const waste = s.fuelFlow * FUEL_J_PER_KG - s.enginePower - s.exhaustRecovery;
  s.engineTemp += DT * (Math.max(0, waste) / 210000 - rejection);
  s.damage.engine = unit(s.damage.engine + DT * .048 * unit((s.engineTemp - 130) / 22));
}

export const roadRPM = (gear, speed) => C.shiftRPM * speed * 3.6 / C.gearKph[gear - 1];
// Hold second in slow corners instead of dropping to first at the apex.
// A manual paddle still uses the true rev limit as its only rpm guard.
export const autoDownRPM=lowerGear=>lowerGear===1?7350:10500;

export function initialGear(speed) {
  let gear = 1;
  while (gear < 8 && roadRPM(gear, speed) >= C.shiftRPM) gear++;
  return gear;
}

export function selectGear(s,up,down,speed,stationary=false) {
  s.shiftRejected=false;
  if(!!up===!!down || s.damage.gearbox>=1) return;
  const to=s.gear+(up?1:-1);
  if(to<1 || to>8 || (!up && roadRPM(to,speed)>=C.cutRPM)) {
    s.shiftRejected=true;
    return;
  }
  s.gear=to;
  if(down && !stationary) s.downshiftAge=0;
  if(!stationary) s.shiftRemaining=(down?.047:.082)*(1+.85*s.damage.gearbox);
}

export function powertrain(s, controls, aids) {
  s.loadMass = s.mass;
  if (s.lap > s.ersLap) {
    s.ersLap = s.lap;
    s.ersIn = s.ersOut = s.ersExhaustLap = 0;
  }
  const rolling = Math.max(0, s.u);
  const left = s.wheels[2], right = s.wheels[3];
  const drivenSpeed = Math.max(0, .5 * C.radius * (left.omega + right.omega));
  // Wheel spin alone should not cause a run of upshifts, or lockup a run of downshifts.
  const shiftSpeed = Math.min(drivenSpeed, rolling * 1.045);
  s.shiftRemaining = Math.max(0, s.shiftRemaining - DT);
  s.downshiftAge=Math.min(10,s.downshiftAge+DT);
  const auto=aids.gearbox==='auto',queue=s.downQueue;
  if(auto || controls.upshift || s.damage.gearbox>=1)queue.length=0;
  while(queue.length && queue[0]<s.time)queue.shift();
  // Preserve individual taps across the short clutch cut. Each request
  // expires independently. Never hold an unsafe shift for later throttle.
  if(!auto && controls.downshift && !controls.upshift && s.damage.gearbox<1 &&
      queue.length<Math.max(1,s.gear-1))queue.push(s.time+.34);
  s.shiftBusy=!!s.shiftRemaining && !!controls.upshift;
  s.shiftRejected = false;
  if (!s.shiftRemaining && s.damage.gearbox < 1) {
    const up = auto ? roadRPM(s.gear, shiftSpeed) >= C.shiftRPM : controls.upshift && !controls.downshift;
    const down = auto ? s.gear > 1 && roadRPM(s.gear - 1, rolling) < autoDownRPM(s.gear-1) : queue.length>0;
    const reference=Math.max(drivenSpeed,rolling);
    const wait=!auto && down && s.gear>1 && roadRPM(s.gear-1,reference)>=C.cutRPM &&
      (controls.brake>.04 || s.aids.autoBrake>.04) && queue[0]-s.time>DT;
    if(!wait) {
      selectGear(s,up,down,reference);
      if(!auto && down){
        queue.shift();
        if(s.shiftRejected || s.gear===1)queue.length=0;
      }
    }
  }
  // The crank can outrun the rear axle during launch. Fuel pays for clutch
  // slip as well as useful work. Limit both to what is left in the tank.
  const rpm = roadRPM(s.gear, drivenSpeed);
  s.rpm = Math.max(3500 + 3300 * s.throttle, rpm);
  const ratio = C.shiftRPM / C.gearKph[s.gear - 1] * 3.6;
  const reduction = ratio * RAD_PER_RPM * C.radius;
  const crank = s.rpm * RAD_PER_RPM;
  const axle = drivenSpeed / C.radius;
  const cut = unit((C.cutRPM - rpm) / 420);
  const throttle = s.throttle * cut * (s.shiftRemaining > .04 ? .18 : 1);
  const transmission = 1 - s.damage.gearbox;
  const supply = Math.min(s.fuel / DT, Math.min(100, .009 * s.rpm + 5.5) / 3600);
  const idle = s.damage.engine < 1 && (rpm < 3500 || s.throttle > 0)
    ? Math.min(.00045, supply) : 0;
  s.engineDerate = (1 - .55 * unit((s.engineTemp - 115) / 29)) * (1 - s.damage.engine);
  const available = Math.min(C.power - K_WATTS, (supply - idle) * FUEL_J_PER_KG * ICE_EFF);
  // Progressive launch torque. Above 7600 rpm allow the turbo engine to
  // reach its fuel-flow ceiling (~552 kW) before the normal upshift.
  // Previously a flat 410 Nm capped it near 524 kW even at 12200 rpm.
  const torqueLimit = 310 + 100 * unit((s.rpm - 6400) / 1800)
    + 67 * unit((s.rpm - 7600) / 2800);
  const ice = Math.min(torqueLimit, available / crank) * throttle * s.engineDerate * reduction;
  const map = deployment(s, controls, aids.ers);
  const energy = s.charge * STORE;
  const allowance = Math.min(energy, OUT_PER_LAP - s.ersOut);
  const electric = Math.min(
    K_NM * reduction * throttle * map,
    K_WATTS * throttle * map / Math.max(1, axle),
    allowance * K_EFF / (DT * Math.max(1, axle))
  ) * unit((drivenSpeed - 4) / 8);
  const request = (ice + electric) * transmission;
  const drive = limitDrive(s, request, aids.traction);
  s.aids.tcActive = drive < request - 1;
  // Charge only the torque actually delivered after TC and the gear cut.
  const delivered = request > 0 ? drive / request * transmission : 0;
  s.enginePower = ice * delivered * crank / reduction;
  s.fuelFlow = Math.min(supply, idle + s.enginePower / (FUEL_J_PER_KG * ICE_EFF));
  s.fuel = s.fuel <= s.fuelFlow * DT + 1e-14 ? 0 : s.fuel - s.fuelFlow * DT;
  s.mass = 800 + s.fuel;
  const spent = Math.min(allowance, electric * delivered * axle * DT / K_EFF);
  s.ersPower = spent * K_EFF / DT;
  s.ersOut = Math.min(OUT_PER_LAP, s.ersOut + spent);
  // MGU-H converts a fraction of the exhaust losses under load. No charging
  // at idle or from the mere passage of time, and no credit above full.
  const exhaust = Math.min(STORE - energy + spent,
    .065 * s.enginePower * unit((rpm - 5500) / 4000) * DT);
  s.exhaustRecovery = exhaust / DT;
  s.ersExhaustLap += exhaust;
  s.charge = unit((energy - spent + exhaust) / STORE);
  thermal(s);

  // Disengage at low driven-wheel speed. Engine braking cannot drive a locked
  // wheel backwards; ABS can request a further reduction on a slippery surface.
  const clutch = Math.min(1, rolling / 6, drivenSpeed / 6);
  const relief = aids.abs && s.brake > 0
    ? unit((Math.min(left.slip, right.slip) + .18) / .08) : 1;
  // Smooth the coupling as a lower gear is engaged. With ABS assistance,
  // leave more of the rear friction ellipse for turn-in on a trailing brake.
  // Never add a synthetic speed penalty for a paddle input.
  const coupling=.54+.46*unit(s.downshiftAge/.085);
  const demand=Math.max(Math.abs(left.angle),Math.abs(right.angle));
  const reserve=aids.abs && s.downshiftAge<.55 ?
    1-.55*unit((demand-.036)/.075)*unit((.55-s.downshiftAge)/.18):1;
  s.engineBrakeTorque = (1 - s.throttle) * clutch * ratio * 2.1 * relief *
    s.setup.engineBrake * transmission * coupling * reserve * s.aids.rearBrake;
  const torque = drive - s.engineBrakeTorque;
  // Viscous limited-slip coupling transfers torque from the faster wheel.
  // The rev limiter can cut engine torque when just the unloaded wheel
  // spins. Keep the on-throttle differential map across these brief cuts.
  // A real lift or brake command returns the car to its coast map.
  const limiter = cut < 1 && s.throttle > .12 && s.brake < .04 && s.fuel > 0 && transmission > 0;
  const lock = torque > 0 || limiter ? s.setup.diffPower : s.setup.diffCoast;
  // Beyond peak longitudinal slip a faster rear tyre produces LESS forward
  // force. A purely viscous 9 Nm/(rad/s) coupling then amplifies microscopic
  // road-height differences during a standing start. Model the finite
  // breakaway torque of the power-side clutch pack. Its small-speed slope
  // follows d(Fx*r)/d(omega) at the contact patch, bounded for a 240 Hz step.
  // No heading, lane or steering target enters the differential.
  const delta=left.omega-right.omega;
  const slipping=unit((Math.max(left.slip,right.slip)-.072)/.039);
  const breakaway=slipping*unit(drive/1750)*112;
  const slope=Math.min(155,.65*C.radius*C.radius*Math.max(left.capacity,right.capacity)/Math.max(3.5,rolling));
  const preload=breakaway*Math.tanh(delta*slope/112);
  s.diffTorque = lock * clamp(delta*(9+drive*.0025)+preload,
    -100 - drive * .27, 100 + drive * .27);
  left.driveTorque = torque * .5 - s.diffTorque;
  right.driveTorque = torque * .5 + s.diffTorque;
}

// Brake-by-wire: settle only after both rear wheels have integrated ABS and
// the lock constraint. The common generator torque displaces, never augments,
// hydraulic torque. Only the remaining friction work heats the brake discs.
export function settleRegen(s) {
  const left = s.wheels[2], right = s.wheels[3];
  let regen = 0;
  if (s.brake > 0 && s.ersPower === 0 && s.charge < 1 && s.ersIn < IN_PER_LAP &&
      left.brakeTorque > 0 && right.brakeTorque > 0 &&
      left.omega > 0 && right.omega > 0 && !left.locked && !right.locked) {
    // Torque-weighted angular velocities use precisely the same substep
    // work as brake heating, including partial pressure release under ABS.
    const omega = left.brakePower / left.brakeTorque + right.brakePower / right.brakeTorque;
    if (omega > 20) {
      const room = Math.min(STORE * (1 - s.charge), IN_PER_LAP - s.ersIn);
      const reduction = roadRPM(s.gear, C.radius) * RAD_PER_RPM;
      regen = Math.min(left.brakeTorque, right.brakeTorque, K_NM * reduction / 2,
        K_WATTS / omega, room / (K_EFF * omega * DT)) * (1 - s.damage.gearbox);
      const gained = Math.min(room, regen * omega * K_EFF * DT);
      s.ersPower = -gained / (DT * K_EFF);
      s.ersIn = Math.min(IN_PER_LAP, s.ersIn + gained);
      s.charge = unit(s.charge + gained / STORE);
    }
  }
  for (const w of s.wheels) {
    w.regenTorque = w.front ? 0 : regen;
    w.frictionTorque = w.brakeTorque - w.regenTorque;
  }
}
