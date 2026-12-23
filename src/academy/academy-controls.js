export {controlChallenges} from './lesson-catalogue.js';

export function controlPlan(track,id) {
  if(id==='classic-drs'||id==='straight-mode'){
    const [zoneStart,zoneEnd]=track.zones.find(([start,end])=>start>65 && end-start>=250)??[];
    if(zoneStart==null)throw RangeError('This DRS lesson needs a full straight with an approach outside the DRS zone');
    return {start:zoneStart-65,length:250,speed:36,timeLimit:18,zoneStart,zoneEnd,brakeAt:zoneStart+80};
  }
  if(id==='energy-deploy')return {start:60,length:455,speed:40,timeLimit:22,brakeAt:175};
  return null;
}

export function stepControl(run,{station,state:s,input,dt,priorDrs,drsPressed,autoWing}) {
  const p=run.plan, t=run.trace, brake=(input.brake??0)>.14;
  const active=run.challenge.id==='straight-mode';
  if(run.challenge.id==='classic-drs'||active){
    if(drsPressed && !s.inZone && !s.drs)t.denied=true;
    if(drsPressed && s.inZone && s.drs && (!priorDrs||autoWing)){
      t.manualWing=true;
      t.autoConfirm=!!(priorDrs && autoWing);
    }
    if(t.manualWing && s.drs && s.drsOpening>.75&&(!active||s.frontOpening>.75))t.wingTime+=dt;
    else if(!t.wingQualified && !s.drs)t.wingTime=0;
    t.wingQualified ||= t.wingTime>=.60;
    if(t.wingQualified && priorDrs && !s.drs && s.inZone && brake && station>=p.brakeAt-8)t.closedByBrake=true;
    const done=t.closedByBrake && s.drsOpening<=.08 && (!active||s.frontOpening<=.08) && s.brake>.04;
    const toZone=Math.max(0,Math.ceil((p.zoneStart-station)/5)*5);
    const toBrake=Math.max(0,Math.ceil((p.brakeAt-station)/5)*5);
    run.stage=t.closedByBrake?'尾翼合拢':s.drs?(toBrake>8?'尾翼打开':'现在制动'):
      s.inZone?'许可区 · 可以开翼':t.denied?'区外请求已拒绝':'接近许可区';
    run.cue=t.closedByBrake?'保持一拍制动，确认翼片合上。':s.drs?
      toBrake>8?'保持直线，距制动标记 '+toBrake+' m。':'松油门，按 {brake} 制动；别再按开翼键。':
      s.inZone?'现在点 {drs}。DRS 减少阻力，也会减少后翼下压力。':
      '尾翼仍关闭。距许可区 '+toZone+' m，等灯亮再按 {drs}。';
    run.metric=t.closedByBrake?'制动关翼':s.drs?'已开 · '+Math.min(.60,t.wingTime).toFixed(1)+' s':s.inZone?'可用':'关闭';
    if(autoWing && s.inZone && s.drs && !t.manualWing){
      run.stage='已自动开翼';
      run.cue='点 {drs} 确认已开翼，再等制动提示。';
    }
    if(active){
      run.stage=t.closedByBrake?'恢复弯道模式':s.drs?'前后翼联动':s.inZone?'直道模式可用':'等候直道模式';
      run.cue=!t.manualWing?s.inZone?'点 {drs} 确认直道模式。':'距许可区 '+toZone+' m，等「直道」亮起。':
        t.closedByBrake?'前后翼已复位。':toBrake>8?'稳住方向，距制动标记 '+toBrake+' m。':'松油门，按 {brake} 制动恢复下压力。';
      return {done,fail:!t.manualWing?'进入许可区后按直道模式键。':!t.wingQualified?
        '前后翼还没充分打开。直线加速，保持 0.6 秒。':'在标记点制动，直到前后翼都归位。'};
    }
    return {done,fail:!t.manualWing && autoWing?'在许可区看 DRS 灯，按开翼键确认，再用制动关翼。':!t.manualWing?'许可区里没有真正开翼。等 DRS 灯亮再按一次。':
      !t.wingQualified?'尾翼打开时间太短。进区就开翼，留出制动距离。':'需要在许可区内用制动关闭尾翼。靠近标记点时松油门制动。'};
  }
  if(input.overtake && s.ersMode==='overtake' && s.ersPower>2500 && !t.boostQualified)t.boostTime+=dt;
  else if(!t.boostQualified)t.boostTime=0;
  t.boostQualified ||= t.boostTime>=1;
  if(t.boostQualified && !input.overtake && brake && (s.brake??0)>.06 && s.ersPower< -1500 && station>=p.brakeAt-6)t.regenTime+=dt;
  const done=t.regenTime>=.22;
  const toBrake=Math.max(0,Math.ceil((p.brakeAt-station)/5)*5);
  const braking=toBrake<=6;
  run.stage=t.regenTime>0?'正在回收':!t.boostQualified?'按住释放电能':braking?'松开 BOOST · 制动':'留意制动点';
  run.cue=!t.boostQualified?'油门保持，按住 {boost}。要在加速中真正输出电功率。':
    t.regenTime>0?'保持直线制动，电量正在回补。':
    braking?'松开 {boost} 和油门，再按 {brake}；观察电机开始回收。':
    '距制动标记 '+toBrake+' m。可以先松开 {boost}，不用一直放电。';
  run.metric=!t.boostQualified?Math.min(1,t.boostTime).toFixed(1)+' / 1.0 s':
    (s.ersPower<0?'回收 ':'输出 ')+Math.abs(Math.round(s.ersPower/1000))+' kW';
  return {done,fail:t.boostQualified?'已释放电能，但还没完成制动回收。松开 BOOST 和油门，再制动。':
    '没有连续释放满 1 秒。油门与 BOOST 要同时按住。'};
}
