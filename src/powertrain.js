import { CAR as base, DT, unit, clamp } from './spec.js';
import { limitDrive } from './assists.js';

// Store counters use joules. Gear tables, fuel-flow ceilings and
// regeneration limits belong to each car, never to the global session.
const RAD_PER_RPM=Math.PI/30,FUEL_J_PER_KG=43e6;

function checked(value, lo, hi, name) {
  if (!Number.isFinite(value) || value < lo || value > hi)
    throw RangeError(name + ' must be in ' + lo + '..' + hi);
  return value;
}

export function initPower(s, { fuel=10, charge=1, engineTemp=92 } = {}) {
  const C=s.spec??base;
  s.fuel = checked(fuel, 0, 110, 'fuel (kg)');
  s.mass = s.loadMass = C.dryMass + s.fuel;
  s.engineTemp = checked(engineTemp, -40, 200, 'engineTemp (C)');
  s.engineDerate = 1;
  s.fuelFlow = s.enginePower = 0;
  s.charge = C.hybrid?checked(charge,0,1,'charge'):0;
  s.boostPressure=0;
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
  const C=s.spec??base;
  if(!C.hybrid)return 0;
  if (s.speed >= (C.hybrid==='kers'?60:100) / 3.6) s.ersUnlocked = true;
  if (!s.ersUnlocked || s.throttle < .32 || s.brake > .02 || !s.fuel ||
      s.damage.engine >= 1 || s.damage.gearbox >= 1) return 0;
  const mode = controls.overtake ? 'overtake' : controls.ers;
  if (mode === 'overtake' || mode === 'hotlap' || mode === 'medium') {
    s.ersMode = mode;
    return mode === 'overtake' ? 1 : mode === 'hotlap' ? .88 : .56;
  }
  if (!automatic || mode === 'off' || s.charge <= .15) return 0;
  if(C.hybrid==='kers'&&(s.throttle<.84||s.speed>65||s.speed<27||Math.abs(s.steerAngle)>.055))return 0;
  if(C.hybrid==='electric'){
    // Preserve a manual reserve. In automatic trim, favour the part of
    // each acceleration where the electric motor buys the most speed.
    const target=unit((94-s.speed)/34)*unit((s.charge-.15)/.34)*unit((s.throttle-.4)/.46);
    if(target>0)s.ersMode='medium';
    return .76*target;
  }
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

export const roadRPM = (gear,speed,C=base) => C.shiftRPM * speed * 3.6 / C.gearKph[gear - 1];
// Hold second in slow corners instead of dropping to first at the apex.
// A manual paddle still uses the true rev limit as its only rpm guard.
export const autoDownRPM=(lowerGear,C=base)=>(lowerGear===1?7350:10500)*C.shiftRPM/12200;

export function initialGear(speed,C=base) {
  let gear = 1;
  while (gear<C.gearKph.length&&roadRPM(gear,speed,C) >= C.shiftRPM) gear++;
  return gear;
}

export function selectGear(s,up,down,speed,stationary=false) {
  const C=s.spec??base;
  s.shiftRejected=false;
  if(!!up===!!down || s.damage.gearbox>=1) return;
  const to=s.gear+(up?1:-1);
  if(to<1 || to>C.gearKph.length || (!up && roadRPM(to,speed,C)>=C.cutRPM)) {
    s.shiftRejected=true;
    return;
  }
  s.gear=to;
  if(down && !stationary) s.downshiftAge=0;
  if(!stationary) s.shiftRemaining=(down?C.downTime:C.upTime)*(1+.85*s.damage.gearbox);
}

export function powertrain(s, controls, aids) {
  const C=s.spec??base;
  const {capacity:STORE,release:OUT_PER_LAP,motorTorque:K_NM,efficiency:ICE_EFF}=C;
  const K_EFF=C.hybrid==='kers'?1:.95;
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
    const up = auto ? s.gear<C.gearKph.length&&roadRPM(s.gear,shiftSpeed,C) >= C.shiftRPM : controls.upshift && !controls.downshift;
    const down = auto ? s.gear > 1 && roadRPM(s.gear-1,rolling,C)<autoDownRPM(s.gear-1,C) : queue.length>0;
    const reference=Math.max(drivenSpeed,rolling);
    const wait=!auto && down && s.gear>1 && roadRPM(s.gear-1,reference,C)>=C.cutRPM &&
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
  const rpm = roadRPM(s.gear,drivenSpeed,C);
  s.rpm = Math.max(C.idle+(C.launch-C.idle)*s.throttle, rpm);
  const ratio = C.shiftRPM / C.gearKph[s.gear - 1] * 3.6;
  const reduction = ratio * RAD_PER_RPM * C.radius;
  const crank = s.rpm * RAD_PER_RPM;
  const axle = drivenSpeed / C.radius;
  const cut = unit((C.cutRPM - rpm) / 420);
  const throttle = s.throttle * cut * (s.shiftRemaining > Math.min(.04,C.downTime*.85) ? .18 : 1);
  const transmission = 1 - s.damage.gearbox;
  const supply = Math.min(s.fuel / DT, Math.min(C.maxFlow,(.009*s.rpm*12200/C.shiftRPM+5.5)*C.maxFlow/100) / 3600);
  const idle = s.damage.engine < 1 && (rpm < C.idle || s.throttle > 0)
    ? Math.min(.00045, supply) : 0;
  s.engineDerate = (1 - .55 * unit((s.engineTemp - 115) / 29)) * (1 - s.damage.engine);
  const available = Math.min(C.power - C.motor, (supply - idle) * FUEL_J_PER_KG * ICE_EFF);
  const rev=s.rpm/C.shiftRPM;
  let torqueLimit;
  if(C.induction==='na'){
    // Naturally aspirated V8s and V10s make their power high in the band.
    const peak=(C.power-C.motor)/(C.shiftRPM*RAD_PER_RPM);
    torqueLimit=peak*(.65+.44*unit((rev-.32)/.52)-.08*unit((rev-.91)/.14));
  }else if(C.induction==='twin'){
    // The 1988 turbo needs exhaust flow. Lifting/shift cuts bleed pressure.
    const boost=unit((rev-.29)/.32)*throttle;
    s.boostPressure+=(boost-s.boostPressure)*DT/(boost>s.boostPressure?.46:.21);
    torqueLimit=210+275*s.boostPressure;
  }else if(C.hybrid==='electric')torqueLimit=254+119*unit((rev-.48)/.32);
  else torqueLimit=310+100*unit((s.rpm-6400)/1800)+67*unit((s.rpm-7600)/2800);
  const ice = Math.min(torqueLimit, available / crank) * throttle * s.engineDerate * reduction;
  const map = deployment(s, controls, aids.ers);
  // Simplified 2026 deployment map. Key accelerating zones and manual
  // boost retain the higher cap. Straight mode remains independent.
  const K_WATTS=C.hybrid==='electric'?
    (s.inZone||s.ersMode==='overtake'?C.motor:250000)*unit(((s.ersMode==='overtake'?355:345)-s.speed*3.6)/45):C.motor;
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
  s.mass = C.dryMass + s.fuel;
  const spent = Math.min(allowance, electric * delivered * axle * DT / K_EFF);
  s.ersPower = spent * K_EFF / DT;
  s.ersOut = Math.min(OUT_PER_LAP, s.ersOut + spent);
  // MGU-H converts a fraction of the exhaust losses under load. No charging
  // at idle or from the mere passage of time, and no credit above full.
  const exhaust = Math.min(STORE - energy + spent,
    C.exhaust * s.enginePower * unit((rpm - 5500) / 4000) * DT);
  s.exhaustRecovery = exhaust / DT;
  s.ersExhaustLap += exhaust;
  s.charge = STORE?unit((energy-spent+exhaust)/STORE):0;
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
  s.engineBrakeTorque = (1 - s.throttle) * clutch * ratio * 2.1 * (12200/C.shiftRPM) * relief *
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
  const C=s.spec??base;
  const {capacity:STORE,recovery:IN_PER_LAP,motorTorque:K_NM,motor:K_WATTS}=C;
  const K_EFF=C.hybrid==='kers'?.92:.95;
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
      const reduction = roadRPM(s.gear,C.radius,C) * RAD_PER_RPM;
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
