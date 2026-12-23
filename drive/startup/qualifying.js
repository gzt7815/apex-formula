import {modelOf} from '../../src/cars/generations.js';
import {timingService} from '../../src/competition/timing-client.js';
import {qualify} from '../../src/competition/lap.js';
import {shortCompoundLabel} from '../../src/cars/setup.js';
import {wetCar} from '../../src/cars/wet-setup.js';
import {revealBoard,weatherBoard,weatherLabels} from '../../src/competition/weather-board.js';
import {drawWeather,validPercent,wetTyres} from '../../timing/worker/climate.js';

// Only remember the rate, never a previous draw or a reusable weather pass.
const lastRates=new Map();

// Called only on a committed departure or an explicit retry, never on a
// preview, board change, lap crossing, pit stop or visibility change.
export async function drawConditions(config,previous){
  const {track:{id},car,profile:{weatherMode}}=config;
  let assignment;
  try{
    const {weather,pass,percent}=await timingService(id).conditions(modelOf(car),previous?.pass,weatherMode);
    const dry=weather==='dry'&&weatherMode!=='wet';
    const wet=weatherMode!=='dry'&&Object.hasOwn(wetTyres,weather)&&typeof pass==='string'&&pass.length===36;
    if(dry||wet){
      if(weatherMode==='random'&&validPercent(percent))lastRates.set(id,percent);
      assignment={weather,pass};
    }
  }catch{}
  assignment??={weather:drawWeather(id,lastRates.get(id),weatherMode).weather,offline:true};
  // Never mutate the garage car. Both the pre-loaded shell and the driving
  // session must use the tyres that were actually drawn on a restart.
  return {...assignment,vehicle:assignment.weather==='dry'?car:wetCar(car,assignment.weather)};
}

const active=new WeakMap();
export function runTiming(session,assignment,signal){
  const status=document.getElementById('rank-status');
  active.set(status,assignment);
  const tyre=shortCompoundLabel[session.vehicle.compound];
  const label=session.wet?weatherLabels[session.weather]+' · '+tyre+' · ':'';
  const update=text=>{
    if(!signal.aborted&&active.get(status)===assignment)status.textContent=label+text;
  };
  status.hidden=false;
  status.dataset.weather=session.weather;
  document.getElementById('backHome').textContent='查看排行榜';
  if(assignment.offline){
    update('离线排位 · 本场不上传');
    return null;
  }
  update((session.wet?'雨战':'排位赛')+' · '+session.ranked);
  return qualify(session,session.ranked,update,timingService(session.track.id,null,assignment));
}

// Display the real grid through the sudden grey wash. Do not start the
// rolling approach, lap clock or driver input until the message clears.
export async function revealConditions(session,assignment){
  const first=!weatherBoard();
  revealBoard(session.weather);
  if(!session.wet)return;
  const road=document.getElementById('road');
  const layer=document.createElement('section');
  layer.id='wet-call';
  layer.setAttribute('role','status');
  layer.dataset.compound=session.vehicle.compound;
  layer.innerHTML='<div><span lang="en">RACE CONTROL</span><h2>本场为雨战</h2><p></p><small></small></div>';
  layer.querySelector('p').textContent=weatherLabels[session.weather]+'　/　'+shortCompoundLabel[session.vehicle.compound];
  layer.querySelector('small').textContent='已切换雨战调校　·　'+
    (session.spec.wing==='active'?'直道模式关闭':session.spec.wing?'DRS 禁用':'固定翼')+
    (assignment.offline?'　·　离线不上传':first?'　·　雨战榜已解锁':'　·　仅计入雨战榜');
  road.append(layer);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration=reduced?2250:2600;
  await new Promise(resolve=>{
    let previous,elapsed=0;
    function tick(now){
      if(!document.hidden&&previous!=null)elapsed+=Math.min(100,now-previous);
      previous=document.hidden?null:now;
      if(elapsed>=duration)return resolve();
      if(!reduced&&elapsed>duration-300)layer.dataset.out='';
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  layer.remove();
}
