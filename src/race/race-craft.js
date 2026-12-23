import {CAR,clamp,unit,approach} from '../physics/spec.js';
import {launchSpeed,deploymentCap,rechargeCap} from '../physics/energy-2026.js';
import {station} from '../circuits/pit-lane.js';
import {wrap} from '../circuits/circuit.js';

import {temperament} from './race-options.js';
export {temperament} from './race-options.js';
export const wearRates={soft:1.43,medium:1,hard:.72};

export function equipDriver(c,index,level){
  Object.assign(c,{style:temperament(index,level),intent:'grid',pressure:null,
    defendSide:0,defendUntil:-1,defendCooldown:-1,
    energy:(c.spec??CAR).capacity,ersOut:0,ersIn:0,ersPower:0,ersPlan:0,
    overtakeActive:false,nextOvertake:false,ersUnlocked:false,dcPower:0,
    drsTicket:false,drs:false,drsOpening:0,drsStart:0,drsEnd:-1,
    acceleration:0,stopReason:'',strategyAt:-1,
    drsSeconds:0,attackSeconds:0,defenceSeconds:0});
}

// Extrapolate a path at the same track station, along the local racing line
// if the lead is following it. Steering away from the line is observable,
// the other driver's inputs and future plan are not.
function predict(field,o,at,t){
  const motion=o.player?o.speed*Math.sin(o.heading-o.roadHeading):o.lateral;
  const relative=o.offset-field.lineAt(o.distance);
  const direct=o.offset+clamp(motion*t,-2.5,2.5);
  return Math.abs(relative)>1.65?direct:
    .76*(field.lineAt(at)+relative)+.24*direct;
}

// Evaluate the whole pass, including the space behind the intended lane.
// A teammate accelerating from the blind spot can close a gap which looked
// open at the start of the manoeuvre. Scores are in metres of usable margin.
export function passingLane(field,c,lead,gap,corner,run,left,right){
  if(!left&&!right||lead.pit||c.requested&&c.requested+field.layout.entry-c.distance<210)return 0;
  const {track,length}=field,{precision,attack}=c.style;
  const v=c.speed,closing=v-lead.speed,cornerSoon=corner.radius<100;
  const duration=clamp((gap+7)/Math.max(5,closing+3.2),.72,1.25+.78*precision);
  if(cornerSoon&&lead.speed>10&&run>0&&run<v*duration&&
      gap>5+Math.max(0,closing)*run/Math.max(12,v))return 0;
  const preferred=run<180?corner.side:lead.offset<0?1:-1;
  const desired=2.82+.27*(1-attack);
  const score=side=>{
    let margin=5,traffic=0;
    for(let j=0;j<=4;j++){
      const t=j*duration*.25;
      const at=lead.distance+Math.max(6,lead.speed)*t;
      const path=predict(field,lead,at,t);
      const room=track.halfWidth(at)-1.3;
      margin=Math.min(margin,room-side*path-desired);
      if(margin<0)return -Infinity;
      const lane=clamp(path+side*3.22,-room,room);
      const x=c.distance+v*t;
      if(side*lane>track.halfWidth(x)-1.22&&side*path>0)return -Infinity;
      for(const other of field.entries){
        if(other===lead||other===c||other.finished!=null||other.pit||
          other.player&&field.elapsed<field.ghostUntil)continue;
        const dx=station(other.distance+other.speed*t-x,length);
        if(Math.abs(dx)>23)continue;
        const dy=Math.abs(predict(field,other,other.distance+other.speed*t,t)-lane);
        if(dy<2.6&&Math.abs(dx)<7.6+Math.max(0,other.speed-v)*.16)return -Infinity;
        traffic=Math.max(traffic,unit(1-dy/3.7)*unit(1-Math.abs(dx)/23));
      }
    }
    return .29*margin+(side===preferred?.62:.03)-1.9*traffic+
      .17*side*(c.offset-lead.offset)+.1*side*c.lateral;
  };
  const a=left?score(1):-Infinity,b=right?score(-1):-Infinity;
  return a===-Infinity&&b===-Infinity?0:a>=b?1:-1;
}

// A single early defensive move. Once the other front axle arrives or
// braking starts, stay predictable. Do not weave back across the challenger.
export function coverLane(field,c,chaser,behind,point,corner,run,goal,room){
  const now=field.elapsed,v=c.speed;
  const clear=chaser&&behind>9.5&&behind<Math.max(18,.68*v)&&
    Math.abs(chaser.offset-c.offset)<1.65&&chaser.speed>v+.8;
  const brake=corner.radius<120?Math.max(68,(v*v-25**2)/37+26):40;
  if(c.pressure){
    const dx=station(c.distance-c.pressure.distance,field.length);
    if(now>c.defendUntil||dx< -7||dx>79||c.pressure.pit||c.pressure.finished!=null||
        c.yieldTo||c.requested||c.focus||run<brake||Math.abs(point.curvature)>.004){
      c.pressure=null;c.defendSide=0;c.defendCooldown=now+3.8;
    }
  }
  if(!c.pressure&&clear&&now>c.defendCooldown&&c.distance-c.start>160&&
      run>brake+.58*v&&run<Math.max(170,4.7*v)&&Math.abs(point.curvature)<.0018&&
      !c.requested&&!c.yieldTo&&!c.focus&&c.style.defend*c.style.precision>.36&&
      chaser.distance>c.distance-field.length*.5){
    const side=corner.side;
    const wanted=goal+side*(1.36+c.style.defend*.64);
    if(Math.abs(wanted)<room-.22&&Math.abs(wanted-c.offset)<2.7&&
        field.entries.every(o=>o===c||o===chaser||o.pit||o.finished!=null||
          Math.abs(station(o.distance-c.distance,field.length))>11||Math.abs(o.offset-wanted)>2.9)){
      c.pressure=chaser;c.defendSide=side;c.defendUntil=now+2.2;
      c.cover=wanted;
    }
  }
  return c.pressure?c.cover:goal;
}

// Use the same start restriction, power, harvest and deployment ceilings
// as the player's power unit, on the coarser velocity model of a rival.
export function energyPlan(c,tight,remaining){
  if(!(c.spec??CAR).motor||c.pit||!c.ersUnlocked&&c.speed<launchSpeed(c.spec??CAR)||tight||c.yieldTo||c.requested&&remaining<150||c.fuel<=0)return 0;
  if(c.focus||c.pressure||remaining<550)return 1;
  if(c.energy<.105*(c.spec??CAR).capacity||Math.abs(c.curve)>.011)return 0;
  if(c.tow>.66)return .12;
  return clamp(.8-(c.speed-40)*.012-.24*c.style.save,.07,.8);
}

export function hybridStep(c,dt,accelerating){
  const inZone=c.distance<c.drsEnd&&c.distance>=c.drsStart;
  const spec=c.spec??CAR;
  const permitted=spec.wing==='active'&&!c.powerMap?.fixedWing||spec.wing==='drs'&&c.drsTicket;
  c.drs=!!(inZone&&permitted&&!c.pit&&accelerating&&Math.abs(c.steer)<.085);
  if(c.pit||c.distance>=c.drsEnd)c.drsTicket=false;
  c.drsOpening=approach(c.drsOpening,c.drs?1:0,dt/(c.drs?.13:.055));
  if(c.drs)c.drsSeconds+=dt;
  if(c.attack)c.attackSeconds+=dt;
  if(c.pressure)c.defenceSeconds+=dt;
  const electric=spec.hybrid==='electric';
  if(c.speed>=launchSpeed(spec))c.ersUnlocked=true;
  const factor=spec.hybrid==='kers'?1:.95;
  const ceiling=electric?deploymentCap(c.powerMap,c.speed*3.6,true,c.overtakeActive,c.d??0):
    spec.motor/factor;
  let demand=c.ersPlan*ceiling;
  const push=electric&&c.ersPlan===1;
  if(push&&!c.boostHeld)c.boostCap=c.dcPower+150000;
  c.boostHeld=push;
  if(push)demand=Math.min(demand,c.boostCap);
  const spend=!c.pit&&accelerating&&c.fuel>0&&c.ersUnlocked?
    Math.max(0,Math.min(demand*dt,c.energy,spec.release-c.ersOut)):0;
  c.dcPower=spend/dt;
  c.ersPower=spend*factor/dt;
  c.energy-=spend;c.ersOut+=spend;
}

export function harvest(c,prior,dt){
  if(c.pit||prior<=c.speed||c.speed<5)return;
  const spec=c.spec??CAR;
  const recovered=Math.min(spec.motor*dt,(spec.dryMass+c.fuel)*.5*(prior*prior-c.speed*c.speed)*.33)*.95;
  const cap=spec.hybrid==='electric'?rechargeCap(c.powerMap,true,c.overtakeActive):spec.recovery;
  const stored=Math.max(0,Math.min(recovered,spec.capacity-c.energy,cap-c.ersIn));
  c.ersIn+=stored;c.energy+=stored;
}

// Treat a zone crossing the timing line as one continuous permission. The
// gate timestamp is sampled once, even if the running order then changes.
export function detectionZones(track){
  const zones=track.zones.map(([a,b])=>[a,b]);
  if(zones.length>1&&zones[0][0]<.01&&zones.at(-1)[1]>track.length-.01){
    const head=zones.shift();zones.at(-1)[1]=track.length+head[1];
  }
  return zones.map(([start,end])=>({gate:wrap(start-95,track.length),length:end-start}));
}

// Estimate a stop against another lap on the current tyres. The first lap
// uses a prior. Once a driver has a stint, the forecast follows their own
// measured wear, including extra load from attacking and defending.
export function pitDecision(field,c,crossing,left){
  const {length:L,opts,layout}=field;
  const remaining=opts.laps*L-crossing;
  if(remaining<=0)return null;
  const base=wearRates[c.compound]*opts.wearScale/135000;
  const actual=c.tread>500?clamp(c.wear/c.tread,base*.67,base*1.6):base;
  const rate=base*.22+actual*.78;
  const wearAtBox=c.wear+left*rate;
  const endOfLap=wearAtBox+L*rate;
  const finishWear=wearAtBox+remaining*rate;
  const window=.624+.088*c.style.save;
  if(endOfLap<window-.105||finishWear<.72)return null;
  const speed=clamp(c.best?L/c.best:53,32,73);
  const loss=(layout.release-layout.limit)*(3.6/layout.speedLimit-1/speed)+6.4;
  let undercut=false,cover=false,pack=0;
  for(const o of field.entries){
    if(o===c||o.finished!=null)continue;
    const time=(o.distance-c.distance)/speed;
    if(time>.18&&time<2.65&&!o.pit&&o.wear>.46)undercut=true;
    if(time<0&&time> -5.5&&o.pit)cover=true;
    const exit=station(o.distance-c.distance+loss*speed,L);
    if(!o.pit&&exit> -12&&exit<speed*1.16)pack++;
  }
  const threshold=window-(undercut?.083*c.style.attack:0)-(cover?.071:0)+
    Math.min(.066,.037*pack);
  if(endOfLap<threshold&&wearAtBox<.7)return null;
  // A late stop is only worthwhile if staying out loses more time. Do not
  // spend an entire pit loss for fresh rubber on a two-kilometre dash.
  const mean=.5*(Math.min(1,finishWear)+wearAtBox);
  const risk=unit((finishWear-.71)/.29);
  const lossOnTrack=remaining/speed*(.106*mean+.145*risk*risk);
  if(remaining<=L*2&&finishWear<.96&&lossOnTrack<loss)return null;
  const km=remaining*.001*opts.wearScale;
  const budget=.7+.05*c.style.save;
  const estimate=km*actual*1000/(opts.wearScale*wearRates[c.compound]);
  let next='hard';
  if(estimate*wearRates.soft<=budget)next='soft';
  else if(estimate*wearRates.medium<=budget||estimate>1.48&&c.style.attack>.67)next='medium';
  return {next,reason:cover?'cover':undercut&&!pack?'undercut':pack?'traffic':'wear'};
}
