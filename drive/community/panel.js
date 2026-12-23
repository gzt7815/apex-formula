import {assets} from '../startup/assets.js';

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
  function paint(){
    const fresh=last!==version;
    button.toggleAttribute('data-unread',fresh);
    button.setAttribute('aria-label','通知与活动，版本 '+version+(fresh?'，有新消息':''));
  }
  paint();
  const event=()=>openPanel('duel',null,{join,...display});
  document.getElementById('event-open').onclick=document.getElementById('rank-duel').onclick=event;
  button.onclick=()=>openPanel('news',()=>{
    last=version;
    try{localStorage.setItem(seen,last);}catch{}
    paint();
  },{event});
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
    const mod=await optional(name);
    if(!current())return;
    dispose=mod.show(box,options);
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
