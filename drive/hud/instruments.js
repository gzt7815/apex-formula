import {operatingTemperature} from '../../src/physics/thermal.js';
import {shortCompoundLabel as tyres} from '../../src/cars/setup.js';
import {saveProfile} from '../../src/controls/preferences.js';
import {PersonalGhost} from '../../src/driving/ghost.js';
import {ghostStore,coachService,prepareGhost} from './ghost-store.js';

import {$} from './labels.js';
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const percent=v=>Math.round(v*100)+'%';
const locations=['左前','右前','左后','右后'];
const parts={frontWing:'前翼',rearWing:'尾翼',engine:'引擎',gearbox:'变速箱',floor:'底板'};

// The display face uses proportional numerals. A fixed cell for each
// glyph keeps both separators and all seven digits stationary even when
// the font lacks a tabular variant. Do not lay out new nodes every frame.
export function mountClock(clock){
  const cells=Array.from('00:00.000',char=>{
    const field=document.createElement('span');
    field.textContent=char;
    return field;
  });
  clock.replaceChildren(...cells);
  let last='';
  return value=>{
    if(value===last)return;
    last=value;
    // Very long unattended laps may exceed 99 minutes. Keep the full
    // minutes in the first two slots, leaving the seconds exactly in place.
    const extra=value.length-cells.length;
    clock.toggleAttribute('data-long',extra>0);
    for(let i=0;i<cells.length;i++)put(cells[i],i?value[i+extra]:value.slice(0,extra+1));
  };
}

function mountStatus(){
  const panel=$('car-status');
  const wheels=locations.map((name,i)=>{
    const cell=document.createElement('div');
    cell.className='tyre-reading';
    cell.style.gridArea=['1/1','1/3','2/1','2/3'][i];
    const temp=document.createElement('b'),wear=document.createElement('span');
    const corner=document.createElement('small'),bar=document.createElement('i');
    corner.textContent=['FL','FR','RL','RR'][i];
    cell.append(corner,temp,wear,bar);
    $('wheel-status').append(cell);
    return {cell,temp,wear,bar};
  });
  let next=-1;
  return game=>{
    if(game.elapsed<next&&game.elapsed>next-.15)return;
    next=game.elapsed+.125;
    const s=game.state,ideal=operatingTemperature(s.compound);
    const dmg=s.damage;
    if(panel.dataset.compound!==s.compound){
      panel.dataset.compound=s.compound;
      panel.style.setProperty('--body-ink',game.vehicle.accent);
    }
    let worst=0,part='';
    function worstDamage(name,d){if(d>worst){worst=d;part=name;}}
    for(const k in parts)worstDamage(parts[k],dmg[k]);
    for(const [i,w] of s.wheels.entries()){
      const {cell,temp,wear,bar}=wheels[i];
      const diff=w.tireTemp-ideal;
      const tone=w.damage>.1||w.wear>.8?'danger':diff>20?'hot':diff< -17?'cold':'ready';
      if(cell.dataset.tone!==tone)cell.dataset.tone=tone;
      put(temp,Math.round(w.tireTemp)+'°');
      const used=percent(w.wear);
      if(wear.textContent!==used){
        put(wear,used);
        bar.style.setProperty('--wear',used);
      }
      cell.setAttribute('aria-label',locations[i]+'胎温 '+temp.textContent+'，磨耗 '+wear.textContent+'，损伤 '+percent(w.damage));
      worstDamage(locations[i]+'轮',w.damage);
    }
    put($('status-compound'),tyres[s.compound]??s.compound);
    put($('engine-temp'),'引擎 '+Math.round(s.engineTemp)+'°');
    $('engine-temp').classList.toggle('critical',s.engineTemp>=115);
    put($('fuel-state'),s.fuel.toFixed(1)+' kg');
    put($('energy-state'),s.spec.hybrid?(s.spec.hybrid==='kers'?'KERS ':s.overtakeActive?'OVT ':'ERS ')+percent(s.charge):
      s.spec.economyPower?(s.richMix?'PWR ':'ECO ')+s.manifoldBar.toFixed(2)+' bar':'V'+s.spec.cylinders+' 自吸');
    put($('aero-damage'),worst>=.005?part+' 损 '+percent(worst):'无损伤');
    $('aero-damage').classList.toggle('critical',worst>=.005);
    for(const [id,key] of [['wing-front','frontWing'],['wing-rear','rearWing']])
      $(id).classList.toggle('critical',dmg[key]>.01);
  };
}

export function mountDisplays(session,profile,hud,stamp,signal){
  const solo=!session.isolated&&!session.race&&!session.challenge;
  const panel=$('car-status'),ghostButton=$('ghost-toggle'),statusButton=$('status-toggle');
  const status=mountStatus();
  const source=$('ghost-source');
  const refresh=()=>{
    if(signal.aborted)return;
    session.ghost?.update(session,profile.ghost);
    update();
  };
  const select=coachService(session,signal,refresh);
  source.hidden=ghostButton.hidden=!solo;
  $('display-options').hidden=!!session.challenge;
  function switchDisplays(){
    let reference;
    if(solo&&profile.ghost&&!session.ghost){
      session.ghost=new PersonalGhost(session,ghostStore);
      reference=session.ghost.ready.then(()=>{
        if(signal.aborted)return;
        const mesh=profile.ghost&&(session.ghost.best||profile.ghostSource==='coach')?prepareGhost(session.vehicle):null;
        refresh();
        return mesh;
      });
    }
    const coach=select(profile.ghost&&solo,profile.ghostSource);
    put(source,profile.ghostSource==='coach'?'教练':'个人最佳');
    source.setAttribute('aria-label','幽灵车来源 · '+source.textContent+'，按下切换');
    session.ghost?.update(session,profile.ghost);
    panel.hidden=!profile.carStatus||!!session.challenge;
    $('hud').toggleAttribute('data-status',!panel.hidden);
    for(const [button,on,name] of [[ghostButton,profile.ghost,'幽灵车'],[statusButton,profile.carStatus,'赛车状态']]){
      button.setAttribute('aria-pressed',String(on));
      put(button,name+(on?' · 开':' · 关'));
    }
    update();
    return Promise.all([coach,reference]);
  }
  function toggle(key){
    profile[key]=!profile[key];
    const saved=saveProfile(profile);
    switchDisplays();
    const info=key==='ghost'?(profile.ghost?profile.ghostSource==='coach'?'教练幽灵车已开启':session.ghost?.best?'最佳圈幽灵车已开启':'幽灵车已开启 · 先跑出有效圈':'幽灵车已关闭'):
      profile.carStatus?'赛车状态已开启':'赛车状态已关闭';
    hud.message(info+(saved?'':' · 仅本次生效'),1.8);
    hud.update();
  }
  ghostButton.onclick=()=>{if(solo)toggle('ghost');};
  source.onclick=()=>{
    if(!solo)return;
    profile.ghostSource=profile.ghostSource==='coach'?'personal':'coach';
    profile.ghost=true;
    saveProfile(profile);
    switchDisplays();
    hud.update();
  };
  statusButton.onclick=()=>toggle('carStatus');
  const ref=$('reference'),label=$('reference-time'),gap=$('reference-gap'),action=$('reference-action');
  function update(){
    if(!panel.hidden)status(session);
    const ghost=session.ghost;
    const show=profile.ghost&&ghost&&!session.assisted&&!session.guided&&!session.invalid&&
      (ghost.reference||ghost.source==='coach'||session.ranked);
    ref.hidden=!show;
    if(!show)return;
    const dt=ghost.delta,coach=ghost.source==='coach',comp=ghost.comparison;
    if(ref.dataset.source!==ghost.source)ref.dataset.source=ghost.source;
    const driver=coach?'教练 ':ghost.temporary?'本次 ':'个人 ';
    const empty=coach?(ghost.unavailable?'教练圈暂不可用':'教练圈准备中…'):'首个有效圈将生成幽灵车';
    put(label,ghost.reference?driver+stamp(ghost.reference.ms/1000):empty);
    action.hidden=!comp;
    ref.toggleAttribute('data-brake',!!comp&&comp.pressure>=.12);
    if(comp){
      const kph=Math.round(comp.change);
      const difference=(kph>0?'+':'')+kph+' km/h';
      const note=comp.pressure>=.12?'制动 '+Math.round(comp.pressure*100)+'%':
        comp.brakeIn!=null&&comp.brakeIn<155?'刹车 '+Math.ceil(comp.brakeIn)+' m':comp.gear+' 挡';
      put(action,difference+'　'+(coach?'教练':'参照')+note);
    }
    put(gap,dt==null?'':(dt<0?'−':'+')+Math.abs(dt).toFixed(3));
    gap.classList.toggle('behind',dt>0);
  }
  update.ready=switchDisplays();
  return update;
}
