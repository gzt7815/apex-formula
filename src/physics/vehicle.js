import { CAR as C, G, DT, approach, clamp, unit, settings, createWheel, setupFor, rackTravel } from './spec.js';
import {specFor} from './formula-specs.js';
import { loadWheels, integrateWheel } from './tires.js';
import { initialGear, roadRPM, powertrain, initPower, settleRegen } from './powertrain.js';
import { planBraking, stabilize } from './assists.js';
import { initChassis, updateAero } from './chassis.js';
import { initTires, updateTires } from './thermal.js';
import { sampleRoad } from './track.js';
import { applyImpact, feedback, newDamage } from '../competition/events.js';

const finite = x => Number.isFinite(x) ? x : 0;

// Preserve rapid lift-off and full brake application while taking the edge
// off small trigger steps and the last few percent of pedal travel.
function pedal(value,target,limit,hz) {
  const error=target-value;
  if(Math.abs(error)<.0005)return target;
  return approach(value,target,Math.min(limit*DT,Math.abs(error)*(1-Math.exp(-hz*DT))));
}

function pedalsAndSteering(s, input, assists, road) {
  planBraking(s, road.corners, assists.braking, s.surfaceGrip, road.trafficSpeed);
  const brake = Math.max(unit(finite(input.brake)), s.aids.autoBrake);
  const throttle = Math.min(unit(finite(input.throttle)), s.aids.throttleLimit);
  s.brake = input.smooth?pedal(s.brake,brake,14,brake>s.brake?112:72):approach(s.brake,brake,DT*14);
  const gas=throttle*(1-s.brake);
  const rise=input.hardware?8.8:6.8;
  s.throttle = input.smooth?pedal(s.throttle,gas,gas>s.throttle?rise:11,gas>s.throttle?47:88):
    approach(s.throttle,gas,DT*11);
  steerRack(s,stabilize(s,clamp(finite(input.steer),-1,1),assists.stability,unit(finite(input.brake))));
}

// The same rack and uprights also move while stationary on the grid.
export function steerRack(s,steer) {
  // Speed-sensitive rack travel still permits exceeding front tire peak slip.
  const range = rackTravel(s);
  const target = range * clamp(finite(steer), -1, 1);
  s.steerAngle = approach(s.steerAngle, target, DT * (range * 5.8 + .4));
  const tangent=Math.tan(s.steerAngle);
  for(const w of s.wheels) {
    w.steer=w.front?Math.atan2(tangent,1-.64*w.y*tangent/(s.spec??C).wheelbase):0;
    w.steer-=Math.sign(w.y)*(w.front?s.setup.toeFront:s.setup.toeRear)*Math.PI/180;
  }
}

function advanceBody(s, fx, fy, torque) {
  const chassis=s.spec??C;
  // Load transfer follows tire force, not the drag force applied through the CG.
  const mass = s.loadMass;
  s.transferX += (fx / mass - s.transferX) * (1 - Math.exp(-DT / .052));
  s.transferY += (fy / mass - s.transferY) * (1 - Math.exp(-DT / .075));
  s.ax = (fx - s.dragX) / mass - G * (.016*Math.tanh(s.u)+Math.sin(s.grade));
  s.ay = (fy - s.dragY) / mass + G * Math.sin(s.bank);
  const du = s.u + s.ax * DT, dv = s.v + s.ay * DT;
  const dyaw = (s.yawRate + .5 * torque / chassis.yawInertia * DT) * DT;
  s.yawRate += torque / chassis.yawInertia * DT;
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
  constructor({ speed = 0, assists = 'standard', brakeBias = C.brakeBias, setup, ...options } = {}) {
    // Older callers pass an explicit collection of pedal/gear aids. Keep
    // those raw driving setups free of unrequested steering intervention.
    this.assists = settings(typeof assists==='string'?assists:{stability:'off',...assists});
    this.setup = setupFor(setup);
    this.spec=specFor(options.model);
    this.options = Object.freeze(options);
    this.setBrakeBias(brakeBias);
    this.reset(speed);
  }

  setAssists(patch) { this.assists = settings(patch, this.assists); }

  impact(part, normalSpeed) { applyImpact(this.state,part,normalSpeed); }

  changeTires(options = {}) {
    const s=this.state;
    if (s.speed>.1) throw RangeError('Stop the car before changing tyres');
    initTires(s,options);
    for (const w of s.wheels) w.damage=0;
    loadWheels(s,s.grip);
  }

  setBrakeBias(front) {
    if (!Number.isFinite(front) || front < .45 || front > .7)
      throw RangeError('Brake bias must be a front fraction from 0.45 to 0.70');
    this.brakeBias = front;
  }

  reset(speed = 0) {
    if (!(Number.isFinite(speed) && speed >= 0 && speed <= 110))
      throw RangeError('Initial speed must be 0..110 m/s');
    const C=this.spec;
    const gear=initialGear(speed,C);
    const s = {
      spec:C,tick: 0, time: 0, distance: 0, x: 0, y: 0, heading: 0, yawRate: 0,
      speed, u: speed, v: 0, ax: 0, ay: 0, sideslip: 0, transferX: 0, transferY: 0,
      steerAngle: 0, throttle: 0, brake: 0, downforce: C.lift * speed ** 2,
      gear, rpm: Math.max(C.idle, roadRPM(gear,speed,C)), shiftRemaining: 0, shiftRejected: false,
      wheels: Array.from({ length: 4 }, (_, i) => createWheel(i,speed,C)),
      setup:this.setup, damage:newDamage(this.options.damage), lap:1, restartLap:1,
      airTemp:24, trackTemp:32, cooling:1, standingWater:0, grip:[1,1,1,1],
      drsTicket:false, inZone:false, detecting:false, drsBlocked:false,
      haptics:{weak:0,strong:0}, impactPulse:0,
      aids: { absActive: false, tcActive: false, autoBrake: 0, targetSpeed: null, throttleLimit: 1, stabilizing:false, rearBrake:1 },
    };
    for (const w of s.wheels) {
      w.damage=w.roadHeight=w.water=0;
      w.material='asphalt';
      w.abrasion=1;
    }
    initPower(s,this.options);
    initTires(s,this.options);
    initChassis(s);
    loadWheels(s);
    return this.state=s;
  }

  step(input = {}, road = {}) {
    const s = this.state,C=s.spec;
    sampleRoad(s,road);
    pedalsAndSteering(s, input, this.assists, road);
    updateAero(s,input,road,this.assists);
    loadWheels(s,s.grip);
    powertrain(s, input, this.assists,road);
    let fx = 0, fy = 0, torque = 0;
    s.aids.absActive = false;
    for (const w of s.wheels) {
      // Contact velocity = CG velocity + yaw cross offset.
      const c = Math.cos(w.steer), sn = Math.sin(w.steer);
      const u = s.u - s.yawRate * w.y, v = s.v + s.yawRate * w.x;
      const bias = w.front ? this.brakeBias : (1-this.brakeBias)*s.aids.rearBrake;
      const brake = .5 * C.maxBrakeForce * s.brake * bias * w.radius * s.setup.brakePressure * w.brakeEfficiency;
      integrateWheel(w, u * c + v * sn, -u * sn + v * c, w.driveTorque, brake, this.assists.abs);
      s.aids.absActive ||= w.absActive;
      let x = c * w.fx - sn * w.fy, y = sn * w.fx + c * w.fy;
      if(w.resistance && w.grounded) {
        // Do not count aero load as extra mass. Split surfaces pull the car
        // towards the slow side. The force does no work at zero velocity.
        const share=w.load / (s.loadMass*G+s.downforce);
        const drag=w.resistance*s.loadMass*G*share / Math.hypot(1,u,v);
        x-=drag*u;
        y-=drag*v;
      }
      fx += x;
      fy += y;
      torque += w.x * y - w.y * x;
    }
    settleRegen(s);
    updateTires(s);
    feedback(s);
    advanceBody(s, fx, fy, torque);
    return s;
  }
}
