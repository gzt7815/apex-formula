import {nextChallenge} from '../../src/academy/academy.js';
import {academyDemoStatus} from '../../src/academy/academy-demo.js';
import {energyName} from '../../src/physics/formula-specs.js';
import {liveTip} from '../../src/academy/coach-data.js';
import {updateProjection} from './projection.js';
import {stamp} from './driving-hud.js';
import {coachRun} from './coach-run.js';
import {$,write} from './labels.js';

// A lesson or a review owns its replay, focus and temporary input state.
// The driving loop owns the clock, input sampling and vehicle resets.
export function lessonPanel({session,config,input,signal,road,hud,panel,audio,home,controls}){
  let academyDemo=null,trainingReport=null,lastReview=null,replay=null;
  const benchmark=coachRun(session);
  // Lessons always finish with a scored report. For free driving and
  // qualifying, fetch it only after an explicit request while paused.
  const loadReview=()=>import('./review.js');
  if(session.training)loadReview().catch(()=>{});
  const watchedKey='apex.academy.demo.'+config.challenge?.id;
  signal.addEventListener('abort',()=>{
    trainingReport=null;
    benchmark.cancel();
    replay?.stop();
  },{once:true});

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
    if(!m?.samples.length||session.training||!controls.paused)return;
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
    trainingReport=null;
    write('review-stars','');write('review-course','');
    $('review-data').hidden=true;
    $('review-loading').hidden=false;
    setResult(false);
    controls.restart();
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
    write('academy-metric',session.started?run.metric:controls.neutral?'松开扳机并回中':key.gas+' 开始');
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
    $('academy-stick').style.setProperty('--position',(50-42*controls.steer)+'%');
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
    trainingReport=report;controls.finish();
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

  return {
    get demo(){return academyDemo;},
    get report(){return trainingReport;},
    start(){
      let seen=false;
      try{seen=localStorage.getItem(watchedKey)==='1';}catch{}
      if(!seen)startAcademyDemo();
    },
    reset:resetTraining,replay:replayAcademyDemo,takeWheel:takeAcademyWheel,update:updateTraining,
    tick(){replay?.tick(input);},
    key(e){
      if(e.repeat && !e.code.startsWith('Arrow'))return;
      if(e.code==='Escape'){input.cue('back');exitReview();}
      else if(e.code==='KeyV')replay?.playback();
      else if(e.code==='KeyQ'||e.code==='KeyE')replay?.step(e.code==='KeyQ'?-1:1);
      else if(e.code==='KeyX')replay?.swap();
      else if(e.code==='KeyH')replay?.togglePad();
      else input.arrow(e,$('academy-result'),$(session.training?'academy-retry':'review-close'));
    },
    pad(){
      if(!input.active)return;
      if(input.press(4)||input.press(5))replay?.step(input.press(4)?-1:1);
      else if(input.press(2))replay?.swap();
      else if(input.press(3))replay?.playback();
      else input.navigate($('academy-result'),$(session.training?'academy-retry':'review-close'),exitReview);
    }
  };
}
