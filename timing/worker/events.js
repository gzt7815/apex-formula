import template from './events.html';
import climateEditor from './climate.html';
import style from './events.css';
import {cars,tracks,schedule,changeEvent} from './duel.js';
import {climateProfile,changeClimate} from './climate-store.js';
import {normals} from './climate.js';

const headers={
  'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff',
  'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','X-Robots-Tag':'noindex'
};
function reply(body,status=200){
  return Response.json(body,{status,headers:{...headers,'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}});
}

// Only published data goes into the page. Visitors can check a draft in
// their browser. Authorization is independently rechecked on every write.
export async function events(request,env,url){
  const climate=url.pathname==='/events/climate';
  const identity=request.headers.get('oai-authenticated-user-id');
  const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const signed=!!(email&&identity);
  const admin=signed&&email===env.REVIEWER_EMAIL?.trim().toLowerCase();
  if(request.method==='POST'){
    if(request.headers.get('Origin')!==url.origin)return reply({error:'请从活动管理页提交。'},403);
    if(!admin)return reply({error:signed?'此账号没有发布权限。':'请先登录管理员账号。'},signed?403:401);
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return reply({error:'格式无效。'},415);
    if(Number(request.headers.get('Content-Length'))>4096)return reply({error:'请求过长。'},413);
    let data;
    try{
      const raw=await request.text();
      if(raw.length>4096)return reply({error:'请求过长。'},413);
      data=JSON.parse(raw);
    }catch{return reply({error:'请检查填写内容。'},400);}
    const result=climate?await changeClimate(env.DB,data):await changeEvent(env.DB,data,Date.now());
    if(result.error)return reply({error:result.error},result.status);
    return reply(result);
  }
  if(!['GET','HEAD'].includes(request.method))return reply({error:'不支持此操作。'},405);
  const asJSON=request.headers.get('Accept')?.includes('application/json');
  const nonce=crypto.randomUUID().replaceAll('-','');
  if(climate&&!admin){
    const status=signed?403:401;
    if(asJSON)return reply({error:'仅限活动管理员。'},status);
    const login=signed?'/signout-with-chatgpt':'/signin-with-chatgpt';
    const body=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1"><title>GZone Track · 赛会管理</title>
      <style nonce="${nonce}">${style}
        main.wrap{max-width:29rem;padding:clamp(2rem,17vh,10rem) 0}
        .surface{display:grid;gap:1.3rem;margin-top:2rem}h1{font-size:1.8rem}
      </style>
      <main class="wrap"><a href="/events" class="brand"><i>GZone</i> <b>TRACK</b></a>
      <section class="surface"><div><div class="kicker">RACE CONTROL</div><h1>赛会管理</h1></div>
      <p class="muted">${signed?'当前账号没有管理权限，请切换到活动管理员账号。':'请使用活动管理员的 ChatGPT 账号登录。'}</p>
      <a class="primary" target="_top" href="${login}?return_to=%2Fevents%2Fclimate">${signed?'切换账号':'管理员登录'}</a>
      </section></main></html>`;
    return new Response(request.method==='HEAD'?null:body,{status,headers:{...headers,
      'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; style-src 'nonce-"+nonce+"'"}});
  }
  const state=climate?{tracks,normals,...await climateProfile(env.DB)}:
    {admin,signed,cars,tracks,...await schedule(env.DB,Date.now())};
  if(climate&&asJSON)return reply(state);
  const html=(climate?climateEditor:template).replaceAll('NONCE',nonce).replace('/*STYLE*/',()=>style)
    .replace('/*CLIENT*/',()=>GZONE_EVENT_CLIENT)
    .replace('/*STATE*/',()=>JSON.stringify(state).replaceAll('<','\\u003c'));
  return new Response(request.method==='HEAD'?null:html,{headers:{
    ...headers,'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; "+
      "style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'; connect-src 'self'; img-src data:"
  }});
}
