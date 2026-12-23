import {serviceOrigin} from '../../src/service.js';
import {eventNotice} from '../../src/competition/event-notices.js';
import {beijing,deadline} from './beijing.js';
const tags={upcoming:'即将开始',live:'进行中',ended:'已结束'};

export function show(box,{join,route,formatLap,models,items,active,now}){
  box.innerHTML='<div class="dispatch-bar"><h2>活动排位榜</h2><button id="duel-close">关闭</button></div>'+
    '<nav id="duel-events" aria-label="切换活动"></nav>'+
    '<div id="duel-cover"><div><span id="duel-phase"></span><h3></h3><b></b><div id="duel-clock" role="timer"></div></div><div id="duel-route"></div></div>'+
    '<div id="duel-date"></div><p id="duel-rule"></p>'+
    '<p id="duel-note">活动期间开始并提交的有效排位圈自动参赛，以服务器时间为准。每人取最快一圈，同毫秒先提交者优先。</p>'+
    '<div class="duel-action"><button class="ignite" id="duel-join" hidden></button><button id="duel-refresh">刷新 ↻</button></div>'+
    '<div id="duel-status" role="status"></div><ol id="duel-list"></ol>'+
    '<div class="duel-action" id="duel-pages" hidden><button id="duel-prev">上一页</button><span></span><button id="duel-next">下一页</button></div>';
  const style=document.createElement('style');
  style.textContent=APEX_DUEL_CSS;box.append(style);
  const $=id=>box.querySelector('#duel-'+id);
  $('close').onclick=()=>box.close();
  $('close').focus({preventScroll:true});
  if(!items.length){
    $('events').textContent='暂时没有赛程，请关闭后重新打开。';
    for(const node of box.querySelectorAll('#duel-cover,#duel-note,.duel-action'))node.hidden=true;
    return;
  }
  const info=$('status'),list=$('list'),go=$('join'),refresh=$('refresh'),prev=$('prev'),next=$('next');
  let duel,offset=0,more=false,closed=false,request,timer,ticker;
  const title=$('cover').querySelector('h3'),spec=$('cover').querySelector('b');
  const buttons=items.map(item=>{
    const b=document.createElement('button');
    b.dataset.event=item.id;b.textContent=item.title;
    b.onclick=()=>choose(item);
    $('events').append(b);
    return b;
  });
  function stage(state){
    $('phase').textContent=tags[state];
    go.hidden=state==='ended';
    go.textContent=state==='upcoming'?'提前设置排位赛':duel.model?'选用 '+duel.car+' 参加排位':'使用当前赛车参加排位';
    $('date').textContent=beijing(Date.parse(duel.start))+' 至 '+deadline(Date.parse(duel.end))+'（北京时间）';
    $('rule').textContent=duel.detail;
    $('rule').hidden=!duel.detail;
    title.textContent=duel.title;
    spec.textContent=duel.circuit+'　/　'+duel.car;
    buttons.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(items[i]===duel));
      b.textContent=items[i].title+' · '+tags[eventNotice(items[i],now()).state];
    });
  }
  function clock(data){
    clearTimeout(ticker);
    const node=$('clock');
    node.textContent='';
    if(!data||data.phase==='ended'||document.hidden)return;
    const upcoming=data.phase==='upcoming';
    const until=Date.parse(upcoming?data.start:data.end)-data.now+performance.now();
    function tick(){
      const left=until-performance.now();
      if(left<=0){node.textContent='正在核对时间…';go.hidden=true;return;}
      const seconds=Math.ceil(left/1000),days=Math.floor(seconds/86400);
      const time=[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
        .map(n=>String(n).padStart(2,'0')).join(':');
      node.textContent=(upcoming?'距开赛 ':'距截止 ')+(days?days+' 天 ':'')+time;
      ticker=setTimeout(tick,left-(seconds-1)*1000+8);
    }
    tick();
  }
  function choose(item){
    if(duel===item)return;
    request?.abort();request=null;clock();
    duel=item;offset=0;more=false;
    list.replaceChildren();
    $('route').innerHTML=route(item.track);
    $('pages').hidden=true;
    stage(eventNotice(item,now()).state);
    info.textContent='正在核对活动时间…';
    box.scrollTop=0;
    update();
  }
  async function update(from=offset){
    if(closed||request)return;
    const controller=request=new AbortController();
    refresh.disabled=prev.disabled=next.disabled=true;
    clearTimeout(timer);
    const timeout=setTimeout(()=>controller.abort(),11000);
    let delay=30000;
    try{
      const url=new URL('/v1/'+duel.track,serviceOrigin);
      url.searchParams.set('event',duel.id);
      url.searchParams.set('offset',from);
      const r=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store'});
      if(!r.ok)throw Error();
      const data=await r.json();
      if(closed||controller!==request)return;
      if(data.event!==duel.id||data.track!==duel.track||data.model!==duel.model||
        eventNotice(data,data.now).state!==data.phase)throw Error();
      Object.assign(duel,{title:data.title,detail:data.detail,start:data.start,end:data.end});
      stage(data.phase);
      clock(data);
      const {leader,rows}=data,ended=data.phase==='ended';
      const tag=ended?'最终排名 · 冠军':'暂列第一';
      info.textContent=leader?tag+'　'+leader.name+'　'+formatLap(leader.ms):
        ended?'本期暂无有效成绩，未产生冠军。':data.phase==='live'?'榜首虚位以待，跑出第一个有效圈。':'尚未开赛，热身成绩不计入活动榜。';
      offset=from;more=data.more;
      list.replaceChildren(...rows.map((row,i)=>{
        const li=document.createElement('li');
        for(const v of [String(offset+i+1).padStart(2,'0'),row.name,formatLap(row.ms)]){
          const cell=document.createElement('span');cell.textContent=v;li.append(cell);
        }
        if(row.model){
          const car=document.createElement('small');
          car.textContent=models[row.model]?.name??row.model;
          li.children[1].append(car);
        }
        return li;
      }));
      $('pages').hidden=!offset&&!more;
      $('pages').querySelector('span').textContent='第 '+(offset/10+1)+' 页';
      delay=ended?0:Math.min(delay,Date.parse(data.phase==='live'?data.end:data.start)-data.now+100);
    }catch{
      if(!closed&&controller===request){
        clock();go.hidden=true;
        info.textContent=list.childElementCount?'更新失败，下方为上次成绩。':'暂时无法读取活动榜，请稍后刷新或重新打开。';
      }
    }finally{
      clearTimeout(timeout);
      if(!closed&&controller===request){
        request=null;
        refresh.disabled=false;prev.disabled=offset===0;next.disabled=!more;
        if(delay)timer=setTimeout(()=>{if(!document.hidden)update();},delay);
      }
    }
  }
  go.onclick=()=>{
    box.addEventListener('close',()=>join(duel.track,duel.model),{once:true});
    box.close();
  };
  refresh.onclick=()=>update();
  prev.onclick=()=>update(Math.max(0,offset-10));
  next.onclick=()=>update(offset+10);
  const resume=()=>{if(document.hidden)clock();else update();};
  document.addEventListener('visibilitychange',resume);
  choose(items.find(i=>i.id===active)??items[0]);
  return ()=>{closed=true;clock();clearTimeout(timer);request?.abort();document.removeEventListener('visibilitychange',resume);};
}
