import { DT } from './spec.js';
import { TrackSurface } from './track.js';

const wrap = (x,length) => x - Math.floor(x/length)*length;
const empty = Object.freeze({});

// Positions are measured along the track centre line, increasing in the race
// direction. The track adapter can supply cumulative (unwrapped) distance and
// lateral offset. Standalone straight-line tests can use the odometer instead.
export class RaceField {
  constructor(cars, {surface=new TrackSurface(), zones=[], starts=[]}={}) {
    if (!cars.length || new Set(cars).size!==cars.length) throw RangeError('Expected unique cars');
    this.surface=surface;
    this.tick=0;
    this.zones=zones.map(({detection,start,end})=>{
      const length=surface.length;
      if (![detection,start,end].every(d=>Number.isFinite(d)&&d>=0&&d<length) ||
        start===end || wrap(start-detection,length)>=wrap(end-detection,length))
        throw RangeError('Expected detection, activation, end in driving order');
      return {detection,start,span:wrap(end-start,length),passes:new Float64Array(cars.length).fill(-Infinity)};
    });
    this.entries=cars.map((car,i)=>{
      const start=starts[i] ?? 0;
      if (!Number.isFinite(start)) throw RangeError('Expected finite grid position');
      const road=Object.create(null);
      return {car,start,road,leader:{gap:0,offset:0},position:start,previous:start,offset:0,detector:null};
    });
  }

  // Three passes prevent car array order from moving a detection point or wake.
  // Surface writes occur on contact, with weather advancing once for the field.
  step(inputs=[], roads=[], weather=this.surface) {
    const {surface,entries,zones}=this;
    const length=surface.length;
    surface.advance(DT,weather);
    const time=this.tick*DT;
    for (let i=0;i<entries.length;i++) {
      const e=entries[i], base=roads[i] ?? empty;
      const d=Number.isFinite(base.distance) ? base.distance : e.start+e.car.state.distance;
      e.previous=e.position;
      e.position=d;
      e.offset=Number.isFinite(base.offset)?base.offset:0;
      e.detector=null;
      // Copy only the small set of road fields. Clear optional data on each
      // tick so a temporary yellow flag, kerb or gust cannot stick.
      const road=e.road;
      road.distance=d;
      road.offset=e.offset;
      road.surface=surface;
      road.lap=1+Math.max(0,Math.floor(d/length));
      road.session=base.session;
      road.yellow=base.yellow;
      road.safetyCar=base.safetyCar;
      road.drsEnabled=base.drsEnabled;
      road.drsZone=false;
      road.detection=false;
      road.gapSeconds=Infinity;
      road.windX=base.windX;
      road.windY=base.windY;
      road.height=base.height;
      road.kerb=base.kerb;
      road.material=base.material;
      road.roughness=base.roughness;
      road.abrasion=base.abrasion;
      road.grip=base.grip;
      road.grade=base.grade;
      road.bank=base.bank;
      road.water=base.water;
      road.rubber=base.rubber;
      road.corners=base.corners;
      road.airTemp=base.airTemp;
      road.pressureKPa=base.pressureKPa;
      road.trackTemp=base.trackTemp;
      for (const zone of zones) {
        if (wrap(d-zone.start,length)<zone.span) road.drsZone=true;
        // Interpolate the crossing within the previous 1/240 second.
        const beyond=wrap(d-zone.detection,length);
        if (beyond<d-e.previous && this.tick>0) {
          zone.passes[i]=time-DT*beyond/(d-e.previous);
          e.detector=zone;
          road.detection=true;
        }
      }
    }
    for (let i=0;i<entries.length;i++) {
      const self=entries[i], road=self.road;
      const passes=self.detector?.passes;
      let nearest=180;
      road.leader=null;
      for (let j=0;j<entries.length;j++) {
        if (i===j) continue;
        if (passes) {
          const delta=passes[i]-passes[j];
          if (delta>0 && delta<road.gapSeconds) road.gapSeconds=delta;
        }
        const other=entries[j];
        const gap=wrap(other.position-self.position,length);
        const offset=other.offset-self.offset;
        if (gap>0 && gap<nearest && Math.abs(offset)<8) {
          nearest=gap;
          self.leader.gap=gap;
          self.leader.offset=offset;
          road.leader=self.leader;
        }
      }
    }
    for (let i=0;i<entries.length;i++) entries[i].car.step(inputs[i] ?? empty,entries[i].road);
    this.tick++;
  }
}
