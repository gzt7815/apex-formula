import {raceOptions,raceLevels,gridChoices,raceLengths,drivers} from '../src/race-traffic.js';
import {loadCareer} from '../src/career.js';
import {calendar} from '../src/calendar.js';
import {compounds,compoundLabel} from '../src/pit-service.js';
import {activeLane} from '../src/pit-lane.js';
import {serviceDemo} from './service-demo.js';

const $=id=>document.getElementById(id);
const key='apex.grand-prix';
function read(){
  try{return JSON.parse(localStorage.getItem(key))??{};}catch{return {};}
}

export function raceSetup(input,params,getTrack,getCar,maps,meta) {
  const stored=read(),pick={};
  const season=loadCareer();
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
    return {...raceOptions(getTrack(),pick),compound};
  }
  let end=null;
  function stop(){
    if(!end)return false;
    end();end=null;return true;
  }
  $('race-rehearse').onclick=()=>{
    if(stop())return;
    end=serviceDemo(current(),getTrack(),getCar());
    if(input.active)$('service-pause').focus();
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
      stop();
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
    const previous=season.events[track.id];
    $('career-progress').textContent=(season.next?'已完成 '+season.completed+' / '+calendar.length+' 站':'赛季完赛')+
      '　·　'+season.points+' 分'+(season.position?'　P'+season.position:'')+'　·　'+season.wins+' 胜'+
      (previous?'　·　本站最佳 P'+(1+previous.indexOf('player')):'');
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
      '进站自选，预约后自动限速换胎。';
  }
  return {update,stop,save(){
    const {distance,level,grid,size,compound}=current();
    const config={distance,level,grid,size,compound};
    try{localStorage.setItem(key,JSON.stringify(config));}catch{}
    return config;
  }};
}
