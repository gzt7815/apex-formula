import {raceOptions,raceLevels,gridChoices,raceLengths,drivers,temperament} from '../../src/race/race-options.js';
import {loadCareer} from '../../src/race/career.js';
import {calendar} from '../../src/circuits/calendar.js';
import {compounds,shortCompoundLabel as compoundLabel} from '../../src/cars/setup.js';
import {activeLane,gridSlot} from '../../src/circuits/pit-lane.js';

const $=id=>document.getElementById(id);
const key='apex.grand-prix';
function read(){
  try{return JSON.parse(localStorage.getItem(key))??{};}catch{return {};}
}

export function raceSetup(input,params,getTrack,getCar,maps,meta) {
  const stored=read(),pick={};
  const season=loadCareer();
  const stages=calendar.map(id=>{
    const mark=document.createElement('i');
    if(season.events[id])mark.dataset.result=season.events[id].indexOf('player')===0?'win':'finish';
    $('career-timeline').append(mark);
    return mark;
  });
  const table=$('career-table').querySelector('ol');
  for(const [i,entry] of season.table.entries()){
    const row=document.createElement('li');
    for(const value of [i+1,entry.id==='player'?'你':drivers[Number(entry.id.slice(3))][0],entry.wins+' 胜',entry.points+' 分']){
      const cell=document.createElement('span');cell.textContent=value;row.append(cell);
    }
    if(entry.id==='player')row.className='my-rank';
    table.append(row);
  }
  for(const field of ['distance','level','grid','size','compound'])
    pick[field]=(params.has('race')?params.get(field):null)??stored[field];
  function current() {
    const v=getCar();
    const compound=compounds.includes(pick.compound)?pick.compound:v.compound??'medium';
    return {...raceOptions(getTrack(),pick,v),compound};
  }
  let end=null,lastGrid='';
  function formation(visible){
    $('scouting').hidden=!visible;$('race-track').hidden=visible;
    $('grid-open').setAttribute('aria-pressed',String(visible));
    $('grid-open').textContent=visible?'返回地图':'发车阵容';
  }
  function drawGrid(track,car,choice){
    const {size,slot,level,compound}=choice;
    const id=[track.id,car.id,size,slot,level,compound].join('/');
    if(lastGrid===id)return;
    lastGrid=id;
    const rows=Array.from({length:size},(_,i)=>{
      const mine=i===slot,index=i-(i>slot?1:0);
      const [name,color,tyre,no]=mine?['你',car.accent,compound,car.number]:drivers[index];
      const row=document.createElement('li');
      row.style.gridColumn=gridSlot(track,i).offset>0?'1':'2';
      row.style.gridRow=String(1+Math.floor(i/2));
      row.style.setProperty('--paint',color);
      row.style.setProperty('--grid-delay',i*36+'ms');
      row.dataset.compound=tyre;row.dataset.grid=i+1;
      if(mine)row.setAttribute('aria-current','true');
      const style=mine?car.role:temperament(index,level).label;
      row.innerHTML='<span>P'+String(i+1).padStart(2,'0')+'</span><b>'+no+'</b><strong>'+name+
        '</strong><i title="'+compoundLabel[tyre]+'">'+tyre[0].toUpperCase()+'</i><small>'+style+'</small>';
      return row;
    });
    $('formation').replaceChildren(...rows);
    $('race-rival').textContent=slot?temperament(slot-1,level).label:'杆位发车';
    $('race-rival').previousElementSibling.textContent=slot?'前车特点':'发车位置';
  }
  $('grid-open').onclick=()=>{
    if(end)stop();
    formation($('scouting').hidden);
  };
  function stop(){
    if(!end){if(!$('scouting').hidden){formation(false);return true;}return false;}
    end();end=null;return true;
  }
  const rehearsal=$('race-rehearse');
  rehearsal.onclick=async()=>{
    if(end){stop();return;}
    formation(false);
    rehearsal.setAttribute('aria-busy','true');
    const cancel=end=()=>rehearsal.removeAttribute('aria-busy');
    try{
      const {serviceDemo}=await import('./service-demo.js').catch(async error=>{
        const path=document.head.dataset.pitModule;
        if(!(error instanceof TypeError)||!path||end!==cancel||!navigator.onLine)throw error;
        await new Promise(resolve=>setTimeout(resolve,420));
        if(end!==cancel)throw error;
        return import(new URL(path,document.baseURI).href);
      });
      if(end!==cancel||!rehearsal.isConnected)return;
      cancel();
      rehearsal.removeAttribute('title');
      end=serviceDemo(current(),getTrack(),getCar());
      if(input.active)$('service-pause').focus();
    }catch(e){
      if(end===cancel){
        stop();rehearsal.textContent='重试换胎演练';
        rehearsal.title='演练资源加载失败，请检查网络后重试';
      }
      console.warn('换胎演示未能载入',e);
    }
  };
  const fields=[
    ['distance','赛程',raceLengths,(v,c)=>v.endsWith('%')?(v==='100%'?'完整正赛':v)+' · '+c.laps+' 圈':v+' 圈'],
    ['size','参赛车辆数',[4,8,12],n=>n+' 辆'],
    ['level','对手水平',Object.keys(raceLevels),v=>raceLevels[v]],
    ['grid','起跑位置',Object.keys(gridChoices),v=>gridChoices[v]],
    ['compound','起步轮胎',compounds,v=>compoundLabel[v]]
  ];
  const buttons=fields.map(([field,name,values])=>{
    const button=document.createElement('button');
    button.className='race-field';button.id='race-'+field;
    button.innerHTML=name+'<b></b><span>›</span>';
    button.onclick=()=>{
      if(end)stop();
      const i=values.indexOf(current()[field]);
      pick[field]=values[(i+1)%values.length];update();
    };
    $('race-fields').append(button);
    return button;
  });
  function update(){
    const track=getTrack(),car=getCar(),choice=current();
    const {laps,metres,slot,wearScale,size}=choice;
    $('race-car').querySelector('b').textContent=car.name;
    $('race-name').textContent=track.name;
    for(const [i,stage] of stages.entries())stage.toggleAttribute('data-selected',calendar[i]===track.id);
    drawGrid(track,car,choice);
    $('race-limit').textContent=activeLane(track).speedLimit+' km/h';
    $('race-fuel').textContent=choice.fuel.toFixed(1)+' kg';
    const previous=season.events[track.id];
    const stat=(value,unit='',label='')=>{
      const row=document.createElement('span'),number=document.createElement('b');
      number.textContent=value;
      row.append(label,number,unit);
      return row;
    };
    const progress=[
      season.next?stat(season.completed+' / '+calendar.length,' 站','已完成 '):stat('赛季完赛'),
      stat(season.points,' 分'),stat(season.wins,' 胜')
    ];
    if(season.position)progress.splice(2,0,stat('P'+season.position));
    if(previous)progress.push(stat('P'+(1+previous.indexOf('player')),'','本站最佳 '));
    $('career-progress').replaceChildren(...progress);
    $('race-location').textContent='R'+String(track.round).padStart(2,'0')+'　'+meta(track).place+'　/　'+(track.length/1000).toFixed(3)+' KM';
    if($('race-map').dataset.track!==track.id){
      $('race-map').dataset.track=track.id;
      $('race-map').innerHTML=maps.get(track.id);
    }
    $('race-km').textContent=(metres/1000).toFixed(2);
    $('race-bends').textContent=track.turnCount??track.turns.length;
    $('race-start').textContent='P'+(slot+1);
    $('race-key').textContent=input.touch?'→':input.keys.go+'　→';
    buttons.forEach((b,i)=>{
      const v=choice[fields[i][0]];
      b.querySelector('b').textContent=fields[i][3](v,choice);
      if(fields[i][0]==='compound')b.dataset.compound=v;
    });
    const side=activeLane(track).side>0?'左':'右';
    $('race-strategy').textContent=(size-1)+' 名电脑对手 · '+laps+' 圈 · '+side+'侧进站。'+
      (wearScale>1?'短赛磨耗 ×'+wearScale.toFixed(1)+'。':'正常磨耗。')+
      '预约后自动限速换胎。';
  }
  return {update,stop,get compound(){return current().compound;},save(){
    const {distance,level,grid,size,compound}=current();
    const config={distance,level,grid,size,compound};
    try{localStorage.setItem(key,JSON.stringify(config));}catch{}
    return config;
  }};
}
