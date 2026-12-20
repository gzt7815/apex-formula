import { linkedTurn } from '../src/steering.js';
import { prepareLine } from '../src/racing-line.js';
import { courseLines } from './survey-store.js';
import { DrivingSession, RELEASE_SECONDS } from '../src/session.js';
import { mountClock, mountDisplays } from './instruments.js';
import { SurfacePulse } from '../src/rumble.js';
import { PhysicsClock } from '../src/index.js';
import { tiltControl } from './tilt.js';
import { liveController } from './controller.js';
import { mapPath, cycle } from './home.js';
import { setDriver,guides,cameraNames,qualityNames } from '../src/preferences.js';
import { levels } from '../src/garage.js';
import { tyreName } from '../src/setup.js';
import {wingName,energyName} from '../src/formula-specs.js';
import { entrySpeed } from '../src/assists.js';
import { apex } from '../model/parts/studio.js';
import { createView } from './render.js';
import { bodyReady } from './driving-body.js';
export { planCourse } from './course-loading.js';
import { checkGraphics } from './graphics-check.js';
import { createPlanView } from './plan-view.js';
import { soundEngine } from './sound.js';
import { muted } from './audio-session.js';
import { stage,enterGrid,eventURL } from './grid-loading.js';
import { nextChallenge } from '../src/academy.js';
import { academyDemoControls, academyDemoStatus } from '../src/academy-demo.js';
import { mountLessonUI } from './coach.js';
import { RaceSession } from '../src/race.js';
import { raceHUD,standings } from './race-hud.js';
import { qualify } from '../src/timing.js';
import { finishEvent } from '../src/career.js';
import { updateProjection } from './projection.js';
import { liveTip } from '../src/coach-data.js';
import { coachRun,showReview } from './review.js';

const $=id=>document.getElementById(id);
const write=(id,value)=>{if($(id).textContent!==String(value)) $(id).textContent=value;};
const two=n=>String(n).padStart(2,'0');
function stamp(seconds){
  if(seconds==null) return '——:——.———';
  const ms=Math.max(0,Math.round(seconds*1000));
  return two(Math.floor(ms/60000))+':'+two(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}

function instruments(session,input) {
  const {track,spec}=session;
  const mode=wingName(spec),energy=energyName(spec),active=spec.wing==='active';
  const turbo=!!spec.economyPower,boost=turbo||!!spec.hybrid;
  const wingEnabled=!!spec.wing&&!session.road.energyMap?.fixedWing;
  const wingKey=$('touch-systems').querySelector('[data-input=KeyX]');
  const motorKey=$('touch-systems').querySelector('[data-input=ShiftLeft]');
  wingKey.textContent=active?'直道':mode;wingKey.title='切换'+mode;
  motorKey.textContent=energy;
  wingKey.hidden=$('drs').hidden=!wingEnabled;
  $('drs').textContent=active?'直道':mode;
  motorKey.hidden=$('charge').hidden=!boost;
  $('power').hidden=!spec.hybrid;
  $('touch-systems').hidden=$('drs').parentElement.hidden=!wingEnabled&&!boost;
  const touchHelp=$('touch-help');
  touchHelp.textContent='横握手机，左手制动，右手加油。'+
    (boost?'从油门上滑至 '+energy+' 持续加速，滑回停止。':'')+
    (wingEnabled?'点「'+wingKey.textContent+'」切换'+mode+'，制动时自动关闭。':active?'本站禁用主动翼。':'本车使用固定翼。')+
    '升降挡专项练习使用 − / ＋。';
  const updateRace=raceHUD(session,input);
  const setClock=mountClock($('time'));
  const strip=$('projection').querySelector('.signal-glass'),cue=$('cue');
  const normal=$('call'),hud=$('hud');
  apex($('logo').getContext('2d'),235,50,470,100,'#ffffff');
  const path=mapPath(track);
  $('map').setAttribute('viewBox',path.viewBox);
  for(const id of ['outline','route','progress']) $(id).setAttribute('d',path.d);
  write('track',track.name);
  $('road').setAttribute('aria-label',track.name);
  $('progress').setAttribute('pathLength',track.length);
  const lamps=Array.from({length:16},()=>$('rev').appendChild(document.createElement('i')));
  const sectors=document.querySelectorAll('.sectors i');

  let notice='',until=0,lap=1,saved=null,mapped=-Infinity;
  const coach=mountLessonUI(session,input,lesson=>{
    if(session.challenge||session.race||session.ranked)return;

    session.setLesson(lesson);
    labels();update();
  });
  const layout=track.layoutId?track.layoutId+'.':'';
  const bank=session.spec.model==='sf25'?'':session.spec.model==='apex'?'apex-26.':session.spec.model+'.';
  const prefix='apex.'+track.id+'.'+layout+bank+'best.';
  const key=()=>{
    const aids=session.studentAids??session.car.assists;
    return prefix+session.mode+'.'+[aids.braking,aids.abs,aids.traction,aids.stability].join('.');
  };
  const explain=str=>input.touch?str.replace('按 R 或点右上角复位','点右上角复位').replace('按 R','点复位'):
    input.active?str.replace('按 R 或点右上角复位','按 '+input.keys.reset+' 复位').replace('按 R','按 '+input.keys.reset)
    .replace('请升挡','按 '+input.keys.up+' 升挡').replace('先制动减速','先按 '+input.keys.brake+' 减速'):str;
  function labels(){
    const k=input.keys;
    const pairs=[[k.gas,'加速'],[k.brake,'制动'],[k.steer,'转向'],[k.down+' / '+k.up,'降 / 升挡'],[k.camera,'视角']];
    $('bindings').innerHTML=pairs.map(([a,t])=>'<kbd>'+a+'</kbd>'+t).join(' ');
    write('keyHelp',pairs.map(([a,t])=>a+' '+t).join('　')+'\n'+
      k.reset+' 复位　'+k.gear+' 换挡模式'+(wingEnabled?'　'+k.drs+' '+mode:'')+
      (boost?'　'+k.boost+' '+energy+(turbo?'（按住）':''):'')+'\n'+
      k.audio+' 声音　'+k.line+' 赛车线　'+k.pause+' 暂停\n'+(session.paddock?
        (input.active?'按右摇杆 R3 预约 / 取消　左右改圈数　上下换胎':'I 预约 / 取消　[ ] 改圈数　T 换胎')+'\n'+
          (input.active?'十字键 ↑ 赛车状态':'V 赛车状态')+(session.race?'':input.active?'　↓ 幽灵车':'　J 幽灵车'):
        (input.active?'十字键 ↑':'H')+' 示范时切换手柄模型')+(input.active?'\n左摇杆 / 十字键 选择　'+k.go+' 确认　'+k.back+' 返回':''));
    for(const [id,action] of Object.entries({sound:'audio',camera:'camera',recover:'reset',pause:'pause'})){
      const el=$(id);
      el.title=el.getAttribute('aria-label')+(input.touch?'':' '+k[action]);
      el.dataset.key=input.active?k[action]:'';
    }
    write('assist',levels[session.mode][0]+' · '+(session.mode==='beginner'?
      input.active?'左摇杆控制转向，入弯轻推，出弯回中':'入弯按住方向，出弯松开':
      session.guide==='off'?'直线制动，入弯逐渐松刹车':'绿线加速，黄线收油，红线制动'));
  }
  function loadBest(){
    if(session.race||session.ranked)return;
    saved=null;
    try {
      saved=Number(localStorage.getItem(key()))||null;
    } catch {}
    session.best=saved;
  }
  function message(value,duration=2.2) {
    notice=value;until=session.elapsed+duration;
  }
  const api={update,message};
  labels();loadBest();
  input.change=()=>{labels();update();};
  function update(){
    const {state:s,pose:p,elapsed,invalid}=session;
    const sector=track.sector(p.d);
    if(!session.challenge && !session.race && !session.ranked && session.lap>lap && session.last) {
      const label=session.lesson==='demo'?(lap===1?'示范起步圈':'示范飞驰圈'):'上一圈';
      const result=session.last.valid?'':session.lesson==='follow'?' · 循线':session.assisted?' · 不计成绩':' · 无效';
      message(label+' '+stamp(session.last.time)+result,4);
      if(session.best && session.best!==saved){
        saved=session.best;
        try {localStorage.setItem(key(),saved);} catch {}
      }
    }
    lap=session.lap;
    const race=session.race;
    write('lap',race?'L'+Math.min(lap,race.opts.laps)+'/'+race.opts.laps:'LAP '+two(lap));
    setClock(stamp(race?.player.finished!=null?session.last?.time:elapsed-session.lapStart));
    const demo=session.lesson==='demo';
    write('valid',session.challenge?'练习计时':demo?(session.last?'教练上圈 · 不计成绩':'示范圈 · 不计成绩'):
      session.assisted?'教学圈 · 不计成绩':invalid?'本圈无效':session.ranked?'本次最快':'最佳圈速');
    $('valid').style.color=invalid?'#ffa176':'';
    write('best',session.challenge?'—':stamp(demo?session.last?.time:session.best));
    sectors.forEach((el,i)=>el.classList.toggle('on',i<sector));
    write('section','S'+sector);
    write('meters',(p.d/1000).toFixed(2)+' / '+(track.length/1000).toFixed(2)+' KM');
    // The map path spans the entire circuit. Refresh its stroke at 15 Hz,
    // independently of the live driver marker, instruments and turn cues.
    const mapDue=elapsed<mapped||elapsed-mapped>=1/15;
    if(mapDue){
      $('progress').setAttribute('stroke-dasharray',p.d+' '+track.length);
      mapped=elapsed;
    }
    $('dot').setAttribute('cx',s.x);
    $('dot').setAttribute('cy',-s.y);
    write('gear',s.gear);write('speed',Math.round(3.6*s.speed));
    const manual=session.gearbox==='manual';
    write('rpm',Math.round(s.rpm));
    write('gearbox',manual?'本次切回自动挡':'本次用手动挡');
    write('shiftMode',manual?'手动':'自动');
    $('dash').classList.toggle('shift',s.gear<spec.gearKph.length && s.rpm>=spec.shiftRPM-280);
    $('incident').hidden=!session.feedback.last;
    if(session.feedback.last) write('incident','最近提示　'+explain(session.feedback.last));
    $('stability').hidden=!s.aids.stabilizing;
    write('charge',turbo?(s.richMix?'PWR':'ECO'):Math.round(s.charge*100)+'%');
    if(active){
      $('charge').classList.toggle('pass',s.overtakeActive);
      $('charge').title=s.overtakeActive?'超车模式生效 · 可用更高的高速电功率':'电池余量';
    }
    $('power').firstElementChild.style.transform='scaleX('+s.charge+')';
    $('brake').style.transform='scaleX('+s.brake+')';
    $('gas').style.transform='scaleX('+s.throttle+')';
    $('drs').className=s.drs?'open':s.drsAvailable?'ready':'';
    $('touch-systems').toggleAttribute('data-boost',s.richMix||s.ersMode==='overtake'&&s.ersPower>0);
    const drsButton=$('touch-systems').querySelector('[data-input=KeyX]');
    const wing=s.drs?'open':s.drsAvailable?'ready':'closed';
    if(drsButton.dataset.drs!==wing){
      drsButton.dataset.drs=wing;
      drsButton.setAttribute('aria-pressed',String(s.drs));
      drsButton.setAttribute('aria-label',mode+(s.drs?' 已打开':s.drsAvailable?' 可开启':' 当前不可开启'));
    }
    lamps.forEach((el,i)=>el.style.background=s.rpm>spec.shiftRPM*(.51+.49*i/16) ?
      (i<6?'#49e9b4':i<12?'#ff5e36':'#928dff'):'');
    const current=track.next(p.d);
    const b=!session.assisted&&session.mode==='beginner'?linkedTurn(track,current,p.d,s.speed)??current:current;
    const gap=track.gap(p.d,b);
    const target=Math.round(3.6*(track.line?
      Math.min(session.line.at(p.d+gap+Math.min(22,s.speed*.4)).target,session.line.at(p.d+gap+8).target)
      :entrySpeed(b.radius*.81)));
    const slow=s.speed>target/3.6+.4 && gap<Math.max(0,(s.speed**2-(target/3.6)**2)/26+s.speed*.28);
    const steering=!session.assisted&&session.mode==='beginner' && s.speed>5 && gap<s.speed*(input.active?.88:1.38);
    const release=!session.assisted&&!steering && session.mode==='beginner' && !track.inBend(p.d) && s.speed>5 &&
      track.turns.some(t=>p.d>=t.end && p.d-t.end<s.speed*RELEASE_SECONDS);
    const recovering=session.feedback.current && session.feedback.priority>=5 &&
      session.feedback.priority!==8;
    const hideCue=!release&&!steering;
    if(cue.hidden!==hideCue)cue.hidden=hideCue;
    $('cue').classList.toggle('release',release);
    write('cue',session.assisted?'':input.active?(release?'摇杆回中':b.side>0?'左摇杆 ←':'左摇杆 →'):
      release?'松开方向':b.side>0?'按住左转':'按住右转');
    const focus=$('hud').hasAttribute('data-focus');
    const early=focus && session.projection && !steering && !slow && gap>Math.max(48,s.speed*1.75);
    $('call').hidden=!!recovering || (!release && (gap>370 || early));
    write('arrow',release?'↑':b.side>0?'↰':'↱');
    write('bend',release?'出弯':'T'+b.label+'   '+(gap?Math.ceil(gap/5)*5+' M':(b.side>0?'左弯':'右弯')));
    write('advice',release?'回正方向':(s.aids.autoBrake>.01?'辅助制动':slow?(input.active?input.keys.brake+' 制动':'减速'):'建议')+'  '+target+' km/h');
    $('advice').style.color=slow?'#ff975d':'';
    write('message',input.touch?(session.feedback.priority>=6?explain(session.feedback.current):''):
      explain(session.feedback.current) || (elapsed<until?notice:''));
    $('prompt').hidden=session.started || !!session.feedback.current || session.lesson!=='free';
    coach();
    if(focus&&recovering)$('coach').hidden=true;
    const projecting=updateProjection(session,input);
    if(session.challenge||projecting&&!steering&&!release)normal.hidden=true;
    // Keep one instruction row. Move the same readable key, so turning
    // and release prompts are never duplicated or delayed by a redraw.
    const holder=focus&&projecting&&!input.touch&&!normal.hidden&&!cue.hidden?strip:normal;
    if(cue.parentElement!==holder)holder.append(cue);
    const moving=hud.hasAttribute('data-moving');
    const fold=focus&&!input.touch&&!recovering&&s.speed>(moving?8:14);
    if(fold!==moving)hud.toggleAttribute('data-moving',fold);
    const lock=hud.hasAttribute('data-lock');
    const turned=hud.dataset.camera==='cockpit'&&Math.abs(s.steerAngle)*5.3>(lock ? .57 : .82);
    if(turned!==lock)hud.toggleAttribute('data-lock',turned);
    write('details',session.vehicle.name+(session.vehicle.custom?' · 自定义调校':'')+' · '+track.name+' · '+(track.length/1000).toFixed(3)+' km · '+track.turnCount+' 弯 · '+tyreName[s.compound]+' · '+s.fuel.toFixed(1)+' kg');
    updateRace?.(mapDue);
    api.displays?.();
  }
  return api;
}

export async function start(input,config,returnToMenu){
  const lifetime=new AbortController(),{signal}=lifetime;
  let physicsTimer,animation;
  prepareLine(config.track,courseLines[config.track.source]);
  const session=!config.challenge&&!config.check?new RaceSession(config.mode,config.track,config.car,config.race??{solo:true}):
    new DrivingSession(config.mode,config.track,config.car,config.challenge);
  const clock=new PhysicsClock(session);
  session.ranked=config.ranked;
  const ranking=config.ranked?qualify(session,config.ranked,message=>{
    if(!signal.aborted)write('rank-status',message);
  }):null;
  function rankStart(){
    if(!ranking)return;
    ranking();
    $('rank-status').hidden=false;
    write('rank-status','排位赛 · '+config.ranked);
    write('backHome','查看排行榜');
  }
  rankStart();
  const {profile}=config;
  $('hud').toggleAttribute('data-focus',profile.instruments==='focus');
  if(config.check){
    session.projection=profile.projection;
    session.setLesson('demo');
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
    const demo=session.lesson==='demo';
    const current=demo?session.studentGear:session.gearbox;
    if(input.touch)previousGear??=current;
    const next=input.touch?(config.challenge?.manual?'manual':'auto'):previousGear;
    if(!input.touch)previousGear=null;
    if(next&&next!==current){
      if(demo)session.studentGear=next;
      else session.setGearbox(next);
    }
  }
  function applyDriver(){
    setDriver(session,profile);
    previousGear=null;
    syncTouch();
  }
  applyDriver();
  write('pause-profile','个人设置 · '+levels[profile.mode][0]+(Object.keys(profile.overrides).length?'（自定义）':'')+'　/　在首页设置中调整');
  if(!config.challenge && !config.race && config.lesson) session.setLesson(config.lesson);
  const driver=input.driver,audio=soundEngine(),hud=instruments(session,input);
  hud.displays=mountDisplays(session,profile,hud,stamp,signal);
  const pulse=new SurfacePulse();
  clock.onStep=g=>{if(input.active&&!g.guided&&profile.vibration)pulse.capture(g.state);};
  const relabel=input.change;
  input.change=()=>{syncTouch();relabel();};
  // A quiet launch applies only to this tab. Do not alter the driver's
  // saved preference, or even create an audio context while muted.
  let sound=profile.sound&&!muted;
  if(sound && navigator.userActivation?.isActive)audio.unlock();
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
  const times=config.startTimes;
  // The shell can come from another circuit. Only skip the assembly
  // caption when the new course and matching body are both complete.
  const assembled=config.planned?.built&&bodyReady(session.vehicle,config.planned.body)&&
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
  let entering=true,paused=false,mode=road.dataset.renderer==='plan'?0:profile.camera,previous=0,dirty=true,drs=false,lastSample=0;
  let upshift=false,downshift=false,gridRedraw=false,launchDemo=false,trainingReport=null,lastSteer=0;
  const soundLabel=()=>write('mobile-sound',sound?'引擎声音 · 开':'引擎声音 · 关');
  $('mobile-sound').onclick=()=>$('sound').click();
  soundLabel();
  const tilt=tiltControl(input,profile,()=>{gridRedraw=true;},signal);
  let padNeedsNeutral=!!config.handoff;
  let academyDemo=null;
  const benchmark=coachRun(session);
  const panel=liveController(session,profile,()=>paused||academyDemo?.finished);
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
    pulse.clear();driver.stopFeedback();clock.reset();
    view.suspend?.();
    audio.mix(session.state,false);
    previous=lastSample=0;
  }
  const finished=()=>session.race?.phase==='finished';
  let seasonResult=null;
  const menuDefault=()=>$(finished()?(!$('career-next').hidden?'career-next':$('review-open').hidden?'restart':'review-open'):'resume');
  function pause(on,sample=true) {
    if(!on&&finished())return;
    if(on && sample) advance();
    clear();paused=on;panel.live(true);
    $('menu').hidden=!on;
    if(on){
      const info=view.frameInfo?.();
      write('pause-graphics',info?qualityNames[profile.quality]+'　'+info.width+' × '+info.height+
        (info.fps?'　最近 '+info.fps.toFixed(1)+' FPS':''):'轻量俯视');
      const status=driver.rumble.status;
      const notice=!driver.visual?'':!profile.vibration?'震动已关闭':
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
    if(input.touch || academyDemo || session.lesson==='demo' || session.guided)return;
    session.gearChosen=true;
    session.setGearbox(session.gearbox==='auto'?'manual':'auto');
    session.feedback.current='';
    hud.update();
  };

  $('resume').onclick=()=>pause(false);
  function home(challenge,drive=false,trackId=config.freeTrack??config.track.id){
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
    returnToMenu(next,previousCourse);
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
    write('academy-result-copy','第 '+m.lapNumber+' 圈 · '+(m.lapNumber===1?'起步圈':'飞驰圈')+' · '+(m.finished?'完整圈':'已行驶 '+Math.round(m.path)+' m')+
      '　·　'+stamp(m.elapsed)+(m.invalid?'　·　不计成绩':''));
    $('academy-result').scrollTop=0;
    $('review-close').focus({preventScroll:true});
    benchmark.get(m).then(ref=>{
      if(trainingReport!==report)return;
      replay=showReview(session,ref,null,panel,m);
      $('event-own').focus({preventScroll:true});
    });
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
    trainingReport=report;clear();dirty=true;
    setResult(true);
    $('academy-next').hidden=!report.ok||!nextLesson;
    write('academy-result-title',report.ok?'练习通过':'本次未通过');
    write('academy-result-copy',(report.ok?report.reason+' · '+stamp(report.elapsed):report.reason));
    $('academy-result').scrollTop=0;
    benchmark.get().then(ref=>{
      if(trainingReport!==report)return;
      replay=showReview(session,ref,lastReview,panel);
      lastReview=replay.score;
    });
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
    session.guide=cycle(guides,session.guide);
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
  $('restart').onclick=()=>{
    if(academyDemo){replayAcademyDemo();return;}
    if(config.challenge){resetTraining();return;}
    if(session.lesson!=='demo')applyDriver();
    session.restart();session.ghost?.update(session,profile.ghost);panel.reset();hud.message('',0);
    rankStart();seasonResult=null;
    $('career-result').hidden=$('career-next').hidden=true;
    pause(false);
  };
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
    if(code==='KeyX') drs=true;
    if(code==='KeyQ') downshift=true;
    if(code==='KeyE') upshift=true;
  }
  const driveKeys=['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','KeyX','KeyQ','KeyE'];
  addEventListener('keydown',e=>{
    if(entering||e.ctrlKey||e.altKey||e.metaKey) return;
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
  const away=()=>{ if(trainingReport)return;if(session.started)pause(true);else clear(); };
  addEventListener('blur',away,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)away();},{signal});
  addEventListener('resize',()=>{if(!view.lost?.()) view.resize();dirty=true;},{signal});
  // Sample the held input before every key edge, even between slow WebGL
  // frames. Keep the 240 Hz solver independent of presentation. Never catch
  // up a suspended tab or run an unbounded backlog after a GPU stall.
  function advance() {
    if(entering || document.hidden || view.lost?.()) return;
    const pad=input.poll();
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
      drs:!!session.spec.wing&&(drs||(usePad&&pad.drs)),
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
       !clock.pendingUp && !clock.pendingDown) return;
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
    if(session.started) {
      if(usePad&&!session.guided&&profile.vibration&&session.state.speed){
        // The input timer and animation frame sometimes run in the same
        // tick. An empty update is not evidence the tyres have left a kerb.
        if(ticks)driver.feedback(session.state,profile.vibration,now,pulse.sample(now));
      }else{
        pulse.clear();
        if(driver.visual)driver.stopFeedback();
      }
      audio.mix(session.state,sound);
    }
  }
  if(config.challenge){
    let seen=false;
    try{seen=localStorage.getItem(watchedKey)==='1';}catch{}
    if(!seen)startAcademyDemo();
  }
  const caption=performance.now();
  // With an assembled grid, submit real work before the browser's
  // next turn. The progress screen can paint while the GPU is drawing.
  await stage('frame','正在绘制起跑画面',!assembled,times.scene);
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
    if(trainingReport)replay?.tick(input);
    else if(!paused)panel.live();
    if(!view.lost?.() && (dirty || (!trainingReport && !paused && ((session.started && !academyDemo?.finished) || gridRedraw) && view.ready(true)))) {
      const dt=previous?Math.max(0,(now-previous)*.001):0;
      previous=now;
      if(dirty)view.suspend?.();
      else if(!document.hidden&&session.started)view.complete?.(now);
      view.draw(session,mode,dt,dirty,session.rivals,clock.remainder,academyDemo?0:tilt.wheel.roll);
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
