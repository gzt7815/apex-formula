import { wrap } from './circuit.js';
import { CAR, clamp } from './spec.js';
import { controlChallenges, controlPlan, stepControl } from './academy-controls.js';
import { iconicChallenges, iconicPlan, stepIconic } from './academy-iconic.js';

export const groups = [
  {id:'solo',title:'单车飞驰圈',subtitle:'先练动作，再跑完整一圈'},
  {id:'iconic',title:'经典弯角',subtitle:'截取真实赛道的一段，专门练入弯、换向和出弯'},
  {id:'controls',title:'赛车控制',subtitle:'手动开合尾翼，比较电能释放和回收'},
  {id:'race',title:'多车竞赛',subtitle:'和练习车一起跑，学会留空间'}
];

export const challenges = [
  {id:'upshift',group:'solo',name:'01 / 加速升挡',venue:'yunling',skill:'看转速灯，油门保持稳定，升两次挡。',ready:'保持直线。转速灯亮起时，轻点一次升挡。',result:'踩油门时合时地升两次挡',manual:true},
  {id:'fast',group:'solo',name:'02 / 高速弯',venue:'yunling',skill:'少量入舵、稳住方向、出弯回正。',ready:'对准弯心轻推方向；转向越多不一定转得越快。',result:'通过弯心，出弯回正并恢复油门'},
  {id:'brake',group:'solo',name:'03 / 重刹与降挡',venue:'monza',skill:'看距离牌，先制动，车速降下来再拨挡。',ready:'在直线上先建立制动，再分两次降挡；不要一下拨到底。',result:'制动时完成两次有效降挡，然后出弯',manual:true},
  {id:'esses',group:'solo',name:'04 / 连续 S 弯',venue:'yunling',skill:'第一个弯为第二个弯留位置，换向先回中。',ready:'先给第一弯留出路宽，不急着补满油门。',result:'顺次完成反向两弯，出弯再加速'},
  {id:'lap',group:'solo',name:'05 / 完整飞驰圈',venue:null,skill:'把刹车点、入弯和出弯连起来，完成一个有效圈。',ready:'以滚动发车开始。先跑干净，再看圈速。',result:'完成一个没有越界或接触的计时圈'},
  ...iconicChallenges,
  ...controlChallenges,
  {id:'follow',group:'race',name:'01 / 稳定跟车',venue:'yunling',skill:'匀速跟住，别贴着车尾才减速。',ready:'跟住同一车道的前车。用收油调整间距，别贴太近。',result:'以 14–30 米的间距稳定跟车 3 秒'},
  {id:'draft',group:'race',name:'02 / 吸尾流',venue:'monza',skill:'在直线上对正前车，感受进入与离开尾流的变化。',ready:'进入前车正后方，保持安全距离，不要提前切出。',result:'在安全间距内持续利用尾流 2 秒'},
  {id:'pass',group:'race',name:'03 / 抽头超车',venue:'yunling',skill:'先借尾流接近，确认旁边有空间，再走另一侧。',ready:'先跟进尾流，再平顺移出。车身完全超过前车才算完成。',result:'保持间距、并排通过，再拉开至少 8 米'},
  {id:'race',group:'race',name:'04 / 一圈竞速',venue:'spielberg',skill:'对三辆练习车跑一圈，把跟车和择机超越连起来。',ready:'你从四车车阵最后一位出发。不碰车地跑完一圈，并至少超过一辆。',result:'完成有效圈并超越至少一辆练习车'}
];

export const challengeFor = id => challenges.find(c=>c.id===id) ?? null;
export function nextChallenge(id) {
  if(id==='lap')return challengeFor('race');
  const current=challengeFor(id);
  if(!current)return null;
  const peers=challenges.filter(c=>c.group===current.group);
  return peers[peers.indexOf(current)+1]??null;
}
const direction = turn => turn.side>0?'左':'右';
const pedal = input => (input.throttle??0)>.2;
const steered = input => (input.axis??input.steer??0);

// Stations refer to the actual course geometry, not displayed counters. A
// rolling start is staged once, then the ordinary 240 Hz car drives the task.
export function trainingPlan(track,line,challenge) {
  const {id}=challenge;
  if(challenge.group==='controls')return controlPlan(track,id);
  if(challenge.group==='iconic')return iconicPlan(track,line,challenge);
  const first=track.turns[0];
  const to=d=>line.at(d).target;
  if(id==='lap')return {start:0,length:track.length,speed:35,timeLimit:720};
  if(id==='race')return {start:0,length:track.length,speed:37,timeLimit:720,field:true,leadGap:24,leadSpeed:40};
  if(id==='upshift')return {start:12,length:Math.min(510,first.start-60),speed:CAR.gearKph[1]/3.6*.91,timeLimit:26};
  if(id==='follow')return {start:28,length:380,speed:33,timeLimit:22,field:true,leadGap:21,leadSpeed:33};
  if(id==='draft')return {start:16,length:440,speed:57,timeLimit:23,field:true,leadGap:24,leadSpeed:57};
  if(id==='pass')return {start:16,length:540,speed:47,timeLimit:25,field:true,leadGap:27,leadSpeed:42};
  if(id==='brake') {
    const second=track.turns[1];
    const start=Math.max(0,first.start-285);
    return {start,length:second.end+36-start,speed:Math.min(79,Math.max(72,to(start))),timeLimit:36,turn:first,second,
      brakeAt:first.start-215};
  }
  if(id==='fast'){
    const turn=track.turns.find((t,i)=>i>0 && t.radius>=135 && t.end-t.start>65)??first;
    const start=Math.max(0,turn.start-105);
    return {start,length:turn.end+28-start,speed:clamp(to(turn.start+10)*.84,42,64),timeLimit:32,turn};
  }
  const turn=track.turns.find((t,i,a)=>i>0 && a[i+1]?.side===-t.side && a[i+1].start-t.end<100)??track.turns[1];
  const second=track.turns[track.turns.indexOf(turn)+1];
  const start=Math.max(0,turn.start-90);
  return {start,length:second.end+32-start,speed:clamp(Math.min(to(turn.start+12),to(second.start+10))*.78,32,53),
    timeLimit:44,turn,second};
}

export class AcademyRun {
  constructor(challenge,plan) {
    this.challenge=challenge;
    this.plan=plan;
    this.result=null;
    this.trace={up:0,down:0,brakeTime:0,steer1:0,steer2:0,unwind:0,follow:0,draft:0,peak:0,drawn:false,clear:false};
    if(challenge.group==='controls')Object.assign(this.trace,{denied:false,manualWing:false,wingTime:0,wingQualified:false,
      closedByBrake:false,boostTime:0,boostQualified:false,regenTime:0});
    this.stage='准备';
    this.cue=challenge.ready;
    this.metric='踩油门开始';
  }
  finish(ok,reason,elapsed) {
    this.stage=ok?'完成':'再试一次';
    this.result={ok,reason,elapsed};
    this.cue=reason;
  }
  step({pose,state,input,elapsed,distance,dt,priorGear,priorRPM,priorDrs,drsPressed,manual=true,autoWing=false,invalid,hits,field}) {
    if(this.result)return;
    const p=this.plan,t=this.trace,id=this.challenge.id,s=state;
    const station=p.start+distance;
    const brake=(input.brake??0)>.14;
    const steering=steered(input);
    const rank=1+(field?.cars??[]).filter(car=>car.distance>station-5.8).length;
    const first=p.turn, second=p.second, inside=b=>b && station>=b.start && station<=b.end;
    const kph=Math.round(s.speed*3.6);
    this.metric=kph+' km/h';
    if(invalid || hits || field?.contact) {
      this.finish(false,field?.contact?'和练习车有接触。提前留出一条车道，再试一次。':'四轮越线或撞到护墙。先跑干净，再提速。',elapsed);
      return;
    }
    if(elapsed>p.timeLimit || distance< -26) {
      this.finish(false,'这一趟没有到达考核点。用下方按钮回到同一个起点。',elapsed);
      return;
    }
    if(this.challenge.group==='controls'){
      const verdict=stepControl(this,{station,state:s,input,dt,priorDrs,drsPressed,autoWing});
      if(verdict.done)this.finish(true,t.autoConfirm?'在许可区确认自动开翼，并用制动关闭尾翼':this.challenge.result,elapsed);
      else if(distance>=p.length)this.finish(false,verdict.fail,elapsed);
      return;
    }
    if(p.iconic){stepIconic(this,{state:s,input,station,steer:steering,elapsed,distance,dt});return;}
    if(id==='upshift') {
      if(manual && s.gear>priorGear && priorRPM>=CAR.shiftRPM-1800 && pedal(input))t.up++;
      this.stage=t.up>=2?'已经达标':'升挡时机';
      this.cue=t.up>=2?'保持路线，活用你刚找到的升挡节奏。':
        s.rpm>=CAR.shiftRPM-640?'现在升一挡。拨一次，等下一次转速爬升。':'油门保持。等转速灯接近点亮，再升一挡。';
      this.metric=t.up>2?'升挡达标 · '+t.up+' 次':t.up+' / 2 次有效升挡';
    } else if(id==='fast'||id==='esses') {
      if(inside(first)&&steering*first.side>.065)t.steer1+=dt;
      if(inside(second)&&steering*second.side>.065)t.steer2+=dt;
      const last=second??first;
      if(station>=last.end-18 && Math.abs(steering)<.18 && pedal(input))t.unwind+=dt;
      const before=station<first.start;
      const switchSide=second&&station>first.end-14;
      this.stage=before?'入弯准备':station>=last.end-10?'出弯回正':switchSide?'换向':'稳住方向';
      this.cue=before?'提前一点看 '+direction(first)+'弯出口，轻推入弯。':
        station>=last.end-10?'方向回中，再把油门加上去。':
        switchSide?'放掉原方向，经过中位，再转'+direction(second)+'。':
        '用小幅度稳住方向，视线放到弯心之后。';
      if(second)this.metric=(t.steer1>.13?'第一弯 ✓':'第一弯')+'　'+(t.steer2>.13?'第二弯 ✓':'第二弯');
    } else if(id==='brake') {
      if(brake && station<first.start+12)t.brakeTime+=dt;
      if(manual && s.gear<priorGear && s.brake>.13 && t.brakeTime>.23 && station<first.end)t.down++;
      const until=Math.ceil(((p.brakeAt??first.start-150)-station)/5)*5;
      this.stage=until>5 && t.brakeTime===0?'看距离牌':station<first.start?'制动与降挡':'放松刹车入弯';
      this.cue=station>=first.start?'松掉重刹，过两个反向弯。出弯再加油。':
        t.brakeTime>.2?'保持制动，车速落下后分次拨低挡。':
        until>5?'距刹车点 '+until+' m，车身保持正直。':'先踩刹车，再逐级降挡。';
      this.metric=t.down>=2?'降挡达标 · '+t.down+' 次':t.down+' / 2 次有效降挡';
    } else if(id==='lap'||id==='race') {
      this.stage=id==='race'?'四车竞速':'完整飞驰圈';
      this.cue=id==='race'?'刹车前和前车留好距离。并排时各留一条车道。':'提前看下一个刹车点。保持四轮不要全部越过白线。';
      this.metric=(id==='race'?'P'+rank+' / 4 · ':'')+Math.floor(clamp(distance/p.length,0,1)*100)+'% 圈长';
    } else {
      const leader=field?.leader;
      const inLine=leader && Math.abs(leader.offset)<1.3;
      const gap=field?.targetGap??leader?.gap;
      const draft=!!(inLine&&leader.gap>=9&&leader.gap<=42&&s.speed>28&&s.tow>.20);
      if(inLine && leader.gap>=14 && leader.gap<=30 && s.speed>18) t.follow+=dt;
      else t.follow=Math.max(0,t.follow-dt*1.4);
      if(draft)t.draft+=dt;
      else if(id!=='pass')t.draft=Math.max(0,t.draft-dt*1.8);
      t.peak=Math.max(t.peak,t.follow);
      if(t.draft>.55 && gap>=-4 && gap<=22 && Math.abs(field?.targetOffset)>2.35) t.drawn=true;
      if(t.drawn && gap<=-8)t.clear=true;
      const gapLabel=Number.isFinite(gap)?(gap>=0?'前车 '+Math.round(gap)+' m':'已领先 '+Math.round(-gap)+' m'):'留意前车';
      if(id==='follow'){
        this.stage='控制间距';
        this.cue=gap<14?'太近：先收油，给自己留出反应距离。':gap>30?'慢慢补油，别一次冲到前车尾部。':'保持这个距离，用油门微调。';
        this.metric=gapLabel+'　'+Math.min(3,t.follow).toFixed(1)+' / 3.0 s';
      } else if(id==='draft') {
        this.stage=draft?'尾流中':'对齐车尾';
        this.cue=draft?'保持这一条线。直道里能少付一点风阻，跟到弯里可不一样。':'对正前车车尾，不要推到过近。';
        this.metric=gapLabel+'　'+Math.min(2,t.draft).toFixed(1)+' / 2.0 s';
      } else {
        this.stage=t.clear?'已经超过':t.drawn?'并排通过':t.draft>.55?'准备抽头':'进入尾流';
        this.cue=t.drawn?'保持侧向空间，看和前车的相对位置；不要立刻并回去。':
          t.draft>.55?'左右确认有一条车道，再平顺切出。':'沿前车的车尾接近，保留能制动的间距。';
        this.metric=gapLabel;
      }
    }
    const cleared=id==='upshift'?t.up>=2:id==='fast'?t.steer1>.13&&t.unwind>.10:
      id==='esses'?t.steer1>.13&&t.steer2>.13&&t.unwind>.10:id==='brake'?t.down>=2:
      id==='lap'?true:id==='race'?rank<=3:id==='follow'?t.follow>=3:id==='draft'?t.draft>=2:t.clear;
    if(cleared && ['follow','draft','pass'].includes(id)){
      this.finish(true,this.challenge.result,elapsed);
    } else if(distance>=p.length) {
      this.finish(cleared,cleared?this.challenge.result:
        id==='upshift'?'升挡还少一次或偏早。等转速灯接近点亮，再拨一次。':
        id==='brake'?'先用刹车降车速，再让两次降挡都真正挂进去。':
        ['fast','esses'].includes(id)?'动作尚未连起来。弯中稳住，最后一弯回正时给一点油。':
        id==='race'?'跑完了，但还没有拉开足够距离完成超越。下次试着在直道抓机会。':
        '动作还没有完成。再留一点距离，把过程做完整。',elapsed);
    }
  }
}
