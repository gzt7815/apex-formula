import {instruments,stamp} from './hud/driving-hud.js';
import { prepareLine } from '../src/racing-line.js';
import { courseLines } from './startup/survey-store.js';
import { DrivingSession } from '../src/session.js';
import { mountDisplays } from './hud/instruments.js';
import { SurfacePulse } from '../src/rumble.js';
import { PedalFeedback } from '../src/pedal-feedback.js';
import { PhysicsClock } from '../src/index.js';
import { tiltControl } from './controls/tilt.js';
import { liveController } from './controls/controller.js';
import { takeWheel } from '../src/flying-start.js';
import { setDriver,guides,cameraNames,qualityNames } from '../src/preferences.js';
import { levels } from '../src/garage.js';
import {energyName} from '../src/formula-specs.js';
import { createView } from './view/render.js';
import {detailFor} from '../src/graphics.js';
import { bodyReady } from './view/driving-body.js';
export { planCourse } from './track/course-loading.js';
import { createPlanView } from './view/plan-view.js';
import { soundEngine } from './audio/sound.js';
import {clipControls} from './community/capture.js';
import { muted } from './audio/audio-session.js';
import { stage,enterGrid,eventURL } from './startup/grid-loading.js';
import { nextChallenge } from '../src/academy.js';
import { academyDemoControls, academyDemoStatus } from '../src/academy-demo.js';
import { RaceSession } from '../src/race.js';
import { standings } from './hud/race-hud.js';
import { wetCar } from '../src/wet-setup.js';
import { drawConditions,revealConditions,runTiming } from './startup/qualifying.js';
import { finishEvent } from '../src/career.js';
import { updateProjection } from './hud/projection.js';
import { liveTip } from '../src/coach-data.js';
import { coachRun } from './hud/coach-run.js';

const styles=APEX_DRIVER_STYLES;
for(const slot of document.querySelectorAll('style[data-driving-style]')){
  slot.textContent=styles[slot.dataset.drivingStyle];
}

const $=id=>document.getElementById(id);
const write=(id,value)=>{if($(id).textContent!==String(value)) $(id).textContent=value;};
export async function start(input,config,returnToMenu){
  // A menu visit only needs the hidden host. Create a fresh dashboard
  // when this session starts, after the previous controls have detached.
  $('hud').innerHTML=APEX_HUD;
  const lifetime=new AbortController(),{signal}=lifetime;
  let physicsTimer,animation;
  prepareLine(config.track,courseLines[config.track.source]);
  const race=config.check==='stint'?{distance:'50%',size:12,level:'club',grid:'mid'}:config.race;
  const retry=config.retry;
  delete config.retry;
  let assignment=config.ranked?(retry?.assignment??await drawConditions(config)):null;
  // The config always keeps the driver's dry setup. Replacing it would
  // make a wet-to-dry restart inherit the previous stint's wings and tyres.
  const car=assignment&&assignment.weather!=='dry'?wetCar(config.car,assignment.weather):config.car;
  const session=config.challenge||config.check&&!race?
    new DrivingSession(config.mode,config.track,car,config.challenge):
    new RaceSession(config.mode,config.track,car,race??{solo:true});
  const clock=new PhysicsClock(session);
  session.ranked=config.ranked;
  let ranking;
  function rankStart(){
    if(assignment)ranking=runTiming(session,assignment,signal);
  }
  rankStart();
  const {profile}=config;
  $('hud').toggleAttribute('data-focus',profile.instruments==='focus');
  if(config.check){
    session.projection=profile.projection;
    session.setLesson('demo');
    const {checkGraphics}=await import('./view/graphics-check.js');
    return checkGraphics(session,clock,instruments(session,input),input,profile,config.check);
  }
  // A touch stint uses speed-based automatic shifting, except for the two
  // scored paddle drills. Leave the saved keyboard/controller setup intact.
  let previousGear=null;
  function syncTouch(){
    $('hud').toggleAttribute('data-touch',input.touch);
    $('hud').toggleAttribute('data-focus',input.touch||profile.instruments==='focus');
    $('hud').toggleAttribute('data-paddles',!!config.challenge?.manual);
    if(session.demonstrating)return;
    const demo=session.lesson==='demo',pilot=session.runIn?.automatic;
    const current=demo?session.studentGear:pilot?session.runIn.gearbox:session.gearbox;
    if(input.touch)previousGear??=current;
    const next=input.touch?(config.challenge?.manual?'manual':'auto'):previousGear;
    if(!input.touch)previousGear=null;
    if(next&&next!==current){
      if(demo)session.studentGear=next;
      else if(pilot)session.runIn.gearbox=next;
      else session.setGearbox(next);
    }
  }
  function applyDriver(){
    setDriver(session,profile);
    previousGear=null;
    syncTouch();
  }
  applyDriver();
  if(retry?.gearbox&&!input.touch)session.setGearbox(retry.gearbox);
  if(retry?.guide)session.guide=retry.guide;
  write('pause-profile','个人设置 · '+levels[profile.mode][0]+(Object.keys(profile.overrides).length?'（自定义）':'')+'　/　在首页设置中调整');
  if(!config.challenge && !config.race && config.lesson) session.setLesson(config.lesson);
  if(config.flying)session.startFlying();
  const canFly=()=>session.config?.solo&&(session.lesson==='free'||session.lesson==='coach');
  const driver=input.driver,audio=soundEngine(),hud=instruments(session,input);
  hud.displays=mountDisplays(session,profile,hud,stamp,signal);
  const pulse=new SurfacePulse(),pedals=new PedalFeedback();
  const playerDriving=()=>!session.guided&&!session.runIn?.automatic&&!session.demonstrating&&session.lesson!=='demo';
  clock.onStep=g=>{
    if(!input.active||g.guided||g.runIn?.automatic)return;
    if(driver.dualsense.ready){
      if(playerDriving()&&!padNeedsNeutral)pedals.capture(g.state,g.car.brakeBias);
    }else if(profile.vibration)pulse.capture(g.state);
  };
  const relabel=input.change;
  input.change=()=>{syncTouch();relabel();};
  // A quiet launch applies only to this tab. Do not alter the driver's
  // saved preference, or even create an audio context while muted.
  let sound=(retry?.sound??profile.sound)&&!muted;
  // Load the actual selected session in parallel with geometry. No clock
  // or controls run until the first submitted frame has finished too.
  const prepared=Promise.all([hud.displays.ready,sound?audio.unlock():null,document.fonts.ready]);
  $('sound').setAttribute('aria-pressed',sound);
  if(muted){
    $('sound').disabled=$('mobile-sound').disabled=true;
    $('sound').title='本次访问已静音';
  }
  $('coach-open').hidden=!!config.challenge||!!config.race||!!config.ranked;
  for(const [name,section] of [['coach-open','session-coach'],['controls-open','session-keys']]){
    const b=$(name),panel=$(section);
    b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',section);
    b.onclick=()=>{
      panel.hidden=!panel.hidden;
      b.setAttribute('aria-expanded',String(!panel.hidden));b.lastElementChild.textContent=panel.hidden?'＋':'−';
      if(!panel.hidden)panel.scrollIntoView({block:'nearest'});
    };
  }
  const road=$('road');
  road.dataset.weather=session.weather;
  const times=config.startTimes;
  // The shell can come from another circuit. Only skip the assembly
  // caption when the new course and matching body are both complete.
  const assembled=config.planned?.built&&bodyReady(session.vehicle,config.planned.body,detailFor(profile.quality).compact)&&
    (!config.race||!!config.planned.rivals?.model);
  times.configured=performance.now();
  await stage('scene','正在布置赛道',!assembled,times.loaded);
  times.scene=performance.now();
  let view=await createView(road,session.track,recoverGraphics,session.vehicle,profile.chase,session.line,profile.quality,profile.motion,config.planned,config.spareBody);
  config.spareBody=null;
  times.built=performance.now();
  const staging=road.querySelector('canvas')?.dataset;
  if(staging?.buildTimes){
    times.buildCosts=staging.buildTimes.split(' ').map(Number);
    times.bodyPhase=staging.bodyBuild;
  }
  if(staging?.courseBuild)times.prepared=staging.courseBuild==='reused'?'复用上局赛道':
    staging.courseWarm?'复用预载贴图':
    staging.courseBuild==='ready'?'赛道已预载':staging.courseBuild==='partial'?'接续预载':'直接出发';
  config.planned=null;
  road.dataset.response=profile.response;
  if(road.dataset.renderer==='plan') labelPlanView();
  function labelPlanView(){
    $('track').textContent=session.track.name+' · 轻量';

    $('camera').title='切换俯视远近 '+input.keys.camera;
    $('camera').setAttribute('aria-label','切换俯视远近');
  }
  let entering=true,paused=false,mode=road.dataset.renderer==='plan'?0:retry?.camera??profile.camera,previous=0,dirty=true,drs=false,lastSample=0;
  let upshift=false,downshift=false,gridRedraw=false,launchDemo=false,trainingReport=null,lastSteer=0;
  const soundLabel=()=>write('mobile-sound',sound?'引擎声音 · 开':'引擎声音 · 关');
  $('mobile-sound').onclick=()=>$('sound').click();
  soundLabel();
  const tilt=tiltControl(input,profile,()=>{gridRedraw=true;},signal);
  let padNeedsNeutral=!!config.handoff;
  let academyDemo=null;
  const benchmark=coachRun(session);
  // Lessons always finish with a scored report. For free driving and
  // qualifying, fetch it only after an explicit request while paused.
  const loadReview=()=>import('./hud/review.js');
  if(session.training)loadReview().catch(()=>{});
  const panel=liveController(session,profile,()=>paused||academyDemo?.finished,driver);
  function flipPad(){
    const show=panel.toggle();
    if(show!=null)hud.message(show?'手柄模型已显示':'手柄模型已隐藏',1.3);
  }
  let lastReview=null,replay=null,demoRate=1;
  function cycleSpeed(){
    demoRate=demoRate===1?.5:demoRate===.5?.25:1;
    write('demo-speed',demoRate+'×');
  }
  $('demo-speed').onclick=cycleSpeed;
  const watchedKey='apex.academy.demo.'+config.challenge?.id;
  const contextNotice=document.createElement('p');
  contextNotice.id='graphics-recovery';
  contextNotice.setAttribute('role','status');
  contextNotice.hidden=true;
  $('resume').before(contextNotice);
  function recoverGraphics(){
    // No extra physics sample at loss. Keep the session, including its lap.
    pause(true,false);
    view=createPlanView(road,session.track);
    mode=0;updateCamera();dirty=true;padNeedsNeutral=true;
    labelPlanView();
    contextNotice.hidden=false;
    contextNotice.textContent='三维画面已中断，已切换为轻量俯视。继续驾驶可从当前位置接着跑。';
  }
  const keys=new Set(),touches=new Map(),slides=new Map();
  const held=(...codes)=>codes.some(c=>keys.has(c)||[...touches.values()].includes(c)||[...slides.values()].includes(c));
  let pitStickReady=false;
  function clear(){
    pitStickReady=false;
    keys.clear();touches.clear();slides.clear();drs=upshift=downshift=launchDemo=false;
    session.state.downQueue.length=0;
    for(const el of document.querySelectorAll('.held')) el.classList.remove('held');
    pulse.clear();pedals.clear();driver.stopFeedback();clock.reset();
    view.suspend?.();
    audio.mix(session.state,false);
    previous=lastSample=0;
  }
  const finished=()=>session.race?.phase==='finished';
  const dispatch=$('dispatch');
  const clips=clipControls({signal,road,config,audio,pause,finished,notify:(s)=>hud.message(s,2.6),
    active:()=>!entering&&!paused&&!trainingReport,withSound:()=>sound,redraw:()=>{dirty=true;}});
  let seasonResult=null;
  const menuDefault=()=>$(finished()?(!$('career-next').hidden?'career-next':$('review-open').hidden?'restart':'review-open'):'resume');
  function pause(on,sample=true) {
    if(!on&&finished())return;
    if(on && sample) advance();
    clear();paused=on;panel.live(true);
    $('menu').hidden=!on;
    if(on){
      clips.interrupt();
      $('fly-start').hidden=!canFly();
      $('coach-open').hidden=!!config.challenge||!!config.race||!!config.ranked||!!session.runIn?.automatic;
      if(session.runIn?.automatic){
        $('session-coach').hidden=true;
        $('coach-open').setAttribute('aria-expanded','false');
        $('coach-open').lastElementChild.textContent='＋';
      }
      if(!config.challenge&&!config.race)write('restart',canFly()?'静止起步':'重新起跑');
      const info=view.frameInfo?.();
      write('pause-graphics',info?qualityNames[profile.quality]+'　'+info.width+' × '+info.height+
        (info.fps?'　最近 '+info.fps.toFixed(1)+' FPS':''):'轻量俯视');
      const status=driver.rumble.status;
      const notice=!driver.visual?'':driver.dualsense.ready?'DualSense · 已暂停震动和扳机阻力':
        driver.dualsense.status==='failed'?'DualSense 输出中断，已恢复基础模式。可回到设置重新连接。':
        !profile.vibration?'震动已关闭':
        status==='unsupported'?'手柄已连接，浏览器未提供震动。可尝试 USB 或 XInput。':
        status==='failed'?'浏览器拒绝了震动指令。请在设置中测试震动。':'';
      $('pause-rumble').hidden=!notice;
      write('pause-rumble',notice);
    }
    $('review-open').hidden=!!session.training||!session.lastData&&session.lapData.path<2;
    if(!on) {
      contextNotice.hidden=true;
      if(sound)audio.unlock();
      dirty=true;
    }
    if(on&&session.race){
      standings(session,stamp);
      if(finished()){
        seasonResult??=finishEvent(session.track.id,session.race);
        $('career-result').hidden=false;
        write('career-result',seasonResult.notice+(seasonResult.next?'':'　·　赛季完赛'));
        $('career-next').hidden=!seasonResult.next||!!session.race.retired;
        if(!$('career-next').hidden)$('review-open').classList.remove('ignite');
      }
    }
    if(on && (input.active||finished()))menuDefault().focus({preventScroll:true});
    else if(!on)document.activeElement?.blur();
    hud.update();
  }
  $('pause').onclick=()=>pause(true);

  $('gearbox').onclick=()=>{
    if(input.touch || academyDemo || session.lesson==='demo' || session.guided || session.runIn?.automatic)return;
    session.gearChosen=true;
    session.setGearbox(session.gearbox==='auto'?'manual':'auto');
    session.feedback.current='';
    hud.update();
  };

  $('resume').onclick=()=>pause(false);
  function home(challenge,drive=false,trackId=config.freeTrack??config.track.id,again=null){
    if(signal.aborted)return;
    const next=eventURL(config,challenge,drive,trackId);
    // A gamepad confirmation can arrive inside advance(). Cancel both
    // clocks first and prevent that tick from painting the next session.
    lifetime.abort();
    entering=paused=true;
    clearInterval(physicsTimer);
    cancelAnimationFrame(animation);
    trainingReport=null;
    benchmark.cancel();replay?.stop();panel.dispose();
    clear();
    input.change=()=>{};
    audio.dispose();
    const repeat=!challenge&&!config.challenge&&trackId===session.track.id&&!input.touch;
    const previousCourse=view.dispose?.(repeat);
    returnToMenu(next,previousCourse,again);
  }
  $('backHome').onclick=()=>home(config.challenge?.id);
  $('career-next').onclick=()=>{if(seasonResult?.next)home(null,false,seasonResult.next);};
  $('academy-return').onclick=()=>home(config.challenge?.id);
  const nextLesson=nextChallenge(config.challenge?.id);
  $('academy-next').hidden=!nextLesson;
  if(nextLesson)write('academy-next',config.challenge.id==='lap'?'开始首场竞赛　→':'下一关：'+nextLesson.name.replace(/^\d+ \/ /,'')+'　→');
  $('academy-next').onclick=()=>nextLesson&&home(nextLesson.id,true);
  $('academy-retry').onclick=()=>resetTraining();
  $('academy-replay').onclick=()=>startAcademyDemo();
  $('academy-demo-try').onclick=()=>takeAcademyWheel();
  $('academy-menu-demo').hidden=!config.challenge;
  $('academy-menu-demo').onclick=()=>replayAcademyDemo();
  function setResult(open){
    if(open)panel.hideForReport();
    else {replay?.stop();replay=null;benchmark.cancel();panel.resume();}
    const overlay=$('academy-result');
    overlay.hidden=!open;
    updateProjection(session,input);
    for(const el of $('hud').children)if(el!==overlay)el.inert=open;
  }
  async function renderReport(report,m){
    write('review-loading','正在对齐示范数据…');
    let module,ref;
    try{[module,ref]=await Promise.all([loadReview(),benchmark.get(m)]);}
    catch{
      if(!signal.aborted&&trainingReport===report)
        write('review-loading','复盘图表暂时无法载入，可返回菜单继续驾驶。');
      return;
    }
    if(signal.aborted||trainingReport!==report)return;
    replay=module.showReview(session,ref,m?null:lastReview,panel,m);
    if(m)$('event-own').focus({preventScroll:true});
    else lastReview=replay.score;
  }
  function openStint(m){
    if(!m?.samples.length||session.training||!paused)return;
    replay?.stop();replay=null;
    const report=trainingReport={m};
    setResult(true);
    $('review-loading').hidden=false;$('review-data').hidden=true;
    $('review-switch').hidden=!session.lastData||session.lapData.path<2;
    for(const id of ['academy-next','academy-retry','academy-return','academy-replay'])$(id).hidden=true;
    $('review-current').setAttribute('aria-pressed',String(m===session.lapData));
    $('review-last').setAttribute('aria-pressed',String(m===session.lastData));
    $('review-close').hidden=false;
    write('academy-result-title','跑后复盘');
    write('academy-result-copy','第 '+m.lapNumber+' 圈 · '+(m.flying?'飞驰圈':'起步圈')+' · '+(m.finished?'完整圈':'已行驶 '+Math.round(m.path)+' m')+
      '　·　'+stamp(m.elapsed)+(m.invalid?'　·　不计成绩':''));
    $('academy-result').scrollTop=0;
    $('review-close').focus({preventScroll:true});
    renderReport(report,m);
  }
  function exitReview(){
    if(replay?.back())return;
    if(session.training){home(config.challenge.id);return;}
    trainingReport=null;setResult(false);
    $('review-open').focus({preventScroll:true});
  }
  $('review-open').onclick=()=>openStint(session.lastData??session.lapData);
  $('review-current').onclick=()=>openStint(session.lapData);
  $('review-last').onclick=()=>openStint(session.lastData);
  $('review-close').onclick=exitReview;
  function resetTraining(){
    trainingReport=null;lastSteer=0;
    // A skipped demo should only lock out inputs already held at handover.
    const p=input.poll();
    padNeedsNeutral=!!(p.steer||p.throttle||p.brake||p.overtake||p.drs||p.upshift||p.downshift);
    write('review-stars','');write('review-course','');
    $('review-data').hidden=true;
    $('review-loading').hidden=false;
    setResult(false);
    applyDriver();
    session.restart();panel.reset();dirty=true;
    hud.message('',0);
    pause(false,false);
    updateTraining();
  }
  function toggleAcademyDemo(active){
    session.demonstrating=active;
    $('hud').toggleAttribute('data-academy-demo',active);
    $('touch').inert=active;
    // The playback controls the transmission during demonstrations.
    $('gearbox').inert=active;
  }
  function startAcademyDemo(){
    if(!session.training)return;
    resetTraining();
    session.setMode('beginner');
    session.setGearbox(config.challenge.manual?'manual':'auto');
    session.setSteering(1.1);
    session.guide='full';
    session.restart();
    academyDemo={finished:false};
    toggleAcademyDemo(true);
    $('academy-demo').dataset.state='playing';
    $('academy-demo-replay').hidden=true;
    write('academy-demo-try','跳过示范');
    $('demo-speed').hidden=false;
    hud.update();
    updateTraining();
  }
  function replayAcademyDemo(){
    // Restore the original player settings before staging another run.
    if(academyDemo)takeAcademyWheel(false);
    startAcademyDemo();
  }
  function takeAcademyWheel(remember=true){
    if(!academyDemo)return;
    if(remember)try{localStorage.setItem(watchedKey,'1');}catch{}
    academyDemo=null;
    toggleAcademyDemo(false);
    resetTraining();
    road.setAttribute('tabindex','-1');
    road.focus({preventScroll:true});
  }
  $('academy-demo-replay').onclick=replayAcademyDemo;
  function updateTraining(){
    if(!session.training)return;
    const run=session.training;
    const report=run.result;
    const key=input.touch?{gas:'油门',brake:'刹车',up:'＋',down:'−',drs:session.spec.wing==='active'?'直道':'DRS',boost:energyName(session.spec)}:input.keys;
    $('academy-coach').hidden=!!report&&!academyDemo;
    $('academy-demo').hidden=!academyDemo;
    road.dataset.rivals=String(session.rivals?.cars.length??0);
    write('academy-screen-title',run.challenge.name);
    write('academy-screen-stage',run.stage);
    write('academy-metric',session.started?run.metric:padNeedsNeutral?'松开扳机并回中':key.gas+' 开始');
    let cue=liveTip(session,key)||run.cue;
    if(!academyDemo && run.challenge.manual && session.gearbox==='auto'){
      const control=run.challenge.id==='brake'?key.down:key.up;
      cue='当前自动挡。用 '+control+' 接管，只有手动换挡计分。'+cue;
    }
    if(run.challenge.id==='upshift') cue=cue.replace('现在升一挡','按 '+key.up+' 升一挡');
    if(run.challenge.id==='brake') cue=cue.replace('先踩刹车','先按 '+key.brake+' 制动')
      .replace('分次拨低挡','分次按 '+key.down+' 降挡');
    cue=cue.replaceAll('{drs}',key.drs).replaceAll('{boost}',key.boost).replaceAll('{brake}',key.brake);
    write('academy-cue',cue);
    $('academy-stick').hidden=run.challenge.group!=='iconic'&&!['fast','esses','pass'].includes(run.challenge.id);
    // A positive steering command is left in the car; CSS grows rightward.
    $('academy-stick').style.setProperty('--position',(50-42*lastSteer)+'%');
    $('academy-distance').value=Math.max(0,Math.min(1,session.distance/run.plan.length));
    if(academyDemo){
      const mark=academyDemoStatus(session);
      write('academy-screen-stage',mark.clip?'教练 · 开局示范':'教练 · 示范');
      write('academy-metric',run.metric);
      write('academy-cue',mark.cue);
      $('academy-distance').value=mark.progress;
      if(mark.done && !academyDemo.finished){
        academyDemo.finished=true;panel.live();
        if(mark.ok)benchmark.remember();
        $('demo-speed').hidden=true;
        $('academy-demo').dataset.state='done';
        updateProjection(session,input);
        $('academy-demo-replay').hidden=false;
        write('academy-demo-try','自己开一遍');
        if(mark.ok!==false)try{localStorage.setItem(watchedKey,'1');}catch{}
        audio.mix(session.state,false);
        $('academy-demo-try').focus({preventScroll:true});
      }
      write('academy-demo-state',academyDemo.finished?
        mark.ok===false?'示范未完整跑完，可以重看，也可以自己开。':'示范结束，从同一个起点练习。':
        mark.label+' · 不计成绩');
      return;
    }
    if(!report || trainingReport===report)return;
    trainingReport=report;clips.interrupt();clear();dirty=true;
    setResult(true);
    $('academy-next').hidden=!report.ok||!nextLesson;
    write('academy-result-title',report.ok?'练习通过':'本次未通过');
    write('academy-result-copy',(report.ok?report.reason+' · '+stamp(report.elapsed):report.reason));
    $('academy-result').scrollTop=0;
    renderReport(report);
    if(report.ok){
      try {
        const storage='apex.academy.'+run.challenge.id;
        const old=Number(localStorage.getItem(storage))||Infinity;
        localStorage.setItem(storage,String(Math.min(old,report.elapsed)));
      } catch {}
    }
    (report.ok&&nextLesson?$('academy-next'):$('academy-retry')).focus();
  }
  function cycleLine(){
    if(session.assisted)return;
    const choices=Object.keys(guides);
    session.guide=choices[(choices.indexOf(session.guide)+1)%choices.length];
    input.change();
    dirty=true;
    if(!paused) hud.message('赛车线 · '+guides[session.guide],1.25);
    hud.update();
  };
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=async()=>{
    try { if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen(); }
    catch { $('full').hidden=true; }
  };
  async function startAgain(flying){
    if(entering||signal.aborted||flying&&!canFly())return;
    if(academyDemo){replayAcademyDemo();return;}
    if(config.challenge){resetTraining();return;}
    if(config.ranked){
      entering=true;
      $('hud').inert=true;
      road.setAttribute('aria-busy','true');
      driver.stopFeedback();audio.mix(session.state,false);
      const next=await drawConditions(config,assignment);
      if(signal.aborted)return;
      $('hud').inert=false;
      road.removeAttribute('aria-busy');
      if(next.weather!==session.weather||session.wet){
        // Rebuild all weather-dependent state and release the old input,
        // ghosts and clocks. Reuse the survey, never its wet materials.
        const gearbox=flying?(session.runIn?.gearbox??session.gearbox):null;
        const retry={assignment:next,gearbox,guide:session.guide,sound,camera:mode};
        home(null,false,config.track.id,{...config,flying,retry,handoff:!!input.active});
        return;
      }
      assignment=next;
      entering=false;
    }
    // Keep the player's selected gearbox for a rolling retry. On a normal
    // restart restore the whole saved profile, even midway through a run-in.
    const gas=flying?['KeyW','ArrowUp'].filter(key=>keys.has(key)):[];
    if(flying)session.startFlying();
    else{
      takeWheel(session);
      if(session.lesson!=='demo')applyDriver();
      session.restart();
    }
    session.ghost?.update(session,profile.ghost);panel.reset();hud.message('',0);
    rankStart();seasonResult=null;
    $('career-result').hidden=$('career-next').hidden=true;
    pause(false,false);
    for(const key of gas)keys.add(key);
  }
  $('restart').onclick=()=>startAgain(false);
  $('fly-start').onclick=()=>startAgain(true);
  $('sound').onclick=()=>{
    if(muted)return;
    sound=!sound;
    if(sound) audio.unlock();
    audio.mix(session.state,sound && session.started && !paused);
    $('sound').setAttribute('aria-pressed',sound);
    soundLabel();
  };
  function updateCamera(announce=false){
    const light=road.dataset.renderer==='plan';
    const id=light?'plan':['chase','roof','cockpit','high'][mode];
    const label=light?['标准俯视','近距俯视','远距俯视'][mode]:cameraNames[mode]+'视角';
    road.dataset.camera=$('hud').dataset.camera=id;
    if(!light){
      $('camera').setAttribute('aria-label','切换视角，当前为'+label);
      $('camera').title='切换视角 '+input.keys.camera+' · '+label;
    }
    if(announce)hud.message(label,1.1);
  }
  updateCamera();
  $('camera').onclick=()=>{
    mode=(mode+1)%(road.dataset.renderer==='plan'?3:cameraNames.length);
    updateCamera(true);dirty=true;
  };
  $('recover').onclick=()=>{
    if(academyDemo){replayAcademyDemo();return;}
    if(config.challenge){resetTraining();return;}
    clear();session.recover();dirty=true;
    hud.message('已回到赛道',1.4);
  };
  function edge(code) {
    if(code==='KeyX'&&!session.wet) drs=true;
    if(code==='KeyQ') downshift=true;
    if(code==='KeyE') upshift=true;
  }
  const driveKeys=['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','KeyX','KeyQ','KeyE'];
  addEventListener('keydown',e=>{
    if(entering||dispatch.open||e.isComposing||e.ctrlKey||e.altKey||e.metaKey) return;
    if(trainingReport){
      if(e.repeat && !e.code.startsWith('Arrow'))return;
      if(e.code==='Escape')exitReview();
      else if(e.code==='KeyV')replay?.playback();
      else if(e.code==='KeyQ'||e.code==='KeyE')replay?.step(e.code==='KeyQ'?-1:1);
      else if(e.code==='KeyX')replay?.swap();
      else if(e.code==='KeyH')replay?.togglePad();
      else input.arrow(e,$('academy-result'),$(session.training?'academy-retry':'review-close'));
      return;
    }
    if((e.code==='Escape'||e.code==='KeyP') && !e.repeat) {pause(!paused);return;}
    if(e.code==='KeyB'&&!e.repeat){e.preventDefault();clips.toggle();return;}
    if(e.code==='KeyF'&&!e.repeat&&canFly()){e.preventDefault();startAgain(true);return;}
    if(paused){input.arrow(e,$('menu'),menuDefault());return;}
    if(session.paddock&&!e.repeat){
      if(e.code==='KeyV')$('status-toggle').click();
      if(e.code==='KeyJ'&&!session.race)$('ghost-toggle').click();
      if(e.code==='KeyI')$('pit-call').click();
      if(e.code==='KeyT')$('pit-cycle').click();
      if(session.paddock.player.requested){
        if(e.code==='BracketLeft')$('pit-earlier').click();
        if(e.code==='BracketRight')$('pit-later').click();
      }
    }
    if(e.code==='KeyH' && !e.repeat){flipPad();return;}
    if(academyDemo){
      input.arrow(e,$('academy-demo'),$('academy-demo-try'));
      if(e.code==='KeyV' && !e.repeat)cycleSpeed();
      if(driveKeys.includes(e.code) && !(e.code==='Space'&&e.target.tagName==='BUTTON'))e.preventDefault();
      if(!e.repeat)$({KeyC:'camera',KeyM:'sound',KeyR:'recover'}[e.code])?.click();
      return;
    }
    if(driveKeys.includes(e.code)){
      e.preventDefault();
      if(!e.repeat) {
        advance();
        keys.add(e.code);
        edge(e.code);
        if(sound) audio.unlock();
      }
    }
    if(!e.repeat && e.code==='KeyL')cycleLine();
    if(!e.repeat) $({KeyC:'camera',KeyM:'sound',KeyR:'recover',KeyG:'gearbox'}[e.code])?.click();
  },{signal});
  addEventListener('keyup',e=>{if(keys.has(e.code)) advance();keys.delete(e.code);},{signal});
  const buttons=[...$('touch').querySelectorAll('[data-input]')];
  function highlight(){
    for(const b of buttons)b.classList.toggle('held',held(b.dataset.input));
  }
  for(const b of buttons){
    b.onpointerdown=e=>{
      if(paused||academyDemo||trainingReport)return;
      e.preventDefault();advance();b.setPointerCapture(e.pointerId);
      edge(b.dataset.input);
      touches.set(e.pointerId,b.dataset.input);b.classList.add('held');
      if(sound) audio.unlock();
    };
    // The gas finger owns its pedal until lift-off. Sliding to either
    // system adds a second command, just like pressing with another finger.
    if(b.dataset.input==='KeyW')b.onpointermove=e=>{
      if(!touches.has(e.pointerId))return;
      const code=document.elementFromPoint(e.clientX,e.clientY)?.closest('#touch-systems button')?.dataset.input;
      if(slides.get(e.pointerId)===code)return;
      advance();
      if(code){slides.set(e.pointerId,code);edge(code);}
      else slides.delete(e.pointerId);
      highlight();
    };
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>{
      if(!touches.has(e.pointerId))return;
      advance();touches.delete(e.pointerId);slides.delete(e.pointerId);
      highlight();
    };
  }
  const away=()=>{ if(trainingReport||paused)return;if(session.started)pause(true);else{clips.interrupt();clear();} };
  addEventListener('blur',away,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)away();},{signal});
  addEventListener('resize',()=>{if(!view.lost?.()) view.resize();dirty=true;},{signal});
  // Sample the held input before every key edge, even between slow WebGL
  // frames. Keep the 240 Hz solver independent of presentation. Never catch
  // up a suspended tab or run an unbounded backlog after a GPU stall.
  function advance() {
    if(entering || document.hidden || view.lost?.()) return;
    const pad=input.poll();
    if(dispatch.open){
      if(input.active)input.navigate(dispatch,dispatch.querySelector('button'),()=>dispatch.querySelector('button')?.click());
      return;
    }
    const tilting=tilt.update(performance.now());
    if(trainingReport){
      if(input.active){
        if(input.press(4)||input.press(5))replay?.step(input.press(4)?-1:1);
        else if(input.press(2))replay?.swap();
        else if(input.press(3))replay?.playback();
        else input.navigate($('academy-result'),$(session.training?'academy-retry':'review-close'),exitReview);
      }
      return;
    }
    if(input.press(9)){pause(!paused,false);return;}
    if(paused){
      if(input.active) input.navigate($('menu'),menuDefault(),()=>finished()?$('backHome').focus():pause(false,false));
      return;
    }
    if(session.paddock){
      if(input.press(12))$('status-toggle').click();
      if(input.press(13)&&!session.race)$('ghost-toggle').click();
      // Some browsers first expose the controller on this very press.
      // Accept it on the grid, never arm a pit on a reconnect at speed.
      const first=driver.fresh&&!session.started?driver.buttons:0;
      const {rx=0,ry=0}=driver.visual??{};
      const x=Math.abs(rx),y=Math.abs(ry),deflection=Math.max(x,y);
      if(input.press(11)||(first&(1<<11))){
        $('pit-call').click();
        pitStickReady=false;
      }
      if(!input.active||!session.paddock.player.requested||driver.fresh)pitStickReady=false;
      else if(deflection<.30)pitStickReady=true;
      else if(pitStickReady&&deflection>.63&&Math.abs(x-y)>.12){
        // One change per deliberate flick. R3 presses and diagonals cannot
        // change two parameters at once. Leave the steering axis untouched.
        pitStickReady=false;
        if(x>y)$(rx<0?'pit-earlier':'pit-later').click();
        else {session.paddock.tyre(ry<0?1:-1);hud.update();}
      }
    }else if(input.press(12)&&!academyDemo?.finished)flipPad();
    if(academyDemo){
      if(input.active){
        const demo=academyDemo;
        input.navigate($('academy-demo'),$('academy-demo-try'),()=>takeAcademyWheel());
        if(demo!==academyDemo)return;
      }
      if(input.press(3))cycleSpeed();
      if(input.press(2))$('camera').click();
      if(input.press(14))$('sound').click();
      if(academyDemo.finished)return;
      const now=performance.now();
      const seconds=lastSample?Math.min(.1,(now-lastSample)/1000):0;
      lastSample=now;
      clock.advance(seconds*demoRate,()=>{
        const demoInput=academyDemoControls(session);
        if(demoInput.upshift||demoInput.downshift||demoInput.drs)
          panel.remember((demoInput.upshift?32:0)|(demoInput.downshift?16:0)|(demoInput.drs?1:0));
        lastSteer=demoInput.axis??demoInput.steer??0;
        return demoInput;
      });
      if(!academyDemoStatus(session).done)audio.mix(session.state,sound);
      return;
    }
    if(input.press(3)){$('recover').click();return;}
    if(input.press(2)) $('camera').click();
    if(input.press(8)) $('gearbox').click();
    if(input.press(14)) $('sound').click();
    if(input.press(15))cycleLine();
    const now=performance.now();
    let seconds=lastSample?Math.min(.5,(now-lastSample)/1000):0;
    lastSample=now;
    // A long, synchronous GPU stall must not consume an entire prompt on
    // the previously held key. Limit catch-up only for a beginner in solo
    // free practice, near a turn. The 240 Hz integration step is unchanged.
    if(seconds>.185&&session.mode==='beginner'&&session.lesson==='free'&&
        !session.challenge&&!session.race&&!session.ranked&&session.state.speed>5){
      const {track}=session,d=session.pose.d;
      if(track.gap(d,track.next(d))<session.state.speed*2.12)seconds=.185;
    }
    if(padNeedsNeutral && !pad.steer && !pad.throttle && !pad.brake &&
      !pad.overtake && !pad.drs && !pad.upshift && !pad.downshift){
      padNeedsNeutral=false;
      if(session.training && !session.started)updateTraining();
    }
    const digital=Number(held('KeyA','ArrowLeft'))-Number(held('KeyD','ArrowRight'));
    // Once the keyboard or a touch button has control, an idle controller
    // must not override a lesson with a stale trigger or stick position.
    const usePad=input.active && !padNeedsNeutral;
    const controls={
      axis:!digital && (usePad||tilting) ? null : digital,
      tilt:tilting,
      steer:usePad?pad.steer:tilting?tilt.wheel.steer:0,
      hardware:usePad?driver.visual:null,
      keyMask:(held('KeyQ')?16:0)|(held('KeyE')?32:0)|(held('KeyX')?1:0),
      throttle:held('KeyW','ArrowUp')?1:usePad?pad.throttle:0,
      brake:held('KeyS','ArrowDown','Space')?1:usePad?pad.brake:0,
      overtake:!!(session.spec.hybrid||session.spec.economyPower)&&((usePad&&pad.overtake)||held('ShiftLeft','ShiftRight')),
      drs:!session.wet&&!!session.spec.wing&&(drs||(usePad&&pad.drs)),
      upshift:upshift||(usePad&&pad.upshift),
      downshift:downshift||(usePad&&pad.downshift),
    };
    lastSteer=controls.axis??controls.steer??0;
    const onGrid=!session.started,watching=session.lesson==='demo';
    launchDemo=onGrid && session.lesson==='demo' && (launchDemo || controls.throttle>.05);
    if(launchDemo)controls.throttle=1;
    const priorAngle=session.state.steerAngle;
    let ticks=0;
    if(onGrid && !digital && !controls.steer && !priorAngle && !session.rack &&
       !controls.brake && !controls.overtake && !controls.drs && !session.lastCommand.lt &&
       !session.lastCommand.buttons && !session.lastCommand.x &&
       !controls.throttle && !controls.upshift && !controls.downshift &&
       !clock.pendingUp && !clock.pendingDown) {
      if(driver.dualsense.ready)updatePedals(usePad,now);
      return;
    }
    do {
      const step=Math.min(.1,seconds);
      ticks+=clock.advance(step,controls);
      ranking?.();
      controls.drs=drs=false;
      controls.upshift=controls.downshift=upshift=downshift=false;
      seconds-=step;
    } while(seconds>1e-8);
    session.ghost?.update(session,profile.ghost);
    if(finished()){pause(true,false);return;}
    if(watching && session.lesson!=='demo')panel.reset();
    if(onGrid && !session.started) {
      gridRedraw ||= session.state.steerAngle!==priorAngle;
      hud.update();
    }
    if(session.training?.result){updateTraining();return;}
    if(driver.dualsense.ready)updatePedals(usePad,now);
    else if(session.started) {
      if(usePad&&!session.guided&&profile.vibration&&session.state.speed){
        // The input timer and animation frame sometimes run in the same
        // tick. An empty update is not evidence the tyres have left a kerb.
        if(ticks)driver.feedback(session.state,profile.vibration,now,pulse.sample(now));
      }else{
        pulse.clear();
        if(driver.visual)driver.stopFeedback();
      }
    }
    if(session.started)audio.mix(session.state,sound);
  }
  function updatePedals(usePad,now){
    if(!usePad||!playerDriving()||!document.hasFocus()){
      pedals.clear();
      driver.dualsense.stop();
      return;
    }
    const frame=pedals.sample(now,profile,driver.visual);
    if(frame)driver.dualsense.drive(frame);
  }
  if(config.challenge){
    let seen=false;
    try{seen=localStorage.getItem(watchedKey)==='1';}catch{}
    if(!seen)startAcademyDemo();
  }
  const caption=performance.now();
  const waiting=setTimeout(()=>{
    write('arrival-status',profile.ghost&&profile.ghostSource==='coach'&&session.ghost?
      '正在准备教练飞驰圈和赛车声音':'正在准备赛车声音和圈速数据');
  },240);
  try{await prepared;}finally{clearTimeout(waiting);}
  session.ghost?.update(session,profile.ghost);
  // With an assembled grid, submit real work before the browser's
  // next turn. The progress screen can paint while the GPU is drawing.
  await stage('frame','正在准备完整赛道与起跑画面',!assembled,times.scene);
  times.frameWait=performance.now()-caption;
  // The first frame uses the same camera, field and GPU fence as the
  // live session. Redraw if a phone rotates or the context changes here.
  do {
    // No animation callback can substitute for completion of this draw.
    if(view.lost?.()){
      dirty=true;
      await new Promise(resolve=>setTimeout(resolve,32));
      continue;
    }
    view.draw(session,mode,0,true,session.rivals,clock.remainder,tilt.wheel.roll);
    times.submitted=performance.now();
    dirty=gridRedraw=false;
    while(!dirty&&!view.ready())await new Promise(resolve=>setTimeout(resolve,12));
  } while(dirty);
  times.rendered=performance.now();
  times.size=view.frameInfo?.();
  if(road.dataset.gridBuild){
    times.gridPhase=road.dataset.gridBuild;
    times.gridMs=Number(road.dataset.gridMs);
    times.opponents=Number(road.dataset.gridModels);
  }
  await enterGrid();
  if(config.ranked)await revealConditions(session);
  entering=false;
  $('hud').hidden=false;
  hud.update();updateTraining();
  let lastHud=performance.now();
  physicsTimer=setInterval(()=>{
    advance();
    if(signal.aborted)return;
    // A busy multisample resolve can delay requestAnimationFrame. Keep
    // short-lived exit cues and paddle feedback on the input clock too.
    if(!trainingReport && !paused && session.started && !academyDemo?.finished && performance.now()-lastHud>=50) {
      hud.update();updateTraining();
      lastHud=performance.now();
    }
  },12);
  function frame(now) {
    advance();
    if(signal.aborted)return;
    // Falling drops keep moving on the grid, but a parked car never
    // advances the physics clock, starts a timed lap or heats its tyres.
    if(!entering&&!paused&&!document.hidden&&!session.started&&session.surface.rain&&now-previous>=40)gridRedraw=true;
    if(trainingReport)replay?.tick(input);
    else if(!paused)panel.live();
    if(!view.lost?.() && (dirty || (!trainingReport && !paused && ((session.started && !academyDemo?.finished) || gridRedraw) && view.ready(true)))) {
      const dt=previous?Math.max(0,(now-previous)*.001):0;
      previous=now;
      if(dirty)view.suspend?.();
      else if(!document.hidden&&session.started)view.complete?.(now);
      view.draw(session,mode,dt,dirty,session.rivals,clock.remainder,academyDemo?0:tilt.wheel.roll);
      clips.frame?.(now);
      dirty=gridRedraw=false;
      hud.update();updateTraining();lastHud=performance.now();
    } else if(!trainingReport && !paused && session.started && !academyDemo?.finished) {
      // Gear, rev lights and turn cues must never wait for the GPU fence.
      hud.update();updateTraining();lastHud=performance.now();
    }
    animation=requestAnimationFrame(frame);
  }
  animation=requestAnimationFrame(frame);
}
