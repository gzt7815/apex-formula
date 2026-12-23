import { CAR as C, DT, clamp, unit } from './spec.js';

// Game calibrations, not manufacturer data. Grip factors refer to a new,
// warm medium on dry asphalt. The water scale is normalised, not millimetres.
const compounds = {
  soft:   { target: 91, dry: 1.036, damp: .635, wet: .39, drain: 39, wear: 1.43 },
  medium: { target: 95, dry: 1,     damp: .62,  wet: .38, drain: 39, wear: 1 },
  hard:   { target: 99, dry: .969,  damp: .59,  wet: .36, drain: 39, wear: .72 },
  inter:  { target: 75, dry: .842,  damp: .847, wet: .56, drain: 64, wear: 1.12 },
  wet:    { target: 62, dry: .695,  damp: .744, wet: .69, drain: 88, wear: 1.24 },
};
export const operatingTemperature=name=>compounds[name]?.target??95;
const ATM = 14.7; // psi
const K = 273.15;

function bounded(value, min, max, name) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw RangeError(name + ' must be in [' + min + ', ' + max + ']');
  return value;
}

function brakeEfficiency(temp) {
  return 1 - .34 * unit((260 - temp) / 235) - .53 * unit((temp - 980) / 360);
}

/** Fit a new set. Replacing the tyres alone does not reset hot brake discs. */
export function initTires(s, options = {}) {
  const name = options.compound ?? 'medium';
  if (typeof name !== 'string' || !Object.hasOwn(compounds, name)) throw RangeError('Unknown tyre compound');
  const c = compounds[name];
  const temp = bounded(options.tireTemp ?? c.target, -50, 300, 'tireTemp');
  const wear = bounded(options.wear ?? 0, 0, 1, 'wear');
  // A specified pressure is measured at the supplied initial temperature.
  // Otherwise the factory fill gives 24 psi at the compound's target.
  const fill = options.pressure == null ? (24 + ATM) / (c.target + K)
    : (bounded(options.pressure, 5, 60, 'pressure') + ATM) / (temp + K);
  if (options.brakeTemp != null) bounded(options.brakeTemp, -50, 1800, 'brakeTemp');
  s.compound = name;
  for (let i = 0; i < 4; i++) {
    const w = s.wheels[i];
    w.tempInner = w.tempMiddle = w.tempOuter = w.tireTemp = w.coreTemp = temp;
    w.fill = fill;
    w.pressure = fill * (temp + K) - ATM;
    w.wear = wear;
    w.blister = w.flatSpot = w.flatAngle = w.dirt = 0;
    w.slipPower = w.brakePower = 0;
    w.brakeTemp = options.brakeTemp ?? w.brakeTemp ?? 480;
    updateCondition(c, w);
    contactGrip(s, w);
  }
}

function updateCondition(c, w) {
  const working = .64 * w.tireTemp + .36 * w.coreTemp;
  const cold = unit((c.target - 12 - working) / 70);
  const hot = unit((working - c.target - 13) / 58);
  const pressure = unit((Math.abs(w.pressure - 24) - 1.5) / 11);
  const worn = unit((w.wear - .025) / .975);
  const thermal = 1 - .33 * cold ** 2 - .37 * hot ** 2;
  const life = 1 - .16 * worn - .34 * unit((worn - .74) / .26) ** 2;
  w.conditionGrip = thermal * life * (1 - .19 * pressure ** 2)
    * (1 - .29 * w.blister) * (1 - .32 * w.dirt);
  w.brakeEfficiency = brakeEfficiency(w.brakeTemp);
}

// Current water and speed affect this same tick. Cached thermal effects are
// from the end of the previous tick, before any more tyre work is done.
export function contactGrip(s, w) {
  const c = compounds[s.compound];
  const water = unit(w.water ?? 0);
  let mu = c.dry;
  w.aquaplaning = 0;
  if (water > 0) {
    mu = water <= .4 ? c.dry + (c.damp - c.dry) * water / .4
      : c.damp + (c.wet - c.damp) * (water - .4) / .6;
    const head = water * (s.speed / c.drain) ** 2 * (1 + .54 * w.wear);
    w.aquaplaning = unit((head - .55) / 1.45);
    mu *= 1 - .67 * w.aquaplaning;
  }
  if (w.flatSpot > 0) {
    // A scar returns to the contact patch once per revolution.
    const patch = unit((Math.cos(w.rotation - w.flatAngle) - .85) / .15);
    mu *= 1 - w.flatSpot * (.07 + .21 * patch);
  }
  w.tireGrip = mu * w.conditionGrip * (1 - .78 * unit(w.damage ?? 0));
  return w.tireGrip;
}

// Coupled thermal masses. Powers in W, heat capacity in J/K, conductance
// in W/K. Exchange terms cancel across the connected reservoirs.
export function updateTires(s) {
  const c = compounds[s.compound];
  const air = s.airTemp ?? 24, road = s.trackTemp ?? 32, v = s.speed;
  const cooling = s.cooling ?? .5;
  for (let i = 0; i < 4; i++) {
    const w = s.wheels[i];
    const water = unit(w.water ?? 0);
    const abrasion = clamp(w.abrasion ?? 1, 0, 5);
    const distance = v * DT;
    const rolling = Math.abs(w.omega) * (w.radius??C.radius);
    const flex = .0035 * w.load * rolling;
    const slip = w.slipPower;
    // Regeneration contributes to wheel torque but not to rotor heating.
    const friction = w.frictionTorque ?? w.brakeTorque;
    const heat = w.brakeTorque > 0 ? w.brakePower * unit(friction / w.brakeTorque) : 0;
    const rimHeat = .87 * (w.brakeTemp - w.coreTemp);
    const vent = 5 + .15 * Math.max(0, w.brakeTemp - 700) + v * (.54 + .82 * cooling + .28 * water);
    w.brakeTemp = clamp(w.brakeTemp + DT * (.92 * heat - rimHeat - vent * (w.brakeTemp - air))
      / (w.front ? 1740 : 1480), -50, 1800);

    const camber = w.front ? (s.setup?.camberFront ?? 3) : (s.setup?.camberRear ?? 1.8);
    const lateral = w.capacity > 0 ? w.fy * Math.sign(w.y) / w.capacity : 0;
    const bias = clamp(.049 * camber + .38 * lateral, -.48, .48);
    const crown = clamp((w.pressure - 24) * .05, -.4, .4);
    // Mild slip at racing loads dissipates part of its work in the road.
    // A sliding contact patch (lock-up or wheelspin) puts a larger share
    // into the tread and tears rubber away faster than ordinary cornering.
    const sliding = unit((Math.abs(w.slip) - .12) / .4);
    const scrub = unit(-w.slip / .10);
    const treadHeat = (.18 + .18 * Math.max(scrub, sliding)) * slip + .29 * flex;
    const contact = unit(w.load / 1200);
    // Ventilation grows with road speed. At speed the inner liner and
    // rim also lose heat to the air flowing past the brake ducts.
    const flow = unit((v - 54) / 32);
    const toAir = 3 + v * (.17 + .24 * flow) + water * (12 + .78 * v);
    const toRoad = contact * (4 + v * .058);
    const ambient = toAir * air + toRoad * road;
    const coreFlux = 84 * (w.tireTemp - w.coreTemp);
    // The three strip weights average one. Overpressure loads the middle,
    // camber and signed cornering load redistribute heat between shoulders.
    const k = DT / (w.front ? 1180 : 1460);
    const input = ambient + 84 * w.coreTemp + 28 * w.tireTemp;
    const loss = toAir + toRoad + 84 + 28;
    const shoulder = 1 - crown * .5;
    w.tempInner = clamp(w.tempInner + k * (input + treadHeat * (shoulder + bias) - loss * w.tempInner), -50, 320);
    w.tempMiddle = clamp(w.tempMiddle + k * (input + treadHeat * (1 + crown) - loss * w.tempMiddle), -50, 320);
    w.tempOuter = clamp(w.tempOuter + k * (input + treadHeat * (shoulder - bias) - loss * w.tempOuter), -50, 320);
    w.tireTemp = (w.tempInner + w.tempMiddle + w.tempOuter) / 3;
    w.coreTemp = clamp(w.coreTemp + DT * (coreFlux + rimHeat + .70 * flex
      - (2 + (.06 + .29 * flow) * v) * (w.coreTemp - air)) / (w.front ? 8100 : 9500), -50, 260);
    w.pressure = Math.max(0, w.fill * (w.coreTemp + K) - ATM);

    const dirty = w.material === 'grass' || w.material === 'gravel';
    const pickup = w.material === 'grass' ? .055 : .032;
    w.dirt = unit(w.dirt + contact * distance * (dirty ? (1 - w.dirt) * pickup : -.013 * w.dirt));
    const over = unit((w.tireTemp - c.target - 11) / 42);
    const rainOnDry = c.drain > 40 ? 1 + 2.8 * unit(1 - water / .35) : 1;
    const work = contact * distance / 420000 + DT * slip * (1 + 4 * sliding) / 98000000;
    w.wear = unit(w.wear + work * c.wear * abrasion * (1 + 2.6 * over) * rainOnDry * (s.wearScale??1));
    const coreHot = unit((w.coreTemp - c.target - 21) / 34);
    const gradient = unit((w.coreTemp - w.tireTemp) / 24);
    w.blister = unit(w.blister + coreHot * (over + gradient) * (DT * slip / 550000 + distance / 6200));
    if (w.locked && slip > 0) {
      if (!w.flatSpot) w.flatAngle = w.rotation;
      w.flatSpot = unit(w.flatSpot + DT * slip * abrasion / 540000);
    }
    updateCondition(c, w);
  }
}
