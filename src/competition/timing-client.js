import {serviceOrigin as origin} from '../service.js';
export const displayName=input=>String(input??'').normalize('NFKC').trim();
export const validName=input=>/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,15}$/u.test(displayName(input));
export const formatLap=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');

let transient;
function driverKey(){
  let key;
  try{key=localStorage.getItem('apex.timing.key');}catch{}
  if(/^[a-f0-9]{64}$/.test(key))return key;
  transient??=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
  try{localStorage.setItem('apex.timing.key',transient);}catch{}
  return transient;
}
export function timingService(track,probe=null,assignment=null){
  const url=new URL('/v1/'+encodeURIComponent(track),origin);
  if(probe)url.searchParams.set('probe',probe);
  const weather=assignment?.weather;
  const wet=weather&&weather!=='dry'?{weather}:null;
  async function call(body,offset,board,model,filter){
    const target=new URL(url);
    if(offset)target.searchParams.set('offset',offset);
    if(board)target.searchParams.set('board',board);
    if(model)target.searchParams.set('model',model);
    if(filter&&filter!=='dry')target.searchParams.set('weather',filter);
    const response=await fetch(target,{method:body?'POST':'GET',credentials:'omit',
      referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(body?.action==='conditions'?4500:11000),
      body:body?JSON.stringify({...body,key:driverKey()}):undefined,keepalive:!!body});
    if(!response.ok)throw Error('Timing HTTP '+response.status);
    return response.json();
  }
  return {
    page:offset=>call(null,offset),
    board:(part='lap',model='',offset=0,filter)=>call(null,offset,part,model,filter),
    conditions:(model,previous,weatherMode)=>call({action:'conditions',model,previous,weatherMode}),
    start:model=>call({action:'start',model,...wet,...(wet?{pass:assignment.pass}:{})}).then(data=>data.ticket),
    finish:(ticket,name,splits,compound,model,sectors)=>call({action:'finish',ticket,name,ms:splits.at(-1),splits,compound,model,sectors,...wet})
  };
}
