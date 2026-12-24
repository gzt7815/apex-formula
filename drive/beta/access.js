import {serviceOrigin} from '../../src/service.js';

// Only the dedicated page loads this gate. Neither a URL nor a locally saved
// value grants access. The timing service authorizes the code and every API.
const root=serviceOrigin+'/lab/';
const key='gzone.lab.session',proof='gzone.lab.proof',ended='gzone.lab.ended';
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
export async function login(){
  const verifier=hex(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(proof,verifier);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  location.assign(root+'login?challenge='+hex(new Uint8Array(digest)));
}
async function call(path,data={},options={}){
  const token=sessionStorage.getItem(key);
  const response=await fetch(root+path,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
    referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain'},signal:AbortSignal.timeout(15000),
    body:JSON.stringify({...data,token}),keepalive:!!options.keepalive});
  if(response.status===401||response.status===403){
    if(path!=='join'&&token&&token===sessionStorage.getItem(key)){
      sessionStorage.removeItem(key);
      if(watch?.token===token)endSession();
    }
  }
  if(!response.ok){
    const error=await response.json().catch(()=>null);
    throw Object.assign(Error(error?.error??'暂时无法连接内测服务'),{status:response.status});
  }
  if(path==='module'){
    if(!response.headers.get('Content-Type')?.includes('javascript'))throw Error('服务未返回活动程序');
    const src=URL.createObjectURL(await response.blob());
    try{return await import(src);}finally{URL.revokeObjectURL(src);}
  }
  return response.json();
}
// The lobby can be unmounted while driving. Keep one watcher per tab
// across restarts and tear it down before attaching a replacement.
let watch;
function endSession(){
  watch?.stop();
  sessionStorage.removeItem(key);
  sessionStorage.setItem(ended,'1');
  location.replace(new URL('./beta/',document.baseURI));
}
function watchAccess(info){
  watch?.stop();
  const token=sessionStorage.getItem(key);
  const events=new AbortController(),{signal}=events;
  const lifetime=Math.max(0,info.expires-info.now);
  const expiry=setTimeout(endSession,lifetime);
  let timer,busy=false,confirmed=performance.now();
  watch={token,stop(){
    clearTimeout(timer);clearTimeout(expiry);events.abort();watch=null;
  }};
  if(info.role!=='player')return;
  // A revoked player cannot fetch anything else. Stop already-loaded
  // activities as well, even when there is no cup timing traffic.
  async function verify(){
    if(signal.aborted||busy||document.hidden)return;
    clearTimeout(timer);busy=true;
    if(sessionStorage.getItem(key)!==token)return endSession();
    try{
      await call('status');
      confirmed=performance.now();
    }catch{
      if(!signal.aborted&&performance.now()-confirmed>90000)return endSession();
    }finally{
      busy=false;
      if(!signal.aborted)timer=setTimeout(verify,30000);
    }
  }
  timer=setTimeout(verify,30000);
  document.addEventListener('visibilitychange',verify,{signal});
  window.addEventListener('pageshow',e=>{if(e.persisted)verify();},{signal});
}

export async function logout(){
  watch?.stop();
  try{await call('logout');}
  finally{
    sessionStorage.removeItem(key);
    location.replace(new URL('./beta/',document.baseURI));
  }
}
// A group invitation authorizes several browsers. Keep one random local
// seed and derive a separate pseudonym per code. Neither the entered code
// nor its hash is saved. The server decides if this is a shared invitation.
async function memberFor(value){
  const slot='gzone.beta.device';
  const identify=store=>{
    let seed=store.getItem(slot);
    if(!/^[0-9a-f]{64}$/.test(seed??'')){
      seed=hex(crypto.getRandomValues(new Uint8Array(32)));
      store.setItem(slot,seed);
    }
    return seed;
  };
  let seed;
  try{seed=identify(localStorage);}catch{seed=identify(sessionStorage);}
  const normalized=value.normalize('NFKC').toUpperCase().replace(/[\s-]/g,'').replace(/^GZT(?=.{20}$)/,'');
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(seed+':'+normalized))));
}

export async function enter(kind,value){
  if(kind==='admin'){
    const verifier=sessionStorage.getItem(proof);
    sessionStorage.removeItem(proof);
    if(!verifier)throw Error('请在发起登录的标签页完成管理员验证。');
    const {token}=await call('redeem',{grant:value,verifier});
    sessionStorage.setItem(key,token);
  }else if(kind){
    const member=kind==='code'?await memberFor(value):undefined;
    const {token}=await call('join',{kind,value,member});
    sessionStorage.setItem(key,token);
  }
  if(!sessionStorage.getItem(key))return null;
  const info=await call('session');
  watchAccess(info);
  const program=await call('module');
  if(program.revision!==info.revision)throw Error('内测版刚刚更新，请刷新页面。');
  return {info,program,call,logout};
}
export function expired(){
  const old=sessionStorage.getItem(ended);
  sessionStorage.removeItem(ended);
  return !!old;
}
