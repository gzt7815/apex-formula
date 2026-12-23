import {retention,trim} from './submit.js';
import {play} from './media.js';

const policy={
  'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'unsafe-inline'; media-src 'self'",
  'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
  'X-Frame-Options':'DENY'
};
const text=(value,status)=>new Response(value,{status,headers:policy});
// A native form POST under no-referrer sends Origin: null. Only HTML
// pages need same-origin referrers. Keep downloads and external links private.
function page(body,status=200){
  return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>GZone Track · 投稿审核</title>'+
    '<style>html{color-scheme:dark;background:#061225;color:#f2f2f2;font:16px/1.6 system-ui}'+
    'body{width:min(92%,860px);margin:3em auto}section{margin:1.2em 0;background:#1e2124;border:1px solid #393c41;padding:1.25em;border-radius:10px}'+
    'h1{font-size:1.65em}h2{font-size:1.13em;margin:.35em 0}small{color:#bbc0c6}strong,a,summary{color:#85d4ff}a{text-underline-offset:.25em}'+
    'summary{cursor:pointer}details{border:1px solid #206ac8;padding:1em;border-radius:7px}details button{background:#52caff;color:#041122;font-weight:700}'+
    'p,h2{white-space:pre-wrap;overflow-wrap:anywhere}video{display:block;width:100%;max-height:60vh;background:#111;border-radius:6px}'+
    'nav,form{display:flex;gap:.75em;flex-wrap:wrap;align-items:center;margin:1em 0}nav a,button{background:#282c31;border:1px solid #565b61;border-radius:6px;padding:.5em 1em;font:inherit;text-decoration:none;cursor:pointer}'+
    '[aria-current=page]{background:#52caff;color:#041122}article{border-left:3px solid #52caff;padding-left:1em}</style>'+
    '<body><strong>GZone Track　/　车库</strong>　<a href="/events">活动管理</a><h1>投稿审核箱</h1>'+body+'</body></html>',
    {status,headers:{...policy,'Referrer-Policy':'same-origin','Content-Type':'text/html; charset=utf-8'}});
}
const encode=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'});
const groups={new:'待审核',candidate:'可选入',shown:'已展示',video:'录像',feedback:'意见',done:'已看',all:'全部'};
const filters={new:' AND reviewed=0',candidate:" AND kind='file' AND share_track IS NOT NULL AND feature_key IS NULL",
  shown:' AND feature_key IS NOT NULL',video:" AND kind<>'feedback'",feedback:" AND kind='feedback'",done:' AND reviewed=1',all:''};
const path=(tab,offset=0)=>'/inbox?tab='+tab+'&amp;offset='+offset;
const route=token=>'/inbox/file/'+token;
function card(item,tab,offset,circuits){
  const {id,category,author,message,version,context,kind,link,reviewed,share_track:track,feature_key:key}=item;
  const media=kind==='file'?'<video controls playsinline preload="none" src="'+route(id)+'"></video><a href="'+route(id)+'?download=1">下载录像</a>　'+
    (item.bytes/1048576).toFixed(1)+' MiB':kind==='link'?'<p><a rel="noopener noreferrer nofollow" target="_blank" href="'+encode(new URL(link).href)+'">打开外部录像 · '+encode(new URL(link).hostname)+' ↗</a></p>':'';
  const eligible=kind==='file'&&track&&Object.hasOwn(circuits,track);
  const where=eligible?'R'+String(Object.keys(circuits).indexOf(track)+1).padStart(2,'0')+' · '+encode(track.toUpperCase()):'';
  const action=(value,label,detail='')=>'<form action="/inbox/mark/'+id+'?tab='+tab+'&amp;offset='+offset+
    '" method="post"><button name="state" value="'+value+'">'+label+'</button><small>'+detail+'</small></form>';
  const read=action(reviewed?'0':'1',reviewed?'放回待审核':'标为已看','仅更改审核状态，不会发布');
  const choose='<details><summary>选入「车手精选」</summary><p>请先查看录像，确认内容属于本赛道、适合公开，且画面和声音中没有隐私信息。</p>'+
    action('show','审核通过并展示','公开录像、赛道与署名，最晚展示至 '+date.format(item.created+retention))+'</details>';
  const actions=key?'<p><strong>已展示 · '+where+'</strong></p>'+action('hide-'+key,'下架','停止公开播放，保留私密审核记录'):
    eligible?'<p><strong>车手已授权 · '+where+'</strong></p>'+choose+read:'<p>仅供私密审核</p>'+read;
  return '<section><small>'+date.format(item.created)+'　/　v'+encode(version)+'　/　'+id.slice(0,12).toUpperCase()+'</small>'+
    '<h2>'+encode(category)+'　·　'+(encode(author)||'匿名车手')+(reviewed?'　已看':'')+'</h2>'+
    (context?'<small>'+encode(context)+'</small>':'')+(message?'<p>'+encode(message)+'</p>':'')+media+actions+'</section>';
}

async function moderate(db,id,state,circuits){
  const now=Date.now(),after=now-retention;
  if(state==='0'||state==='1'){
    return db.prepare('UPDATE submissions SET reviewed=? WHERE id=? AND ready=1 AND feature_key IS NULL AND created>=?')
      .bind(Number(state),id,after).run();
  }
  if(state==='show'){
    const tracks=Object.keys(circuits);
    const key=crypto.randomUUID().replaceAll('-','');
    return db.prepare("UPDATE submissions SET feature_key=?,featured_at=?,reviewed=1 WHERE id=? AND ready=1 "+
      "AND kind='file' AND bytes>0 AND link='' AND length(author)>0 AND created>=? AND feature_key IS NULL "+
      "AND share_track IN ("+tracks.map(()=>'?').join(',')+")")
      .bind(key,now,id,after,...tracks).run();
  }
  if(typeof state==='string'&&/^hide-[0-9a-f]{32}$/.test(state)){
    return db.prepare('UPDATE submissions SET feature_key=NULL,featured_at=NULL WHERE id=? AND ready=1 AND feature_key=?')
      .bind(id,state.slice(5)).run();
  }
}

export async function inbox(request,env,url,circuits){
  const tab=Object.hasOwn(filters,url.searchParams.get('tab'))?url.searchParams.get('tab'):'new';
  const start=Number(url.searchParams.get('offset'));
  const offset=Number.isSafeInteger(start)&&start>=0&&start<=4000?start:0;
  const update=request.method==='POST'&&/^\/inbox\/mark\/([a-f0-9]{32})$/.exec(url.pathname);
  // Check the origin independently of sign-in and before reading any state.
  // Never accept missing or opaque origins, even with a valid login.
  if(update&&request.headers.get('Origin')!==url.origin){
    return page('<article><h2>操作未生效</h2><p>无法确认请求来自本站，投稿状态没有更改。请重新打开审核箱再试。</p></article>'+
      '<nav><a href="'+path(tab,offset)+'">返回审核箱</a></nav>',403);
  }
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

  if(update){
    if(Number(request.headers.get('Content-Length'))>64)return text('审核请求过大，操作未生效。',413);
    const state=(await request.formData()).get('state');
    const result=await moderate(env.DB,update[1],state,circuits);
    if(!result)return text('无效状态。',400);
    if(!result.meta.changes)return page('投稿已更新、撤回、过期或不允许公开。<a href="/inbox">返回审核箱</a>',409);
    return new Response(null,{status:303,headers:{...policy,Location:'/inbox?tab='+tab+'&offset='+offset}});
  }
  if(!['GET','HEAD'].includes(request.method))return text('不支持此操作。',405);
  const file=/^\/inbox\/file\/([a-f0-9]{32})$/.exec(url.pathname);
  if(file){
    const row=await env.DB.prepare("SELECT id,mime,bytes FROM submissions WHERE kind='file' AND id=? AND ready=1 AND created>=?")
      .bind(file[1],Date.now()-retention).first();
    if(!row)return text('未找到录像。',404);
    return play(request,env,row,policy,row.id,url.searchParams.has('download'));
  }
  if(!list)return text('未找到该页面。',404);
  const now=Date.now(),count=12;
  await trim(env,now);
  const {results}=await env.DB.prepare('SELECT id,kind,author,category,message,link,version,context,bytes,created,reviewed,share_track,feature_key FROM submissions '+
    'WHERE ready=1 AND created>=?'+filters[tab]+' ORDER BY created DESC,id DESC LIMIT ? OFFSET ?')
    .bind(now-retention,count+1,offset).all();
  return page('<article>只有主动授权的视频文件才能入选。标为已看不会发布。下架后，已打开的播放器可能仍保留部分画面。<br><small>可查近 30 天的投稿 · 北京时间</small></article><nav>'+
    Object.entries(groups).map(([key,label])=>'<a href="'+path(key)+'"'+(key===tab?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>'+
    (results.slice(0,count).map(row=>card(row,tab,offset,circuits)).join('')||'<p>这里暂时没有投稿。</p>')+
    '<nav>'+(offset?'<a href="'+path(tab,Math.max(0,offset-count))+'">上一页</a>':'')+
    (results.length>count?'<a href="'+path(tab,offset+count)+'">下一页</a>':'')+'</nav>');
}
