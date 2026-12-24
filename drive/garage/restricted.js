import {serviceOrigin} from '../../src/service.js';

// The query flag loads only this gate. Neither a flag nor a locally saved
// value grants access. The timing service authorizes the code and every API.
const root=serviceOrigin+'/lab/';
const key='gzone.lab.session',proof='gzone.lab.proof';
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
async function login(){
  const verifier=hex(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(proof,verifier);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  location.assign(root+'login?challenge='+hex(new Uint8Array(digest)));
}
async function call(path,data={},options={}){
  const response=await fetch(root+path,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
    referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain'},signal:AbortSignal.timeout(15000),
    body:JSON.stringify({...data,token:sessionStorage.getItem(key)}),keepalive:!!options.keepalive});
  if(response.status===401||response.status===403)sessionStorage.removeItem(key);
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
let loaded,expiry;
function expireAfter(ms){
  clearTimeout(expiry);
  const session=sessionStorage.getItem(key);
  expiry=setTimeout(()=>{
    if(sessionStorage.getItem(key)!==session)return;
    sessionStorage.removeItem(key);
    location.replace('?beta=1');
  },Math.max(0,ms));
}
export function connect(host){
  const {home,input}=host;
  const gate=document.createElement('dialog');
  gate.id='lab-gate';
  gate.setAttribute('aria-labelledby','lab-heading');
  gate.style.cssText='background:#0a172a;color:white;width:min(400px,92vw);padding:28px;border:1px solid #6183a9;border-radius:10px;margin:auto;line-height:1.65;z-index:40';
  gate.innerHTML='<small style="color:#9cceff;letter-spacing:.15em">GZONE TRACK　/　PRIVATE</small><h2 id="lab-heading">管理员内测</h2><p role="status" style="margin:16px 0"></p><a id="lab-login" href="#" style="display:inline-block;color:#071425;background:#9cd6ff;padding:9px 16px;font-weight:bold;text-decoration:none;border-radius:3px">管理员登录</a>　<a style="color:white" href="./">返回正式版</a>';
  home.append(gate);
  const link=gate.querySelector('#lab-login'),note=gate.querySelector('p');
  let disposed=false,mounted;
  function message(text,signin=false){
    note.textContent=text;
    link.style.display=signin?'inline-block':'none';
    if(!gate.open&&home.isConnected)gate.showModal();
    if(signin)link.focus();
  }
  gate.dataset.access='admin';
  gate.oncancel=e=>{e.preventDefault();location.replace('./');};
  link.onclick=e=>{
    e.preventDefault();
    login().catch(()=>message('需要允许本标签页保存登录状态，请检查浏览器设置。',true));
  };
  function place(){if(home.dataset.page==='hub')mounted?.place();}
  async function open(){
    const url=new URL(location.href);
    const grant=new URLSearchParams(url.hash.slice(1)).get('grant');
    const resume=url.searchParams.get('returnMode');
    if(grant||resume){
      url.hash='';url.searchParams.delete('returnMode');
      history.replaceState(null,'',url);
    }
    if(grant){
      const verifier=sessionStorage.getItem(proof);
      sessionStorage.removeItem(proof);
      if(!verifier)return message('请在发起登录的标签页完成验证。',true);
      const {token}=await call('redeem',{grant,verifier});
      sessionStorage.setItem(key,token);
    }
    if(!sessionStorage.getItem(key))return message('请使用活动管理页的 ChatGPT 管理员账号登录。',true);
    const info=await call('session');
    expireAfter(info.expires-info.now);
    if(!loaded||loaded.revision!==info.revision)loaded=await call('module');
    if(disposed||!home.isConnected)return;
    mounted=loaded.mount({...host,info,call,resume,logout:async()=>{
      try{await call('logout');}finally{sessionStorage.removeItem(key);location.replace('./');}
    }});
    gate.close();
    place();
  }
  function begin(){
    if(disposed)return;
    message('正在核验管理员身份…');
    open().catch(e=>{
      if(disposed)return;
      const denied=e.status===401||e.status===403;
      message(denied?'登录已失效或没有内测权限，请使用管理员账号。':'内测服务暂不可用，请刷新重试。',true);
    });
  }
  // The name editor can be open on first visit. Do not cover its dialog.
  const identity=document.getElementById('driver-sheet');
  function afterWelcome(){
    if(identity.open)identity.addEventListener('close',begin,{once:true});
    else begin();
  }
  if(home.inert)document.addEventListener('garage-open',afterWelcome,{once:true});
  else afterWelcome();
  return {place,active:()=>gate.open||mounted?.active(),pad(){
    if(gate.open&&input.active)input.navigate(gate,link,()=>location.replace('./'));
    else mounted?.pad();
  },dispose(){
    disposed=true;
    document.removeEventListener('garage-open',afterWelcome);
    identity.removeEventListener('close',begin);
    mounted?.dispose();gate.remove();
  }};
}
