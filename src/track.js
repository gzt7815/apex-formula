import { clamp, unit, DT } from './spec.js';

const number = (v, fallback, min, max) => Number.isFinite(v) ? clamp(v,min,max) : fallback;
const at = (v,i) => typeof v === 'object' && v != null ? v[i] : v;

// Standard troposphere, with the actual session temperature applied separately.
export const ambientPressure=metres=>101.325*(1-2.25577e-5*metres)**5.25588;

function rainStep(water, rain, temperature, dt) {
  const wetting = rain * .022;
  const drying = .001 + .00017 * Math.max(0,temperature);
  return unit(water + dt * (wetting * (1 - water) - drying * water));
}

// One shared, bounded grid per circuit. Traffic clears water and deposits rubber
// only at the four contact patches. Weather advances once per world tick.
export class TrackSurface {
  constructor({length=5000, width=14, cell=10, strips=9, water=0, rubber=0,
    airTemp=24, trackTemp=32, rain=0, sun=.4, range=null} = {}) {
    if (![length,width,cell,strips].every(Number.isFinite) || length<1 || width<1 ||
        cell<=0 || !Number.isInteger(strips) || strips<1 || strips>64 ||
        Math.ceil(length/cell)*strips>262144) throw RangeError('Invalid circuit grid');
    this.length = length;
    this.width = width;
    this.rows = Math.ceil(length/cell);
    this.strips = strips;
    this.water = new Float32Array(this.rows*strips).fill(number(water,0,0,1));
    this.rubber = new Float32Array(this.rows*strips).fill(number(rubber,0,0,1));
    this.airTemp = number(airTemp,24,-20,60);
    this.trackTemp = number(trackTemp,32,-20,80);
    this.rain = number(rain,0,0,1);
    this.sun = number(sun,.4,0,1);
    this.minWater=range?.[0]??0;
    this.maxWater=range?.[1]??1;
    this.elapsed = 0;
  }

  index(distance,offset) {
    const row = Math.floor(distance/this.length*this.rows);
    const strip = clamp(Math.floor((.5 + offset/this.width)*this.strips),0,this.strips-1);
    return ((row%this.rows+this.rows)%this.rows)*this.strips+strip;
  }

  // Rain and evaporation are much slower than wheel rotation. Distribute these
  // updates over time instead of scanning the entire grid on every car tick.
  advance(dt=DT, weather=this) {
    if (!Number.isFinite(dt) || dt<0 || dt>3600) throw RangeError('Invalid weather step');
    this.rain = number(weather.rain,this.rain,0,1);
    this.sun = number(weather.sun,this.sun,0,1);
    this.airTemp = number(weather.airTemp,this.airTemp,-20,60);
    this.elapsed += dt;
    while (this.elapsed >= .5-1e-10) {
      this.elapsed -= .5;
      const target = this.airTemp + 20*this.sun*(1-this.rain) - 3*this.rain;
      this.trackTemp += (target-this.trackTemp)*.003;
      for (let i=0;i<this.water.length;i++) {
        const next=rainStep(this.water[i],this.rain,this.trackTemp,.5);
        this.water[i]=clamp(next,this.minWater,this.maxWater);
        this.rubber[i] *= 1 - .0006*this.rain;
      }
    }
  }

  pass(index, wheel, speed) {
    if (wheel.load<=0 || speed<.2) return;
    const fraction = Math.min(1,speed*DT*this.rows/this.length);
    const water = this.water[index];
    this.water[index] = Math.max(this.minWater,water*(1-fraction*.055));
    this.rubber[index] += fraction*.0018*(1-water)*(1-this.rubber[index]);
  }
}

function drsTiming(s,road) {
  if (Number.isSafeInteger(road.lap) && road.lap>s.lap) s.lap=road.lap;
  if (road.safetyCar) s.restartLap=s.lap;
  const raceReady = s.lap>s.restartLap;
  const clear = !road.yellow && !road.safetyCar && road.drsEnabled!==false;
  if (!clear || (s.inZone && !road.drsZone)) s.drsTicket=false;
  if (clear && road.session==='qualifying') s.drsTicket=!!road.drsZone;
  else if (clear && road.detection && !s.detecting) {
    s.drsTicket=raceReady && Number.isFinite(road.gapSeconds) &&
      road.gapSeconds>0 && road.gapSeconds<1;
  }
  s.detecting=!!road.detection;
  s.inZone=!!road.drsZone;
  s.drsBlocked=!clear;
}

export function sampleRoad(s,road) {
  drsTiming(s,road);
  const surface = road.surface;
  const distance = number(road.distance,s.distance,-1e9,1e9);
  const offset = number(road.offset,0,-1e5,1e5);
  const rough = number(road.roughness,0,0,1);
  s.airTemp = number(road.airTemp,surface?.airTemp ?? 24,-20,60);
  s.pressureKPa = number(road.pressureKPa,101.325,50,110);
  s.relativeDensity = (s.pressureKPa/101.325) * 297.15/(273.15+s.airTemp);
  s.trackTemp = number(road.trackTemp,surface?.trackTemp ?? 32,-20,80);
  s.rain = number(road.rain,surface?.rain ?? 0,0,1);
  s.grade = number(road.grade,0,-.4,.4);
  s.bank = number(road.bank,0,-.5,.5);
  s.standingWater = rainStep(s.standingWater,s.rain,s.trackTemp,DT);
  let least = 1.5;
  let resistance=0;
  for (let i=0;i<4;i++) {
    const w=s.wheels[i];
    const d=distance+w.x, y=offset+w.y;
    const index=surface ? surface.index(d,y) : 0;
    const mat=at(road.material,i);
    const kerb=road.kerb;
    const raised=kerb && Math.sign(w.y)===kerb.side && d>=kerb.start && d<kerb.end;
    w.material=raised?'kerb':mat==='grass'||mat==='gravel'||mat==='kerb'?mat:'asphalt';
    w.water=number(at(road.water,i),surface ? surface.water[index] : s.standingWater,0,1);
    w.abrasion=number(at(road.abrasion,i),1,.1,3);
    w.rubber=number(at(road.rubber,i),surface ? surface.rubber[index] : 0,0,1);
    const friction=number(at(road.grip,i),1,0,1.5);
    let scale=1 + w.rubber*(.075-.24*w.water);
    // Prototype loose-surface calibration. Grip scales the tyre envelope;
    // ploughing resistance acts separately, opposing local contact motion.
    w.resistance=0;
    if (w.material==='grass') { scale=.44-.22*w.water; w.resistance=.053+.038*unit(s.speed/40); }
    else if (w.material==='gravel') { scale=.36; w.resistance=.18+.19*unit(s.speed/36); }
    else if (w.material==='kerb') scale=.91-.32*w.water;
    else if (surface) surface.pass(index,w,s.speed);
    resistance+=w.resistance;
    const grip=clamp(friction*scale,0,1.5);
    s.grip[i]=grip;
    least=Math.min(least,grip*Math.min(1,w.tireGrip));
    let height=number(at(road.height,i),0,-.18,.18);
    if (rough) height+=rough*(.002*Math.sin(3.6*d+.7*y)+.0011*Math.sin(8.31*d-2*y));
    if(w.resistance) {
      const amp=w.material==='grass'?.0028:.0055;
      height+=amp*(Math.sin(1.84*d+3*y)+.48*Math.sin(4.38*d-1.7*y));
    }
    if (raised) {
      const ramp=unit(Math.min(d-kerb.start,kerb.end-d)/.5);
      height+=ramp*number(kerb.height,.038,0,.14)*(.84-.16*Math.cos((d-kerb.start)*9));
    }
    w.roadHeight=height;
  }
  s.surfaceGrip=least;
  s.surfaceDrag=resistance*.25;
}
