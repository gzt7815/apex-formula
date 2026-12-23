import {angle,wrap} from './circuit.js';
import {energyMap,overtakeLine} from './energy-2026.js';
import {raceContact} from './race-contact.js';
import {specFor} from './formula-specs.js';
import {clamp,approach,unit} from './spec.js';
import {paceCurve,reachable,demandAt} from './pace.js';
import {activeLane,gridSlot,station} from './pit-lane.js';
import {compounds,PitStop,tyreWear} from './pit-service.js';
import {coverLane,detectionZones,energyPlan,equipDriver,harvest,hybridStep,
  passingLane,pitDecision,wearRates} from './race-craft.js';

import {drivers} from './race-options.js';
export {drivers,raceOptions,raceLevels,raceLengths,gridChoices} from './race-options.js';

const nextCompound=tyre=>!compounds.includes(tyre)?tyre:tyre==='medium'?'hard':'medium';

// Closing speed and space, not position in the classification, determine
// the pedal request. When the two cars have independent lanes, release it.
export function followingSpeed(v,lead,gap,offset){
  if(gap<=0||gap>155||Math.abs(offset)>2.62||gap<5.6&&Math.abs(offset)>1.62)return Infinity;
  const closing=Math.max(0,v-lead.speed);
  const space=gap-8.2-.16*v-.25*closing;
  let delta=space<=0?Math.max(-17,space*1.4):Math.min(space*.94,Math.sqrt(18*space));
  if(lead.braking&&space>0)delta=Math.min(delta,Math.sqrt(lead.speed**2+32*space)-lead.speed);
  return Math.max(0,lead.speed+delta);
}

// The planner must use the same steering envelope as move(). On a fast
// change of direction a rival can still be travelling towards us at the
// lateral speed limit when the racing line begins to sweep across.
const lateralMax=5.65,lateralAccel=14.2;
function parallelLane(field,c,o,gap,side,offset,parallel){
  if(o.speed<35||c.speed<35||Math.abs(offset)>1.6)return parallel;
  const initial=side*c.lateral;
  let required=side*parallel;
  for(const t of [.45,.64,.82,1,1.18,1.36]){
    if(Math.abs(gap+(o.speed-c.speed)*t)>7.7)continue;
    const path=field.lineAt(o.distance+o.speed*t)+offset;
    if(side*(path-o.offset)<3.65*t)continue;
    // Integrate bounded lateral acceleration, then constant speed. Keep
    // the position controller's lead time when we're already moving away.
    const build=Math.min(t,(lateralMax-initial)/lateralAccel);
    const reach=build*(initial+.5*lateralAccel*build)+(t-build)*lateralMax;
    const usable=reach-Math.min(t,.21)*Math.max(0,initial);
    required=Math.max(required,side*path+3.02-usable);
  }
  return side*required;
}

const leftOf=p=>p.offset<0?1:-1;
const lerp=(a,b,t)=>a+(b-a)*t;
const pace={club:.695,sport:.856,pro:.988};
const smoothStep=(x,a,b)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t);};

function placeBot(track,c) {
  const q=c.pit?.pose??track.at(c.distance,c.offset);
  const steer=c.pit?.steer??Math.atan(c.spec.wheelbase*c.curve);
  const yaw=c.pit?0:Math.atan2(c.lateral,Math.max(3,c.speed));
  c.x=q.x;c.y=q.y;c.z=q.z;c.d=q.d;c.k=q.k;
  c.slope=q.slope;c.cross=q.cross;c.steer=steer;
  c.roadHeading=q.roadHeading??q.heading;
  c.heading=q.heading+yaw;
}

function entry(track,slot,player,index,opts,vehicle) {
  const [name,color,compound,number]=player?
    ['你',vehicle.accent,vehicle.compound??'medium',vehicle.number??'27']:drivers[index];
  const {distance,offset}=gridSlot(track,slot),id=player?'player':'bot'+index;
  const car={id,spec:specFor(vehicle),grid:slot,name,color,number,compound,player,distance,offset,initial:offset,start:distance,
    completed:0,best:null,last:null,lapStart:0,order:slot+1,finished:null,stops:0,
    pit:null,lastStop:null,requested:0,next:nextCompound(compound),
    speed:0,lateral:0,braking:false,wear:0,fuel:opts.fuel,tread:0,rotation:0,
    curve:0,k:0,focus:null,side:0,hold:0,contact:false,
    elapsed:0,attack:0,tow:0,velocity:0,line:offset,bias:((index*13)%7-3)*.085,
    reaction:.104+(index*71%11)*.018,pace:pace[opts.level]*(1.019-.006*slot+(index%3-1)*.012),
    signals:new Float64Array(track.zones.length+1).fill(-Infinity)};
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
export class RaceTraffic {
  constructor(track,line,opts,vehicle) {
    this.track=track;
    this.line=line;
    this.length=track.length;
    this.layout=activeLane(track);
    this.opts=opts;
    this.entries=Array.from({length:opts.size},(_,i)=>entry(track,i,i===opts.slot,i-(i>opts.slot?1:0),opts,vehicle));
    this.cars=this.entries.filter(c=>!c.player);
    this.player=this.entries[opts.slot];
    this.order=this.entries.slice();
    const field={model:vehicle.model,fuel:opts.fuel};
    this.reference=reachable(line,track,paceCurve(line,field,{lateral:.99,braking:1.23,smoothing:19}),field,false);
    this.elapsed=0;this.tick=0;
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
    this.alert=null;
  }

  lineAt(d){
    const {step,points:p}=this.line;
    const q=wrap(d,this.length)/step,i=Math.min(p.length-1,Math.floor(q));
    return lerp(p[i].offset,p[(i+1)%p.length].offset,q-i);
  }
  tell(text,seconds=2.4){this.alert={text,until:this.elapsed+seconds};}
  nextStop(c) {
    const {entry}=this.layout;
    const crossing=(Math.floor((c.distance-entry)/this.length)+1)*this.length;
    return crossing<this.opts.laps*this.length?crossing:0;
  }
  request() {
    const p=this.player;
    if(p.pit||this.phase==='finished')return false;
    if(p.requested){p.requested=0;this.tell('已取消进站');return false;}
    p.requested=this.nextStop(p);
    if(!p.requested)this.tell('已过最后一次进站机会');
    return !!p.requested;
  }
  stopWindow(){
    const p=this.player,L=this.length;
    const first=Math.round(this.nextStop(p)/L);
    const lap=Math.round(p.requested/L);
    const last=Math.min(this.opts.laps-1,first+99);
    return {first,lap,last,earlier:lap>first&&first>0,later:lap>0&&lap<last};
  }
  shiftStop(delta){
    const p=this.player,{lap,earlier,later}=this.stopWindow();
    if(!p.requested||p.pit||this.phase==='finished'||!(delta<0?earlier:later))return;
    p.requested=(lap+Math.sign(delta))*this.length;
  }
  tyre(direction=1) {
    const p=this.player;
    if(!compounds.includes(p.compound))return;
    if(!p.pit&&this.phase!=='finished')
      p.next=compounds[(compounds.indexOf(p.next)+direction+compounds.length)%compounds.length];
  }
  // An entry is reserved for one specific passage. Reversing across it,
  // starting behind the timing line or a late call cannot credit a lap.
  enter(c,manual=false) {
    const delta=c.distance-c.requested-this.layout.entry;
    if(!c.requested||delta<0||c.pit)return false;
    if(!manual&&(delta>1.5||Math.abs(c.offset)>this.track.halfWidth(c.distance)+.35)||
        Math.abs(angle(c.heading-c.roadHeading))>.85){
      c.requested=0;
      if(c.player)this.tell('已错过入口，请下一圈重新预约');
      return false;
    }
    c.pit=new PitStop(this.track,c,c.requested,c.next,manual);
    c.requested=0;
    c.side=0;c.lateral=0;
    if(!c.player){
      c.focus=c.pressure=c.yieldTo=null;
      c.attack=0;c.drsTicket=false;c.intent='pit';
    }
    return true;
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
  service(c,dt) {
    const stop=c.pit;
    stop.advance(dt,this.pitCeiling(c));
    c.speed=stop.speed;c.offset=stop.pose.offset;c.distance=stop.distance;
    if(stop.changed) {
      c.stops++;
      c.compound=stop.compound;
      c.wear=0;c.tread=0;
      c.next=nextCompound(c.compound);
    }
    if(stop.done){
      c.lastStop=stop.elapsed;
      c.previous=c.distance;
      c.pit=null;c.lateral=0;
      if(c.player)this.tell('已出站 · 留意来车',1.7);
    }
  }

  // Two cars taking the same line can have very different lateral offsets
  // as the leading car turns in. Compare them at matching stations, keeping
  // a passing lane open only while it remains wide enough up the road.
  passingRoom(p,c,gap) {
    const across=c.offset-p.offset;
    // In a switchback the following car can still be rotating into the
    // space under the lead car's rear wing. A temporary lateral gap at
    // different stations doesn't establish a second lane. Project the
    // nose and the lane at the leader, including off-line recovery.
    // At speed the centerline can still be straight when the leader starts
    // crossing lanes. Look at the swept lane before its rear axle is clear.
    const converge=gap>3.4&&gap<9.5&&c.braking&&Math.abs(across)<4.3&&
      (Math.abs(c.lateral)>2.2||Math.abs(p.speed*Math.sin(p.heading-p.roadHeading))>2.2);
    if(gap>2.7&&gap<24&&Math.abs(across)<7.4&&p.speed>5&&
        (converge||Math.max(Math.abs(p.k),Math.abs(c.k))>.017||Math.min(p.speed,c.speed)<24)){
      const side=Math.sign(across);
      const t=clamp(gap/Math.max(9,p.speed),.19,.62);
      const reach=clamp((p.speed*t+2.45)*Math.sin(p.heading-p.roadHeading),-5.1,5.1);
      const here=side*(across+clamp(c.lateral*t,-1.9,1.9)-reach);
      const lane=side*(c.offset-this.lineAt(c.distance));
      const nearPath=Math.abs(p.offset-this.lineAt(p.distance))<2.85;
      const sweep=clamp((Math.abs(p.k)+Math.abs(c.k))*12,0,1.2);
      if(here<2.78+sweep||nearPath&&lane<2.68+sweep)return 0;
    }
    if(gap<6.8||gap>124||Math.abs(across)<2.62)return across;
    const playerLane=p.offset-this.lineAt(p.distance);
    if(Math.abs(playerLane)>1.65)return across;
    const side=Math.sign(across);
    const laneAt=d=>this.lineAt(d)+playerLane;
    const clear=side*(c.offset-laneAt(c.distance));
    if(clear<3||side*(c.line-laneAt(c.distance+Math.max(2,c.speed*.2)))<2.8)return 0;
    const preview=clamp((gap+14)*Math.max(c.speed,12)/Math.max(7,p.speed-c.speed),54,196);
    for(let ds=0;ds<preview;ds+=16){
      const d=c.distance+ds;
      if(this.track.halfWidth(d)-1.35-side*laneAt(d)<3.42)return 0;
    }
    return across;
  }

  plan(c) {
    if(c.finished!=null || c.pit)return;
    this.schedule(c);
    const v=c.speed,d=c.distance,point=this.line.at(d);
    const room=Math.max(1,this.track.halfWidth(d)-1.32);
    const following=Math.max(17,v*(.56+.12*c.style.attack)),look=Math.max(2,v*.2);
    let goal=clamp(this.lineAt(d+look)+c.bias,-room,room);
    const reference=demandAt(this.line,this.reference,d+v*.12);
    // A late dive into a hairpin needs room through the apex. Once the
    // braking run begins, a following car that hasn't established overlap
    // must stay behind through turn-in, even as the lead changes offset.
    const corner=this.track.next(point.d);
    const gapToEntry=this.track.gap(point.d,corner);
    const tightEntry=corner.radius<76 && (gapToEntry>0||point.d<corner.apex+5) &&
      gapToEntry<Math.max(24,.64*v+(v*v-18*18)/38);
    // A rolling queue can enter the first hairpin three abreast. Decide
    // before the lead cars brake, when they still have speed to change
    // lanes. Cars that already have overlap keep their existing lane.
    const packEntry=corner.id===1&&d<this.length&&corner.radius<95&&
      (gapToEntry>0||point.d<corner.apex+10)&&gapToEntry<Math.max(58,v*1.6+(v*v-18*18)/32);
    const grip=1+(c.compound==='soft'?.031:c.compound==='hard'?-.024:0)
      -.106*c.wear-.22*unit((c.wear-.71)/.29)**2;
    let target=reference*c.pace*grip*(1-.00049*c.fuel);
    const onGrid=1-smoothStep(d-c.start,13,93);
    goal=lerp(goal,c.initial,onGrid);
    let front=null,headway=135,min=-room,max=room;
    let lapping=null,blueGap=135,backOut=Infinity,chaser=null,behind=84;
    let leftClear=true,rightClear=true,avoid=null,nearest=Infinity;
    for(const o of this.entries){
      if(o===c || o.finished!=null || o.pit && (o.pit.pose?.depth>2.25||Math.abs(o.offset)>room+3) ||
          o.player&&this.elapsed<this.ghostUntil)continue;
      const gap=station(o.distance-d,this.length),across=o.offset-c.offset;
      if(gap<0&&-gap<behind&&!o.pit&&Math.abs(across)<3.5){chaser=o;behind=-gap;}
      if(o.distance-d>this.length*.5&&gap<0&&-gap<blueGap&&!o.pit&&
          (o.speed>v+.9||gap> -33&&o.speed>Math.max(12,v-4.2))){
        lapping=o;blueGap=-gap;
      }
      // Read an obstruction before entering its stopping envelope. Choose
      // the wider side and keep that corridor until the rear clears it.
      if(o.speed<5 && this.elapsed>.85 && gap> -8 && gap<Math.max(45,v*1.56) &&
         gap<nearest && (o.player || gap>0&&Math.abs(across)<2.7)){
        avoid=o;nearest=gap;
      }
      // A car 8 m behind on the other side of the grid is not alongside.
      // Look to the hairpin, not just the point where braking starts. If
      // there is no run left to complete the pass, leave a braking gap.
      const runToTurn=corner.apex-point.d;
      const closing=Math.max(0,v-o.speed);
      // Only very wide approaches leave space for a third lane to close.
      // In a narrow queue the nearest car ahead already paces that lane.
      const wide=room>6.55;
      const shortRun=wide&&o.player&&!o.pit&&corner.radius<55&&o.speed>9&&
        runToTurn>0&&runToTurn<Math.max(85,v*3.8)&&gap>3.65&&gap<24&&
        closing*runToTurn/Math.max(v,12)<gap+7;
      const queue=packEntry&&!o.pit&&o.speed>6&&gap>3.1&&gap<Math.max(22,v*.68)&&
        (o.player||Math.abs(across)<3.3);
      const staggered=queue||shortRun||o.player&&tightEntry&&o.speed>4.9&&gap>3.65&&gap<Math.max(23,v*1.1);
      let shared=staggered||Math.abs(across)<2.62;
      if(o.player&&!o.pit&&o.speed>5&&gap>0&&gap<60&&!shared&&Math.abs(across)<5.6){
        // Do not gain a run at the player's rear axle because two cars
        // on the same curving lane have different offsets for a moment.
        const eta=clamp((gap-5.4)/Math.max(5,v-o.speed),.1,.62);
        const future=o.offset+clamp(o.speed*Math.sin(o.heading-o.roadHeading)*eta,-2.6,2.6);
        const lane=c.offset+clamp(c.lateral*eta,-2.4,2.4);
        shared=Math.abs(future-lane)<2.62;
        if(!shared&&Math.abs(o.offset-this.lineAt(o.distance))<1.45){
          const ref=this.lineAt(o.distance+o.speed*eta);
          shared=Math.abs(ref-lane)<2.32;
        }
      }
      if(gap>0 && gap<headway && shared){
        front=o;headway=gap;
      }
      if(Math.abs(gap)<8.9 && Math.abs(across)<5.6) {
        // Once alongside, protect the other lane until the rear axle clears it.
        if(across>1.12)max=Math.min(max,o.offset-2.55);
        else if(across< -1.12)min=Math.max(min,o.offset+2.55);
      }
      // In an overlap the outside lane can disappear before the next
      // apex. Watch the approaching axle, not only the centre at this tick.
      if(o.player&&!o.pit&&o.speed>8&&gap>-14&&gap<16&&Math.abs(across)>1.28){
        const side=-Math.sign(across);
        const offset=o.offset-this.lineAt(o.distance);
        const heading=Math.sin(o.heading-o.roadHeading);
        const forecast=t=>{
          const path=this.lineAt(o.distance+o.speed*t);
          const direct=o.offset+clamp(heading*o.speed*t,-3.4,3.4);
          return Math.abs(offset)<1.6?lerp(path+offset,direct,.23):direct;
        };
        // On the inside of a hairpin the front wing sweeps sideways
        // before the rear wheels clear. Leave the nose room to turn.
        const sweep=Math.abs(point.curvature)>.021&&Math.abs(gap)<10
          ?Math.min(1.22,Math.abs(point.curvature)*12+2.6*Math.abs(heading)):0;
        const margin=2.72+Math.max(sweep,wide?Math.min(1.36,3.5*Math.abs(heading)):Math.min(.42,1.6*Math.abs(heading)));
        const parallel=parallelLane(this,c,o,gap,side,offset,forecast(.23)+side*margin);
        if(side>0)min=Math.max(min,Math.min(room,parallel));
        else max=Math.min(max,Math.max(-room,parallel));
        // The other car may still be on the outside straight when our
        // nose reaches its rear tyre. Check the *apex* space while we
        // can still slot in behind it without stopping in the turn.
        const runsOut=gap>1.65&&gap<12&&corner.radius<48&&side===corner.side&&
          runToTurn>0&&runToTurn<Math.min(58,v*2.45)&&Math.abs(offset)<1.85&&
          this.track.halfWidth(corner.apex)-1.32-side*(this.lineAt(corner.apex)+offset)<margin+.83;
        const pinched=runsOut||room-side*forecast(.68)<margin+.42||
          wide&&tightEntry&&room-side*forecast(.98)<margin+.55;
        // Recognise a faster car from behind *before* it reaches the rear
        // tyre. Waiting until both axles are level is too late on a taper.
        const closingFromBehind=gap<0&&o.speed>v+.75&&-gap<6.4+(o.speed-v)*.97;
        if((gap> -2.3||closingFromBehind)&&gap<16&&pinched){
          const deficit=Math.max(0,9-gap);
          if(gap>=0||v<o.speed+2)backOut=Math.min(backOut,Math.max(0,o.speed-Math.min(17,1.4*deficit)));
        }
      }
      if(gap>-12&&gap<18) {
        if(across>1&&across<4.86)leftClear=false;
        if(across< -1&&across> -4.86)rightClear=false;
      }
    }
    const inReach=front&&headway<following && (v>front.speed-.28||front.speed<target-2.6);
    const late=front&&(tightEntry||packEntry)&&front.speed>4.9&&headway>3.1;
    if(!c.yieldTo && inReach && !late && c.hold<this.elapsed && (Math.abs(point.curvature)<.009 || front.speed<13)) {
      const left=room-front.offset>=3.04&&leftClear;
      const right=room+front.offset>=3.04&&rightClear;
      if(left||right) {
        const side=passingLane(this,c,front,headway,corner,gapToEntry,left,right);
        if(side){
          c.side=side;c.focus=front;
          c.hold=this.elapsed+1.33+.64*c.style.attack;
        }
      }
    }
    c.attack=0;
    if(c.focus) {
      const gap=station(c.focus.distance-d,this.length);
      const abort=((tightEntry||packEntry)&&c.focus.speed>4.9&&gap>3.1)||c.focus.pit||
        gap>6.15&&room-c.side*c.focus.offset<2.82;
      if(abort||gap< -8.6||gap>82||this.elapsed>c.hold&&gap>9||c.focus.finished!=null) {
        c.side=0;c.focus=null;c.hold=this.elapsed+.22;
      }else{
        goal=c.focus.offset+c.side*3.22;
        c.attack=1;
        target*=1+.008*c.style.attack;
      }
    }
    if(!avoid&&!lapping)goal=coverLane(this,c,chaser,behind,point,corner,gapToEntry,goal,room);
    else c.pressure=null;
    if(avoid) {
      const side=leftOf(avoid);
      const corridor=clamp(avoid.offset+side*3.65,-room,room);
      if(side*(goal-corridor)<0 || nearest>0)goal=corridor;
      if(nearest>0&&nearest<12&&Math.abs(c.offset-avoid.offset)<2.56){
        // A staggered grid can fill both mirrors. A following car must
        // yield, rather than veto the lead car's escape to an open lane.
        if(side<0)min=-room;
        else max=room;
      }
    }
    // A car about to be lapped leaves the reference line on a clear
    // straight. Hold the chosen side until both axles are clear. Never
    // dive across a braking zone, the pit split or an overlapping car.
    const wave=c.yieldTo;
    if(wave){
      const rel=station(wave.distance-d,this.length);
      if(rel>17||rel< -176||wave.finished!=null||wave.pit||c.requested){
        c.yieldTo=null;c.yieldSide=0;
      }
    }
    if(!c.yieldTo&&lapping&&!c.requested&&Math.abs(point.curvature)<.0027&&
        Math.abs(this.line.at(d+Math.max(20,v*.78)).curvature)<.0045){
      const desire=this.lineAt(d+Math.max(15,v*.47)),pref=desire>0?-1:1;
      const can=s=>{
        if(!(s>0?leftClear:rightClear))return false;
        for(let t=0;t<=2;t+=.4){
          const x=d+Math.max(14,v)*t;
          if(this.track.halfWidth(x)-1.32-this.lineAt(x)*s<3.48)return false;
        }
        return true;
      };
      const tight=blueGap<Math.max(10,(lapping.speed-v)*.96+6);
      const dir=tight?Math.sign(c.offset-lapping.offset):can(pref)?pref:-pref;
      if(dir&&can(dir)&&(!tight||Math.abs(c.offset-lapping.offset)>1.4)){
        c.yieldTo=lapping;c.yieldSide=dir;
        c.side=0;c.focus=null;
      }
    }
    if(c.yieldTo&&!avoid){
      const side=c.yieldSide;
      const left=station(c.distance-c.yieldTo.distance,this.length);
      // A driver using the middle of the straight also needs a real
      // corridor. Moving four metres off the ideal line can land on them.
      const other=c.yieldTo;
      const edge=Math.max(2.68,side*this.lineAt(d+look)+4.45,side*other.offset+3.38);
      const targetLane=side*Math.min(room,edge);
      const overlapping=left<13&&left> -11;
      const enough=side*(targetLane-this.lineAt(d+look))>3.2;
      if(enough||overlapping){
        goal=targetLane;
        if(overlapping){
          const parallel=c.yieldTo.offset+side*3.1;
          if(side*(parallel-goal)>0)goal=parallel;
        }
        if(left>0&&left<98&&Math.abs(point.curvature)<.0048)target*=.89;
        const clear=!other.player||left<5.6||Math.abs(this.passingRoom(other,c,left))>2.62;
        if(clear&&left<25&&left>-9&&side*(c.offset-other.offset)>2.58){
          let closes=false;
          for(const t of [.32,.64,1,1.42]){
            const at=other.distance+other.speed*t;
            if(this.track.halfWidth(at)-1.36-side*this.lineAt(at)<3.24){closes=true;break;}
          }
          const dv=closes?clamp((left+10)*.97,3,18):clamp((left+9)*.48,2,9);
          // Keep moving if the other car also yields. A wave-by should
          // not feed two mutually decreasing speed targets into a hairpin.
          target=Math.min(target,Math.max(target*.66,other.speed-dv));
        }
      }
      c.attack=0;
    }
    if(min>max){goal=c.offset;target*=.87;}
    else goal=clamp(goal,min,max);
    c.tow=front?unit(1-headway/135)*unit(1-Math.abs(front.offset-c.offset)/2.6):0;
    // Wake helps in a straight line but costs front-end load in a turn.
    // Keep some margin for the exit instead of blindly following a tail.
    const cornerLoad=unit(Math.abs(point.curvature)*v*v/27);
    target*=1+.026*c.drsOpening-.039*cornerLoad*c.tow;
    if(c.wear>.56&&!c.attack&&!c.pressure)target*=1-.019*c.style.save*cornerLoad;
    if(front){
      const desired=(packEntry&&front.player?15.3:tightEntry&&front.player?12.6:10.3)+.12*v;
      const margin=headway-desired;
      const safe=margin>=0?Math.sqrt(front.speed**2+30*margin):Math.max(0,front.speed+margin*1.64);
      const escape=front.speed<5 && Math.abs(goal-front.offset)>2.65;
      target=Math.min(target*(1+.028*c.tow*(1-cornerLoad)),escape?Math.max(3.6,safe):safe);
    }
    if(c.requested) {
      const gap=c.requested+this.layout.entry-d;
      if(gap<133) {
        if(min<=max)goal=clamp(lerp(goal,this.layout.side*room*.58,unit((133-gap)/120)),min,max);
        target=Math.min(target,Math.sqrt(41**2+22*Math.max(0,gap)));
      }
    }
    c.evading=avoid&&nearest>0&&nearest<14&&Math.abs(avoid.offset-c.offset)<2.66;
    c.line=clamp(goal,-room,room);
    c.curve=point.curvature;
    c.velocity=Math.min(target,backOut);
    const left=c.requested?c.requested+this.layout.entry-d:this.opts.laps*this.length-d;
    c.ersPlan=energyPlan(c,tightEntry,left);
    c.intent=avoid?'avoid':c.yieldTo?'yield':c.requested?'box':c.focus?'pass':
      c.pressure?'defend':front&&c.tow>.34?'tow':c.wear>.56?'save':'pace';
  }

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
    const p=this.player,s=game.state,road=game.pose;
    const old=p.previousDistance??p.start;
    p.speed=s.speed;p.distance=game.distance;p.offset=road.offset;
    p.heading=s.heading;p.roadHeading=road.heading;p.steer=s.steerAngle;
    p.braking=s.brake>.04;
    p.x=s.x;p.y=s.y;p.z=road.z;p.d=road.d;p.k=road.k;
    p.wear=tyreWear(s);p.fuel=s.fuel;p.compound=s.compound;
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
