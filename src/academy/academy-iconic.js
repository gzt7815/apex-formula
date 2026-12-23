import { clamp } from '../physics/spec.js';

export {iconicChallenges} from './lesson-catalogue.js';

const gate=(from,to,stage,cue,fail,ok,hold=.12)=>({from,to,stage,cue,fail,ok,hold});
const withTurn=b=>e=>e.steer*b.side>.045;
const near=(b,pre,post)=>[Math.max(b.start,b.apex-pre),Math.min(b.end,b.apex+post)];
const setBrake=e=>e.brake>.13;
const buildGas=e=>e.gas>.16&&e.brake<.2;

function clinicPlan(track,turns,challenge,entry){
  const {kind,cues}=challenge,first=turns[0],last=turns.at(-1);
  const brake=['重刹','窄道','拖刹'].includes(kind),arc=kind==='长弯';
  const previous=track.turns[track.turns.indexOf(first)-1];
  const following=track.turns[track.turns.indexOf(last)+1];
  const approach=brake?clamp(first.start-(previous?.end??0)-4,64,180):92;
  const [start,speed]=entry(approach,.83,25,brake?59:52);
  const end=Math.min(track.length-2,last.end+clamp((following?.start??track.length)-last.end-5,18,62));
  const gates=[];
  if(brake){
    const from=start+Math.min(approach*.28,48);
    gates.push(gate(from,first.apex-15,'入弯前减速',challenge.ready,
      '在 T'+first.id+' 前先踩刹车，给入弯松刹留出距离。',setBrake,.16));
  }
  for(const [i,cue] of cues.entries()){
    const t=turns[arc?0:i],side=t.side>0?'左':'右';
    const width=(t.end-t.start)/cues.length;
    const [from,to]=arc?[t.start+i*width,t.start+(i+1)*width]:near(t,52,44);
    // In the stadium the T15 kink (much larger radius than T14 or
    // T16) is straightened by releasing right lock between the two.
    const release=challenge.id==='foro-sol'&&t.id===15;
    const stage=release?'T15 · 释放右舵':arc?'弧段 '+(i+1)+' / '+cues.length:'T'+t.id+' · 向'+side;
    const turn=withTurn(t);
    gates.push(gate(from,to,stage,cue,stage+'　'+cue,
      e=>(release?Math.abs(e.angle)<.045:turn(e))&&e.brake<.57&&e.state.speed<e.target+8,
      arc?.28:clamp((to-from)/240,.07,.15)));
  }
  const unwind=challenge.id==='suzuka-s'||challenge.id==='triple-right';
  gates.push(gate(Math.max(last.end-8,gates.at(-1).to-2),end,'打开出口',challenge.exit,
    '出口操作还可以改进。'+challenge.exit,
    unwind?e=>e.angle*last.side<.095&&e.brake<.38:buildGas,.12));
  return {start,speed,end,gates};
}

export function iconicPlan(track,line,challenge){
  const turns=challenge.turns.map(label=>track.turns.find(t=>t.label===label));
  if(turns.some(t=>!t))throw new RangeError('Missing circuit turn for '+challenge.id);
  const [a,b,c]=turns;
  const v=d=>line.at(d).target;
  const entry=(back,factor,lo,hi)=>{const d=Math.max(0,a.start-back);return [d,clamp(v(d)*factor,lo,hi)];};
  let start,end,speed,gates;
  if(challenge.id==='stowe'){
    [start,speed]=entry(190,.90,43,66);end=a.end+55;
    gates=[
      gate(start+8,a.apex-46,'直道减速','先保持直线制动，入弯时逐渐松刹。','Stowe 入弯前少了制动。在加大转向前先减速。',e=>setBrake(e)&&Math.abs(e.angle)<.11,.16),
      gate(...near(a,53,34),'瞄准右弯心','别从直道直接贴右边。等车头朝向弯心，再稳稳带过去。','没在 Stowe 弯心附近完成向右的动作。',withTurn(a)),
      gate(a.apex+35,end,'打开出口','方向逐渐回正，再把油门加上去，让车自然向外侧展开。','出弯先松掉大部分方向，再逐步补油。',e=>buildGas(e)&&Math.abs(e.angle)<.105)
    ];
  } else if(challenge.id==='senna-s'){
    [start,speed]=entry(177,.87,37,55);end=b.end+35;
    gates=[
      gate(start+8,a.apex-24,'下坡前制动','车身较直时先刹，再带着减下来的速度向左入弯。','塞纳 S 下坡前要提前制动，别等车头入弯才重踩。',setBrake,.16),
      gate(...near(a,32,28),'左弯留出口','松开重刹再转左，给右弯留位置。','第一弯没有做完整。先松掉重刹，再转左。',e=>withTurn(a)(e)&&e.brake<.55),
      gate(...near(b,25,24),'经过中位再右转','先放掉左舵再给右舵，别在换向时猛踩油门。','没有把左舵换成右舵通过第二弯。',withTurn(b)),
      gate(b.apex+25,end,'准备 Curva do Sol','车稳了再补一点油，留意紧接着的左弯。','第二弯过后可以补一点油，同时留好下一个左弯的位置。',buildGas)
    ];
  } else if(challenge.id==='eau-rouge'){
    start=a.start-128;end=c.end+70;speed=clamp(Math.min(v(start)*.91,v(a.apex)*.86),32,51);
    gates=[
      gate(...near(a,32,22),'坡底向左','在坡底轻推向左，车身被压住时不要突然加大方向。','坡底缺少 Eau Rouge 的左转动作。',withTurn(a)),
      gate(...near(b,32,34),'上坡向右','过坡底后平顺换右，别在弯心突然重刹。','上坡途中没有平顺带过 Raidillon 的右弯。',e=>withTurn(b)(e)&&e.brake<.6),
      gate(...near(c,31,29),'上缘再向左','再带一点左舵过坡顶，视线提前找 Kemmel 直道。','Raidillon 上缘还有最后一个向左的方向变化。',withTurn(c)),
      gate(c.end-6,end,'接 Kemmel 直道','坡上逐渐放开方向，车稳了再把油门加回去。','车身摆稳后逐步恢复油门，再驶入直道。',buildGas)
    ];
  } else if(challenge.cues){
    ({start,speed,end,gates}=clinicPlan(track,turns,challenge,entry));
  } else {
    [start,speed]=entry(145,.88,34,58);end=a.end+10;
    gates=[
      gate(a.start+14,a.start+(a.end-a.start)*.32,'先带进长右弯','前段半径较宽，用一点右舵，不急着贴死内侧。','前段需要持续向右转，别只在末端临时补方向。',withTurn(a)),
      gate(a.apex-61,a.apex+8,'弯越走越紧','半径还在收小。继续收油或轻带刹车，保住右弯线路。','收紧段少了减速余量。别在弯心之前急着补满油。',e=>withTurn(a)(e)&&(e.gas<.4||e.brake>.13)&&e.state.speed<=e.target+5.5),
      gate(a.end-12,end,'松右准备左','接下来就是左弯。先放掉右舵，别急着轰油。','右弯出口先把右舵放掉，给下一弯的左转留空间。',e=>e.angle*a.side<.105)
    ];
  }
  gates[0].practiceBrake=challenge.id==='stowe'||challenge.id==='senna-s'||gates[0].ok===setBrake;
  return {start,length:end-start,speed,timeLimit:42,turn:a,second:b,iconic:{gates,target:v}};
}

export function stepIconic(run,{state,input,station,steer,elapsed,distance,dt}){
  const p=run.plan,{gates,target}=p.iconic,t=run.trace;
  const times=t.gateTimes??=gates.map(()=>0);
  const before=t.gateStation??p.start;
  t.gateStation=Math.max(before,station);
  const e={state,steer,angle:state.steerAngle??0,gas:input.throttle??0,brake:input.brake??0,target:target(station)};
  if(station>before && state.speed>11)gates.forEach((g,i)=>{
    if(station>=g.from && station<=g.to && g.ok(e))times[i]+=dt;
  });
  // Keep showing a step until it is earned or the car has left its window.
  const upcoming=gates.find((g,i)=>station<=g.to && times[i]<g.hold);
  run.stage=upcoming?.stage??'驶过终点';
  run.cue=upcoming?.cue??'稳住路线，继续驶过练习终点。';
  run.metric=gates.filter((g,i)=>times[i]>=g.hold).length+' / '+gates.length+' · '+Math.round(state.speed*3.6)+' km/h';
  if(distance>=p.length){
    const missing=gates.find((g,i)=>times[i]<g.hold);
    run.finish(!missing,missing?.fail??run.challenge.result,elapsed);
  }
}
