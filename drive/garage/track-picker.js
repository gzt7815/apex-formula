import {rounds,outline,venue} from '../../src/circuits/venues.js';
import {activeLane} from '../../src/circuits/pit-lane.js';
import {raceLight} from '../../src/circuits/event-light.js';
import {flag} from '../startup/grid-loading.js';
import {courseMap} from './track-preview.js';

const $=id=>document.getElementById(id);
const roundTag=v=>'R'+String(v.round).padStart(2,'0')+'　'+v.place;
const roundById=id=>rounds.find(v=>v.id===id);
export const lightLabel=id=>({day:'日间',dusk:'黄昏',night:'夜间'})[raceLight(id)];

// Practice, qualifying and career own separate selections. The picker keeps
// a temporary preview and commits only a completed button activation.
export function trackPicker(table,select){
  const list=$('tracks'),home=$('home');
  const maps=new Map(),detailed=new Set();
  let current,scouted,pending,timer;
  function route(id){
    if(!maps.has(id))maps.set(id,courseMap(outline(roundById(id))));
    return maps.get(id);
  }
  function eventMap(track){
    if(!detailed.has(track.id)){
      detailed.add(track.id);
      maps.set(track.id,courseMap(track));
    }
    return maps.get(track.id);
  }
  function inspect(id){
    clearTimeout(timer);
    pending=null;
    if(!current)return;
    const v=roundById(id);
    $('survey-event').textContent=roundTag(v);
    $('survey-flag').src=flag(id);
    $('survey-light').textContent=lightLabel(id);
    $('survey-name').textContent=v.name;
    $('survey-length').textContent=(v.length/1000).toFixed(3);
    $('survey-bends').textContent=v.turnCount;
    $('survey-laps').textContent=activeLane(v).laps;
    $('survey-note').textContent=v.description;
    for(const b of list.children)b.toggleAttribute('data-inspecting',b.dataset.track===id);
    scouted=current.id===id?current:venue(id);
    const stops=[...scouted.sectors,scouted.length].map(Math.round);
    for(const [i,item] of [...$('splits').children].entries())item.lastElementChild.textContent=(stops[i+1]-stops[i])+' m';
    $('survey-map').innerHTML=route(id);
    table.activate($('survey-map'),scouted);
  }
  function queue(e){
    const id=e.target.closest('button')?.dataset.track;
    if(!current||!id||id===pending)return;
    clearTimeout(timer);
    pending=id===scouted?.id?null:id;
    if(pending)timer=setTimeout(()=>inspect(id),110);
  }
  // No flag images, SVGs or individual listeners on the initial menu.
  // Movement under a parked pointer should never change the preview.
  list.onpointermove=e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY))queue(e);};
  list.addEventListener('focusin',queue);
  list.onclick=e=>{
    const id=e.target.closest('button')?.dataset.track;
    if(current&&id)select(scouted?.id===id?scouted:current.id===id?current:venue(id));
  };
  function build(){
    const items=document.createDocumentFragment();
    for(const v of rounds){
      const b=document.createElement('button');
      b.dataset.track=v.id;
      b.style.setProperty('--course',v.theme);
      // Keep an animated, full-sector route confined to the briefing.
      const icon=detailed.has(v.id)?courseMap(outline(v)):route(v.id);
      b.innerHTML='<small><img alt="" src="'+flag(v.id)+'" loading="lazy">'+roundTag(v)+'</small>'+icon+'<b>'+v.name+'</b>';
      items.append(b);
    }
    list.append(items);
  }
  function open(track,heading,results){
    if(!list.childElementCount)build();
    current=track;
    $('tracks-back').textContent='←　返回'+heading;
    for(const b of list.children){
      const id=b.dataset.track,result=results?.[id];
      if(result)b.dataset.finish='P'+(1+result.indexOf('player'));
      else delete b.dataset.finish;
      b.setAttribute('aria-pressed',String(id===track.id));
    }
    inspect(track.id);
    // Offset is relative to the stationary list. A short phone may also
    // need to scroll the outer page far enough to reveal the current row.
    const selected=list.querySelector('[aria-pressed=true]');
    list.scrollTop=selected.offsetTop-list.clientHeight*.38;
    const bottom=selected.getBoundingClientRect().bottom;
    if(bottom>innerHeight)home.scrollTop+=bottom-innerHeight+12;
  }
  function close(){
    clearTimeout(timer);
    current=scouted=pending=null;
  }
  return {open,close,maps,eventMap,route};
}
