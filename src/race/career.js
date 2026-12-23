import {calendar} from '../circuits/calendar.js';

const key='apex.career.2027';
const points=[25,18,15,12,10,8,6,4,2,1];
const score=index=>points[index]??0;
const valid=rows=>Array.isArray(rows)&&[4,8,12].includes(rows.length)&&
  rows.every(id=>id==='player'||/^bot(?:[0-9]|10)$/.test(id))&&rows.includes('player')&&new Set(rows).size===rows.length;

export function careerState(results={}){
  const events={},totals=new Map();
  for(const id of calendar){
    const order=results?.[id];
    if(!valid(order))continue;
    events[id]=order;
    order.forEach((name,index)=>{
      const driver=totals.get(name)??{id:name,points:0,wins:0,places:Array(12).fill(0)};
      driver.points+=score(index);
      driver.wins+=Number(index===0);
      driver.places[index]++;
      totals.set(name,driver);
    });
  }
  const table=[...totals.values()].sort((a,b)=>{
    if(a.points!==b.points)return b.points-a.points;
    for(let i=0;i<12;i++)if(a.places[i]!==b.places[i])return b.places[i]-a.places[i];
    return 0;
  });
  const driver=totals.get('player');
  return {events,table,completed:Object.keys(events).length,next:calendar.find(id=>!events[id]),
    position:driver?table.indexOf(driver)+1:null,points:driver?.points??0,wins:driver?.wins??0};
}

export function loadCareer(){
  try{return careerState(JSON.parse(localStorage.getItem(key)));}catch{return careerState();}
}

// Each round contributes exactly one classification. Replaying a round can
// replace that table only by improving the player's finishing position.
export function classify(state,track,race){
  if(!calendar.includes(track)||!race?.classified||race.retired||race.phase!=='finished')return state;
  const order=race.order.map(c=>c.id);
  if(!valid(order))return state;
  const last=state.events[track];
  if(last&&last.indexOf('player')<=order.indexOf('player'))return state;
  return careerState({...state.events,[track]:order});
}
export function finishEvent(track,race){
  const state=loadCareer(),result=classify(state,track,race);
  if(state===result)return {...result,notice:race.retired?'未完赛，本站未计分':'已保留本站最高名次'};
  const gain=result.points-state.points;
  try{
    localStorage.setItem(key,JSON.stringify(result.events));
    return {...result,notice:'本站 +'+gain+' 分　·　赛季 '+result.points+' 分　P'+result.position};
  }catch{return {...result,notice:'浏览器未允许保存，本次积分仅当场可见'};}
}
