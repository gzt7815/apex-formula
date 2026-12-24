import {displayName,validName} from '../../src/competition/timing-client.js';

const key='apex.timing.name';
const $=id=>document.getElementById(id);
let temporary='',deferred=false;
function read(){
  if(temporary)return temporary;
  try{
    const name=displayName(localStorage.getItem(key));
    if(validName(name))return name;
  }catch{}
  return '';
}

// The lobby is rebuilt on each return from the track. Retain a session-only
// identity when storage is blocked and never change the timing service key.
export function driverCard(input){
  const dialog=$('driver-sheet'),field=$('driver-name'),error=$('driver-error');
  const events=new AbortController(),{signal}=events;
  let pending,origin;
  function paint(){
    const name=read();
    $('driver-label').textContent=name||'访客';
    $('driver-open').title=(name||'访客')+' · '+(temporary?'仅本页有效 · ':'')+'编辑车手名';
    $('edit-driver').textContent='修改车手名';
    if(temporary)$('driver-label').textContent+=' · 本次有效';
  }
  function clear(){
    error.hidden=true;
    field.removeAttribute('aria-invalid');
  }
  function edit(after){
    if(dialog.open)return;
    origin=document.activeElement;
    pending=after;
    field.value=read();
    clear();
    $('driver-title').textContent=field.value?'修改车手名':after?'排位前设置车手名':'设置车手名';
    $('driver-later').textContent=field.value||after?'取消':'稍后设置';
    $('driver-save').firstChild.nodeValue=after?'保存并出发 ':field.value?'保存修改 ':'确认 ';
    dialog.showModal();
    if(!input.touch&&!input.active)field.select();
    else $('suggest-name').focus({preventScroll:true});
  }
  function close(){
    deferred=true;
    pending=null;
    dialog.close();
    if(origin?.closest('#home')&&!origin.closest('[hidden]'))origin.focus({preventScroll:true});
    else if(!input.touch)$('drive-open').focus({preventScroll:true});
  }
  field.oninput=clear;
  field.onkeydown=e=>{
    if(e.isComposing&&e.key==='Enter')e.stopPropagation();
  };
  $('suggest-name').onclick=()=>{
    field.value='车手'+Math.floor(1000+Math.random()*9000);
    clear();
    $('driver-save').focus({preventScroll:true});
  };
  $('driver-later').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  $('driver-form').onsubmit=e=>{
    e.preventDefault();
    const name=displayName(field.value);
    if(!validName(name)){
      input.cue('tap');
      error.hidden=false;
      field.setAttribute('aria-invalid','true');
      field.focus();
      return;
    }
    try{localStorage.setItem(key,name);temporary='';}catch{temporary=name;}
    const next=pending;
    close();paint();
    if(next)next(name);else input.cue('select');
  };
  $('driver-open').onclick=$('edit-driver').onclick=()=>edit();
  window.addEventListener('storage',e=>{
    if(e.key!==key&&e.key!==null)return;
    temporary='';
    paint();
    if(dialog.open&&read()&&!field.value&&!pending)close();
  },{signal});
  document.addEventListener('garage-open',()=>{
    if(!read()&&!deferred&&new URLSearchParams(location.search).get('beta')!=='1')edit();
  },{signal,once:true});
  paint();
  return {
    dialog,close,
    qualify(start){
      const name=read();
      if(name)start(name);
      else{input.cue('select');edit(start);}
    },
    dispose(){events.abort();}
  };
}
