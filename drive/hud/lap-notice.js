const reasons={wall:'撞墙',contact:'赛车接触',reset:'已复位',limits:'超出赛道限制',
  aid:'变更辅助',lesson:'变更教学',pit:'进站'};
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};

export function lapNotice(game,input){
  const flag=document.getElementById('lap-flag');
  const box=document.getElementById('race-notice');
  const title=document.getElementById('notice-title');
  const detail=document.getElementById('notice-detail');
  const fill=box.querySelector('i');
  let lastProgress=-1;
  return function update(){
    const {runIn:r,invalidReason:reason,trackExit:exit,elapsed}=game;
    const timed=!game.challenge&&game.lesson!=='demo'&&game.lesson!=='follow';
    const penalty=game.race?'不计最快圈':'本圈无效';
    const limits=exit?.lap===game.lap||exit?.outside;
    const cause=limits?'limits':reason;
    const show=timed&&game.invalid&&!!cause;
    flag.toggleAttribute('hidden',!show);
    if(show)put(flag,penalty+' · '+reasons[cause]);
    const age=exit?elapsed-exit.time:Infinity;
    const alert=timed&&!!exit&&(exit.outside||age<2.8)&&!game.guided;
    const muted=!document.getElementById('menu').hidden||!document.getElementById('academy-result').hidden;
    box.toggleAttribute('hidden',muted||(!r&&!alert));
    if(box.hidden)return false;
    const mode=alert?'limits':r.automatic?'pilot':'drive';
    if(box.dataset.mode!==mode)box.dataset.mode=mode;
    let progress=1;
    if(alert){
      put(title,'超出赛道限制');
      const again=!game.race&&!input.touch&&!input.active&&exit.lap===game.lap;
      put(detail,(exit.lap===game.lap?penalty:'上一圈无效')+
        (exit.outside?' · 安全返回赛道':again?' · 按 F 重开飞驰圈':''));
      progress=exit.outside?1:1-age/2.8;
    }else if(r.automatic){
      const remaining=Math.max(0,r.handover-game.distance);
      const gas=input.touch?'油门':input.keys.gas;
      put(title,'飞驰圈 · 自动驾驶');
      put(detail,'按住 '+gas+'　'+Math.ceil(remaining)+' m 后接管');
      progress=1-remaining/(r.handover-r.from);
    }else{
      put(title,'现在接管');
      put(detail,'距计时线 '+Math.max(1,Math.ceil(-game.distance))+' m');
    }
    progress=Math.round(Math.min(1,Math.max(0,progress))*100);
    if(progress!==lastProgress){
      fill.style.transform='scaleX('+progress/100+')';
      lastProgress=progress;
    }
    return true;
  };
}
