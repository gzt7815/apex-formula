import {beijing} from './beijing.js';
const {latest,archive,activities}=APEX_NEWS;
let historyRequest;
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
function historyPanel(box){
  const log=document.createElement('details');
  log.innerHTML='<summary>往期更新</summary><p role="status"></p>';
  const message=log.lastElementChild;
  let busy=false;
  log.ontoggle=async()=>{
    if(!log.open||busy)return;
    busy=true;
    message.textContent='正在读取往期更新…';
    try{
      historyRequest??=fetch(archive).then(response=>{
        if(!response.ok)throw Error('Unavailable');
        return response.json();
      });
      const items=await historyRequest;
      if(!log.isConnected)return;
      const fragment=document.createDocumentFragment();
      for(const change of items)release(fragment,change);
      message.replaceWith(fragment);
      log.ontoggle=null;
    }catch{
      historyRequest=undefined;
      busy=false;
      message.textContent='暂时无法读取。收起后再次展开即可重试。';
    }
  };
  box.append(log);
}
function event(parent,item,box,open){
  const start=Date.parse(item.start),end=Date.parse(item.end);
  const card=article(parent,'活动  /  征集想法',item.title);
  const detail=document.createElement('p');
  detail.textContent=item.detail;
  card.append(detail);
  if(!item.idea){
    const dates=document.createElement('p');
    dates.textContent=beijing(start)+' 至 '+beijing(end)+'（北京时间）';
    card.append(dates);
    let view;
    if(item.id&&open){
      view=document.createElement('button');
      view.id='news-duel';
      view.onclick=()=>{box.addEventListener('close',open,{once:true});box.close();};
      card.append(view);
    }
    // Keep focus and scroll position when the bulletin spans either boundary.
    return now=>{
      card.querySelector('small').textContent='活动  /  '+(now<start?'即将开始':now<end?'进行中':'已结束');
      if(view)view.textContent=now<end?'活动榜与参赛 →':'查看赛果 →';
      return now<start?start:now<end?end:Infinity;
    };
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
  release(column,latest);
  const dated=activities.map(item=>event(side,item,box,open)).filter(Boolean);
  let timer;
  function sync(){
    clearTimeout(timer);
    const now=Date.now();
    const next=Math.min(...dated.map(update=>update(now)));
    if(Number.isFinite(next)&&!document.hidden)timer=setTimeout(sync,Math.min(2147483647,next-now+10));
  }
  sync();
  document.addEventListener('visibilitychange',sync);
  if(!activities.length)article(side,'活动','暂无活动安排');
  if(archive)historyPanel(box);
  box.scrollTop=0;
  close.focus({preventScroll:true});
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',sync);};
}
