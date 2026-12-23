import {CAR,unit} from '../physics/spec.js';
import {wrap} from '../circuits/circuit.js';
import {roadRPM} from '../physics/powertrain.js';
import {lessonAt} from './instructor.js';
import {showingDemo} from '../controls/control-trace.js';

// These are display decisions only. The coach, line, brake assist and
// gearbox continue to issue their own commands on the physics clock.
export function brakeCue(game){
  const {pose:p,state:s,challenge:c,training:run,feedback}=game;
  if(game.race&&(game.race.phase!=='running'||game.race.player.pit))return null;
  if(game.projection===false||!game.started||s.speed<5||run?.result||
    Math.cos(s.heading-p.heading)<.45||feedback.current && feedback.priority>=4 && feedback.priority!==8)return null;
  const l=lessonAt(game);
  if(!l||l.phase==='turn'||l.phase==='exit')return null;
  const {z,gap,gear}=l,n=game.track.length;
  const controls=c?.group==='controls',drill=c?.id==='brake';
  if(run && gap>run.plan.length-game.distance)return null;
  const demo=showingDemo(game);
  const braking=s.brake>.08,assisted=!demo && s.aids.autoBrake>.05;
  const distance=wrap(z.end-p.d,n),span=wrap(z.end-z.start,n);
  let phase=l.phase;
  if(controls){
    // The control exercises ask for brake pressure to close DRS or start
    // regeneration. They have no target corner speed or gear.
    if(c.id!=='energy-deploy'?!run.trace.wingQualified:!run.trace.boostQualified)return null;
    // The wing exercise accepts braking up to eight metres before the
    // stripe. Its coach already starts to squeeze the pedal in that window.
    if(!gap || gap<=8&&braking)phase='brake';
  }else if(gap){
    if(!demo&&braking&&gap<Math.max(6,s.speed*.17))phase='brake';
    // A much slower approach should not get a countdown to heavy braking.
    if(s.speed*s.speed+10*gap<=(z.speed+3)**2)return null;
  }else if(s.speed<=z.speed+3){
    phase=braking?'release':'balance';
  }else if(drill){
    phase=distance<22?'release':'brake';
  }else if(phase==='balance' && !braking && !assisted){
    // A driver who arrived below the reference can run into it partway
    // through the zone. Keep the marker as a reference, avoid calling for
    // an unnecessary second squeeze when already at the target speed.
    const need=(s.speed**2-z.speed**2)/24+.2*s.speed;
    if(need>=distance && Math.abs(p.k)<=.006)phase='brake';
  }
  if(phase==='balance' && braking)phase='release';
  const remaining=phase==='prepare'?gap/Math.max(55,s.speed*2.7):distance/Math.max(1,span);
  const manual=!demo && (game.gearbox==='manual'||drill);
  const dropping=!controls&&s.gear>gear;
  // Distinguish the eventual corner gear from the next *single* safe
  // paddle press. Wheelspin, a queued press or a clutch cut veto the latter.
  let shift=0;
  if(phase==='brake' && manual && dropping && braking && !s.downQueue.length &&
    s.shiftRemaining<=0 && s.downshiftAge>.16 && (!drill||run.trace.brakeTime>.23)){
    const rear=.5*(s.spec??CAR).radius*(s.wheels[2].omega+s.wheels[3].omega);
    if((drill||l.ready) && roadRPM(s.gear-1,Math.max(s.speed,rear),s.spec)<(s.spec??CAR).shiftRPM-600)shift=s.gear-1;
  }
  return {z,phase,gear:controls?null:gear,gap,remaining:unit(remaining),demo,manual,shift,
    braking,assisted,dropping,queued:!!s.downQueue.length};
}

// Share the physical crossing point between the perspective and plan views.
// A line passes under the camera just after the countdown reaches zero.
export function brakeMarker(game){
  if(game.projection===false)return null;
  const cue=brakeCue(game);
  if(!cue||!cue.gap && wrap(game.pose.d-cue.z.start,game.track.length)>7)return null;
  return cue.z;
}
