import { DT, unit } from '../physics/spec.js';

// Component sensitivities to the normal component of a collision, m/s.
// The future collision solver owns impulse resolution and calls impact once.
const speeds={frontWing:11,rearWing:14,engine:26,gearbox:20,floor:15};
export function newDamage(initial={}) {
  const parts={frontWing:0,rearWing:0,engine:0,gearbox:0,floor:0};
  for (const [part,value] of Object.entries(initial)) {
    if (!Object.hasOwn(speeds,part) || !Number.isFinite(value) || value<0 || value>1)
      throw RangeError('Invalid damage: '+part);
    parts[part]=value;
  }
  return parts;
}

export function applyImpact(s,part,normalSpeed) {
  if (!Number.isFinite(normalSpeed) || normalSpeed<0) throw RangeError('Invalid impact speed');
  if (Number.isInteger(part) && part>=0 && part<4) {
    const w=s.wheels[part];
    w.damage=unit(w.damage+(normalSpeed/13)**2);
  } else if (typeof part==='string' && Object.hasOwn(speeds,part)) {
    s.damage[part]=unit(s.damage[part]+(normalSpeed/speeds[part])**2);
  } else throw RangeError('Unknown impact location');
  s.impactPulse=Math.max(s.impactPulse,unit(normalSpeed/8));
}

export function feedback(s) {
  // Preserve short contact and tyre events for the sound mixer across frames.
  // The controller samples live wheel materials separately in rumble.js.
  let weak=0, strong=s.impactPulse;
  s.impactPulse*=.954;
  if (s.floorContact) {
    strong=Math.max(strong,.58);
    s.damage.floor=unit(s.damage.floor + DT*s.speed*.00008*unit(s.floorLoad/2200));
  }
  for (let i=0;i<4;i++) {
    const w=s.wheels[i];
    if(w.grounded && w.resistance) {
      const rattle=.72+.28*Math.sin(6.1*s.distance+3*w.y);
      strong=Math.max(strong,(w.material==='gravel'?.64:.23)*rattle);
    }
    if (w.material==='kerb') {
      strong=Math.max(strong,.3+.25*Math.sin(s.distance*9));
      if (w.load>25000) w.damage=unit(w.damage+DT*(w.load-25000)/240000);
    }
    const scar=w.flatSpot*unit((Math.cos(w.rotation-w.flatAngle)-.8)*5);
    strong=Math.max(strong,scar,unit((w.load-14500)/13000),w.spinning?.64:0);
    const scrub=unit((w.demand-.77)*1.6);
    weak=Math.max(weak,w.locked?.95:w.absActive?.58:scrub*(w.front?.64:.32));
  }
  const rolling=unit(s.speed/4);
  s.haptics.weak=Math.max(s.haptics.weak*.91,weak*rolling);
  s.haptics.strong=Math.max(s.haptics.strong*.94,strong*rolling);
}
