import {duel,opens,closes,phase} from '../../timing/worker/duel.js';
import {serviceOrigin} from '../../src/service.js';

const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const tags={upcoming:'即将开始',live:'进行中',ended:'已结束'};
export function show(box,{join,route,formatLap}){
  box.innerHTML='<div class="dispatch-bar"><h2>活动排位榜</h2><button id="duel-close">关闭</button></div>'+
    '<div id="duel-cover"><div><span id="duel-phase"></span><h3></h3><b>巴林国际赛车场　/　MP4/4</b></div><div id="duel-route"></div></div>'+
    '<div id="duel-date"></div><p id="duel-rule"></p>'+
    '<p id="duel-note">活动期间开始并完成的有效圈自动参赛，以服务器计时为准。每位车手只取最快一圈，历史纪录不影响参赛。</p>'+
    '<div class="duel-action"><button class="ignite" id="duel-join"></button><button id="duel-refresh">刷新 ↻</button></div>'+
    '<div id="duel-status" role="status">正在核对活动时间…</div><ol id="duel-list"></ol>'+
    '<div class="duel-action" id="duel-pages" hidden><button id="duel-prev">上一页</button><span></span><button id="duel-next">下一页</button></div>';
  const style=document.createElement('style');
  style.textContent=APEX_DUEL_CSS;box.append(style);
  const $=id=>box.querySelector('#duel-'+id);
  const info=$('status'),list=$('list'),go=$('join'),refresh=$('refresh'),prev=$('prev'),next=$('next');
  $('cover').querySelector('h3').textContent=duel.title;
  $('route').innerHTML=route(duel.track);
  $('date').textContent=date.format(opens)+' 至 '+date.format(closes)+'（北京时间）';
  $('rule').textContent=duel.detail;
  function stage(state){
    $('phase').textContent=tags[state];
    go.hidden=state==='ended';
    go.textContent=state==='upcoming'?'提前选好 MP4/4 和巴林 →':'选用 MP4/4 参加排位 →';
  }
  stage(phase(Date.now()));
  let controller,timer,offset=0,more=false,closed=false;
  async function update(from=offset){
    if(closed||controller)return;
    controller=new AbortController();
    refresh.disabled=prev.disabled=next.disabled=true;
    clearTimeout(timer);
    const timeout=setTimeout(()=>controller?.abort(),11000);
    let delay=30000;
    try{
      const url=new URL('/v1/'+duel.track,serviceOrigin);
      url.searchParams.set('event',duel.id);
      url.searchParams.set('offset',from);
      const r=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store'});
      if(!r.ok)throw Error();
      const data=await r.json();
      if(closed)return;
      if(data.event!==duel.id||data.model!==duel.model||data.track!==duel.track||
        data.start!==duel.start||data.end!==duel.end||phase(data.now)!==data.phase)throw Error();
      stage(data.phase);
      const {leader,rows}=data,ended=data.phase==='ended';
      const tag=ended?'冠军':'暂列第一';
      info.textContent=leader?tag+'　'+leader.name+'　'+formatLap(leader.ms):
        ended?'本期暂无有效成绩，未产生冠军。':data.phase==='live'?'榜首虚位以待，跑出第一个有效圈。':'尚未开赛，热身成绩不计入活动榜。';
      offset=from;more=data.more;
      list.replaceChildren(...rows.map((row,i)=>{
        const li=document.createElement('li');
        for(const v of [String(offset+i+1).padStart(2,'0'),row.name,formatLap(row.ms)]){
          const cell=document.createElement('span');cell.textContent=v;li.append(cell);
        }
        return li;
      }));
      $('pages').hidden=!offset&&!more;
      $('pages').querySelector('span').textContent='第 '+(offset/10+1)+' 页';
      delay=ended?0:Math.min(delay,(data.phase==='live'?closes:opens)-data.now+100);
    }catch{
      if(!closed)info.textContent=list.childElementCount?'更新失败，下方为上次成绩。':'暂时无法读取活动榜，请稍后刷新。';
    }finally{
      clearTimeout(timeout);controller=null;
      if(!closed){
        refresh.disabled=false;prev.disabled=offset===0;next.disabled=!more;
        if(delay)timer=setTimeout(()=>{if(!document.hidden)update();},delay);
      }
    }
  }
  $('close').onclick=()=>box.close();
  go.onclick=()=>{
    box.addEventListener('close',()=>join(duel.track,duel.model),{once:true});
    box.close();
  };
  refresh.onclick=()=>update();
  prev.onclick=()=>update(Math.max(0,offset-10));
  next.onclick=()=>update(offset+10);
  const resume=()=>{if(!document.hidden)update();};
  document.addEventListener('visibilitychange',resume);
  box.scrollTop=0;
  $('close').focus({preventScroll:true});
  update();
  return ()=>{closed=true;clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',resume);};
}
