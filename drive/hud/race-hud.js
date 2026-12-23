import {station} from '../../src/pit-lane.js';
import {compoundLabel,changeSeconds} from '../../src/pit-service.js';

const $=id=>document.getElementById(id);
const put=(id,text)=>{
  const el=$(id);
  if(el.textContent!==text)el.textContent=text;
};
const attr=(el,name,value)=>{
  if(el.getAttribute(name)!==value)el.setAttribute(name,value);
};
const names={soft:'S',medium:'M',hard:'H',inter:'I',wet:'W'};
const strategy={grid:'就位',pass:'进攻',defend:'防守',save:'保胎',box:'准备进站',tow:'尾流',
  yield:'让车',pace:'巡航',avoid:'避让',pit:'进站'};
function status(c,session){
  if(c.pit)return '进站';
  if(c.finished!=null)return '完赛';
  const aero=session.spec.wing==='active'?'直道':'DRS';
  if(c.player)return session.state.drs?aero:c.requested?'准备进站':'—';
  if(c.drs)return aero;
  return strategy[c.intent]??'—';
}
function gapTo(race,a,b){
  const left=a.distance-b.distance;
  if(left>=race.length)return '+'+Math.floor(left/race.length)+' 圈';
  const t=race.liveInterval(a,b);
  return t>0?'+'+t.toFixed(2):Math.max(0,Math.round(left))+' m';
}

export function standings(session,stamp) {
  const race=session.race,p=race.player,leader=race.order[0];
  const finished=race.phase==='finished';
  $('race-board').hidden=false;
  $('menu').toggleAttribute('data-results',finished);
  $('resume').hidden=finished;
  $('review-open').classList.toggle('ignite',finished);
  put('race-venue',session.track.name);
  put('pause-title',!finished?'比赛暂停':race.retired?'燃油耗尽':p.order===1?'赢得比赛':'比赛结束');
  put('pause-kind',finished?'CHEQUERED FLAG':'GRAND PRIX');
  put('race-summary','P'+p.order+'　/　'+race.opts.size+'　　 '+(finished?p.completed+' 圈':'第 '+Math.min(p.completed+1,race.opts.laps)+' 圈')+' · '+stamp(p.finished??race.elapsed)+' · 进站 '+p.stops+' 次');
  put('backHome','返回生涯');
  const rows=race.order.map(c=>{
    const row=document.createElement('tr');
    if(c.player)row.className='my-rank';
    const time=c.player&&race.retired?'退赛':c===leader?stamp(c.finished??race.elapsed):
      c.finished!=null && c.completed===leader.completed?'+'+(c.finished-leader.finished).toFixed(3):
      gapTo(race,leader,c);
    for(const t of [c.order,c.name,c.completed,c.stops,stamp(c.best),names[c.compound],status(c,session),time]){
      const cell=document.createElement('td');cell.textContent=t;row.append(cell);
    }
    const label=document.createElement('i');label.style.background=c.color;
    const number=document.createElement('b');
    number.textContent=c.number;
    row.children[1].prepend(label,number);
    row.children[5].dataset.tyre=c.compound;
    row.children[5].title=compoundLabel[c.compound]+' · 磨耗 '+Math.round(100*c.wear)+'%';
    row.children[6].className='race-intent';
    row.dataset.intent=c.intent??'player';
    if(c.style)row.children[1].title=c.style.label;
    return row;
  });
  $('race-list').replaceChildren(...rows);
  put('race-caption',finished?'按你结束比赛时的位置排序。未冲线的车显示当前里程处的估算差距。':
    '按相同里程估算与领跑车的时间差。起步时显示米数。进出站圈均不计最佳圈。');
}

export function raceHUD(session,input) {
  if(!session.paddock)return null;
  const solo=!session.race;
  const root=$('race-overlay'),lamps=[...$('race-lights').querySelectorAll('i')];
  const [left,right]=$('race-radar').children;
  if(!solo){
    $('hud').setAttribute('data-race','');
    $('menu').setAttribute('data-competition','');
    $('road').dataset.rivals=String(session.race.cars.length);
  }else $('hud').setAttribute('data-solo','');
  root.hidden=false;
  const dots=session.paddock.cars.map(c=>{
    const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
    dot.setAttribute('r',Math.round(Math.max(20,session.track.length/184)));
    dot.setAttribute('fill',c.color);
    dot.setAttribute('stroke','#161924');
    dot.setAttribute('stroke-width','7');
    $('dot').before(dot);
    return dot;
  });
  function update(mapDue=true){
    const r=session.paddock,p=r.player,stop=p.pit,rank=p.order;
    const grid=r.phase==='grid',lights=r.phase==='lights',start=grid||lights;
    const pad=input.active,touch=input.touch;
    if(root.dataset.phase!==r.phase)root.dataset.phase=r.phase;
    root.toggleAttribute('data-pitting',!!stop);
    $('hud').toggleAttribute('data-inlane',!!stop);
    const disabled=!!session.runIn||!!stop||(!p.requested&&!r.nextStop(p))||r.phase==='finished';
    $('gearbox').toggleAttribute('disabled',!!stop||session.lesson==='demo'||!!session.runIn?.automatic);
    $('recover').toggleAttribute('disabled',!!stop||r.phase!=='running');
    $('pit-call').toggleAttribute('disabled',disabled);
    $('pit-cycle').toggleAttribute('disabled',disabled||session.wet);
    if(!solo)$('prompt').toggleAttribute('hidden',true);
    if(start||stop)$('call').toggleAttribute('hidden',true);
    const other=r.order[rank-2];
    put('race-position','P'+rank+' / '+r.opts.size);
    put('race-interval',r.winner?'已出方格旗':start?'发车位':other?gapTo(r,other,p):'领跑');
    $('race-lights').toggleAttribute('hidden',!start);
    if(start){
      lamps.forEach((el,i)=>el.classList.toggle('lit',i<r.lights));
      put('race-command',grid?'按住 '+(touch?'油门':input.keys.gas)+' 准备发车':'保持油门 · 灯灭起跑');
    }
    let l=false,h=false;
    r.cars.forEach((c,i)=>{
      if(mapDue){
        const dot=dots[i];
        dot.setAttribute('cx',c.x);dot.setAttribute('cy',-c.y);
        const visibility=c.hidden?'hidden':'visible';
        if(dot.getAttribute('visibility')!==visibility)dot.setAttribute('visibility',visibility);
      }
      if(c.hidden||c.pit||stop||start)return;
      const gap=station(c.distance-p.distance,r.length);
      if(gap< -7.8||gap>3.7||Math.abs(c.offset-p.offset)>5.3)return;
      if(c.offset>p.offset+.8)l=true;
      if(c.offset<p.offset-.8)h=true;
    });
    left.toggleAttribute('hidden',!l);right.toggleAttribute('hidden',!h);
    const label=compoundLabel[p.next];
    const pc=$('pit-call');
    attr(pc,'aria-pressed',String(!!p.requested));
    put('pit-call',(touch?'':pad?'R3  ':'I  ')+(p.requested?touch?'取消':'取消进站':touch?'进站':'预约进站'));
    attr(pc,'aria-label',p.requested?'取消进站':'预约进站');
    put('pit-cycle',(touch||session.wet?'':pad?'↕  ':'T  ')+label);
    attr($('pit-cycle'),'data-compound',p.next);
    attr($('pit-cycle'),'aria-label','下次换胎 · '+label);
    $('pit-window').toggleAttribute('hidden',!p.requested||!!stop);
    if(p.requested){
      const {lap,earlier,later}=r.stopWindow();
      $('pit-earlier').toggleAttribute('disabled',!earlier);
      $('pit-later').toggleAttribute('disabled',!later);
      const wait=Math.max(0,lap-session.lap);
      put('pit-lap',(pad?'↔  ':'')+(wait?wait+' 圈后':'本圈')+(touch?'':' · L'+lap));
      attr($('pit-window'),'data-lap',String(lap));
    }
    put('pit-rubber',names[p.compound]);
    attr($('pit-rubber'),'data-compound',p.compound);
    const wear=Math.round(p.wear*100);
    put('pit-wear','磨耗 '+wear+'%');
    $('pit-wear').classList.toggle('worn',wear>64);
    put('pit-fuel',p.fuel.toFixed(1)+' kg');
    let note='';
    if(stop){
      const phase=stop.phase;
      note=phase==='entry'?'自动进站 · 正在减速':
        phase==='service'?(stop.wait>=changeSeconds?'等待安全放行':
          (stop.fitted?'已换'+compoundLabel[p.compound]:'换'+compoundLabel[stop.compound])+' · '+Math.max(0,changeSeconds-stop.wait).toFixed(1)+' s'):
        phase==='lane'?'限速 '+stop.cfg.speedLimit+' · 距车位 '+Math.max(0,Math.ceil(stop.box-stop.x))+' m':
        phase==='out'?'出站 · 限速 '+stop.cfg.speedLimit:stop.pose.depth>1?'出站隧道 · 自动引导':
        phase==='exit'&&stop.cfg.exit-stop.x>160?'出站 · 自动引导':'准备接管 · '+Math.ceil(stop.cfg.exit-stop.x)+' m';
    }else if(r.alert?.until>r.elapsed)note=r.alert.text;
    else if(r.blue&&!p.requested)note='蓝旗 · 后方快车接近';
    else if(session.state.aids.traffic&&!p.requested)note='跟车辅助 · 前车减速';
    else if(p.requested){
      const gap=Math.ceil(p.requested+r.layout.entry-p.distance);
      note=(r.layout.side>0?'左侧':'右侧')+'进站 · '+(gap>=1000?(gap/1000).toFixed(1)+' km':Math.max(0,gap)+' m');
    }else if(r.ghostUntil>r.elapsed)note='复位保护 · 留意来车';
    else if(wear>64&&!pc.disabled)note='轮胎磨耗偏高 · 建议进站';
    else if(!solo&&pc.disabled&&r.phase==='running'&&!r.winner)note='最后一圈';
    $('pit-radio').toggleAttribute('hidden',!note);
    put('pit-radio',note);
  }
  $('pit-call').onclick=()=>{session.paddock.request();update();};
  $('pit-cycle').onclick=()=>{session.paddock.tyre();update();};
  $('pit-earlier').onclick=()=>{session.paddock.shiftStop(-1);update();};
  $('pit-later').onclick=()=>{session.paddock.shiftStop(1);update();};
  return update;
}
