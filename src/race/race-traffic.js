import {wrap} from '../circuits/circuit.js';
import {energyMap,overtakeLine} from '../physics/energy-2026.js';
import {raceContact} from './race-contact.js';
import {clamp,approach,unit} from '../physics/spec.js';
import {paceCurve,reachable} from '../driving/pace.js';
import {station} from '../circuits/pit-lane.js';
import {detectionZones,equipDriver,harvest,hybridStep,pitDecision,wearRates} from './race-craft.js';
import {Paddock,gridEntry} from './paddock.js';
import {followingSpeed,passingRoom,planMove,lateralMax,lateralAccel,lerp} from './traffic-plan.js';
export {followingSpeed} from './traffic-plan.js';
import {drivers} from './race-options.js';
export {drivers,raceOptions,raceLevels,raceLengths,gridChoices} from './race-options.js';

const pace={club:.695,sport:.856,pro:.988};

function placeBot(track,c) {
  const q=c.pit?.pose??track.at(c.distance,c.offset);
  const steer=c.pit?.steer??Math.atan(c.spec.wheelbase*c.curve);
  const yaw=c.pit?0:Math.atan2(c.lateral,Math.max(3,c.speed));
  c.x=q.x;c.y=q.y;c.z=q.z;c.d=q.d;c.k=q.k;
  c.slope=q.slope;c.cross=q.cross;c.steer=steer;
  c.roadHeading=q.roadHeading??q.heading;
  c.heading=q.heading+yaw;
}

function competitor(track,slot,player,index,opts,vehicle) {
  const car=player??gridEntry(track,slot,vehicle,opts.fuel,drivers[index],index);
  const {offset}=car;
  Object.assign(car,{
    curve:0,k:0,focus:null,side:0,hold:0,contact:false,
    elapsed:0,attack:0,tow:0,velocity:0,line:offset,bias:((index*13)%7-3)*.085,
    reaction:.104+(index*71%11)*.018,pace:pace[opts.level]*(1.019-.006*slot+(index%3-1)*.012),
    signals:new Float64Array(track.zones.length+1).fill(-Infinity)});
  if(!player)equipDriver(car,index,opts.level);
  const points=Math.ceil(track.length/16)+1;
  car.times=new Float64Array(points).fill(-1);
  car.stamps=new Int32Array(points).fill(-2147483648);
  placeBot(track,car);
  return car;
}

// Make decisions from a common snapshot, then integrate every car. Tactics
// run at 20 Hz, with speed, contacts and timing on the player's fixed clock.
// Positions, not player inputs or an imposed order, decide who can pass.
export class RaceTraffic extends Paddock {
  constructor(track,line,opts,vehicle) {
    super(track,line,opts,vehicle);
    this.entries=Array.from({length:opts.size},(_,i)=>competitor(track,i,
      i===opts.slot?this.player:null,i-(i>opts.slot?1:0),opts,vehicle));
    this.cars=this.entries.filter(c=>!c.player);
    this.order=this.entries.slice();
    const field={model:vehicle.model,fuel:opts.fuel};
    this.reference=reachable(line,track,paceCurve(line,field,{lateral:.99,braking:1.23,smoothing:19}),field,false);
    this.tick=0;
    this.contacts=0;this.ghostUntil=0;this.passes=0;
    this.leader=null;
    this.phase='grid';this.lights=0;this.countdown=0;
    this.winner=null;this.classified=false;
    this.detection=false;this.gapSeconds=Infinity;
    this.safeSpeed=Infinity;this.blue=null;
    this.permissions=detectionZones(track);
    this.gates=this.permissions.map(z=>z.gate);
    this.powerMap=this.player.spec.hybrid==='electric'?energyMap(track):null;
    for(const c of this.entries)c.powerMap=this.powerMap;
  }

  lineAt(d){
    const {step,points:p}=this.line;
    const q=wrap(d,this.length)/step,i=Math.min(p.length-1,Math.floor(q));
    return lerp(p[i].offset,p[(i+1)%p.length].offset,q-i);
  }
  schedule(c) {
    if(c.pit||c.requested||c.finished!=null)return;
    const crossing=this.nextStop(c);
    if(!crossing)return;
    const left=crossing+this.layout.entry-c.distance;
    if(left>780||left<0)return;
    if(c.strategyAt>this.elapsed)return;
    c.strategyAt=this.elapsed+.86;
    const plan=pitDecision(this,c,crossing,left);
    if(!plan)return;
    c.next=plan.next;c.stopReason=plan.reason;
    c.requested=crossing;
  }
  // Do not let an occupied stall block the through lane. Before pulling out,
  // yield to cars in the fast lane even if they just caught the stationary car.
  pitCeiling(c) {
    let ceiling=Infinity;
    for(const o of this.entries){
      if(o===c||o.finished!=null)continue;
      if(!o.pit){
        // Check traffic approaching the end of the blend across the lap
        // seam. Delay in the protected lane, never stop on the racing line.
        const left=this.layout.wallEnd-c.pit.x;
        if(left>1&&left<90&&o.speed>9){
          const seconds=(this.layout.merge-c.pit.x)/Math.max(16,c.speed);
          const predicted=station(o.distance+o.speed*seconds-this.layout.merge,this.length);
          if(Math.abs(predicted)<Math.max(10,o.speed*.32))
            ceiling=Math.min(ceiling,Math.sqrt(14*Math.max(0,left-3)));
        }
        continue;
      }
      const gap=o.pit.x-c.pit.x,across=Math.abs(o.offset-c.offset);
      if(c.pit.inBox && gap<6 && gap>-19 && across>2.3 && !o.pit.inBox)return 0;
      if(gap>0&&gap<34&&across<2.7)ceiling=Math.min(ceiling,Math.max(0,o.speed+(gap-7)*1.4));
    }
    return ceiling;
  }
  passingRoom(p,c,gap){return passingRoom(this,p,c,gap);}
  plan(c){planMove(this,c);}

  move(c,dt) {
    if(c.finished!=null){
      c.hidden=true;
      return;
    }
    if(this.elapsed<c.reaction)return;
    const prev=c.speed,before=c.distance;
    if(!c.pit)this.enter(c);
    hybridStep(c,dt,!c.pit&&c.velocity>=c.speed-.04);
    if(c.pit)this.service(c,dt);
    else{
      const v=c.speed;
      const {power:peak,drag,dryMass,mu,maxBrakeForce}=c.spec;
      const efficiency=c.spec.induction==='twin'?.84:.936;
      // Only spend the electrical watts debited in hybridStep. Nominal
      // combined power must not remain available after the battery is empty.
      const C=c.spec;
      c.richMix=!!C.economyPower&&(!!c.pressure||!!c.focus)&&c.fuel>
        Math.max(0,this.opts.laps*this.length-c.distance)*.000368+1;
      const fuelCeiling=C.energyFlow?C.energyFlow*1e6/3600:C.maxFlow*43e6/3600;
      const iceLimit=C.economyPower&&!c.richMix?C.economyPower:
        Math.min(peak-C.motor,(fuelCeiling-19350)*C.efficiency);
      const shaft=c.fuel>0?(iceLimit+c.ersPower)*efficiency:0;
      const dragLoss=drag*v*v*(1-.11*c.tow-(C.wing==='active'?.232:.16)*c.drsOpening)+160;
      const accel=clamp((shaft/Math.max(2,v)-dragLoss)/(dryMass+c.fuel),-7,13.4*mu/1.82);
      const braking=(18.6+.0027*v*v)*(maxBrakeForce/dryMass)/(36000/800);
      c.speed=Math.max(0,Math.min(v+accel*dt*.979,approach(v,c.velocity,dt*braking)));
      if(c.velocity<v)harvest(c,v,dt);
      const limit=Math.min(lateralMax,c.evading?Math.max(1.3,c.speed*.61):c.speed*.29);
      c.lateral=approach(c.lateral,clamp((c.line-c.offset)*4.35,-limit,limit),dt*lateralAccel);
      c.offset+=c.lateral*dt;
      const ds=Math.sqrt(Math.max(0,c.speed**2-c.lateral**2))*dt;
      c.distance+=ds/Math.max(.54,1-c.k*c.offset);
      const rate=C.raceFuelPerKm/.37*(.000265+.000036*c.attack+.000044*(c.speed>v));
      c.fuel=Math.max(0,c.fuel-ds*rate*(c.richMix?C.bsfc/C.economyBSFC:1));
      c.tread+=ds;
      const load=unit(Math.abs(c.curve)*c.speed*c.speed/29);
      c.wear=unit(c.wear+ds/151000*this.opts.wearScale*wearRates[c.compound]*
        (.83+.42*load+.35*(c.speed<prev-.012)+.23*c.attack));
    }
    if(!c.pit)this.protect(c);
    c.rotation=(c.rotation+c.speed*dt/c.spec.radius)%(2*Math.PI);
    c.braking=c.speed<prev-.009;
    c.acceleration+=(clamp((c.speed-prev)/dt,-42,17)-c.acceleration)*Math.min(1,dt*14);
    c.elapsed=this.elapsed;
    if(this.tick%3===0||c.pit)placeBot(this.track,c);
    if(c.distance>before)this.crossed(c,before,dt);
  }

  // Interpolate crossings within a tick. Only the last lap of 16 m timing
  // gates is kept, stamped with the unwrapped gate index to reject stale gaps.
  crossed(c,old,dt) {
    const d=c.distance,L=this.length;
    const stamp=Math.floor(d/16);
    if(stamp>Math.floor(old/16)) {
      const i=((stamp%c.times.length)+c.times.length)%c.times.length;
      c.times[i]=this.elapsed-dt*(d-16*stamp)/(d-old);
      c.stamps[i]=stamp;
    }
    const end=(c.completed+1)*L;
    if(old>=end||d<end)return;
    const t=this.elapsed-dt*(d-end)/(d-old);
    c.completed++;c.last=t-c.lapStart;c.lapStart=t;
    if(!c.player)c.ersIn=c.ersOut=0;
    if(!c.pit&&!c.outLap)c.best=Math.min(c.best??Infinity,c.last);
    c.outLap=!!c.pit;
    if(c.completed>=this.opts.laps && !this.winner)this.winner=c;
    if(this.winner&&c.finished==null)c.finished=t;
  }

  // Traffic ahead provides a wake even when a car is a lap down. The rear
  // wing qualification is sampled at a detection point, never the live gap.
  step(dt) {
    this.elapsed+=dt;
    this.tick++;
    const p=this.player;
    if(this.tick%12===1)for(const c of this.cars)this.plan(c);
    this.detection=false;
    this.gapSeconds=Infinity;
    for(const c of this.entries){
      if(c.finished!=null)continue;
      // The pit bypass must not synthesize a detection crossing on exit.
      if(c.pit){
        c.overtakeActive=c.nextOvertake=false;
        c.previous=c.distance;
        continue;
      }
      const old=c.previous??c.distance;
      if(this.powerMap&&c.distance>old){
        const j=this.gates.length;
        const dx=wrap(c.distance-this.powerMap.detection,this.length);
        let gap=Infinity;
        if(dx<c.distance-old){
          const t=this.elapsed-dt*dx/(c.distance-old);
          for(const o of this.entries){
            if(o===c||o.pit||o.finished!=null||o.player&&this.elapsed<this.ghostUntil)continue;
            const interval=t-o.signals[j];
            if(interval>0)gap=Math.min(gap,interval);
          }
          c.signals[j]=t;
        }
        overtakeLine(c,this.powerMap,old,c.distance,gap,c.distance>0);
      }
      if(c.distance>old)for(let j=0;j<this.gates.length;j++){
        const dx=wrap(c.distance-this.gates[j],this.length);
        if(dx>=c.distance-old)continue;
        const t=this.elapsed-dt*dx/(c.distance-old);
        let interval=Infinity;
        for(const o of this.entries){
          if(o===c||o.pit||o.finished!=null||o.player&&this.elapsed<this.ghostUntil)continue;
          const gap=t-o.signals[j];
          if(gap>0)interval=Math.min(gap,interval);
        }
        if(c.player){
          this.detection=true;this.gapSeconds=interval;
        }else{
          c.drsTicket=c.spec.wing==='drs'&&c.completed>=1&&interval<1;
          c.drsStart=c.distance-dx+95;
          c.drsEnd=c.drsStart+this.permissions[j].length;
        }
        c.signals[j]=t;
      }
      c.previous=c.distance;
    }
    for(const c of this.cars)this.move(c,dt);
    this.leader=null;this.blue=null;this.safeSpeed=Infinity;
    let gap=180,blueGap=82;
    for(const c of this.cars) {
      if(c.finished!=null)continue;
      const ahead=station(c.distance-p.distance,this.length);
      if(c.pit){
        // A car under pit control still occupies the road until its rear
        // clears the fork. Compare lines at the lead car's station, so a
        // curved approach cannot disguise a car braking directly ahead.
        const x=c.pit.x;
        if(!p.pit&&this.elapsed>=this.ghostUntil&&ahead>0&&ahead<155&&
            (x<this.layout.wallStart||x>this.layout.wallEnd)&&
            Math.abs(c.offset)<this.track.halfWidth(c.distance)+1.4){
          const dx=ahead*clamp(1-p.k*(c.offset+p.offset)*.5,.5,1.5);
          const relative=p.offset-this.lineAt(p.distance);
          let across=Math.min(Math.abs(c.offset-p.offset),
            Math.abs(c.offset-this.lineAt(c.distance)-relative));
          // A straight fork can still cross the racing line at the apex.
          // Project both paths forward until the car clears our corridor.
          const preview=clamp(c.speed*1.6,20,56);
          for(let ds=4;across>2.3&&ds<=preview;ds+=4){
            const next=c.pit.map[Math.round(x-this.layout.entry)+ds];
            if(!next||x+ds>=this.layout.wallStart&&x+ds<=this.layout.wallEnd)break;
            const road=this.lineAt(c.distance+ds)+relative;
            across=Math.min(across,Math.abs(next.offset-road));
          }
          this.safeSpeed=Math.min(this.safeSpeed,followingSpeed(p.speed,c,dx,Math.max(0,across-.68)));
        }
        continue;
      }
      if(!p.pit&&this.elapsed>=this.ghostUntil){
        const dx=ahead*clamp(1-p.k*(c.offset+p.offset)*.5,.5,1.5);
        this.safeSpeed=Math.min(this.safeSpeed,followingSpeed(p.speed,c,dx,this.passingRoom(p,c,dx)));
        if(c.distance-p.distance>this.length*.5&&ahead<0&&-ahead<blueGap&&c.speed>p.speed+.6){
          this.blue=c;blueGap=-ahead;
        }
      }
      if(ahead>0 && ahead<gap && Math.abs(c.offset-p.offset)<8){
        gap=ahead;
        this.leader={gap,offset:c.offset-p.offset,speed:c.speed,id:c.id};
      }
    }
  }

  protect(c) {
    for(const other of this.entries){
      // The player and active rivals share an oriented contact solver
      // after the player's physics step. No pre-emptive position snaps.
      if(other===c||other.player||other.finished!=null||other.pit)continue;
      const ahead=station(other.distance-c.distance,this.length);
      if(Math.abs(ahead)>13)continue;
      const across=c.offset-other.offset;
      const span=clamp(1-c.k*(c.offset+other.offset)*.5,.48,1.5);
      if(Math.abs(ahead)*span>=5.69 || Math.abs(across)>=2.21)continue;
      if(Math.abs(across)>1.61) {
        const room=this.track.halfWidth(c.distance)-1.17;
        c.offset=clamp(other.offset+Math.sign(across)*2.22,-room,room);
        c.lateral=0;
        if(Math.abs(other.offset-c.offset)>2.13)continue;
      }
      if(ahead>=0) {
        c.speed=Math.min(c.speed,other.speed);
        c.distance-=Math.max(0,5.7/span-ahead);
      }
    }
  }

  resolvePlayer(game) {
    const p=game.pose,s=game.state,L=this.length;
    if(this.elapsed<this.ghostUntil)return;
    for(const c of this.cars){
      if(c.finished!=null || c.pit&&(c.pit.pose?.depth>2.25||Math.abs(c.offset-p.offset)>3))continue;
      const across=p.offset-c.offset;
      const along=station(c.distance-p.d,L);
      const span=clamp(1-p.k*(p.offset+c.offset)*.5,.5,1.5);
      const close=Math.abs(along)*span<7.8&&Math.abs(across)<7.2;
      // Only the broad phase uses track locations. Refresh candidate
      // poses at 240 Hz even between two presentation updates.
      if(close)placeBot(this.track,c);
      const car=close&&{x:s.x,y:s.y,z:p.z,heading:s.heading,spec:s.spec};
      const hit=close&&raceContact(car,c,p.heading);
      if(!hit){
        // Re-arm damage only after the two oriented bodies actually part.
        // Road offsets alone oscillate at the inside of a tight bend.
        if(c.contact&&(!close||!raceContact(car,c,p.heading,.18)))c.contact=false;
        continue;
      }
      const {forward,sign,side}=hit;
      const closing=(s.speed-c.speed)*(forward?1:-1);
      const first=!c.contact;
      if(first){
        c.contact=true;
        this.contacts++;
        game.invalidate('contact');
        this.tell('与 '+c.name+' 接触 · 留出一条车道',1.5);
        if(!side&&closing>2)game.car.impact(forward?'frontWing':'rearWing',Math.min(6,.31*closing));
      }
      if(side) {
        const overlap=hit.across+.004;
        const dy=sign*Math.min(.7,overlap*.49);
        p.offset+=dy;
        s.x-=p.s*dy;s.y+=p.c*dy;
        c.offset-=sign*(overlap-Math.abs(dy));
        c.lateral=0;
        s.v=sign*Math.max(.05,sign*s.v);
        if(first){s.u*=.978;c.speed*=.976;}
      }else if(forward) {
        // Resolve distance before the timing gate, so contact never grants
        // a lap or a position by projecting the player through a stopped car.
        const back=Math.min(1.25,(hit.back+.008)/clamp(1-p.k*p.offset,.5,1.5));
        const next=this.track.at(p.d-back,p.offset);
        s.x=next.x;s.y=next.y;
        game.pose=this.track.project(next.x,next.y,next.d);
        s.u=Math.min(s.u,Math.max(0,c.speed-.23));
        if(first)c.speed+=clamp(.28*closing,0,3.5);
      }else{
        c.distance-=Math.min(1.25,(hit.back+.008)/clamp(1-c.k*c.offset,.5,1.5));
        c.speed=Math.min(c.speed,Math.max(0,s.speed-.62));
        if(first)s.u+=clamp(.25*closing,0,2.3);
      }
      s.speed=Math.hypot(s.u,s.v);
      placeBot(this.track,c);
    }
  }

  syncPlayer(game,dt) {
    super.syncPlayer(game);
    const p=this.player,s=game.state;
    const old=p.previousDistance??p.start;
    if(this.opts.solo)return;
    if(dt>0&&p.distance>old)this.crossed(p,old,dt);
    p.previousDistance=p.distance;
    p.best=game.best;
    if(p.finished!=null||this.tick%12===0||dt===0)this.sort();
    if(p.finished!=null){this.phase='finished';this.classified=true;}
    else if(!s.fuel && s.speed<.65){
      this.phase='finished';this.retired=true;this.sort();
    }
  }

  sort() {
    const before=this.player.order;
    this.order.sort((a,b)=>b.completed-a.completed||
      (a.finished!=null&&b.finished!=null?a.finished-b.finished:b.distance-a.distance)||a.grid-b.grid);
    for(let i=0;i<this.order.length;i++)this.order[i].order=i+1;
    if(this.elapsed>0&&this.player.order<before)this.passes+=before-this.player.order;
  }
  // Compare the trailing car's current station to the time the leading
  // car passed it, instead of comparing two different, stale timing gates.
  liveInterval(a,b) {
    if(!a||!b||a.distance-b.distance>=this.length)return null;
    if(b.finished!=null||a.distance<=b.distance)return this.interval(a,b);
    const k=Math.floor(b.distance/16),n=a.times.length;
    const i=((k%n)+n)%n,j=(i+1)%n;
    if(a.stamps[i]!==k)return null;
    const from=a.times[i],reached=a.stamps[j]===k+1;
    const to=reached?a.times[j]:a.finished??this.elapsed;
    const span=reached?16:a.distance-16*k;
    const at=from+(to-from)*unit((b.distance-16*k)/Math.max(span,.001));
    return Math.max(0,this.elapsed-at);
  }
  interval(a,b) {
    if(!a||!b)return null;
    if(a.finished!=null&&b.finished!=null&&a.completed===b.completed)return b.finished-a.finished;
    if(Math.abs(a.distance-b.distance)>=this.length)return null;
    const step=Math.floor(Math.min(a.distance,b.distance)/16),n=a.times.length;
    for(let k=step;k>=step-3;k--) {
      const i=((k%n)+n)%n;
      if(a.stamps[i]===k&&b.stamps[i]===k)return b.times[i]-a.times[i];
    }
    return null;
  }
}
