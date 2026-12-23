import {beijing,deadline} from './beijing.js';
import {eventNotice,podiumText} from '../../src/competition/event-notices.js';
import {serviceOrigin} from '../../src/service.js';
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
async function podium(item,detail,formatLap){
  try{
    const url=new URL('/v1/'+item.track,serviceOrigin);
    url.searchParams.set('event',item.id);
    const r=await fetch(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error();
    const data=await r.json();
    if(data.event!==item.id||data.phase!=='ended')throw Error();
    detail.textContent=podiumText(data.rows,formatLap);
  }catch{detail.textContent='请打开完整排行榜查看最终成绩。';}
}
function event(parent,item,box,open,formatLap){
  const start=Date.parse(item.start),end=Date.parse(item.end);
  const card=article(parent,'活动  /  征集想法',item.title);
  const detail=document.createElement('p');
  detail.textContent=item.detail||'活动期间在排位赛完成有效整圈，每位车手只取最快一圈。';
  if(item.id){
    const rule=document.createElement('p');
    rule.textContent=item.circuit+' · '+item.car;
    card.append(rule);
  }
  card.append(detail);
  if(!item.idea){
    const dates=document.createElement('p');
    dates.textContent=beijing(start)+' 至 '+deadline(end)+'（北京时间）';
    card.append(dates);
    let view;
    if(item.id&&open){
      view=document.createElement('button');
      view.dataset.event=item.id;
      view.onclick=()=>{box.addEventListener('close',()=>open(item.id),{once:true});box.close();};
      card.append(view);
    }
    // Keep focus and scroll position when the bulletin spans either boundary.
    let previous;
    return now=>{
      const {state,final,pinned,next}=eventNotice(item,now);
      card.style.order=pinned?'-1':final?'1':'0';
      if(previous!==state){
        previous=state;
        card.querySelector('small').textContent=final?'活动赛果  /  最终排名':'活动  /  '+(now<start?'即将开始':'进行中');
        if(view)view.textContent=final?'查看完整排行榜':'活动榜与参赛';
        if(final&&view){
          card.className='results';
          detail.textContent='正在读取最终成绩…';
          if(pinned)podium(item,detail,formatLap);
        }
      }
      if(final&&!pinned)detail.hidden=true;
      return next;
    };
  }
}
export function show(box,{event:open,items,now:clock,formatLap}){
  const style=document.createElement('style');
  style.textContent=APEX_NEWS_CSS;
  box.innerHTML='<div class="dispatch-bar"><h2>车库公告</h2><button autofocus>关闭</button></div>'+
    '<div id="bulletins"><div></div><aside></aside></div>';
  box.append(style);
  const close=box.querySelector('button');
  close.onclick=()=>box.close();
  const column=box.querySelector('#bulletins>div'),side=box.querySelector('aside');
  release(column,latest);
  const desk=document.createElement('a');
  desk.href=serviceOrigin+'/events';
  desk.rel='noopener noreferrer';
  desk.target='_blank';
  desk.textContent='管理员发布活动';
  column.append(desk);
  const dated=[...items,...activities].map(item=>event(side,item,box,open,formatLap)).filter(Boolean);
  let timer;
  function sync(){
    clearTimeout(timer);
    const now=clock();
    const next=Math.min(...dated.map(update=>update(now)));
    if(Number.isFinite(next)&&!document.hidden)timer=setTimeout(sync,Math.min(2147483647,next-now+10));
  }
  sync();
  document.addEventListener('visibilitychange',sync);
  if(!items.length&&!activities.length)article(side,'活动','暂无赛程，稍后可重新打开查看');
  if(archive)historyPanel(box);
  box.scrollTop=0;
  close.focus({preventScroll:true});
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',sync);};
}
