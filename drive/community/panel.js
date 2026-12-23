import {assets} from '../startup/assets.js';
import {serviceOrigin} from '../../src/service.js';
import {eventNotice,noticeKey} from '../../src/competition/event-notices.js';

const seen='apex.bulletin.seen';
const panel=()=>document.getElementById('dispatch');
// Only one in-memory clip. Neither it nor the player's text is put into
// localStorage. The same object survives a session's return to the garage.
export const draft={clip:null};
export const contribute=(context='',refresh,track='')=>openPanel('submit',null,{draft,context,refresh,track});
export const highlights=({id,name})=>openPanel('highlights',null,{id,name,submit:()=>contribute('',null,id)});
export async function optional(name){
  const url=new URL(assets().panels[name],document.baseURI);
  try{return await import(url.href);}
  catch{return import(url.href+'?retry='+Date.now());}
}
let last;
try{last=localStorage.getItem(seen);}catch{}

export function notifications(button,join,display){
  const version=document.querySelector('meta[name=game-version]').content;
  const byId=id=>document.getElementById(id);
  const hub=byId('event-open'),rank=byId('rank-duel');
  let page='',items=[],seenEvents='',stamp='',pending,updated=-Infinity,stopped=false;
  let base=Date.now()-performance.now();
  const now=()=>base+performance.now();
  const state=item=>eventNotice(item,now()).state;
  const url=new URL('/events/feed',serviceOrigin);
  if(display.selected)url.searchParams.set('event',display.selected.slice(0,64));
  try{seenEvents=localStorage.getItem(seen+'.events');}catch{}
  function paint(){
    stamp=noticeKey(items,now());
    const fresh=last!==version||Boolean(stamp&&seenEvents!==stamp);
    button.toggleAttribute('data-unread',fresh);
    button.setAttribute('aria-label','通知与活动，版本 '+version+(fresh?'，有新消息':''));
    if(!items.length)return;
    const top=items[0],phase=state(top),other=items.filter(i=>state(i)!=='ended').length;
    byId('event-phase').textContent={upcoming:'即将开始',live:'活动进行中',ended:'活动已结束'}[phase];
    hub.dataset.phase=phase;
    hub.dataset.event=top.id;
    byId('event-name').textContent=top.title;
    byId('event-class').textContent=top.car+' · '+(other>1?other+' 场活动':'活动榜');
    const track=display.track();
    const pick=items.find(i=>i.track===track&&i.id===display.selected)||
      items.find(i=>i.track===track&&state(i)!=='ended')||top;
    rank.dataset.event=pick.id;
    rank.firstElementChild.textContent=pick.title;
    rank.lastElementChild.textContent=pick.car+' · 活动榜';
  }
  function load(force=false){
    if(pending)return pending;
    if(!force&&performance.now()-updated<15000){paint();return;}
    pending=fetch(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6500)})
      .then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
        if(stopped)return;
        items=data.events.filter(i=>i.id&&i.track&&(!i.model||Object.hasOwn(display.models,i.model)));
        updated=performance.now();
        base=data.now-updated;
        paint();
      }).catch(()=>{if(!stopped)paint();}).finally(()=>{pending=null;});
    return pending;
  }
  const check=()=>{if(!document.hidden&&(page==='hub'||page==='rank'))load();};
  const interval=setInterval(check,30000);
  document.addEventListener('visibilitychange',check);
  paint();
  const schedule=async()=>{await load(true);return {items,now};};
  // The first click can precede the schedule response. Resolve the selected
  // track after loading so a direct link cannot jump to a different event.
  const event=(id,button)=>openPanel('duel',null,{join,...display,
    schedule:async()=>({...await schedule(),active:id||button?.dataset.event})});
  hub.onclick=()=>event(null,hub);
  rank.onclick=()=>event(null,rank);
  button.onclick=()=>openPanel('news',()=>{
    last=version;seenEvents=stamp;
    try{localStorage.setItem(seen,last);localStorage.setItem(seen+'.events',stamp);}catch{}
    paint();
  },{event,schedule,formatLap:display.formatLap});
  return {page(id){page=id;check();},dispose(){
    stopped=true;clearInterval(interval);document.removeEventListener('visibilitychange',check);
  }};
}

async function openPanel(name,ready,options){
  const box=panel();
  if(box.open)return;
  const stop=document.createElement('button'),note=document.createElement('p');
  stop.textContent='关闭';
  stop.onclick=()=>box.close();
  note.textContent='正在载入…';
  box.replaceChildren(stop,note);
  box.setAttribute('aria-label',({news:'车库公告',duel:'活动排位榜',submit:'录像与反馈',highlights:'车手精选'})[name]);
  const current=()=>box.open&&box.onclose===close;
  function close(){
    dispose?.();
    box.oncancel=null;
    box.onclose=null;
    box.replaceChildren();
    options?.refresh?.();
  }
  box.showModal();
  let dispose;
  box.onclose=close;
  try{
    const [mod,feed]=await Promise.all([optional(name),options?.schedule?.()]);
    if(!current())return;
    dispose=mod.show(box,{...options,...feed});
    const title=box.querySelector('.dispatch-bar h2');
    if(title)title.dataset.title=({news:'NEWS',duel:'EVENT STANDINGS',submit:'UPLOAD',highlights:'HIGHLIGHTS'})[name];
    ready?.();
  }catch{
    if(!current())return;
    box.replaceChildren(stop,note);
    note.textContent='暂时无法载入，请检查网络后重试。';
    const retry=stop.cloneNode();
    retry.textContent='重试';
    retry.onclick=()=>{box.addEventListener('close',()=>openPanel(name,ready,options),{once:true});box.close();};
    box.append(retry);
  }
}
