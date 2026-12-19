import {operatingTemperature} from '../src/thermal.js';
import {saveProfile} from '../src/preferences.js';
import {PersonalGhost} from '../src/ghost.js';
import {ghostStore} from './ghost-store.js';

const $=id=>document.getElementById(id);
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const percent=v=>Math.round(v*100)+'%';
const locations=['左前','右前','左后','右后'];
const tyres={soft:'软胎',medium:'中胎',hard:'硬胎',inter:'半雨胎',wet:'雨胎'};
const parts={frontWing:'前翼',rearWing:'尾翼',engine:'引擎',gearbox:'变速箱',floor:'底板'};

function mountStatus(){
  const wheels=locations.map((name,i)=>{
    const cell=document.createElement('div');
    cell.className='tyre-reading';
    cell.style.gridArea=['1/1','1/3','2/1','2/3'][i];
    const temp=document.createElement('b'),wear=document.createElement('span');
    cell.append(temp,wear);
    $('wheel-status').append(cell);
    return {cell,temp,wear};
  });
  let next=-1;
  return game=>{
    if(game.elapsed<next&&game.elapsed>next-.15)return;
    next=game.elapsed+.125;
    const s=game.state,ideal=operatingTemperature(s.compound);
    const dmg=s.damage;
    let worst=0,part='';
    function worstDamage(name,d){if(d>worst){worst=d;part=name;}}
    for(const k in parts)worstDamage(parts[k],dmg[k]);
    for(const [i,w] of s.wheels.entries()){
      const {cell,temp,wear}=wheels[i];
      const diff=w.tireTemp-ideal;
      const tone=w.damage>.1||w.wear>.8?'danger':diff>20?'hot':diff< -17?'cold':'ready';
      if(cell.dataset.tone!==tone)cell.dataset.tone=tone;
      put(temp,Math.round(w.tireTemp)+'°');
      put(wear,percent(w.wear));
      cell.setAttribute('aria-label',locations[i]+'胎温 '+temp.textContent+'，磨耗 '+wear.textContent+'，损伤 '+percent(w.damage));
      worstDamage(locations[i]+'轮',w.damage);
    }
    put($('status-compound'),tyres[s.compound]??s.compound);
    put($('engine-temp'),'引擎 '+Math.round(s.engineTemp)+'°');
    $('engine-temp').classList.toggle('critical',s.engineTemp>=115);
    put($('fuel-state'),s.fuel.toFixed(1)+' kg');
    put($('energy-state'),'ERS '+percent(s.charge));
    put($('aero-damage'),worst>=.005?part+' 损 '+percent(worst):'无损伤');
    $('aero-damage').classList.toggle('critical',worst>=.005);
    for(const [id,key] of [['wing-front','frontWing'],['wing-rear','rearWing']])
      $(id).classList.toggle('critical',dmg[key]>.01);
  };
}

export function mountDisplays(session,profile,hud,stamp){
  const solo=!session.race&&!session.challenge;
  const panel=$('car-status'),ghostButton=$('ghost-toggle'),statusButton=$('status-toggle');
  const status=mountStatus();
  ghostButton.hidden=!solo;
  $('display-options').hidden=!!session.challenge;
  function switchDisplays(){
    if(solo&&profile.ghost&&!session.ghost){
      session.ghost=new PersonalGhost(session,ghostStore);
      session.ghost.ready.then(()=>{session.ghost.update(session,profile.ghost);update();});
    }
    session.ghost?.update(session,profile.ghost);
    panel.hidden=!profile.carStatus||!!session.challenge;
    $('hud').toggleAttribute('data-status',!panel.hidden);
    for(const [button,on,name] of [[ghostButton,profile.ghost,'幽灵车'],[statusButton,profile.carStatus,'赛车状态']]){
      button.setAttribute('aria-pressed',String(on));
      put(button,name+(on?' · 开':' · 关'));
    }
    update();
  }
  function toggle(key){
    profile[key]=!profile[key];
    const saved=saveProfile(profile);
    switchDisplays();
    const info=key==='ghost'?(profile.ghost?session.ghost?.best?'最佳圈幽灵车已开启':'幽灵车已开启 · 先跑出有效圈':'幽灵车已关闭'):
      profile.carStatus?'赛车状态已开启':'赛车状态已关闭';
    hud.message(info+(saved?'':' · 仅本次生效'),1.8);
    hud.update();
  }
  ghostButton.onclick=()=>{if(solo)toggle('ghost');};
  statusButton.onclick=()=>toggle('carStatus');
  const ref=$('reference'),label=$('reference-time'),gap=$('reference-gap');
  function update(){
    if(!panel.hidden)status(session);
    const ghost=session.ghost;
    const show=profile.ghost&&ghost&&!session.assisted&&!session.guided&&!session.invalid&&
      (ghost.best||session.ranked);
    ref.hidden=!show;
    if(!show)return;
    const dt=ghost.delta;
    const text=ghost.best?(ghost.temporary?'本次 ':'幽灵 ')+stamp(ghost.best.ms/1000):'首个有效圈将生成幽灵车';
    put(label,text);
    put(gap,dt==null?'':(dt<0?'−':'+')+Math.abs(dt).toFixed(3));
    gap.classList.toggle('behind',dt>0);
  }
  switchDisplays();
  return update;
}
