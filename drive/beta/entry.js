import {enter,expired,login} from './access.js';

const $=id=>document.getElementById(id);
const form=$('entry'),status=$('status'),action=$('submit'),field=$('credential');
const choices=[...form.querySelectorAll('[data-kind]')];
const url=new URL(location.href);
const grant=new URLSearchParams(url.hash.slice(1)).get('grant');
let resume=url.searchParams.get('returnMode');
url.hash='';url.searchParams.delete('returnMode');
history.replaceState(null,'',url);
let selected='email',busy=false;
function say(text,error=false){
  status.textContent=text;
  status.classList.toggle('error',error);
}
function choose(kind){
  selected=kind;
  const email=kind==='email';
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
  $('credential-label').textContent=email?'已登记的邮箱':'内测码';
  field.value='';
  field.type=email?'email':'text';
  field.autocomplete=email?'email':'off';
  field.maxLength=email?254:64;
  field.inputMode=email?'email':'text';
  field.placeholder=email?'name@example.com':'GZT-XXXXX-XXXXX-XXXXX-XXXXX';
  field.removeAttribute('aria-invalid');
  say(email?'输入管理员已登记的邮箱，无需收取验证码。':'请使用管理员发给你的内测码，注意保密。');
}
function pending(on){
  busy=on;form.setAttribute('aria-busy',String(on));
  action.querySelector('span').textContent=on?'正在验证':'进入内测版';
  for(const b of [...choices,field,action,$('lab-login')])b.disabled=on;
}
async function start(kind,value){
  if(busy)return;
  pending(true);
  try{
    if(expired())say('会话已结束，请重新验证内测资格。');
    else if(kind||sessionStorage.getItem('gzone.lab.session'))say('正在核对内测资格…');
    const access=await enter(kind,value);
    if(!access){pending(false);return;}
    field.value='';
    action.querySelector('span').textContent='正在载入';
    say('验证通过，正在准备内测版…');
    const {launch}=await import('./launch.js');
    await launch(access,resume);
  }catch(e){
    if(!form.isConnected){
      const retry=$('arrival-retry');
      if(retry){retry.hidden=false;retry.onclick=()=>location.reload();}
      if($('arrival-status'))$('arrival-status').textContent='载入中断，请刷新重试。';
      return;
    }
    pending(false);
    if(e.name==='SecurityError')say('请允许本标签页保存登录状态。',true);
    else if(e.status===429)say('尝试次数较多，请稍后再试。',true);
    else if(e.status===401||e.status===403||e.status===400){
      if(kind==='code'||kind==='email'){
        say('未通过验证。请检查输入，或联系管理员确认资格。',true);
        field.setAttribute('aria-invalid','true');field.focus();field.select();
      }else say('会话已失效，请重新验证内测资格。',true);
    }else say('暂时无法载入内测版，请检查网络或刷新重试。',true);
  }
}
for(const b of choices)b.onclick=()=>{choose(b.dataset.kind);field.focus();};
field.oninput=()=>field.removeAttribute('aria-invalid');
form.onsubmit=e=>{
  e.preventDefault();
  const value=field.value.trim();
  if(!value){field.focus();return;}
  start(selected,value);
};
$('lab-login').onclick=()=>{
  if(busy)return;
  pending(true);say('正在前往管理员登录…');
  login().catch(()=>{pending(false);say('请允许本标签页保存登录状态。',true);});
};
choose('email');
start(grant?'admin':null,grant);
