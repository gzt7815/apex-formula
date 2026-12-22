const {updates,activities}=APEX_NEWS;
const when=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
function article(parent,tag,title){
  const card=document.createElement('section'),label=document.createElement('small'),heading=document.createElement('h3');
  label.textContent=tag;
  heading.textContent=title;
  card.append(label,heading);
  parent.append(card);
  return card;
}
function release(parent,change){
  const card=article(parent,'更新  /  v'+change.version,change.title);
  const list=document.createElement('ul');
  for(const line of change.notes){
    const li=document.createElement('li');
    li.textContent=line;
    list.append(li);
  }
  card.append(list);
}
function event(parent,item,now,box,open){
  const start=Date.parse(item.start),end=Date.parse(item.end);
  const stage=item.idea?'征集想法':now<start?'即将开始':now<end?'进行中':'已结束';
  const card=article(parent,'活动  /  '+stage,item.title);
  const detail=document.createElement('p');
  detail.textContent=item.detail;
  card.append(detail);
  if(!item.idea){
    const dates=document.createElement('p');
    dates.textContent=when.format(start)+' – '+when.format(end)+'（北京时间）';
    card.append(dates);
    if(item.id&&open){
      const view=document.createElement('button');
      view.id='news-duel';
      view.textContent=now<end?'活动榜与参赛 →':'查看赛果 →';
      view.onclick=()=>{box.addEventListener('close',open,{once:true});box.close();};
      card.append(view);
    }
  }
}
export function show(box,{event:open}){
  const style=document.createElement('style');
  style.textContent=APEX_NEWS_CSS;
  box.innerHTML='<div class="dispatch-bar"><h2>车库公告</h2><button autofocus>关闭</button></div>'+
    '<div id="bulletins"><div></div><aside></aside></div>';
  box.append(style);
  const close=box.querySelector('button');
  close.onclick=()=>box.close();
  const column=box.querySelector('#bulletins>div'),side=box.querySelector('aside');
  release(column,updates[0]);
  const now=Date.now();
  for(const item of activities)event(side,item,now,box,open);
  if(!activities.length)article(side,'活动','暂无活动安排');
  if(updates.length>1){
    const log=document.createElement('details');
    log.innerHTML='<summary>往期更新</summary>';
    for(const past of updates.slice(1))release(log,past);
    box.append(log);
  }
  box.scrollTop=0;
  close.focus({preventScroll:true});
}
