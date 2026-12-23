import {modelOf} from '../cars/generations.js';
import {shortCompoundLabel as compoundLabel} from '../cars/setup.js';
import {formatLap,timingService} from './timing-client.js';

// Sample the actual unwrapped distance on simulation ticks. Record twelve
// successive passages and close only on the session's own valid finish.
export function qualify(game,name,notify,service=timingService(game.track.id)){
  const model=modelOf(game.vehicle);
  let ticket=null,lap=game.lap,splits=[],attempt=0,stint=0;
  function begin(){
    const id=++attempt;
    splits=[];
    ticket=service.start(model).catch(()=>{
      if(attempt===id)notify('计时服务未连接 · 本圈无法上传');
      return null;
    });
  }
  function post(promise,times,compound,sectors){
    const run=stint;
    // A valid finish can still save after a restart, but its delayed
    // acknowledgement must not overwrite the new lap's timing message.
    const status=text=>{if(run===stint)notify(text);};
    promise.then(token=>{
      if(!token)return status('本圈未上传 · 计时服务未连接');
      return service.finish(token,name,times,compound,model,sectors).then(data=>{
        if((data.weather??'dry')!==(game.weather??'dry'))throw Error('Unexpected classification');
        const bestTyre=data.compound??(data.improved?compound:null);
        const tyre=Object.hasOwn(compoundLabel,bestTyre)?' · '+compoundLabel[bestTyre]:'';
        const gains=data.segments?.flatMap((changed,i)=>changed?['S'+(i+1)]:[])??[];
        if(data.eventBest)return status(data.eventBest+' · 活动个人最快 '+formatLap(times.at(-1)));
        status((data.improved?'本车个人最快 · 已上榜 ':'本车个人最佳 ')+formatLap(data.best)+tyre+
          (!data.improved&&gains.length?' · 刷新 '+gains.join(' '):''));
      });
    }).catch(()=>status('成绩未上传 · 请检查网络或重新跑圈'));
  }
  return function update(){
    if(!game.started||game.runIn||game.lap<lap){
      if(ticket){attempt++;stint++;}
      lap=game.lap;ticket=null;splits=[];
      return;
    }
    if(!ticket)begin();
    const length=game.track.length;
    const progress=game.distance/length-lap+1;
    if(game.lap>lap){
      if(game.last?.valid&&!game.assisted&&!game.guided&&splits.length===11){
        const ms=Math.round(game.last.time*1000);
        notify('上传中 · '+formatLap(ms));
        // Capture the tyres at the line before waiting on the network.
        // Use the exact same 240 Hz control-line crossings as the debrief.
        // Round cumulative times before subtraction so no millisecond is lost.
        const gates=game.lastData?.splits??[];
        const s1=Math.round(gates[0]?.elapsed*1000),s2=Math.round(gates[1]?.elapsed*1000);
        const sectors=[s1,s2-s1,ms-s2];
        if(game.lastData&&(gates.length!==3||!sectors.every(t=>Number.isInteger(t)&&t>0)||
           game.lastData.tracedAssists||game.lastData.resets?.length))notify('计时段不完整 · 本圈未上传');
        else post(ticket,[...splits,ms],game.state.compound,sectors);
      }else notify('无效圈 · 下圈重新计时');
      lap=game.lap;
      begin();
    }else if(splits.length<11&&progress*12>=splits.length+1)
      splits.push(Math.round((game.elapsed-game.lapStart)*1000));
  };
}
