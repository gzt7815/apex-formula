import {assets} from '../startup/assets.js';

const seen='apex.bulletin.seen';
const panel=()=>document.getElementById('dispatch');
let last;
try{last=localStorage.getItem(seen);}catch{}

export function notifications(button){
  const version=document.querySelector('meta[name=game-version]').content;
  function paint(){
    const fresh=last!==version;
    button.toggleAttribute('data-unread',fresh);
    button.setAttribute('aria-label','通知与活动，版本 '+version+(fresh?'，有新消息':''));
  }
  paint();
  button.onclick=()=>openPanel('news',()=>{
    last=version;
    try{localStorage.setItem(seen,last);}catch{}
    paint();
  });
}

export async function openPanel(name,ready){
  const box=panel();
  if(box.open)return;
  const stop=document.createElement('button'),note=document.createElement('p');
  stop.textContent='关闭';
  stop.onclick=()=>box.close();
  note.textContent='正在载入…';
  box.replaceChildren(stop,note);
  box.showModal();
  box.onclose=()=>box.replaceChildren();
  const url=new URL(assets().panels[name],document.baseURI);
  try{
    const mod=await import(url.href).catch(()=>import(url.href+'?retry=1'));
    if(!box.open||!note.isConnected)return;
    mod.show(box);
    ready?.();
  }catch{
    if(!box.open||!note.isConnected)return;
    note.textContent='暂时无法载入，请检查网络后重试。';
    const retry=stop.cloneNode();
    retry.textContent='重试';
    retry.onclick=()=>{box.addEventListener('close',()=>openPanel(name,ready),{once:true});box.close();};
    box.append(retry);
  }
}
