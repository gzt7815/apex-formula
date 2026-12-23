import {clamp,unit} from '../physics/spec.js';
import {demandAt} from '../driving/pace.js';
import {station} from '../circuits/pit-lane.js';
import {coverLane,energyPlan,passingLane} from './race-craft.js';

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
export const lateralMax=5.65,lateralAccel=14.2;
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
export const lerp=(a,b,t)=>a+(b-a)*t;
const smoothStep=(x,a,b)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t);};

// Two cars taking the same line can have very different lateral offsets
// as the leading car turns in. Compare them at matching stations, keeping
// a passing lane open only while it remains wide enough up the road.
export function passingRoom(field,p,c,gap) {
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
    const lane=side*(c.offset-field.lineAt(c.distance));
    const nearPath=Math.abs(p.offset-field.lineAt(p.distance))<2.85;
    const sweep=clamp((Math.abs(p.k)+Math.abs(c.k))*12,0,1.2);
    if(here<2.78+sweep||nearPath&&lane<2.68+sweep)return 0;
  }
  if(gap<6.8||gap>124||Math.abs(across)<2.62)return across;
  const playerLane=p.offset-field.lineAt(p.distance);
  if(Math.abs(playerLane)>1.65)return across;
  const side=Math.sign(across);
  const laneAt=d=>field.lineAt(d)+playerLane;
  const clear=side*(c.offset-laneAt(c.distance));
  if(clear<3||side*(c.line-laneAt(c.distance+Math.max(2,c.speed*.2)))<2.8)return 0;
  const preview=clamp((gap+14)*Math.max(c.speed,12)/Math.max(7,p.speed-c.speed),54,196);
  for(let ds=0;ds<preview;ds+=16){
    const d=c.distance+ds;
    if(field.track.halfWidth(d)-1.35-side*laneAt(d)<3.42)return 0;
  }
  return across;
}

export function planMove(field,c) {
  if(c.finished!=null || c.pit)return;
  field.schedule(c);
  const v=c.speed,d=c.distance,point=field.line.at(d);
  const room=Math.max(1,field.track.halfWidth(d)-1.32);
  const following=Math.max(17,v*(.56+.12*c.style.attack)),look=Math.max(2,v*.2);
  let goal=clamp(field.lineAt(d+look)+c.bias,-room,room);
  const reference=demandAt(field.line,field.reference,d+v*.12);
  // A late dive into a hairpin needs room through the apex. Once the
  // braking run begins, a following car that hasn't established overlap
  // must stay behind through turn-in, even as the lead changes offset.
  const corner=field.track.next(point.d);
  const gapToEntry=field.track.gap(point.d,corner);
  const tightEntry=corner.radius<76 && (gapToEntry>0||point.d<corner.apex+5) &&
    gapToEntry<Math.max(24,.64*v+(v*v-18*18)/38);
  // A rolling queue can enter the first hairpin three abreast. Decide
  // before the lead cars brake, when they still have speed to change
  // lanes. Cars that already have overlap keep their existing lane.
  const packEntry=corner.id===1&&d<field.length&&corner.radius<95&&
    (gapToEntry>0||point.d<corner.apex+10)&&gapToEntry<Math.max(58,v*1.6+(v*v-18*18)/32);
  const grip=1+(c.compound==='soft'?.031:c.compound==='hard'?-.024:0)
    -.106*c.wear-.22*unit((c.wear-.71)/.29)**2;
  let target=reference*c.pace*grip*(1-.00049*c.fuel);
  const onGrid=1-smoothStep(d-c.start,13,93);
  goal=lerp(goal,c.initial,onGrid);
  let front=null,headway=135,min=-room,max=room;
  let lapping=null,blueGap=135,backOut=Infinity,chaser=null,behind=84;
  let leftClear=true,rightClear=true,avoid=null,nearest=Infinity;
  for(const o of field.entries){
    if(o===c || o.finished!=null || o.pit && (o.pit.pose?.depth>2.25||Math.abs(o.offset)>room+3) ||
        o.player&&field.elapsed<field.ghostUntil)continue;
    const gap=station(o.distance-d,field.length),across=o.offset-c.offset;
    if(gap<0&&-gap<behind&&!o.pit&&Math.abs(across)<3.5){chaser=o;behind=-gap;}
    if(o.distance-d>field.length*.5&&gap<0&&-gap<blueGap&&!o.pit&&
        (o.speed>v+.9||gap> -33&&o.speed>Math.max(12,v-4.2))){
      lapping=o;blueGap=-gap;
    }
    // Read an obstruction before entering its stopping envelope. Choose
    // the wider side and keep that corridor until the rear clears it.
    if(o.speed<5 && field.elapsed>.85 && gap> -8 && gap<Math.max(45,v*1.56) &&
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
      if(!shared&&Math.abs(o.offset-field.lineAt(o.distance))<1.45){
        const ref=field.lineAt(o.distance+o.speed*eta);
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
      const offset=o.offset-field.lineAt(o.distance);
      const heading=Math.sin(o.heading-o.roadHeading);
      const forecast=t=>{
        const path=field.lineAt(o.distance+o.speed*t);
        const direct=o.offset+clamp(heading*o.speed*t,-3.4,3.4);
        return Math.abs(offset)<1.6?lerp(path+offset,direct,.23):direct;
      };
      // On the inside of a hairpin the front wing sweeps sideways
      // before the rear wheels clear. Leave the nose room to turn.
      const sweep=Math.abs(point.curvature)>.021&&Math.abs(gap)<10
        ?Math.min(1.22,Math.abs(point.curvature)*12+2.6*Math.abs(heading)):0;
      const margin=2.72+Math.max(sweep,wide?Math.min(1.36,3.5*Math.abs(heading)):Math.min(.42,1.6*Math.abs(heading)));
      const parallel=parallelLane(field,c,o,gap,side,offset,forecast(.23)+side*margin);
      if(side>0)min=Math.max(min,Math.min(room,parallel));
      else max=Math.min(max,Math.max(-room,parallel));
      // The other car may still be on the outside straight when our
      // nose reaches its rear tyre. Check the *apex* space while we
      // can still slot in behind it without stopping in the turn.
      const runsOut=gap>1.65&&gap<12&&corner.radius<48&&side===corner.side&&
        runToTurn>0&&runToTurn<Math.min(58,v*2.45)&&Math.abs(offset)<1.85&&
        field.track.halfWidth(corner.apex)-1.32-side*(field.lineAt(corner.apex)+offset)<margin+.83;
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
  if(!c.yieldTo && inReach && !late && c.hold<field.elapsed && (Math.abs(point.curvature)<.009 || front.speed<13)) {
    const left=room-front.offset>=3.04&&leftClear;
    const right=room+front.offset>=3.04&&rightClear;
    if(left||right) {
      const side=passingLane(field,c,front,headway,corner,gapToEntry,left,right);
      if(side){
        c.side=side;c.focus=front;
        c.hold=field.elapsed+1.33+.64*c.style.attack;
      }
    }
  }
  c.attack=0;
  if(c.focus) {
    const gap=station(c.focus.distance-d,field.length);
    const abort=((tightEntry||packEntry)&&c.focus.speed>4.9&&gap>3.1)||c.focus.pit||
      gap>6.15&&room-c.side*c.focus.offset<2.82;
    if(abort||gap< -8.6||gap>82||field.elapsed>c.hold&&gap>9||c.focus.finished!=null) {
      c.side=0;c.focus=null;c.hold=field.elapsed+.22;
    }else{
      goal=c.focus.offset+c.side*3.22;
      c.attack=1;
      target*=1+.008*c.style.attack;
    }
  }
  if(!avoid&&!lapping)goal=coverLane(field,c,chaser,behind,point,corner,gapToEntry,goal,room);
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
    const rel=station(wave.distance-d,field.length);
    if(rel>17||rel< -176||wave.finished!=null||wave.pit||c.requested){
      c.yieldTo=null;c.yieldSide=0;
    }
  }
  if(!c.yieldTo&&lapping&&!c.requested&&Math.abs(point.curvature)<.0027&&
      Math.abs(field.line.at(d+Math.max(20,v*.78)).curvature)<.0045){
    const desire=field.lineAt(d+Math.max(15,v*.47)),pref=desire>0?-1:1;
    const can=s=>{
      if(!(s>0?leftClear:rightClear))return false;
      for(let t=0;t<=2;t+=.4){
        const x=d+Math.max(14,v)*t;
        if(field.track.halfWidth(x)-1.32-field.lineAt(x)*s<3.48)return false;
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
    const left=station(c.distance-c.yieldTo.distance,field.length);
    // A driver using the middle of the straight also needs a real
    // corridor. Moving four metres off the ideal line can land on them.
    const other=c.yieldTo;
    const edge=Math.max(2.68,side*field.lineAt(d+look)+4.45,side*other.offset+3.38);
    const targetLane=side*Math.min(room,edge);
    const overlapping=left<13&&left> -11;
    const enough=side*(targetLane-field.lineAt(d+look))>3.2;
    if(enough||overlapping){
      goal=targetLane;
      if(overlapping){
        const parallel=c.yieldTo.offset+side*3.1;
        if(side*(parallel-goal)>0)goal=parallel;
      }
      if(left>0&&left<98&&Math.abs(point.curvature)<.0048)target*=.89;
      const clear=!other.player||left<5.6||Math.abs(field.passingRoom(other,c,left))>2.62;
      if(clear&&left<25&&left>-9&&side*(c.offset-other.offset)>2.58){
        let closes=false;
        for(const t of [.32,.64,1,1.42]){
          const at=other.distance+other.speed*t;
          if(field.track.halfWidth(at)-1.36-side*field.lineAt(at)<3.24){closes=true;break;}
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
    const gap=c.requested+field.layout.entry-d;
    if(gap<133) {
      if(min<=max)goal=clamp(lerp(goal,field.layout.side*room*.58,unit((133-gap)/120)),min,max);
      target=Math.min(target,Math.sqrt(41**2+22*Math.max(0,gap)));
    }
  }
  c.evading=avoid&&nearest>0&&nearest<14&&Math.abs(avoid.offset-c.offset)<2.66;
  c.line=clamp(goal,-room,room);
  c.curve=point.curvature;
  c.velocity=Math.min(target,backOut);
  const left=c.requested?c.requested+field.layout.entry-d:field.opts.laps*field.length-d;
  c.ersPlan=energyPlan(c,tightEntry,left);
  c.intent=avoid?'avoid':c.yieldTo?'yield':c.requested?'box':c.focus?'pass':
    c.pressure?'defend':front&&c.tow>.34?'tow':c.wear>.56?'save':'pace';
}
