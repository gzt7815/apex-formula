import {mediaKey,retention,trim} from './submit.js';

const policy={
  'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'unsafe-inline'; media-src 'self'",
  'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
  'X-Frame-Options':'DENY'
};
const text=(value,status)=>new Response(value,{status,headers:policy});
function page(body,status=200){
  return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>APEX · 投稿审核</title>'+
    '<style>html{color-scheme:dark;background:#121416;color:#f2f2f2;font:16px/1.6 system-ui}'+
    'body{width:min(92%,860px);margin:3em auto}section{margin:1.2em 0;background:#1e2124;border:1px solid #393c41;padding:1.25em;border-radius:10px}'+
    'h1{font-size:1.65em}h2{font-size:1.13em;margin:.35em 0}small{color:#bbc0c6}strong,a{color:#ffa66c}a{text-underline-offset:.25em}'+
    'p,h2{white-space:pre-wrap;overflow-wrap:anywhere}video{display:block;width:100%;max-height:60vh;background:#111;border-radius:6px}'+
    'nav,form{display:flex;gap:.75em;flex-wrap:wrap;align-items:center;margin:1em 0}nav a,button{background:#282c31;border:1px solid #565b61;border-radius:6px;padding:.5em 1em;font:inherit;text-decoration:none;cursor:pointer}'+
    '[aria-current=page]{background:#ff812f;color:#191511}article{border-left:3px solid #ff812f;padding-left:1em}</style>'+
    '<body><strong>APEX　/　车库</strong><h1>投稿审核箱</h1>'+body+'</body></html>',
    {status,headers:{...policy,'Content-Type':'text/html; charset=utf-8'}});
}
const encode=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'});
const groups={new:'待审核',video:'录像',feedback:'意见',done:'已看',all:'全部'};
const filters={new:' AND reviewed=0',video:" AND kind<>'feedback'",feedback:" AND kind='feedback'",done:' AND reviewed=1',all:''};
const path=(tab,offset=0)=>'/inbox?tab='+tab+'&amp;offset='+offset;
const route=(token)=>'/inbox/file/'+token;
function card(item,tab,offset){
  const {id,category,author,message,version,context,kind,link,reviewed}=item;
  const media=kind==='file'?'<video controls playsinline preload="none" src="'+route(id)+'"></video><a href="'+route(id)+'?download=1">下载录像</a>　'+
    (item.bytes/1048576).toFixed(1)+' MiB':kind==='link'?'<p><a rel="noopener noreferrer nofollow" target="_blank" href="'+encode(new URL(link).href)+'">打开外部录像 · '+encode(new URL(link).hostname)+' ↗</a></p>':'';
  return '<section><small>'+date.format(item.created)+'　/　v'+encode(version)+'　/　'+id.slice(0,12).toUpperCase()+'</small>'+
    '<h2>'+encode(category)+'　·　'+(encode(author)||'匿名车手')+(reviewed?'　已看':'')+'</h2>'+
    (context?'<small>'+encode(context)+'</small>':'')+(message?'<p>'+encode(message)+'</p>':'')+media+
    '<form action="/inbox/mark/'+id+'?tab='+tab+'&amp;offset='+offset+'" method="post"><button name="state" value="'+(reviewed?0:1)+'">'+
    (reviewed?'放回待审核':'标为已看')+'</button><small>仅更改审核状态，不会发布</small></form></section>';
}

async function stream(request,env,id,url){
  const row=await env.DB.prepare("SELECT mime,bytes FROM submissions WHERE kind='file' AND id=? AND ready=1 AND created>=?")
    .bind(id,Date.now()-retention).first();
  if(!row)return text('未找到录像。',404);
  const range=request.headers.get('Range'),size=row.bytes;
  const headers={...policy,'Content-Type':row.mime,'Accept-Ranges':'bytes'};
  const download=url.searchParams.has('download')?'attachment':'inline';
  headers['Content-Disposition']=download+'; filename="APEX-'+id.slice(0,12)+'.'+row.mime.split('/')[1]+'"';
  let offset=0,length=size;
  if(range){
    const parts=/^bytes=(\d*)-(\d*)$/.exec(range);
    const invalid=()=>new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+size}});
    if(!parts||!parts[1]&&!parts[2])return invalid();
    offset=parts[1]?Number(parts[1]):Math.max(0,size-Number(parts[2]));
    const end=parts[1]&&parts[2]?Math.min(size-1,Number(parts[2])):size-1;
    if(offset>end||offset>=size)return invalid();
    length=end-offset+1;
    headers['Content-Range']='bytes '+offset+'-'+end+'/'+size;
  }
  headers['Content-Length']=String(length);
  const init={headers,status:range?206:200};
  if(request.method==='HEAD')return new Response(null,init);
  const object=await env.BUCKET.get(mediaKey(id),{range:{offset,length}});
  return object?new Response(object.body,init):text('未找到录像。',404);
}

export async function inbox(request,env,url){
  // Both identity headers come from the hosted sign-in boundary. Never
  // accept a role, user ID or email address from URL parameters or forms.
  const user=request.headers.get('oai-authenticated-user-id');
  const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const list=url.pathname==='/inbox';
  if(!user||!email){
    if(!list)return text('请先登录。',401);
    return page('<article>这里仅供游戏管理员查看。<p><a href="/signin-with-chatgpt?return_to=%2Finbox" target="_top">使用 ChatGPT 登录</a></p></article>',401);
  }
  if(!env.REVIEWER_EMAIL||email!==env.REVIEWER_EMAIL.trim().toLowerCase())return text('此账号没有审核权限。',403);

  const tab=Object.hasOwn(filters,url.searchParams.get('tab'))?url.searchParams.get('tab'):'new';
  const start=Number(url.searchParams.get('offset'));
  const offset=Number.isSafeInteger(start)&&start>=0&&start<=4000?start:0;
  const update=/^\/inbox\/mark\/([a-f0-9]{32})$/.exec(url.pathname);
  if(request.method==='POST'&&update){
    if(request.headers.get('Origin')!==url.origin||Number(request.headers.get('Content-Length'))>64)return text('无效来源。',403);
    const state=(await request.formData()).get('state');
    if(!['0','1'].includes(state))return text('无效状态。',400);
    await env.DB.prepare('UPDATE submissions SET reviewed=? WHERE id=? AND ready=1').bind(Number(state),update[1]).run();
    return new Response(null,{status:303,headers:{...policy,Location:'/inbox?tab='+tab+'&offset='+offset}});
  }
  if(!['GET','HEAD'].includes(request.method))return text('不支持此操作。',405);
  const file=/^\/inbox\/file\/([a-f0-9]{32})$/.exec(url.pathname);
  if(file)return stream(request,env,file[1],url);
  if(!list)return text('未找到该页面。',404);
  const now=Date.now(),count=12;
  await trim(env,now);
  const {results}=await env.DB.prepare('SELECT id,kind,author,category,message,link,version,context,bytes,created,reviewed FROM submissions '+
    'WHERE ready=1 AND created>=?'+filters[tab]+' ORDER BY created DESC,id DESC LIMIT ? OFFSET ?')
    .bind(now-retention,count+1,offset).all();
  return page('<article>仅供审核，公开使用前请另行征得作者同意并保留署名。<br><small>可查近 30 天的投稿 · 北京时间</small></article><nav>'+
    Object.entries(groups).map(([key,label])=>'<a href="'+path(key)+'"'+(key===tab?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>'+
    (results.slice(0,count).map(row=>card(row,tab,offset)).join('')||'<p>这里暂时没有投稿。</p>')+
    '<nav>'+(offset?'<a href="'+path(tab,Math.max(0,offset-count))+'">上一页</a>':'')+
    (results.length>count?'<a href="'+path(tab,offset+count)+'">下一页</a>':'')+'</nav>');
}
