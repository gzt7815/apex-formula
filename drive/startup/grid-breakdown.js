// Render only after driving. Keep the detailed labels out of the initial transfer.
export function showBreakdown(t){
  const details=document.getElementById('grid-times');
  if(!details||!t)return;
  // Consecutive wall-clock intervals. Overlapping downloads are counted
  // once and preparation before clicking the button is never added here.
  const dl=details.querySelector('dl');
  dl.replaceChildren();
  const info=t.size?t.size.width+' × '+t.size.height:'轻量俯视';
  const body={reused:'复用车身模型',staged:'车身已预载',partial:'接续装配车身'}[t.bodyPhase];
  const field={reused:'复用对手模型',staged:'对手模型已预载',partial:'接续装配对手模型',new:'现场装配对手模型'}[t.gridPhase];
  details.querySelector('p').textContent=[t.track,info,t.prepared,body,field].filter(Boolean).join('　·　');
  const build=details.querySelector('small');
  const configured=Math.round(t.configured-t.start)-Math.round(t.loaded-t.start);
  const wait=Math.round(t.scene-t.start)-Math.round(t.configured-t.start);
  details.querySelector('#grid-yields').textContent='车辆与计时设置 '+configured+' ms　·　设置后等待刷新 '+wait+
    ' ms　·　起跑画面提交前等待刷新 '+Math.round(t.frameWait)+' ms';
  build.hidden=!t.buildCosts;
  if(t.buildCosts){
    const labels=['渲染环境','车身','悬挂与车手','材质','等待赛道','镜头与特效'];
    build.textContent='场景搭建分项　'+labels.map((s,i)=>s+' '+t.buildCosts[i]+' ms').join('　·　');
  }
  let previous=t.start;
  const submit=t.opponents?'提交起跑画面（含 '+t.opponents+' 辆对手车装配 '+t.gridMs+' ms）':'提交起跑画面';
  for(const [label,end] of [
    ['载入文件与切页',t.loaded],['设置车辆与计时',t.scene],['搭建赛道与赛车',t.built],
    [submit,t.submitted],['等待画面完成',t.rendered],['显示仪表',t.end]
  ]){
    const cost=Math.round(end-t.start)-Math.round(previous-t.start);
    previous=end;
    const name=document.createElement('dt'),value=document.createElement('dd');
    name.textContent=label;
    name.style.setProperty('--part',100*cost/Math.max(1,Math.round(t.end-t.start))+'%');
    value.textContent=cost+' ms';
    dl.append(name,value);
  }
  details.hidden=false;
}
