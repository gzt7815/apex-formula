import { linkedTurn } from '../../src/steering.js';
import { RELEASE_SECONDS } from '../../src/session.js';
import { mountClock } from './instruments.js';
import { mapPath } from '../garage/map-outline.js';
import { levels } from '../../src/garage.js';
import { tyreName } from '../../src/setup.js';
import {wingName,energyName} from '../../src/formula-specs.js';
import { entrySpeed } from '../../src/assists.js';
import { gZone } from '../../model/parts/studio.js';
import { mountLessonUI } from './coach.js';
import { raceHUD } from './race-hud.js';
import {lapNotice} from './lap-notice.js';
import { updateProjection } from './projection.js';

const $=id=>document.getElementById(id);
const write=(id,value)=>{if($(id).textContent!==String(value)) $(id).textContent=value;};
const two=n=>String(n).padStart(2,'0');
export function stamp(seconds){
  if(seconds==null) return '——:——.———';
  const ms=Math.max(0,Math.round(seconds*1000));
  return two(Math.floor(ms/60000))+':'+two(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}

export function instruments(session,input) {
  const {track,spec}=session;
  const mode=wingName(spec),energy=energyName(spec),active=spec.wing==='active';
  const turbo=!!spec.economyPower,boost=turbo||!!spec.hybrid;
  const wingEnabled=!!spec.wing&&!session.wet&&!session.road.energyMap?.fixedWing;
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
    (session.wet?'雨战禁止开翼。':wingEnabled?'点「'+wingKey.textContent+'」切换'+mode+'，制动时自动关闭。':active?'本站禁用主动翼。':'本车使用固定翼。')+
    '升降挡专项练习使用 − / ＋。';
  const updateRace=raceHUD(session,input);
  const setClock=mountClock($('time'));
  const strip=$('projection').querySelector('.signal-glass'),cue=$('cue');
  const normal=$('call'),hud=$('hud');
  const showNotice=lapNotice(session,input);
  gZone($('logo').getContext('2d'),240,60,480,120);
  const path=mapPath(track);
  $('map').setAttribute('viewBox',path.viewBox);
  for(const id of ['outline','route','progress']) $(id).setAttribute('d',path.d);
  write('track',track.name);
  $('road').setAttribute('aria-label',track.name);
  $('progress').setAttribute('pathLength',track.length);
  const lamps=Array.from({length:16},()=>$('rev').appendChild(document.createElement('i')));
  let lastLights=-1;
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
    const aids=session.studentAids??(session.runIn?.automatic?session.runIn.aids:session.car.assists);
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
      (!input.active&&session.config?.solo?'F 重开飞驰圈　':'')+k.audio+' 声音　'+k.line+' 赛车线　'+k.pause+' 暂停\n'+(session.paddock?
        (input.active?'按右摇杆 R3 预约 / 取消　左右改圈数':'I 预约 / 取消　[ ] 改圈数')+
          (session.wet?'　固定'+tyreName[session.vehicle.compound]:input.active?'　上下换胎':'　T 换胎')+'\n'+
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
      if(session.best && (!saved||session.best<saved)){
        saved=session.best;
        try {localStorage.setItem(key(),saved);} catch {}
      }
    }
    lap=session.lap;
    const race=session.race;
    write('lap',race?'L'+Math.min(lap,race.opts.laps)+'/'+race.opts.laps:'LAP '+two(lap));
    setClock(stamp(session.runIn?0:race?.player.finished!=null?session.last?.time:elapsed-session.lapStart));
    const demo=session.lesson==='demo';
    write('valid',session.runIn?'过线计时':session.challenge?'练习计时':demo?(session.last?'教练上圈 · 不计成绩':'示范圈 · 不计成绩'):
      session.assisted?'教学圈 · 不计成绩':invalid?'本圈无效':session.ranked?'本次最快':'最佳圈速');
    $('valid').style.color=invalid?'#ffa176':'';
    write('best',session.challenge?'—':stamp(demo?session.last?.time:session.best));
    sectors.forEach((el,i)=>el.classList.toggle('on',i<sector));
    write('section','S'+sector);
    write('meters',(p.d/1000).toFixed(2)+' / '+(track.length/1000).toFixed(2)+' KM');
    // The map path spans the entire circuit. Refresh its stroke at 15 Hz,
    // alongside all the car markers. Instruments and cues stay live.
    const mapDue=elapsed<mapped||elapsed-mapped>=1/15;
    if(mapDue){
      $('progress').setAttribute('stroke-dasharray',p.d+' '+track.length);
      mapped=elapsed;
      $('dot').setAttribute('cx',s.x);
      $('dot').setAttribute('cy',-s.y);
    }
    write('gear',s.gear);write('speed',Math.round(3.6*s.speed));
    const manual=session.gearbox==='manual';
    write('rpm',Math.round(s.rpm));
    $('gearbox').disabled=demo||!!session.runIn?.automatic;
    write('gearbox',manual?'本次切回自动挡':'本次用手动挡');
    write('shiftMode',manual?'手动':'自动');
    $('dash').classList.toggle('shift',s.gear<spec.gearKph.length && s.rpm>=spec.shiftRPM-280);
    $('incident').toggleAttribute('hidden',!session.feedback.last);
    if(session.feedback.last) write('incident','最近提示　'+explain(session.feedback.last));
    write('charge',turbo?(s.richMix?'PWR':'ECO'):Math.round(s.charge*100)+'%');
    if(active){
      $('charge').classList.toggle('pass',s.overtakeActive);
      const title=s.overtakeActive?'超车模式生效 · 可用更高的高速电功率':'电池余量';
      if($('charge').title!==title)$('charge').title=title;
    }
    $('power').firstElementChild.style.transform='scaleX('+s.charge+')';
    $('brake').style.transform='scaleX('+s.brake+')';
    $('gas').style.transform='scaleX('+s.throttle+')';
    $('touch-systems').toggleAttribute('data-boost',s.richMix||s.ersMode==='overtake'&&s.ersPower>0);
    const wing=s.drs?'open':s.drsAvailable?'ready':'closed';
    if(wingKey.dataset.drs!==wing){
      $('drs').className=wing==='closed'?'':wing;
      wingKey.dataset.drs=wing;
      wingKey.setAttribute('aria-pressed',String(s.drs));
      wingKey.setAttribute('aria-label',mode+(s.drs?' 已打开':s.drsAvailable?' 可开启':' 当前不可开启'));
    }
    // The same threshold as the 16 discrete lamps. Change only the
    // segments crossed since the last update, including a downshift.
    const lights=Math.max(0,Math.min(16,Math.ceil((s.rpm/spec.shiftRPM-.51)*16/.49)));
    if(lights!==lastLights){
      for(let i=Math.max(0,Math.min(lastLights,lights));i<Math.max(lastLights,lights);i++)
        lamps[i].style.background=i<lights?(i<6?'#49e9b4':i<12?'#ff5e36':'#928dff'):'';
      lastLights=lights;
    }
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
    const outside=!!recovering||(!release&&(gap>370||early));
    write('arrow',release?'↑':b.side>0?'↰':'↱');
    write('bend',release?'出弯':'T'+b.label+'   '+(gap?Math.ceil(gap/5)*5+' M':(b.side>0?'左弯':'右弯')));
    write('advice',release?'回正方向':(s.aids.autoBrake>.01?'辅助制动':slow?(input.active?input.keys.brake+' 制动':'减速'):'建议')+'  '+target+' km/h');
    $('advice').style.color=slow?'#ff975d':'';
    write('message',input.touch?(session.feedback.priority>=6?explain(session.feedback.current):''):
      explain(session.feedback.current) || (elapsed<until?notice:''));
    $('prompt').toggleAttribute('hidden',!!session.race||session.started||!!session.feedback.current||session.lesson!=='free');
    const noticeVisible=showNotice();
    const coaching=coach(noticeVisible||focus&&recovering);
    const projecting=updateProjection(session,input);
    // Decide once which instruction owns the row. Repeatedly revealing
    // it and immediately hiding it triggers extra style invalidation.
    const launch=race&&(race.phase==='grid'||race.phase==='lights');
    normal.toggleAttribute('hidden',outside||noticeVisible||coaching||!!session.challenge||!!launch||
      !!session.guided||(projecting&&!steering&&!release));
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
    write('details',session.vehicle.name+(session.wet?' · 雨战调校 · 禁止开翼':session.vehicle.custom?' · 自定义调校':'')+' · '+track.name+' · '+(track.length/1000).toFixed(3)+' km · '+track.turnCount+' 弯 · '+tyreName[s.compound]+' · '+s.fuel.toFixed(1)+' kg');
    updateRace?.(mapDue);
    api.displays?.();
  }
  return api;
}
