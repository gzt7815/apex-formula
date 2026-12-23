import {CAR, DT, G, REAR_PEAK_RATIO, unit, clamp, approach, rackTravel} from '../physics/spec.js';
import {angle, HALF} from '../circuits/circuit.js';
import {lineSteering} from './instructor.js';

// A new approaching turn takes priority over an exit cue on short links.
export const RELEASE_SECONDS=1.45;

function ramp(x) {
  x=unit(x);
  return x*x*(3-2*x);
}

export function resetSteering(session) {
  const s=session.state;
  session.rack=clamp(s.steerAngle/rackTravel(s),-1,1);
  session.rackRate=0;
  session.exitHold=session.changeover=null;
}

// Display a change of direction just before a linked apex. A cue at the
// boundary itself gives the driver no time to release and reverse the input.
export function linkedTurn(track,turn,d,speed){
  if(d<Math.max(turn.start,(turn.start+turn.end)*.5)||d>turn.end||speed<=5)return null;
  const next=track.turns[turn.id];
  return next&&next.side!==turn.side&&next.start-turn.end<12&&
    next.start-d<Math.min(23,speed*.86)?next:null;
}

// Use the same line as the instructor. The beginner still has to pick a
// direction; only the explicit follow mode takes a corner on its own.
function guided(session,axis,demand,analog) {
  const {state:s,pose:p,track,training}=session,speed=s.speed;
  const straightDrill=training && !training.plan.turn && !training.plan.iconic &&
    training.plan.length<track.length-1;
  if(session.mode!=='beginner'||straightDrill||speed<=5||
     Math.abs(angle(s.heading-p.heading))>=.53||Math.abs(p.offset)>=(p.edge??HALF)+2){
    session.exitHold=session.changeover=null;
    return demand;
  }
  const turn=track.next(p.d),inTurn=track.inBend(p.d);
  const amount=Math.abs(axis),side=Math.sign(axis);
  const linked=inTurn&&linkedTurn(track,turn,p.d,speed);
  if(linked&&side===turn.side&&amount>.065){
    if(session.changeover?.to!==linked)session.changeover={from:turn,to:linked};
    session.changeover.until=s.time+.93;
  }
  const bridge=session.changeover;
  // Only a driver already guiding the previous apex gets a short handover.
  // A missed first turn, holding the old direction or a straight never
  // creates a standing order to steer through subsequent bends.
  const reversing=bridge&&bridge.to===turn&&s.time<bridge.until&&
    p.d-turn.start<Math.min(18,.4*(turn.end-turn.start),speed*(side?.68:.91))&&(!side||side===bridge.from.side);
  if(bridge&&(s.time>=bridge.until||turn===bridge.to&&side===turn.side))session.changeover=null;
  if(amount>.065) {
    session.exitHold=side===turn.side && p.d>=(turn.start+turn.end)/2 &&
      turn.end-p.d<Math.min(32,speed*.87)?turn:null;
    session.holdUntil=s.time+.88;
  }
  const holding=session.exitHold===turn && s.time<session.holdUntil;
  const seconds=track.gap(p.d,turn)/speed;
  const entering=side===turn.side && (inTurn || seconds<1.72);
  const leaving=side && !inTurn && track.turns.some(b=>b.side===side &&
    p.d>=b.end && p.d-b.end<speed*RELEASE_SECONDS);
  const smooth=session.response==='smooth';
  const room=(p.edge??HALF)-Math.abs(p.offset);
  // Retain normal correction close to a verge, on the brakes and before
  // the next turn. Neutral input must not snap a car across an open straight.
  const rejoin=smooth && !inTurn?ramp((seconds-1.28)/1.15)*ramp((room-.92)/1.7)*
    ramp(1-Math.abs(p.k)/.003)*ramp(1-s.brake*2):0;
  const cue=()=>{
    const target=lineSteering(session,null,rejoin);
    // A staggered racing line can begin metres away from a standing
    // start. With a centred stick, ease into that line only once the
    // car has enough speed to finish the lane change. Otherwise an early
    // paddle shift and stop can leave it pointing at the verge.
    const launch=!training&&!session.race&&!inTurn&&session.distance<85&&p.d<95&&
      seconds>2.5&&Math.abs(p.k)<.00045&&room>2.3;
    const blend=launch?Math.max(ramp((speed-16)/8),ramp(amount/.13)):1;
    return demand+(target-demand)*blend*(smooth?ramp((speed-5)/7):1);
  };
  if(reversing||linked&&side===linked.side)return cue();
  if(!analog) return entering || leaving || !axis && (!inTurn||holding)?cue():demand;

  // Neutral on a stick is still analogue. Hand back a straight progressively
  // and let the driver trim the assisted arc or deliberately countersteer.
  if(inTurn && !holding && !entering)return demand;
  const line=cue();
  const neutral=(!inTurn || holding)?line:0;
  const take=ramp(amount/.13);
  const trim=clamp(demand-line,-.22,.22)*.13;
  const target=entering||leaving ? line+trim : demand;
  return neutral+(target-neutral)*take;
}

// Critically damped response integrated on the 240 Hz physics clock.
// No render-frame lerp. Unwinding and countersteering are deliberately
// faster, without storing an extra steering command behind the rack.
function glide(session,target,rate,frequency) {
  const error=target-session.rack;
  const desired=clamp(error*frequency*.5,-rate,rate);
  const gain=1-Math.exp(-2*frequency*DT);
  session.rackRate+=(desired-session.rackRate)*gain;
  const step=session.rackRate*DT;
  if(Math.abs(error)<.00025 || (step*error>0 && Math.abs(step)>=Math.abs(error))){
    session.rack=target;
    session.rackRate=0;
  }else if(step*error>0)session.rack+=step;
  return session.rack;
}

const rearPeak=Math.atan(REAR_PEAK_RATIO);

// On the short-wheelbase car a sustained full stick can demand far more
// lock than the tyres can use. Estimate the geometric steer for a steady
// dry turn, plus a small slip allowance. Change only the input curve:
// no knowledge of the road, extra grip, yaw moment or automatic steering.
function mp44Lock(session,command){
  const s=session.state,c=s.spec;
  if(!command||c?.model!=='mp44'||session.response!=='smooth'||session.car.assists.stability==='off')return null;
  if(s.u<5)return 1;
  const v2=s.speed*s.speed;
  const lateral=c.mu*(G+c.lift*v2/s.mass);
  const angle=Math.atan(c.wheelbase*lateral/v2)+.020;
  const base=rackTravel(s,1);
  let limit=Math.min(1,angle/base);
  // While moving, ease the last part of lock beyond an 8 m geometric
  // turning radius. Additional travel still tightens the turn. Blend back
  // to the entire mechanical range at walking pace for parking and resets.
  const travel=base*(s.rackScale??1);
  const extra=limit*travel-Math.atan(c.wheelbase/8);
  if(extra>0)limit-=ramp((s.u-5)/2)*extra*extra/((extra+.020)*travel);
  // As the car slows, the available rack travel grows just as the rear
  // unloads. Ease the same-side demand near the rear tyre peak. Average
  // both contact patches to cancel toe. Retain the full opposite lock.
  const side=Math.sign(command);
  const usage=side*(s.wheels[2].angle+s.wheels[3].angle)/(2*rearPeak);
  const relief=ramp((usage-.81)/.29);
  const safe=limit*(1-.38*limit*relief);
  return safe+(1-safe)*ramp(-side*s.yawRate/.22);
}

function progressiveStick(stick,limit){
  const x=Math.abs(stick);
  if(limit===null||limit>=1||x<=limit*.6)return stick;
  // Join the unchanged centre with unit slope. The last part of the
  // stick still adds lock instead of hitting a hard stop halfway over.
  const start=limit*.6,span=limit-start,u=(x-start)/(1-start);
  return Math.sign(stick)*(start+span*u/(u+(1-u)*span/(1-start)));
}

export function keySteer(session,axis) {
  const speed=session.state.speed;
  const assisted=mp44Lock(session,axis);
  const lock=assisted??clamp((CAR.wheelbase*16/(speed*speed+128)+.024)/rackTravel(session.state,1),.19,1);
  const demand=guided(session,axis,axis*lock,false);
  const unwind=!axis || demand*session.rack<0 ||
    (assisted!==null&&session.mode!=='beginner'&&Math.abs(demand)<Math.abs(session.rack));
  const rate=unwind?6:1.15+1.6*lock;
  if(session.response==='direct'){
    session.rack=approach(session.rack,demand,DT*rate);
    return session.rack;
  }
  const guiding=session.mode==='beginner' && demand!==axis*lock;
  return glide(session,demand,rate,unwind?86:guiding?82:46);
}

export function padSteer(session,raw) {
  const s=session.state;
  const stick=Number.isFinite(raw)?clamp(raw,-1,1):0;
  const direct=session.response==='direct';
  // Slightly lengthen the useful middle of the stick on fast straights.
  // Preserve the centre calibration before applying the car's usable lock.
  const fast=ramp((s.speed-15)/49);
  const demand=direct?stick:progressiveStick(stick*(1-.23*fast*(1-stick*stick)),mp44Lock(session,stick));
  const target=guided(session,stick,demand,true);
  if(direct)return session.rack=target;
  const reverse=target*session.rack<0;
  const unwind=reverse || Math.abs(target)<Math.abs(session.rack);
  return glide(session,target,unwind?8:5.7-fast*.9,reverse?92:unwind?75:52);
}
