import { DrivingSession, RELEASE_SECONDS } from '../src/session.js';
import { GamepadDriver, PhysicsClock } from '../src/index.js';
import { CAR } from '../src/spec.js';
import { entrySpeed } from '../src/assists.js';
import { apex } from '../model/parts/studio.js';
import { createView } from './render.js';
import { createPlanView } from './plan-view.js';
import { soundEngine } from './sound.js';

const $=id=>document.getElementById(id);
const write=(id,value)=>{if($(id).textContent!==String(value)) $(id).textContent=value;};
const two=n=>String(n).padStart(2,'0');
function stamp(seconds){
  if(seconds==null) return '—:——.———';
  const ms=Math.round(seconds*1000);
  return Math.floor(ms/60000)+':'+two(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}

function instruments(session) {
  const {track}=session;
  apex($('logo').getContext('2d'),235,50,470,100,'#ffffff');
  const path=[];
  for(let d=0;d<track.length;d+=9) {
    const p=track.at(d);
    path.push((d?'L':'M')+p.x+' '+(-p.y));
  }
  for(const id of ['outline','route','progress']) $(id).setAttribute('d',path.join(' ')+'Z');
  $('progress').setAttribute('pathLength',track.length);
  const lamps=Array.from({length:16},()=>$('rev').appendChild(document.createElement('i')));
  const sectors=document.querySelectorAll('.sectors i');
  const modes=[...document.querySelectorAll('[data-mode]')];
  let notice='',until=0,lap=1,saved=null;
  const key='apex.yunling.best.';
  function message(value,duration=2.2) {
    notice=value;until=session.elapsed+duration;
  }
  function select(mode) {
    session.setMode(mode);
    modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
    const easy=mode==='beginner';
    write('help',easy?'系统辅助减速。入弯按住对应方向键，出弯松开。摇杆由你直接控制方向。':
      '自己判断刹车点和转向幅度。保留防抱死和中等牵引力控制。');
    write('assist',easy?'入门辅助 · 入弯按住方向，出弯松开':'标准驾驶 · 自主制动');
    saved=null;
    try { saved=Number(localStorage.getItem(key+mode)) || null; } catch {}
    session.best=saved;
  }
  modes.forEach(b=>b.onclick=()=>{
    if(session.mode!==b.dataset.mode) {
      select(b.dataset.mode);
      if(session.started) session.invalid=true;
    }
  });
  select(session.mode);
  function update(){
    const {state:s,pose:p,elapsed,invalid}=session;
    const sector=track.sector(p.d);
    if(session.lap>lap && session.last) {
      message('上一圈  '+stamp(session.last.time)+(session.last.valid?'':'  ·  无效圈'),4);
      if(session.best && session.best!==saved){
        saved=session.best;
        try {localStorage.setItem(key+session.mode,saved);} catch {}
      }
    }
    lap=session.lap;
    write('lap','LAP '+two(lap));
    write('time',stamp(elapsed-session.lapStart));
    write('valid',invalid?'本圈无效':'最佳圈速');
    $('valid').style.color=invalid?'#ffa176':'';
    write('best',stamp(session.best));
    sectors.forEach((el,i)=>el.classList.toggle('on',i<sector));
    write('section','S'+sector);
    write('meters',(p.d/1000).toFixed(2)+' / '+(track.length/1000).toFixed(2)+' KM');
    $('progress').setAttribute('stroke-dasharray',p.d+' '+track.length);
    $('dot').setAttribute('cx',s.x);
    $('dot').setAttribute('cy',-s.y);
    write('gear',s.gear);write('speed',Math.round(3.6*s.speed));
    const manual=session.gearbox==='manual';
    write('rpm',Math.round(s.rpm));
    write('gearbox',manual?'手动换挡':'自动换挡');
    write('shiftMode',manual?'手动':'自动');
    $('dash').classList.toggle('shift',s.gear<8 && s.rpm>=CAR.shiftRPM-280);
    $('incident').hidden=!session.feedback.last;
    if(session.feedback.last) write('incident','最近提示　'+session.feedback.last);
    write('charge',Math.round(s.charge*100)+'%');
    $('power').firstElementChild.style.transform='scaleX('+s.charge+')';
    $('brake').style.transform='scaleX('+s.brake+')';
    $('gas').style.transform='scaleX('+s.throttle+')';
    $('drs').className=s.drs?'open':s.drsAvailable?'ready':'';
    lamps.forEach((el,i)=>el.style.background=s.rpm>6400+i*(CAR.shiftRPM-6400)/16 ?
      (i<6?'#49e9b4':i<12?'#ff5e36':'#928dff'):'');
    const b=track.next(p.d), gap=track.gap(p.d,b);
    const target=Math.round(entrySpeed(b.radius*.81)*3.6);
    const slow=gap<Math.max(0,(s.speed**2-(target/3.6)**2)/26+s.speed*.28);
    const steering=session.mode==='beginner' && s.speed>5 && gap<s.speed*.87;
    const release=!steering && session.mode==='beginner' && !p.k && s.speed>5 &&
      track.turns.some(t=>p.d>=t.end && p.d-t.end<s.speed*RELEASE_SECONDS);
    const recovering=session.feedback.current && session.feedback.priority>=5 &&
      session.feedback.priority!==8;
    $('cue').hidden=!release && !steering;
    $('cue').classList.toggle('release',release);
    write('cue',release?'松开方向':b.side>0?'按住左转':'按住右转');
    $('call').hidden=!!recovering || (!release && gap>370);
    write('arrow',release?'↑':b.side>0?'↰':'↱');
    write('bend',release?'出弯':'T'+b.label+'   '+(gap?Math.ceil(gap/5)*5+' M':(b.side>0?'左弯':'右弯')));
    write('advice',release?'回正方向':(s.aids.autoBrake>.01?'辅助制动':slow?'减速':'建议')+'  '+target+' km/h');
    $('advice').style.color=slow?'#ff975d':'';
    write('message',session.feedback.current || (elapsed<until?notice:''));
    $('prompt').hidden=session.started || !!session.feedback.current;
    write('details','云岭  ·  '+(track.length/1000).toFixed(2)+' km  ·  17 弯  ·  '+s.fuel.toFixed(1)+' kg 燃油');
  }
  return {update,message};
}

function start(){
  const session=new DrivingSession(),clock=new PhysicsClock(session);
  const driver=new GamepadDriver(),audio=soundEngine(),hud=instruments(session);
  const road=$('road');
  let view=createView(road,session.track,recoverGraphics);
  if(road.dataset.renderer==='plan') labelPlanView();
  function labelPlanView(){
    $('track').textContent='云岭 · 轻量';
    $('quality').hidden=true;
    $('camera').title='切换俯视远近 C';
    $('camera').setAttribute('aria-label','切换俯视远近');
  }
  let paused=false,mode=0,sound=true,previous=0,dirty=true,drs=false,lastSample=0;
  let upshift=false,downshift=false,gridRedraw=false;
  let padNeedsNeutral=false;
  const contextNotice=document.createElement('p');
  contextNotice.id='graphics-recovery';
  contextNotice.setAttribute('role','status');
  contextNotice.hidden=true;
  $('resume').before(contextNotice);
  function recoverGraphics(){
    // No extra physics sample at loss. Keep the session, including its lap.
    pause(true,false);
    view=createPlanView(road,session.track);
    mode=0;dirty=true;padNeedsNeutral=true;
    labelPlanView();
    contextNotice.hidden=false;
    contextNotice.textContent='三维画面已中断，已切换为轻量俯视。继续驾驶可从当前位置接着跑。';
  }
  const keys=new Set(),touches=new Map();
  const held=(...codes)=>codes.some(c=>keys.has(c)||[...touches.values()].includes(c));
  function clear(){
    keys.clear();touches.clear();drs=upshift=downshift=false;
    for(const el of document.querySelectorAll('.held')) el.classList.remove('held');
    driver.stopFeedback();clock.reset();
    audio.mix(session.state,false);
    previous=lastSample=0;
  }
  function pause(on,sample=true) {
    if(on && sample) advance();
    clear();paused=on;
    $('menu').hidden=!on;
    if(!on) {
      contextNotice.hidden=true;
      if(sound)audio.unlock();
      dirty=true;
    }
    $('resume').blur();
    hud.update();
  }
  $('pause').onclick=()=>pause(true);
  $('gearbox').onclick=()=>{
    advance();
    session.setGearbox(session.gearbox==='auto'?'manual':'auto');
    session.feedback.current='';
    hud.update();
  };
  $('quality').onclick=()=>{
    const next={native:'fine',fine:'fast',fast:'native'}[road.dataset.quality];
    view.setQuality(next);
    write('quality','画质 · '+({native:'原生',fine:'超采样',fast:'流畅'}[next]));
    dirty=true;
  };
  $('resume').onclick=()=>pause(false);
  $('showroom').onclick=()=>{location.hash='showroom';};
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=async()=>{
    try { if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen(); }
    catch { $('full').hidden=true; }
  };
  $('restart').onclick=()=>{
    session.restart();hud.message('',0);
    pause(false);
  };
  $('sound').onclick=()=>{
    sound=!sound;
    if(sound) audio.unlock();
    audio.mix(session.state,sound && session.started && !paused);
    $('sound').setAttribute('aria-pressed',sound);
  };
  $('camera').onclick=()=>{mode=(mode+1)%3;dirty=true;};
  $('recover').onclick=()=>{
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
    if(e.ctrlKey||e.altKey||e.metaKey) return;
    if((e.code==='Escape'||e.code==='KeyP') && !e.repeat) {pause(!paused);return;}
    if(paused) return;
    if(driveKeys.includes(e.code)){
      e.preventDefault();
      if(!e.repeat) {
        advance();
        keys.add(e.code);
        edge(e.code);
        if(sound) audio.unlock();
      }
    }
    if(!e.repeat) $({KeyC:'camera',KeyM:'sound',KeyR:'recover',KeyG:'gearbox'}[e.code])?.click();
  });
  addEventListener('keyup',e=>{if(keys.has(e.code)) advance();keys.delete(e.code);});
  for(const b of document.querySelectorAll('[data-input]')){
    b.onpointerdown=e=>{
      e.preventDefault();advance();b.setPointerCapture(e.pointerId);
      edge(b.dataset.input);
      touches.set(e.pointerId,b.dataset.input);b.classList.add('held');
      if(sound) audio.unlock();
    };
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>{
      advance();touches.delete(e.pointerId);
      b.classList.toggle('held',held(b.dataset.input));
    };
  }
  const away=()=>{ if(session.started) pause(true);else clear(); };
  addEventListener('blur',away);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)away();});
  addEventListener('resize',()=>{if(!view.lost?.()) view.resize();dirty=true;});
  // Sample the held input before every key edge, even between slow WebGL
  // frames. Keep the 240 Hz solver independent of presentation. Never catch
  // up a suspended tab or run an unbounded backlog after a GPU stall.
  function advance() {
    if(paused || document.hidden || view.lost?.()) return;
    const now=performance.now();
    let seconds=lastSample?Math.min(.5,(now-lastSample)/1000):0;
    lastSample=now;
    const pad=driver.poll();
    if(padNeedsNeutral && !pad.steer && !pad.throttle && !pad.brake &&
      !pad.overtake && !pad.drs && !pad.upshift && !pad.downshift) padNeedsNeutral=false;
    const digital=Number(held('KeyA','ArrowLeft'))-Number(held('KeyD','ArrowRight'));
    const controls={
      axis:!digital && !padNeedsNeutral && pad.steer ? null : digital,
      steer:padNeedsNeutral?0:pad.steer,
      throttle:held('KeyW','ArrowUp')?1:padNeedsNeutral?0:pad.throttle,
      brake:held('KeyS','ArrowDown','Space')?1:padNeedsNeutral?0:pad.brake,
      overtake:(!padNeedsNeutral&&pad.overtake)||held('ShiftLeft','ShiftRight'),
      drs:drs||(!padNeedsNeutral&&pad.drs),
      upshift:upshift||(!padNeedsNeutral&&pad.upshift),
      downshift:downshift||(!padNeedsNeutral&&pad.downshift),
    };
    const onGrid=!session.started;
    const priorAngle=session.state.steerAngle;
    if(onGrid && !digital && !controls.steer && !priorAngle && !session.rack &&
       !controls.throttle && !controls.upshift && !controls.downshift &&
       !clock.pendingUp && !clock.pendingDown) return;
    do {
      const step=Math.min(.1,seconds);
      clock.advance(step,controls);
      controls.drs=drs=false;
      controls.upshift=controls.downshift=upshift=downshift=false;
      seconds-=step;
    } while(seconds>1e-8);
    if(onGrid && !session.started) {
      gridRedraw ||= session.state.steerAngle!==priorAngle;
      hud.update();
    }
    if(session.started) {
      driver.feedback(session.state,.72,now);
      audio.mix(session.state,sound);
    }
  }
  let lastHud=0;
  setInterval(()=>{
    advance();
    // A busy multisample resolve can delay requestAnimationFrame. Keep
    // short-lived exit cues and paddle feedback on the input clock too.
    if(!paused && session.started && performance.now()-lastHud>=50) {
      hud.update();
      lastHud=performance.now();
    }
  },12);
  function frame(now) {
    advance();
    if(!view.lost?.() && (dirty || (!paused && (session.started || gridRedraw) && view.ready()))) {
      const dt=previous?Math.max(0,(now-previous)*.001):0;
      previous=now;
      view.draw(session,mode,dt,dirty);
      dirty=gridRedraw=false;
      $('loading')?.remove();$('hud').hidden=false;
      hud.update();lastHud=performance.now();
    } else if(!paused && session.started) {
      // Gear, rev lights and turn cues must never wait for the GPU fence.
      hud.update();lastHud=performance.now();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

try { start(); } catch(error) {
  console.error(error);
  $('loading').textContent='赛道画面无法载入，请刷新或尝试其他浏览器。';
}
