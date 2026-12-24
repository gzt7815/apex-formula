const $=id=>document.getElementById(id);
const state=JSON.parse($('state').textContent);
const {cars,tracks,admin,signed}=state;
const draftKey='gzone.event.draft';
const day=86400000,zone=28800000;
let base=state.now-performance.now(),events=state.events,editing,submission,posting=false,draftId;
const now=()=>base+performance.now();
const local=ms=>new Date(ms+zone).toISOString().slice(0,16);
const clock=s=>Date.parse(s+':00+08:00');
const stamp=ms=>local(ms).replace('T',' ');
const short=ms=>stamp(ms).slice(5);
function sunday(ms){
  const date=new Date(ms+zone);
  return Math.floor((ms+zone)/day)*day+(8-(date.getUTCDay()||7))*day-zone;
}
const caption=ms=>stamp(ms).endsWith(' 00:00')?local(ms-day).slice(0,10)+' 24:00':stamp(ms);
const phase=e=>now()<Date.parse(e.start)?'upcoming':now()<Date.parse(e.end)?'live':'ended';
const labels={upcoming:'即将开始',live:'进行中',ended:'已公布赛果'};
const say=text=>{
  $('message').hidden=false;
  $('message').textContent=text;
  $('message').scrollIntoView({block:'nearest'});
};
const link=e=>{
  const url=new URL('https://gzt7815.github.io/gzone-track/');
  url.searchParams.set('rank','1');
  url.searchParams.set('track',e.track);
  if(e.model)url.searchParams.set('car',e.model);
  url.searchParams.set('event',e.id);
  return url.href;
};
function fill(id,values){
  for(const [key,name] of Object.entries(values))$(id).add(new Option(name,key));
}
fill('track',tracks);
fill('model',{'':'不限车型',...cars});
$('inbox').hidden=!admin;
$('climate').hidden=!admin;
$('players').hidden=!admin;
$('save').hidden=!admin;
$('login').hidden=admin;
if(signed){
  $('account').href='/signout-with-chatgpt?return_to=%2Fevents';
  $('account').textContent=admin?'退出登录':'切换账号';
  if(!admin){
    $('login').href=$('account').href;
    $('login').textContent='切换账号';
  }
}
if(!admin){
  $('lock').hidden=false;
  $('lock').textContent=signed?'当前账号没有发布权限，可切换到投稿审核管理员账号。':
    '可先填写并预览。使用投稿审核的 ChatGPT 管理员账号登录后即可发布。';
}
function reset(source,edit=false){
  editing=edit?source:null;
  draftId=crypto.randomUUID().replaceAll('-','');
  $('mode').textContent=edit?'编辑活动':'发布刷圈活动';
  $('clear').textContent=edit?'退出编辑':'重置';
  $('title').value=source?.title||'';
  $('detail').value=source?.detail||'';
  $('track').value=source?.track||'monza';
  $('model').value=source?.model||'';
  $('later').checked=edit;
  $('instant').checked=!edit;
  $('start').value=local(edit?Date.parse(source.start):now()+3600000);
  $('end').value=local(edit?Date.parse(source.end):sunday(now()));
  const locked=edit&&phase(source)==='live';
  for(const id of ['track','model','instant','later','start'])$(id).disabled=locked;
  $('limits').textContent=locked?'已开赛。只能修改名称、说明或延长截止时间，保留原有成绩。':
    '发布后立即出现在游戏通知和活动榜。开赛后可修改文案或延长截止时间。';
  render();
}
function render(){
  const scheduled=$('later').checked;
  $('start').hidden=!scheduled;
  $('start').required=scheduled;
  $('start').setCustomValidity('');
  $('end').setCustomValidity('');
  $('title').setCustomValidity('');
  const model=cars[$('model').value],track=tracks[$('track').value];
  const from=clock($('start').value),until=clock($('end').value);
  $('phase').textContent=editing&&phase(editing)==='live'?'活动进行中':scheduled?'即将开始':'发布即开赛';
  $('headline').textContent=$('title').value.trim()||'单圈挑战';
  $('spec').textContent=track+' · '+(model||'不限车型');
  $('copy').textContent=$('detail').value.trim()||'活动期间在排位赛完成有效整圈，每位车手只取最快一圈。';
  $('from').textContent=scheduled?(Number.isFinite(from)?stamp(from):'待选择'):'发布时开始';
  $('until').textContent=Number.isFinite(until)?caption(until):'待选择';
  $('midnight').textContent=Number.isFinite(until)&&stamp(until).endsWith(' 00:00')?'即 '+stamp(until)+'（北京时间）':'';
  $('rule').textContent=model?'只计入 '+model+' 的排位成绩，每位车手保留最快有效圈。':'所有车型同榜。换车后只保留这位车手最快的一圈，榜上显示当圈车型。';
  for(const [id,time] of [['sunday',sunday(now())],['next',sunday(now())+7*day],['week',(scheduled?from:now())+7*day]]){
    $(id).classList.toggle('picked',Number.isFinite(time)&&local(time)===$('end').value);
  }
}
$('editor').oninput=render;
$('editor').onchange=render;
$('clear').onclick=()=>reset();
$('sunday').onclick=()=>{$('end').value=local(sunday(now()));render();};
$('next').onclick=()=>{$('end').value=local(sunday(now())+7*day);render();};
$('week').onclick=()=>{
  const t=$('later').checked?clock($('start').value):now();
  if(!Number.isFinite(t))return $('start').reportValidity();
  $('end').value=local(t+7*day);render();
};
function fields(){
  return {action:editing?'edit':'create',id:editing?.id??draftId,revision:editing?.revision,
    title:$('title').value.trim(),track:$('track').value,model:$('model').value,
    start:$('instant').checked?'now':$('start').value,end:$('end').value,detail:$('detail').value.trim()};
}
function confirmAction(data,question,summary,warning,action){
  submission=data;
  $('question').textContent=question;
  $('summary').textContent=summary;
  $('warning').textContent=warning;
  $('error').textContent='';
  $('save').textContent=action;
  $('confirm').showModal();
}
function invalid(field,message){
  $(field).setCustomValidity(message);
  $(field).reportValidity();
}
$('editor').onsubmit=e=>{
  e.preventDefault();
  render();
  const data=fields();
  if(!data.title)return invalid('title','请填写活动名称。');
  const locked=$('start').disabled;
  const start=locked?Date.parse(editing.start):data.start==='now'?now():clock(data.start);
  const end=clock(data.end);
  if(!Number.isFinite(start)||!locked&&data.start!=='now'&&start<now())
    return invalid('start','请选择未来的开赛时间，或选择发布即开赛。');
  if(!Number.isFinite(end)||end<=start||end<=now())return invalid('end','截止时间须晚于现在和开赛时间。');
  if(locked&&end<Date.parse(editing.end))return invalid('end','已开赛的活动只能延长截止时间。');
  const overlap=events.some(i=>i.id!==data.id&&i.track===data.track&&(!i.model||!data.model||i.model===data.model)&&
    Date.parse(i.start)<end&&Date.parse(i.end)>start);
  const note=overlap?'与另一场活动重叠，符合条件的圈速会同时计入各自的榜单。':'活动与最终排名将公开显示在游戏内。';
  const lines=[data.title,$('spec').textContent,data.detail,'开赛　'+$('from').textContent,
    '截止　'+$('until').textContent,$('midnight').textContent].filter(Boolean);
  confirmAction(data,editing?'确认修改活动':'确认发布活动',lines.join('\n'),
    note+(admin?'':' 登录后请再次确认发布。'),editing?'保存修改':'确认发布');
};
function saveDraft(){
  if(editing)return;
  try{sessionStorage.setItem(draftKey,JSON.stringify(fields()));}catch{}
}
$('account').onclick=()=>{if(!admin)saveDraft();};
$('login').onclick=saveDraft;
$('back').onclick=()=>$('confirm').close();
$('confirm').oncancel=e=>{if(posting)e.preventDefault();};
$('save').onclick=async()=>{
  if(!admin||!submission||posting)return;
  posting=$('back').disabled=$('save').disabled=true;
  $('error').textContent='';
  try{
    const r=await fetch('/events',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(submission),signal:AbortSignal.timeout(14000)});
    const data=await r.json();
    if(!r.ok){
      if(r.status===401){saveDraft();$('login').hidden=false;}
      $('error').textContent=data.error||'请刷新赛程后重试。';
      return;
    }
    $('confirm').close();
    events=events.filter(i=>i.id!==submission.id);
    if(data.event)events.unshift(data.event);
    if(!data.cancelled||editing?.id===data.cancelled)reset();
    renderList();
    say(data.cancelled?'已取消这场尚未开始的活动。':'「'+data.event.title+'」'+
      (submission.action==='edit'?'已更新。':'已发布。')+' 可在已发布活动中复制参赛链接。');
    submission=null;
  }catch{
    $('error').textContent='无法确认操作结果。请先刷新赛程核对，也可以用原表单重试。';
  }finally{posting=$('back').disabled=$('save').disabled=false;}
};
function node(parent,tag,text,cls=''){
  const el=document.createElement(tag);
  el.className=cls;
  if(text)el.textContent=text;
  parent.append(el);
  return el;
}
function renderList(){
  $('list').replaceChildren();
  $('archive').replaceChildren();
  for(const item of events){
    const status=phase(item),ended=status==='ended';
    const card=node($(ended?'archive':'list'),'article');
    const info=node(card,'div');
    node(info,'small',labels[status],status);
    node(info,'strong',item.title);
    node(info,'p',item.circuit+' · '+item.car);
    node(info,'p',short(Date.parse(item.start))+' 至 '+caption(Date.parse(item.end)));
    const actions=node(card,'div','','actions');
    const toGame=node(actions,'a',ended?'查看赛果':'进入排位');
    toGame.href=link(item);toGame.target='_blank';toGame.rel='noopener noreferrer';
    const share=node(actions,'button','复制链接');
    share.onclick=async()=>{
      try{await navigator.clipboard.writeText(link(item));share.textContent='已复制';}
      catch{const input=node(actions,'input');input.readOnly=true;input.value=link(item);input.select();}
    };
    function pick(edit){
      reset(item,edit);$('editor').scrollIntoView({block:'start'});$('title').focus({preventScroll:true});
    }
    node(actions,'button','再办一场').onclick=()=>pick(false);
    if(!admin||ended)continue;
    node(actions,'button','编辑').onclick=()=>pick(true);
    if(status==='upcoming')node(actions,'button','取消活动','cancel').onclick=()=>confirmAction(
      {action:'cancel',id:item.id,revision:item.revision},'取消这场活动？',item.title+'\n'+item.circuit+' · '+item.car,
      '确认后将从赛程和通知移除。已开赛的活动不能取消。','确认取消');
  }
  if(!$('list').children.length)node($('list'),'p','暂无进行中或即将开始的活动。');
  $('history').hidden=!$('archive').children.length;
}
$('reload').onclick=async()=>{
  $('reload').disabled=true;
  try{
    const r=await fetch('/events/feed',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error();
    const latest=await r.json();
    base=latest.now-performance.now();events=latest.events;
    renderList();tick();
  }catch{say('暂时无法刷新赛程，已保留上次内容。');}
  finally{$('reload').disabled=false;}
};
let lastPhase;
function tick(){
  $('current').textContent=stamp(now());
  const key=events.map(phase).join();
  if(lastPhase!==key){renderList();lastPhase=key;}
}
reset();
try{
  const saved=JSON.parse(sessionStorage.getItem(draftKey));
  if(saved){
    sessionStorage.removeItem(draftKey);
    for(const id of ['title','track','model','detail','end'])$(id).value=saved[id];
    if(saved.start!=='now'){$('later').checked=true;$('start').value=saved.start;}
    if(/^[a-f0-9]{32}$/.test(saved.id))draftId=saved.id;
    render();
  }
}catch{}
tick();setInterval(tick,10000);
