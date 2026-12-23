import {beginMaps,canRetainCourse} from './startup/atlas-loader.js';
import {devices} from './controls/input.js';
import {loadDriver} from './startup/driver-load.js';
import {prepareSurvey} from './startup/survey-store.js';
import {lobby} from './garage/home.js';
import {loadGrid,failed,eventURL} from './startup/grid-loading.js';
import {muted,unlockContext} from './audio/audio-session.js';

// Timings stay in this document. Include network latency and the welcome
// in the time to a working menu, and the GPU fence in the time to drive.
let menuTime,driveTime,waitTime,waitName,lastStart;
function showBreakdown(t){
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
function showTimes(){
  const label=document.getElementById('load-times');
  if(!label)return;
  const first=performance.getEntriesByType('navigation')[0]?.responseStart;
  const seconds=ms=>(ms/1000).toFixed(2)+' 秒';
  label.textContent=[
    first>0&&'首字节 '+seconds(first),menuTime&&'菜单可操作 '+seconds(menuTime),
    driveTime&&'上次出发到可驾驶 '+seconds(driveTime),
    waitTime>=400&&'其中等待'+waitName+' '+seconds(waitTime)
  ].filter(Boolean).join('　·　');
  label.hidden=!label.textContent;
  showBreakdown(lastStart);
}
document.addEventListener('garage-open',()=>{menuTime=performance.now();showTimes();},{once:true});

// Downloads start on selection. Only a settled event can prepare the 3D grid.
let driving,preview;
const driver=()=>driving??=loadDriver();
function leaveEvent(keep){
  const old=preview;
  preview=null;
  if(!old)return;
  clearTimeout(old.timer);
  clearTimeout(old.expires);
  if(keep===old.track)return old.planned;
  old.planned?.cancel();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leaveEvent();});
function warmGrid(track,desktop,motion,previous,vehicle,carry,career,quality){
  if(track&&preview?.track===track&&preview.career===career&&preview.quality===quality)return;
  leaveEvent();
  if(track===undefined||navigator.connection?.saveData)return;
  const module=driver();
  module.catch(()=>{driving=null;});
  if(!track)return;
  if(career)module.then(game=>game.loadRivals()).catch(()=>{});
  const survey=prepareSurvey(track);
  survey.catch(()=>{});
  beginMaps(track);
  // Avoid competing with initial navigation, a quick track change, mobile
  // controls or a metered connection. Only one settled event gets a build.
  if(!desktop||!window.requestIdleCallback||!window.WebGL2RenderingContext||
     (navigator.hardwareConcurrency??0)<4||(navigator.deviceMemory??4)<4||
     /2g/.test(navigator.connection?.effectiveType))return;
  const ticket=preview={track,career,quality};
  const repeat=previous?.id===track.id&&previous.layout===track.layoutId;
  async function prepare(){
    let game;
    try{[game]=await Promise.all([module,survey]);}catch{return;}
    if(preview!==ticket||document.hidden)return;
    // A direct event link can finish downloading before the short welcome
    // ends. Resume that selection when the menu actually accepts input.
    if(document.getElementById('home')?.inert){
      document.addEventListener('garage-open',prepare,{once:true});
      return;
    }
    ticket.planned=game.planCourse(track,motion,repeat?previous:null,vehicle,carry(),career,quality);
  }
  if(repeat){
    // The engine and survey already resolved before the previous start.
    // Accept an immediate click. Drop a parked layout if left unattended.
    prepare();
    ticket.expires=setTimeout(()=>{if(preview===ticket)leaveEvent();},45000);
  }else ticket.timer=setTimeout(prepare,780);
}
async function drive(input,config,returnToMenu){
  const start=performance.now();
  document.title='GZone Track · '+config.track.name;
  // Resume audio in the original user gesture even on a slow first import.
  if(!config.check&&config.profile.sound&&!muted&&navigator.userActivation?.isActive)unlockContext();
  config.planned??=leaveEvent(config.challenge||config.check?null:config.track);
  if(!config.planned)beginMaps(config.track);
  // The two downloads overlap. Only the last needed resource contributes
  // to the time reported here. Never add simultaneous waits together.
  let engine=false,course=false;
  const progress=setTimeout(()=>{
    if(!config.check&&(!engine||!course)){
      document.getElementById('arrival-status').textContent=
        !engine&&!course?'正在载入赛车与赛道':course?'正在载入驾驶程序':'正在载入赛道数据';
    }
  },950);
  // If even the rescue file does not arrive, leave a way out without
  // interrupting a late but successful download. Only the driver can reload.
  const retry=document.getElementById('arrival-retry');
  if(!config.check)retry.onclick=()=>{
    const next=eventURL(config);
    next.searchParams.set('fromTrack','1');
    location.replace(next);
  };
  const slow=config.check?null:setTimeout(()=>{
    if(!engine||!course)retry.hidden=false;
  },8500);
  const arrived=(name,value)=>{
    waitTime=performance.now()-start;
    waitName=name;
    return value;
  };
  // Start the draw as soon as the driver is available, overlapping the
  // survey and loading screen. A restart already has exactly one result.
  const module=driver();
  const [game,,,assignment]=await Promise.all([
    module.then(result=>{engine=true;return arrived('驾驶程序',result);}),
    prepareSurvey(config.track).then(()=>{course=true;arrived('赛道数据');}),
    config.check?null:loadGrid(config),
    config.ranked?config.retry?.assignment??module.then(game=>game.drawConditions(config)):null
  ]).finally(()=>{
    clearTimeout(progress);clearTimeout(slow);
    retry.hidden=true;
  });
  const times=config.startTimes={track:config.track.name,start,loaded:performance.now()};
  await game.start(input,config,returnToMenu,assignment);
  if(!config.check){
    times.end=performance.now();
    driveTime=times.end-start;
    lastStart=times;
  }
}

try{
  // Keep the document, module cache, surveys and a single physical input
  // reader. A fresh set of controls belongs to each session, including
  // the direct hand-off to the next lesson. No navigation or HTTP hop.
  const input=devices(),layout=document.getElementById('game-layout');
  const screen=document.getElementById('loading');
  function showMenu(next,previous,again){
    if(next){
      history.replaceState(null,'',next);
      // The lobby removes itself on departure. Never retain its controls
      // or its inspection meshes while a car is on track.
      document.getElementById('road').remove();
      document.getElementById('hud').remove();
      screen.hidden=true;
      screen.dataset.scene='return';
      for(const key of ['step','out','waiting','playing','still','blocked'])delete screen.dataset[key];
      document.body.prepend(screen);
      input.releaseMenu();
    }
    if(again){
      // A qualifying redraw can replace the entire vehicle and weather.
      // Skip mounting the garage, its music and all its input handlers.
      for(const id of ['road','hud'])document.body.append(layout.content.getElementById(id).cloneNode(false));
      if(previous&&window.requestIdleCallback){
        const p=again.profile;
        driving.then(game=>{
          again.planned=game.planCourse(again.track,p.motion,previous,again.retry.assignment.vehicle,null,false,p.quality);
          return drive(input,again,reopen);
        }).catch(failed);
      }else drive(input,again,reopen).catch(failed);
      return;
    }
    const ui=layout.content.cloneNode(true);
    if(next)ui.getElementById('home').inert=false;
    document.body.append(ui);
    // The bare car has no track references. Keep just this one template
    // through the circuit picker, never the old layout, scene or driver.
    let shell=previous?.body,expiry;
    function release(){
      shell=null;
      clearTimeout(expiry);
      document.removeEventListener('visibilitychange',release);
    }
    if(shell){
      expiry=setTimeout(release,45000);
      document.addEventListener('visibilitychange',release);
    }
    const carry=()=>shell&&!document.hidden&&canRetainCourse()?shell:null;
    lobby(input,config=>{
      if(!config.challenge&&!config.check&&!input.touch)config.spareBody=carry();
      release();
      return drive(input,config,reopen).catch(failed);
    },(track,desktop,motion,vehicle,page,quality)=>{
      if(!desktop||(!track&&page!=='tracks'))release();
      warmGrid(track,desktop,motion,previous,vehicle,carry,page==='race',quality);
      previous=null;
    });
    if(next)showTimes();
  }
  function reopen(next,previous,again){
    // Let the current key or pointer event finish against its original UI.
    queueMicrotask(()=>{
      try{showMenu(next,previous,again);}
      catch(e){
        console.warn('恢复菜单失败，正在重新载入',e);
        next.searchParams.set('fromTrack','1');
        location.replace(next);
      }
    });
  }
  showMenu();
}catch(error){failed(error);}
