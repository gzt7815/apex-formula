import { angle } from '../circuits/circuit.js';
import { instructor } from '../driving/instructor.js';
import { roadRPM } from '../physics/powertrain.js';
import { CAR, clamp, rackTravel } from '../physics/spec.js';

// Demonstrations never write car state or award a result. Every pedal,
// paddle and steering sample goes through the same 240 Hz lesson as the player.
const opening = id => id === 'lap' || id === 'race';
const idle = Object.freeze({ axis:null, steer:0, throttle:0, brake:0 });

function endpoint(session) {
  const { challenge, track, training } = session;
  if (!opening(challenge.id)) return training.plan.length;
  const first = track.turns[0], next = track.turns[1];
  // Where the opening chicane is mapped as adjacent turns, finish the chicane
  // before cutting away. On a short link, end before the unrelated next turn.
  const last = next && next.start - first.end < 12 ? next : first;
  const after = track.turns[track.turns.indexOf(last) + 1];
  const exit = after ? clamp((after.start - last.end) * .65, 14, 44) : 44;
  return Math.min(last.end + exit - training.plan.start, training.plan.length);
}

function cueFor(session) {
  const { challenge:c, training:r, state:s, pose:p, track, rivals } = session;
  const { plan, trace:t } = r;
  switch (c.id) {
    case 'upshift': return t.up>=2 ? '已连续升两挡，油门和方向仍保持稳定。' :
      '看转速灯。油门保持，灯快亮满时只拨一次升挡。';
    case 'brake': return p.d>=plan.turn.start ? '入弯前松掉重刹，两次换向后再补油。' :
      t.down>=2 ? '两次降挡已经完成，继续减速，准备松刹入弯。' :
      '车身保持直线。先建立制动，等车速降下来，再逐级拨低挡。';
    case 'fast': case 'esses': return r.stage==='准备' ? '观察方向指示：入弯轻推，出弯回中。' : r.cue;
    case 'lap': return p.d>=track.turns[0].start ? '看入弯松刹、出弯回正和补油，接下来由你完成整圈。' :
      '只示范开场和第一个弯段。沿赛车线起步，观察直线制动点。';
    case 'race': return rivals?.leader?.gap<16 ? '前车减速时先收油拉开距离，别抢弯心。' :
      p.d>=track.turns[0].start ? '保留跟车距离通过第一弯，出弯再逐步补油。' :
      '只示范四车开场。前方有车时，先跟住并看它何时刹车。';
    case 'follow': return '看前车距离：保持 14–30 米，用小幅油门调整。';
    case 'draft': return '对正前车，不贴车尾；看尾流生效和安全距离。';
    case 'pass': return t.clear ? '整车已超过，侧向空间还要留一拍。' : t.drawn ?
      '并排时各留一条车道，车身超过后也别马上并回。' : t.draft>.58 ?
        '已经借到尾流，确认侧边有空间，再平顺抽头。' : '先对正前车车尾，安全地借尾流接近。';
    case 'straight-mode': return t.closedByBrake?'制动后前后翼都恢复弯道位置。':s.drs?
      '前后翼已经打开，保持方向，到标记点再制动。':'等「直道」亮起，点一下开翼键。';
    case 'classic-drs': return t.closedByBrake ? '制动把尾翼合上，观察翼片归位。' : s.drs ?
      '尾翼已开。保持直线，到标记点松油门并制动。' : '等 DRS 灯亮，再手动点一下开翼。';
    case 'energy-deploy': return !t.boostQualified ? '保持油门并按住 BOOST，观察电机输出。' :
      p.d<plan.brakeAt ? '松开 BOOST，留意直道上的制动标记。' : '不再按 BOOST，制动让电机开始回收。';
    default: return r.cue;
  }
}

export function academyDemoStatus(session) {
  const { challenge, training, elapsed, distance, hits, invalid, rivals } = session;
  const clip = opening(challenge.id), end = endpoint(session);
  const finish = clip && distance >= end;
  const failed = !!(invalid || hits || rivals?.contacts || training.result?.ok===false);
  const timedOut = elapsed > (clip ? 32 : training.plan.timeLimit + .2);
  const done = !!training.result || finish || failed || timedOut;
  const ok = !failed && (clip ? finish : training.result?.ok===true);
  const progress = ok ? 1 : clamp(distance / end, 0, 1);
  return { done, ok, progress, clip, label:clip?'开场片段':'教练示范', cue:cueFor(session) };
}

// Road-relative rack control on a traffic-free straight, or at a given
// lateral separation while passing. Offset is a target, never a teleport.
function laneSteer(session, offset=0) {
  const { state:s, pose:p } = session;
  const horizon = clamp(s.speed*.47,13,28);
  const heading = angle(s.heading-p.heading) + .7*s.sideslip;
  const curvature = -2.25*heading/horizon - 1.72*(p.offset-offset)/horizon**2;
  const turn = Math.atan((s.spec??CAR).wheelbase*curvature) + .028*(curvature*s.speed-s.yawRate);
  return clamp(turn/rackTravel(s),-.75,.75);
}

function speedPedals(speed, target, maxBrake=.48) {
  const e = target-speed;
  const brake = clamp(-e*.095-.08,0,maxBrake);
  return { throttle:brake>.10 ? 0 : clamp(.30+e*.10,.04,.65), brake };
}

function paddles(s, controls, down=true) {
  if (s.shiftRemaining>0 || s.downQueue.length) return controls;
  if (s.gear<(s.spec??CAR).gearKph.length && controls.throttle>.25 && s.rpm>=(s.spec??CAR).shiftRPM-335) return {...controls,upshift:true};
  const rearSpeed = (s.spec??CAR).radius*(s.wheels[2].omega+s.wheels[3].omega)*.5;
  if (down && s.gear>1 && s.brake>.15 && controls.brake>.16 && s.downshiftAge>.24 &&
      roadRPM(s.gear-1,Math.max(s.u,rearSpeed),s.spec)<(s.spec??CAR).shiftRPM-600) return {...controls,downshift:true};
  return controls;
}

// Only the computer demonstration has its own pedal and paddle program.
// The player's profile is restored on exit, even after skipping a clip.
export function academyDemoControls(session) {
  const { challenge:c, training:r, state:s, pose:p, rivals } = session;
  const {plan,trace:t} = r;
  if (r.result || session.invalid || session.hits || rivals?.contacts ||
      opening(c.id) && (session.distance>=endpoint(session) || session.elapsed>32)) return idle;
  // Academy starts rolling but will not sample physics until a gas input.
  if (!session.started) {
    if(c.manual)session.setGearbox('manual');
    if(c.id==='brake'||c.group==='controls')session.car.setAssists({braking:'off'});
    if(c.group==='controls')session.car.setAssists({drs:false,ers:false});
    return {...idle,throttle:.3};
  }
  if (c.id==='classic-drs'||c.id==='straight-mode') {
    // A single deliberately early tap is rejected. Press again only when
    // the chassis reports availability; close with braking, not the toggle.
    if (!t.denied && !s.drsAvailable) return {...idle,throttle:.65,drs:true};
    if (t.wingQualified && p.d>=plan.brakeAt-3) return {...idle,brake:.60};
    return {...idle,throttle:.65,drs:!t.manualWing && s.drsAvailable && !s.drsButton};
  }
  if (c.id==='energy-deploy') {
    if (!t.boostQualified) return {...idle,throttle:.72,overtake:true};
    return p.d>=plan.brakeAt ? {...idle,brake:.45} : {...idle,throttle:.30};
  }
  if (c.id==='upshift') {
    // Hold steady until the two demonstrated shifts, then continue to the
    // same endpoint the player sees. Never exceed the available runway.
    const target = (s.spec??CAR).gearKph[3]/3.6*.88;
    const throttle = t.up<2 ? .93 : clamp(.38+(target-s.speed)*.085,.08,.67);
    return paddles(s,{...idle,throttle,steer:laneSteer(session)},false);
  }
  if (c.id==='pass') {
    const pulled = t.draft>.58;
    const steer = laneSteer(session,pulled?3.75:0);
    const throttle = clamp(.16+((pulled?56:47)-s.speed)*.055,.035,.63);
    const brake = rivals.targetGap>0 && rivals.targetGap<12 && p.offset<2.8 ? .30 : 0;
    return {axis:null,steer,throttle,brake};
  }
  if (c.id==='draft'||c.id==='follow') {
    const { leader } = rivals;
    const gap = leader?.gap??plan.leadGap;
    const target = (leader?.speed??plan.leadSpeed) + clamp((gap-plan.leadGap)*.46,-8,8);
    const throttle = clamp(.16+(target-s.speed)*.07,.035,.55);
    const brake = gap<plan.leadGap-4 ? clamp((s.speed-target-1)*.09,0,.32) : 0;
    return {axis:null,steer:laneSteer(session),throttle:brake>.09?0:throttle,brake};
  }
  const base = instructor(session,{throttle:1});
  let steer = base.steer;
  let pedals;
  if (c.id==='lap') {
    pedals = base;
  } else if (c.id==='race') {
    // Stay in formation into T1. The separate passing lesson demonstrates
    // the full overtake; this opening race clip deliberately leaves a gap.
    const leader = rivals.leader, gap = leader?.gap??Infinity;
    const traffic = (leader?.speed??65) + clamp((gap-22)*.46,-15,8);
    const target = Math.min(session.plan.demand(p.d)*.88,traffic,51);
    pedals = speedPedals(s.speed,target,.64);
  } else if (c.id==='brake') {
    pedals = speedPedals(s.speed,Math.min(session.plan.demand(p.d)*.86,78),.66);
    const board = plan.turn.start-p.d;
    if(p.d<plan.brakeAt)return {axis:null,steer,throttle:.37,brake:0};
    // Build real brake pressure before the first paddle. Hold the speed
    // feedback, but start the straight-line squeeze near the distance board.
    if (board>42 && s.speed>45 && t.down<2) {
      pedals={ throttle:0, brake:Math.max(.30,pedals.brake) };
    }
    if (t.brakeTime<=.24) return {axis:null,steer,...pedals};
  } else {
    // Match the conservative physical demonstrations of the named bends.
    const iconic = c.group==='iconic';
    pedals = speedPedals(s.speed,Math.min(session.plan.demand(p.d)*(iconic?.84:.88),56));
    if (iconic && plan.iconic.gates[0].practiceBrake) {
      const first = plan.iconic.gates[0];
      if (p.d>=first.from && p.d<=first.to && (t.gateTimes?.[0]??0)<.18) {
        pedals={ throttle:0, brake:Math.max(.29,pedals.brake) };
      }
    }
    if (!iconic && p.d>(plan.second??plan.turn).end+2 && t.unwind<=.13) {
      steer=clamp(steer,-.16,.16);
      pedals={ throttle:Math.max(.31,pedals.throttle), brake:0 };
    }
  }
  const controls = {...pedals,axis:null,steer};
  return session.gearbox==='manual' ? paddles(s,controls) : controls;
}
