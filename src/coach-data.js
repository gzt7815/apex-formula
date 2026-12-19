import { CAR, clamp } from './spec.js';
import { roadRPM } from './powertrain.js';

// Keep action credit (AcademyRun) separate from precision targets. A missed
// target can cost a medal, but does not cancel a clean first completion.
const midpoint=t=>t.apex??(t.start+t.end)/2;
const pct=x=>Math.round(x*100)+'%';
const metres=x=>Math.round(x)+' m';
const sec=x=>x.toFixed(2)+' s';
const kph=x=>Math.round(x*3.6)+' km/h';
const radians=180/Math.PI;
export function techniqueTargets(c) {
  switch(c.id) {
    case 'upshift':return '升挡转速 · 换挡时给油 · 直线稳定';
    case 'brake':return '刹车点 · 降挡间隔 · 入弯松刹';
    case 'pass':return '借尾流 · 并排间距 · 整车超越';
    case 'draft':case 'follow':return '跟车距离 · 横向对齐 · 相对速度';
    case 'classic-drs':return '开翼时机 · 有效开翼 · 制动位置';
    case 'energy-deploy':return '电能输出 · 制动位置 · 电能回收';
    case 'lap':case 'race':return '弯心位置 · 轮胎滑动 · 出弯速度';
    case 'esses':case 'senna-s':case 'eau-rouge':return '换向 · 连续弯心 · 车身稳定';
    default:return '弯心位置 · 最低速度 · 出弯加速';
  }
}

export class DrivingData {
  constructor(game) {
    const {track,challenge:c,line}=game;
    const p=game.training?.plan??{start:0,length:track.length};
    const lap=!c||c.id==='lap'||c.id==='race';
    const bends=lap?track.turns:c.turns?track.turns.filter(t=>c.turns.includes(t.label)):[p.turn,p.second].filter(Boolean);
    this.bends=bends.map(turn=>{
      const apex=midpoint(turn),exit=Math.min(turn.end+12,p.start+p.length-1);
      const entry=turn.start;
      const target=line.at(apex);
      return {label:turn.label,side:turn.side,entry,apex,exit,
        offset:target.offset,minimum:Infinity,peakSlip:0,overlap:0,corrections:0};
    });
    this.start=p.start;
    this.length=p.length;
    this.spacing=lap?2:1;
    this.drills=!!c;
    this.lapNumber=c?1:game.lap;
    this.splits=[];
    this.gates=c?[]:[...track.sectors.slice(1,3),track.length];
    this.clockStart=c?0:game.lapStart;
    this.origin=c?0:(game.lap-1)*track.length;
    this.presses=[];this.pending=[];this.brakes=[];this.autoStops=[];
    this.resets=[];this.usingPad=false;this.lastRawBrake=0;
    this.autoStart=false;this.sources={pad:0,keys:0,coach:0};
    this.samples=[];
    this.up=[];this.down=[];
    this.rejects=0;this.overrev=0;this.jabs=0;
    this.sideslip=0;this.skid=0;this.intervene=0;
    this.throttleCut=0;this.linePeak=0;this.peakGapError=0;
    this.nearest=Infinity;this.zipped=Infinity;this.maxClosing=0;
    this.inWake=0;this.gapTime=0;this.aligned=0;
    this.emaSteer=0;this.trend=0;this.extreme=0;
    this.path=0;this.startSpeed=game.state.speed;
    this.maxPower=0;this.recovery=0;this.maxRegen=0;
    this.pedalOverlap=0;this.prevBraking=false;this.lastBrake=-1;
    this.autoTime=0;
    this.baseline=p.brakeAt;
  }
  capture(game,input,priorGear,priorRPM,dt) {
    const {state:s,pose,training:run,rivals}=game;
    const t=game.elapsed-this.clockStart,d=game.distance-this.origin;
    const station=this.start+d;
    const sector=this.splits.length;
    if(sector<this.gates.length && d>=this.gates[sector]-1e-7){
      const previous=this.splits.at(-1);
      this.splits.push({from:previous?.to??0,to:this.gates[sector],
        elapsed:t,time:t-(previous?.elapsed??0)});
    }
    const hand=game.lastCommand;
    this.sources[hand.source]+=dt;
    this.endGearbox=game.gearbox;
    this.usingPad||=hand.source==='pad';
    this.tracedAssists||=!!(game.assisted || game.demonstrating);
    this.invalid||=game.invalid||game.hits>0&&!!run;
    const manual=game.gearbox==='manual';
    const automatic=Math.max(s.aids.autoBrake,game.lesson==='follow'?input.brake??0:0);
    const assisted=automatic>.12 && automatic>hand.lt+.03;
    const snapshot=()=>({d:Math.max(0,d),t,v:s.speed*3.6,g:s.throttle,b:s.brake,a:s.steerAngle*radians,gear:s.gear,
        offset:pose.offset,yaw:s.heading-pose.heading,auto:assisted,hand:{...game.lastCommand},rpm:s.rpm,
        tc:!!s.aids.tcActive,follow:game.lesson==='follow',manual});
    const discrete=(reason,extra={})=>({at:station,t,gear:priorGear,rpm:priorRPM,
      speed:s.speed,hand:{...hand},sample:snapshot(),reason,...extra});
    const recording=d>=this.path-.1 && d>=0;
    // Timestamp the driver's brake application separately from pedal build-up.
    if(recording&&hand.lt>=.12 && this.lastRawBrake<.12 && this.brakes.length<320){
      if(!this.brakes.length || t-this.brakes.at(-1).t>.22)
        this.brakes.push(discrete('pedal'));
    }
    this.lastRawBrake=hand.lt;

    if(recording && assisted && !this.autoStart && this.autoStops.length<320 &&
       (!this.autoStops.length||t-this.autoStops.at(-1).t>.5))this.autoStops.push(discrete('auto'));
    this.autoStart=assisted;
    if(d<this.path-3&&!this.reversed){this.reversed=true;this.resets.push(this.start+this.path);}
    if(!manual||input.upshift)for(const q of this.pending.splice(0))q.status='cancelled';
    while(this.pending.length&&t-this.pending[0].t>.34)this.pending.shift().status='expired';
    if(recording && manual && input.downshift && !input.upshift && this.presses.length<320){
      const target=Math.max(1,priorGear-1-this.pending.length);
      const press=discrete('paddle',{target,status:'waiting',estimated:roadRPM(target,s.speed)});
      this.presses.push(press);
      this.pending.push(press);
    }
    const speed=s.speed, gas=s.throttle, brake=s.brake;
    const slip=Math.abs(s.sideslip)*radians,steer=s.steerAngle*radians;
    if((input.brake??0)>.14 && brake>.10) {
      if(!this.prevBraking && t-this.lastBrake>.13) {
        this.jabs++;
        this.brakeAt??=station;
        this.brakeSpeed??=speed;
      }
      this.lastBrake=t;
      this.prevBraking=true;
    } else if(brake<.05)this.prevBraking=false;
    if(assisted)this.autoTime+=dt;
    if((input.brake??0)>.25 && (input.throttle??0)>.5)this.pedalOverlap+=dt;
    if(s.gear!==priorGear) {
      const array=s.gear>priorGear?this.up:this.down;
      if(array.length<320 && recording)array.push(discrete(s.gear>priorGear?'up':'down',{gear:s.gear,gas,brake,manual}));
      if(s.gear<priorGear && this.pending.length){
        const press=this.pending.shift();
        Object.assign(press,{status:'engaged',engaged:station,delay:t-press.t,target:s.gear});
      }
    }
    if(s.shiftRejected && this.pending.length){
      const press=this.pending.shift();
      press.status=priorGear<=1?'bottom':'rejected';
      if(priorGear>1)this.rejects++;
    }
    while(this.pending.length>s.downQueue.length)this.pending.pop().status='cancelled';
    if(s.rpm>CAR.cutRPM-100 && gas>.68 && s.gear<8)this.overrev+=dt;
    if(gas<.4 && this.up.length<2)this.throttleCut+=dt;
    this.linePeak=Math.max(this.linePeak,Math.abs(pose.offset));
    if(speed>8) {
      if(slip>6)this.skid+=dt;
      if(s.aids.stabilizing || s.aids.tcActive)this.intervene+=dt;
      if(slip>this.sideslip){this.sideslip=slip;this.worstSlip=station;}
    }
    if(s.drs && this.wingAt==null)this.wingAt=station;
    if(input.overtake)this.maxPower=Math.max(this.maxPower,s.ersPower);
    if(brake>.06 && s.ersPower<0) {
      this.recovery-=s.ersPower*dt;
      this.maxRegen=Math.max(this.maxRegen,-s.ersPower);
    }
    const leader=rivals?.leader;
    if(leader && leader.gap>0) {
      this.gapTime+=dt;
      if(Math.abs(leader.offset)<1.3)this.aligned+=dt;
      if(s.tow>.2 && Math.abs(leader.offset)<1.3 && speed>28)this.inWake+=dt;
      this.nearest=Math.min(this.nearest,leader.gap);
      this.peakGapError=Math.max(this.peakGapError,Math.abs(leader.gap-(run?.plan.leadGap??0)));
      this.maxClosing=Math.max(this.maxClosing,Math.abs(leader.speed-speed));
    }
    if(rivals && Math.abs(rivals.targetGap)<5.8)this.zipped=Math.min(this.zipped,Math.abs(rivals.targetOffset));
    const advanced=d>this.path;
    this.emaSteer+=(steer-this.emaSteer)*(1-Math.exp(-dt*12));
    // Hysteresis counts meaningful steering reversals, not gamepad noise.
    const diff=this.emaSteer-this.extreme;
    const turn=Math.sign(diff);
    const undo=this.trend && turn===-this.trend && Math.abs(diff)>1.65;
    if(undo || this.trend===turn || !this.trend && Math.abs(diff)>.9){
      this.extreme=this.emaSteer;this.trend=turn;
    }
    if(advanced)for(const b of this.bends){
      if(station<b.entry-8 || b.exitSpeed!=null)continue;
      if(station>=b.entry && b.entrySpeed==null){b.entrySpeed=speed;b.entryBrake=brake;}
      if(station<b.apex && brake>.44 && Math.abs(steer)>4.5)b.overlap+=dt;
      if(station>=b.entry && station<=b.exit) {
        b.minimum=Math.min(b.minimum,speed);
        b.peakSlip=Math.max(b.peakSlip,slip);
        if(undo)b.corrections++;
      }
      if(station>=b.apex && b.error==null) {
        b.error=pose.offset-b.offset;b.apexSpeed=speed;b.apexGear=s.gear;
      }
      if(station>=b.apex && gas>.4 && brake<.1)b.gasAt??=station;
      if(station>=b.exit) {
        b.exitSpeed=speed;b.exitGas=gas;b.exitSteer=Math.abs(steer);
      }
    }
    // Samples are keyed by distance, not frame rate. Never allocate while
    // stationary or overwrite an earlier part of the run by reversing.
    const index=Math.floor(Math.max(0,d)/this.spacing);
    if((this.samples.length===0 || advanced && index>=this.samples.length) && d<=this.length+2){
      this.samples.push(snapshot());
    }
    this.path=Math.min(this.length,Math.max(this.path,d));
    this.elapsed=t;
  }
}

export function atDistance(data,d) {
  const rows=data?.samples;
  if(!rows?.length || d<0 || d>data.path+data.spacing*.55)return null;
  // Also works across a rolling start, the lap seam and stalled samples.
  let lo=0,hi=rows.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].d<d)lo=mid+1;else hi=mid;}
  return lo>0 && d-rows[lo-1].d<rows[lo].d-d?rows[lo-1]:rows[lo];
}

// Context-sensitive advice takes precedence over the generic lesson cue.
export function liveTip(session,key) {
  const {training:r,state:s,distance,telemetry:m}=session;
  if(!m || !session.started || r.result)return '';
  const {plan:p,trace:t,challenge:{id}}=r;
  if(id==='brake') {
    const first=p.turn,station=p.start+distance;
    if(station<first.start){
      const gap=first.start-station;
      if(s.downQueue.length)return '等转速回落，再接下一挡。';
      if(t.brakeTime>.23 && s.gear>1 && s.brake>.13 && s.shiftRemaining<=0 &&
          roadRPM(s.gear-1,s.speed)<CAR.shiftRPM-480)
        return key.down+' 降至 '+(s.gear-1)+' 挡，方向保持正直。';
      if(t.brakeTime===0 && gap<220)return '先踩 '+key.brake+' 建立制动，再逐挡降挡。';
      if(gap<40 && t.down>=2)return '逐渐松开 '+key.brake+'，给前轮留出转向余量。';
    }
  }
  if(r.challenge.group==='iconic' || id==='fast'||id==='esses'){
    const b=m.bends.find(b=>p.start+distance>=b.entry && p.start+distance<b.exit);
    if(b && b.overlap>.18 && s.brake>.44)return '转向已经加深，逐渐减轻制动，稳住车尾。';
    if(b && b.error!=null && Math.abs(b.error)>2.4 && s.speed>8 && Math.abs(s.steerAngle)>.055)
      return '这次离参考弯心偏远。先看出口，别再猛加方向。';
  }
  if(id==='lap'||id==='race'){
    const b=m.bends.find(b=>b.exitSpeed==null);
    if(b && (!session.rivals || (session.rivals.leader?.gap??100)>17)){
      const gap=b.entry-(m.start+distance),toApex=b.apex-m.start-distance;
      if(toApex<=0)return 'T'+b.label+' 看出口，回正方向的同时渐进加油。';
      if(gap<35)return 'T'+b.label+' 向'+(b.side>0?'左':'右')+'带入，减轻刹车再加方向。';
      if(gap<270)return 'T'+b.label+' '+(b.side>0?'左':'右')+'弯，距入口 '+metres(Math.ceil(gap/5)*5)+'。留意路面刹车点。';
    }
  }
  return '';
}

// Secondary standards are disclosed game targets. A failed attempt can
// show individual successes, but never receives a medal or personal best.
export function evaluateRun(run,m,ref=null) {
  const {trace:t,challenge:c,plan:p,result}=run;
  const id=c.id,rows=[];
  const check=(name,value,goal,met,next,at)=>rows.push({name,value,goal,met:!!met,next,at});
  const steady=()=>check('车尾稳定',m.sideslip.toFixed(1)+'°','侧滑峰值 ≤ 6°',m.sideslip<=6,
    '制动先放轻再加方向，出弯回正后再把油门踩深。',m.worstSlip);
  const placed=()=>check('直线偏移',m.linePeak.toFixed(1)+' m','距中心 ≤ 1.5 m',m.linePeak<=1.5,
    '起步先把方向回正，用短促的小动作修正车头。');
  const stop=(width=12)=>{
    const target=m.baseline??ref?.brakeAt;
    const valid=target!=null && m.brakeAt!=null;
    const gap=valid?m.brakeAt-target:null;
    check('制动位置',!valid?'未记录':Math.abs(gap)<.5?'对准标记':(gap>0?'晚 ':'早 ')+metres(Math.abs(gap)),
      '距标记 ≤ '+metres(width),valid && Math.abs(gap)<=width,
      !valid?'到红色横线时，保持方向摆直并踩刹车。':gap>0?'下次提前约 '+metres(gap)+' 制动，给降挡和松刹留足距离。':
        '沿直道多走约 '+metres(-gap)+'，在红色横线附近开始制动。',m.brakeAt??target);
  };
  if(id==='upshift'){
    const taps=m.up.slice(0,2),rpm=taps.map(v=>Math.round(v.rpm));
    check('前两次升挡',rpm.join(' / ')||'未升挡','11,300–12,600 rpm',rpm.length===2 && rpm.every(x=>x>=11300&&x<=12600),
      '灯带接近亮满时升一挡，等转速再次爬升再拨下一次。',taps.find(x=>x.rpm<11300||x.rpm>12600)?.at);
    const min=Math.min(...taps.map(x=>x.gas),1);
    check('升挡时油门',taps.length?pct(min):'未记录','两次均 ≥ 65%',taps.length===2 && min>=.65,
      '升挡时保持油门。变速箱会短暂切断扭矩，无需自己收油。',taps[0]?.at);
    check('断油区停留',sec(m.overrev),'≤ 0.15 s',m.overrev<=.15 && t.up>=2,'看转速灯预判，别让发动机一直顶着限转器。');
    placed();
  }else if(id==='brake'){
    stop(20);
    const shifts=m.down.filter(q=>q.at<p.turn.end && q.brake>.13);
    const spacing=shifts.slice(1).map((q,i)=>q.t-shifts[i].t);
    const gap=spacing.length?Math.min(...spacing):null;
    check('连续降挡',gap==null?shifts.length+' 次':'最短 '+sec(gap),'至少两次，间隔 ≥ 0.16 s',gap!=null&&gap>=.16,
      '先制动，再把降挡分散到整个减速区间。等每次补油结束再拨。',shifts[1]?.at);
    check('超转保护',m.rejects+' 次','无超转拒绝',m.rejects===0 && shifts.length>=2,
      '多减一点车速，等仪表提示下一挡再拨。',shifts[0]?.at);
    const b=m.bends[0];
    check('入弯松刹',b.entryBrake==null?'未到弯口':pct(b.entryBrake),'入弯余量 ≤ 35%',b.entryBrake<=.35 && m.brakeAt!=null,
      '主要减速放在直道，开始转向前把重刹松到三成左右。',b.entry);
    steady();
  }else if(id==='classic-drs'||id==='energy-deploy'){
    if(id==='classic-drs'){
      const pos=m.wingAt!=null?m.wingAt-p.zoneStart:null;
      check('首次开翼',pos==null?'未开翼':metres(pos),'进区后 25 m 内',pos!=null&&pos>=0&&pos<=25,
        '先等许可灯，再尽早开翼，给翼片留出展开时间。',m.wingAt);
      check('充分开启',sec(t.wingTime),'保持 ≥ 0.6 s',t.wingQualified,'保持油门和直行，等尾翼完全打开再准备刹车。');
    }else{
      check('持续放电',sec(t.boostTime),'有效输出 ≥ 1.0 s',t.boostQualified,'保持给油并按住超车键，看到有效输出再开始计时。');
      check('制动回收',Math.round(m.recovery/1000)+' kJ','有效回收 ≥ 0.22 s',t.regenTime>=.22,'先松开超车键和油门，再持续制动。');
    }
    stop();placed();
  }else if(id==='draft'||id==='follow'){
    const aim=id==='draft'?9:14;
    check('最近车距',Number.isFinite(m.nearest)?m.nearest.toFixed(1)+' m':'未跟上','≥ '+metres(aim),Number.isFinite(m.nearest)&&m.nearest>=aim,
      '提前一点收油，先稳住间距，再跟着前车的节奏给油。');
    const rate=m.aligned/Math.max(.01,m.gapTime);
    check('对齐车尾',pct(rate),'对齐时间 ≥ 90%',rate>=.9,'视线放在前车前方，减少左右来回修正。');
    check('最大车速差',kph(m.maxClosing),'≤ 12 km/h',m.gapTime>0 && m.maxClosing<=12/3.6,
      '用小幅油门维持车距，别交替重刹和全油。');
    if(id==='draft')check('借到尾流',sec(m.inWake),'累计 ≥ 2.0 s',m.inWake>=2,'让车头处在前车尾流范围内，保持直线。');
  }else if(id==='pass'){
    check('借尾流',sec(t.draft),'≥ 0.55 s',t.draft>.55,'先跟在同一车道，借到尾流再移出。');
    check('并排间距',Number.isFinite(m.zipped)?m.zipped.toFixed(1)+' m':'未并排','车身中心距 ≥ 2.5 m',Number.isFinite(m.zipped)&&m.zipped>=2.5,
      '更早平顺移出，车身并排前留出一整条车道。');
    check('完成超越',t.clear?'已拉开':'未拉开','领先 ≥ 8 m',t.clear,'先让车尾也越过对手的前翼，再考虑并回。');
    steady();
  }else{
    const reached=m.bends.filter(b=>b.error!=null);
    const peak=reached.reduce((worst,b)=>!worst||Math.abs(b.error)>Math.abs(worst.error)?b:worst,null);
    const expected=m.bends.length,hit=reached.filter(b=>Math.abs(b.error)<=2.2).length;
    check('弯心位置',hit+' / '+expected,'距参考线 ≤ 2.2 m',expected && hit===expected,
      peak && Math.abs(peak.error)>2.2?'T'+peak.label+' 离参考线偏'+(peak.error*peak.side>0?'内':'外')+' '+Math.abs(peak.error).toFixed(1)+' m。'+
      (peak.error*peak.side>0?'下一趟稍晚切入，给出口留空间。':'直道先减速，转向时看准内侧弯心。'):'先跑完弯段，再对照每个弯心的位置。',peak?.apex);
    const compared=m.bends.map((b,i)=>({b,r:ref?.bends[i]})).filter(x=>x.r?.exitSpeed>1 && x.b.exitSpeed!=null);
    if(compared.length && compared.length===expected){
      const slow=compared.reduce((a,x)=>x.b.minimum/x.r.minimum<a.b.minimum/a.r.minimum?x:a);
      const ratio=slow.b.minimum/slow.r.minimum;
      check('最低弯速',kph(slow.b.minimum),'示范 '+kph(slow.r.minimum)+' 的 90% 以上',ratio>=.90,
        'T'+slow.b.label+' 减速偏多。保持原刹车点，提前一点开始松刹。',slow.b.apex);
      const exit=compared.reduce((a,x)=>x.b.exitSpeed/x.r.exitSpeed<a.b.exitSpeed/a.r.exitSpeed?x:a);
      check('出口速度',kph(exit.b.exitSpeed),'示范 '+kph(exit.r.exitSpeed)+' 的 92% 以上',exit.b.exitSpeed>=exit.r.exitSpeed*.92,
        'T'+exit.b.label+' 出口损失了速度。弯心后边回正边加油，别等方向完全摆直。',exit.b.exit);
    }else{
      const exits=m.bends.filter(b=>b.exitSpeed!=null);
      const pickup=exits.filter(b=>b.exitSpeed>=b.minimum+.5 || b.exitGas>.24).length;
      check('出弯加速',pickup+' / '+expected,'过弯心后提速或补油',exits.length===expected && pickup>=Math.ceil(.7*expected),
        '过弯心后看向出口，回正方向的同时逐渐加油。');
    }
    const correction=m.bends.reduce((v,b)=>v.corrections>b.corrections?v:b,m.bends[0]);
    if(correction)check('弯中修正','最多 '+correction.corrections+' 次','每弯 ≤ 4 次',reached.length===expected && correction.corrections<=4,
      'T'+correction.label+' 反复加减方向。试着一次带入，车头指向出口时再逐渐回正。',correction.apex);
    steady();
  }
  const met=rows.filter(r=>r.met).length;
  const stars=result?.ok?1+Number(met>=Math.ceil(rows.length*.6))+Number(met===rows.length):0;
  const focus=rows.find(r=>!r.met);
  const advice=!result?.ok && (m.skid>.12 || m.sideslip>10)?'最大侧滑 '+m.sideslip.toFixed(1)+'°。先放轻刹车再转向，等车尾稳住再给油。':
    !result?.ok && m.pedalOverlap>.35?'油门和刹车同时踩下 '+sec(m.pedalOverlap)+'。下次先松油，再直线制动。':
    focus?.next??(result?.ok?'保持这条路线。再跑一次，争取在同一位置重复这些动作。':result?.reason);
  return {rows,stars,met,advice,focus:focus?.at??m.worstSlip};
}
