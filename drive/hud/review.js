import { atDistance,evaluateRun } from '../../src/coach-data.js';
import { DrivingSession } from '../../src/session.js';
import { academyDemoControls,academyDemoStatus } from '../../src/academy-demo.js';
import { clamp } from '../../src/spec.js';

import { analyseEvents } from '../../src/review-events.js';

const $=id=>document.getElementById(id);
const put=(id,v)=>{$(id).textContent=v;};
const ticks=v=>'★'.repeat(v)+'☆'.repeat(3-v);
const round=v=>Math.round(v);

// Reproduce the coach with the same circuit, chassis and setup. A flying lap
// is compared with a flying lap. Simulation is isolated from lap timing,
// tyre state, aids, achievements and the controls of the paused player.
export function coachRun(session) {
  const cache=new Map();
  let pending=null;
  return {
    remember(){cache.set(0,session.telemetry);},
    cancel(){if(pending)pending.cancelled=true;pending=null;},
    get(m=session.telemetry){
      const key=m.drills?0:m.flying?2:1;
      if(cache.has(key))return Promise.resolve(cache.get(key));
      if(pending?.key===key)return pending.promise;
      this.cancel();
      const job=pending={key};
      const {track,vehicle,challenge}=session;
      job.promise=new Promise((resolve,reject)=>{
        const other=new DrivingSession('beginner',track,vehicle,challenge);
        if(challenge){
          other.demonstrating=true;
          other.setGearbox(challenge.manual?'manual':'auto');
        }else other.setLesson('demo');
        let left=240*(challenge?46:240*key);
        function finish(value){
          if(value)cache.set(key,value);
          if(pending===job)pending=null;
          resolve(value);
        }
        function drive(){
          if(job.cancelled)return finish(null);
          try{
            const until=performance.now()+7;
            do{
              for(let i=0;i<16&&left>0;i++,left--)other.step(challenge?academyDemoControls(other):{throttle:1});
              if(challenge){
                const status=academyDemoStatus(other);
                if(status.done)return finish(status.ok?other.telemetry:null);
              }else {
                if(other.hits)return finish(null);
                if(other.lastData){
                  cache.set(other.lastData.lapNumber,other.lastData);
                  if(other.lastData.lapNumber===key)return finish(other.lastData);
                }
                // A short stint only needs enough extra road to check the
                // final operation. Do not retain partial laps as full ones.
                if(!m.finished && other.lap===key && other.lapData.path>m.path+3){
                  if(pending===job)pending=null;
                  resolve(other.lapData);return;
                }
              }
              if(left<=0)return finish(null);
            }while(performance.now()<until);
            setTimeout(drive,0);
          }catch(e){reject(e);}
        }
        setTimeout(drive,0);
      }).catch(e=>{if(pending===job)pending=null;console.warn('Coach unavailable',e);return null;});
      return job.promise;
    }
  };
}

const channels={
  v:{title:'车速',format:v=>round(v)+' km/h',min:0,max:0,color:'#7fe5ff'},
  b:{title:'制动压力',format:v=>round(100*v)+'%',min:0,max:1,color:'#ff7752'},
  g:{title:'油门',format:v=>round(100*v)+'%',min:0,max:1,color:'#54e4b1'},
  a:{title:'前轮转角',format:v=>Math.abs(v)<.05?'回正':(v<0?'右 ':'左 ')+Math.abs(v).toFixed(1)+'°',color:'#fad57c'},
  gear:{title:'挡位',format:v=>v+' 挡',min:0,max:8,color:'#c7b5ff'}
};

// Use path distance for comparison and the real sample clock for playback.
// Discrete actions last one physics tick and may fall between distance samples.
function distanceAt(m,seconds){
  const a=m.samples;
  let lo=0,hi=a.length-1;
  while(lo<hi){const i=(lo+hi)>>1;if(a[i].t<seconds)lo=i+1;else hi=i;}
  const prev=a[Math.max(0,lo-1)],row=a[lo];
  const t=clamp((seconds-prev.t)/Math.max(.0001,row.t-prev.t),0,1);
  return prev.d+(row.d-prev.d)*t;
}
function replayHand(m,row,event,playing){
  if(!row)return;
  if(event?.hand)return event.hand;
  const v={...row.hand};
  if(playing){
    const recent=q=>q.t<=row.t && q.t>row.t-.115;
    if(m.presses.some(recent))v.buttons|=16;
    if(m.up.some(q=>q.manual&&recent(q)))v.buttons|=32;
  }
  return v;
}

function locationMap(track,m){
  const canvas=$('event-map'),pen=canvas.getContext('2d'),{width:w,height:h}=canvas;
  const bg=document.createElement('canvas');bg.width=w;bg.height=h;
  const g=bg.getContext('2d'),road=[];
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
  for(let i=0;i<track.length;i+=6){
    const a=track.at(i);road.push(a);
    x=Math.min(x,a.x);X=Math.max(X,a.x);y=Math.min(y,a.y);Y=Math.max(Y,a.y);
  }
  const scale=Math.min((w-34)/(X-x),(h-34)/(Y-y));
  const point=a=>[w/2+(a.x-(x+X)*.5)*scale,h/2-(a.y-(y+Y)*.5)*scale];
  const route=(pts,color,width,closed)=>{
    g.beginPath();for(const p of pts)g.lineTo(...point(p));if(closed)g.closePath();
    g.lineCap='round';g.strokeStyle=color;g.lineWidth=width;g.stroke();
  };
  route(road,'#364c62',8,true);
  const segment=[];
  for(let d=0;d<m.path;d+=4)segment.push(track.at(m.start+d));
  route(segment,'#64c9cf',5,false);
  function draw(d,goal){
    pen.clearRect(0,0,w,h);pen.drawImage(bg,0,0);
    const dot=(at,color,r)=>{
      pen.beginPath();pen.arc(...point(track.at(at)),r,0,Math.PI*2);
      pen.fillStyle=color;pen.fill();
    };
    if(goal!=null)dot(goal,'#fff',15);
    dot(d,'#070f19',11);dot(d,'#ff853e',8);
    put('event-metre','赛道 '+round(d)+' m'+(goal!=null?'　·　白点为示范':''));
  }
  return draw;
}

function chart(data,ref,move) {
  const graph=$('trace-plot'),pen=graph.getContext('2d');
  const {width:w,height:h}=graph;
  const cursor=$('trace-cursor');
  let active='v',far=Math.max(1,Math.ceil(data.path)),limit=far;
  const reset=Math.min(...data.resets);
  if(reset<Infinity)limit=reset-data.start;
  cursor.max=far;cursor.value=0;
  put('trace-origin',!ref?'仅本次记录':reset<Infinity?'复位或倒车后停止比较':ref.path<far-8?'虚线为开场示范':'虚线为教练示范');
  put('trace-length',far+' m');
  function position(d,exact,goal){
    const selected=clamp(d,0,data.path);
    cursor.value=round(selected);
    const {format}=channels[active],own=exact??atDistance(data,selected);
    const r=selected<limit||reset===Infinity?(goal??atDistance(ref,selected)):null;
    $('trace-reader').style.left=100*selected/far+'%';
    put('trace-place',round(selected)+' m');
    put('trace-own',own?format(own[active]):'—');
    put('trace-other',r?format(r[active]):'—');
    put('trace-delta',r&&own?(own.t-r.t>0?'+':'')+(own.t-r.t).toFixed(2)+' s':'—');
    cursor.setAttribute('aria-valuetext',round(selected)+' 米，本次 '+(own?format(own[active]):'—')+'，示范 '+(r?format(r[active]):'—'));
    return {own,r};
  }
  function draw(k) {
    if(k===active&&graph.dataset.ready)return;
    active=k;graph.dataset.ready='yes';
    for(const b of $('trace-channels').children)b.setAttribute('aria-pressed',b.dataset.channel===k);
    const config=channels[k];
    const rows=[data,ref].filter(Boolean);
    const peak=Math.max(1,...rows.map(d=>d.samples.reduce((m,q)=>q.d>far?m:Math.max(m,Math.abs(q[k])),0)));
    const max=config.max||peak*1.04,min=config.min??-max;
    const y=v=>h-12-(h-46)*(v-min)/(max-min);
    pen.clearRect(0,0,w,h);
    pen.lineWidth=1.5;
    for(let i=1;i<5;i++){
      pen.strokeStyle=i===2&&min<0?'#778395':'#253546';
      pen.beginPath();pen.moveTo(0,h*i/5);pen.lineTo(w,h*i/5);pen.stroke();
    }
    // Group tightly spaced corners in the title band. Every apex keeps
    // its own vertical marker and its own review event.
    pen.font='600 19px system-ui';
    const labels=[];
    for(const b of data.bends){
      const x=(b.apex-data.start)/far*w;
      if(x<0 || x>w)continue;
      pen.fillStyle='#ffffff16';pen.fillRect(x-1.5,31,3,h-31);
      let first=b.label,start=x;
      for(;;){
        const caption='T'+first+(first===b.label?'':'–'+b.label);
        const width=pen.measureText(caption).width;
        const left=clamp((start+x-width)*.5,0,w-width);
        if(!labels.length||labels.at(-1).end+10<=left){
          labels.push({first,start,left,caption,end:left+width});break;
        }
        ({first,start}=labels.pop());
      }
    }
    pen.fillStyle='#b5c8d9';
    for(const item of labels)pen.fillText(item.caption,item.left,22);
    function path(d,ghost) {
      if(!d)return;
      pen.lineJoin='round';pen.strokeStyle=ghost?'#ddedff':config.color;
      pen.setLineDash(ghost?[12,9]:[]);pen.lineWidth=ghost?3.5:5;
      pen.beginPath();
      let prev=null;
      for(const q of d.samples) {
        if(q.d>far+d.spacing || ghost&&q.d>=limit&&reset!==Infinity)break;
        const x=q.d/far*w;
        if(k==='gear' && prev)pen.lineTo(x,y(prev[k]));
        pen.lineTo(x,y(q[k]));prev=q;
      }
      pen.stroke();pen.setLineDash([]);
    }
    path(data,false);path(ref,true);
    $('trace-panel').style.setProperty('--trace',config.color);
    move();
  }
  delete graph.dataset.ready;
  cursor.oninput=()=>move(Number(cursor.value));
  $('trace-channels').replaceChildren();
  for(const [k,{title}] of Object.entries(channels)){
    const b=document.createElement('button');
    b.textContent=title;b.dataset.channel=k;
    b.onclick=()=>draw(k);$('trace-channels').append(b);
  }
  return {draw,position};
}

function trainingScore(session,m,ref,previous,seek) {
  const run=session.training;
  const review=evaluateRun(run,m,ref);
  const {advice,stars,rows,met,focus}=review;
  const gradeKey='apex.medals.'+run.challenge.id;
  const clip=['lap','race'].includes(run.challenge.id);
  const title=run.challenge.name.replace(/^\d+ \/ /,'');
  put('review-course',session.track.name+'  /  '+title);
  put('review-stars',ticks(stars));
  $('review-stars').setAttribute('aria-label',stars+' 星，满分三星');
  put('review-count',met+' / '+rows.length+' 项达标');
  put('review-advice',advice);
  const delta=previous?met-previous.met:null;
  put('review-compare',previous?delta===0?'与上趟达标数相同':'比上趟'+(delta>0?'多 ':'少 ')+Math.abs(delta)+' 项':'首次记录');
  const list=$('review-checks');list.replaceChildren();
  for(const r of rows){
    const row=document.createElement(r.at!=null?'button':'div');
    if(r.at!=null){
      row.title='查看此处数据';
      row.onclick=()=>seek(r.at);
    }
    row.className='review-check';row.dataset.ok=r.met;
    for(const [el,v] of [['i',r.met?'✓':'·'],['b',r.name],['span',r.value],['small',r.goal]]){
      const cell=document.createElement(el);cell.textContent=v;row.append(cell);
    }
    list.append(row);
  }
  const firstLapse=rows.find(r=>!r.met);
  put('review-note',clip?'示范只覆盖开场，后段仅显示你的数据。':
    firstLapse?'第一星看通关，第二星需达标六成，第三星需全部达标。':'实线为你的操作。拖动图表，逐米查看。');
  if(stars)try{
    const old=Number(localStorage.getItem(gradeKey))||0;
    if(stars>old)localStorage.setItem(gradeKey,String(stars));
  }catch{}
  return review;
}

const categories={all:'全部操作',b:'刹车',gear:'换挡',v:'弯心'};
function nearestIndex(events,at) {
  let best=0;
  for(let i=1;i<events.length;i++)if(Math.abs(events[i].at-at)<Math.abs(events[best].at-at))best=i;
  return best;
}

export function showReview(session,ref,previous,pad,m=session.telemetry) {
  const {track,training}=session;
  const all=analyseEvents(m,ref);
  const location=locationMap(track,m);
  let events=all,index=0,category='all',cursor=0,playing=false,rate=.5,source=false;
  let time=0,last=0,scrubAt=0,detail=!training,selected=null;
  const graph=chart(m,ref,move);
  const score=training?trainingScore(session,m,ref,previous,open):null;
  const first=all.find(e=>!e.auto && (e.kind==='b'||e.key==='LB'));
  const focus=score?.focus??first?.at??all[0].at;
  const assisted=m.sources.coach>0?'含教练示范':m.autoTime>.1?'辅助制动 '+m.autoTime.toFixed(1)+' s':m.tracedAssists?'循线介入':'自主制动';
  const gear=m.endGearbox==='manual'?'手动挡':'自动挡';
  put('review-mode',assisted+' · '+gear);
  if(!training){
    put('review-course',track.name+'  /  '+session.vehicle.name);
    put('review-stars','');
    $('review-stars').removeAttribute('aria-label');
  }
  const times=$('review-splits');
  times.replaceChildren();
  times.hidden=!!training||!m.splits.length;
  if(!times.hidden)for(const [i,part] of m.splits.entries()){
    const comparison=ref?.splits[i];
    const clean=!m.resets.some(d=>d<part.to);
    const delta=comparison&&clean?part.time-comparison.time:null;
    const label=delta==null?'仅本次':Math.abs(delta)<.0005?'与教练相同':
      '比教练'+(delta>0?'慢 ':'快 ')+Math.abs(delta).toFixed(3)+' s';
    const btn=document.createElement('button');
    const caption=document.createElement('b'),hint=document.createElement('small');
    caption.textContent='S'+(i+1)+'　'+part.time.toFixed(3)+' s';
    hint.textContent=label;
    if(delta!=null&&Math.abs(delta)>=.0005)hint.dataset.delta=delta>0?'loss':'gain';
    btn.append(caption,hint);
    btn.onclick=()=>{
      const action=all.find(e=>e.at>=part.from&&e.at<part.to&&(e.kind==='b'||e.key==='LB'));
      open(action?.at??part.from);
    };
    times.append(btn);
  }
  const filters=Object.keys(categories).filter(k=>k==='all'||all.some(e=>e.kind===k));
  $('event-filter').hidden=filters.length<3;
  $('trace-swap').hidden=!ref;
  $('review-score').hidden=!training;
  $('review-ops').hidden=!training;
  $('review-data').hidden=false;$('review-loading').hidden=true;
  put('event-filter',categories.all);
  put('trace-rate','0.5×');put('trace-play','播放');

  function describe(){
    const e=events[index];
    put('event-index',e.label+'　'+(index+1)+' / '+events.length);
    put('event-title',(e.key?e.key+'　':'')+e.title);
    put('event-points','赛道 '+round(e.at)+' m'+(e.target!=null?'　/　示范 '+round(e.target)+' m':''));
    put('event-body',e.body);put('event-detail',e.detail||'');
    $('event-goal').hidden=e.target==null;
    put('event-own',e.auto||!e.key?'定位事件':'定位我的操作');
    $('event-prev').disabled=$('event-next').disabled=events.length<2;
  }
  function render(){
    const now=m.start+cursor;
    const e=events[index];
    const exact=Math.abs(e.at-now)<.001?e.sample:null;
    const goal=ref&&Math.abs(e.target-now)<.001?
      (e.kind==='b'?ref.brakes:ref.presses.concat(ref.down)).find(q=>q.at===e.target)?.sample:null;
    const {own,r}=graph.position(cursor,exact,goal);
    const row=source?r:own;
    location(now,events[index]?.target);
    const hand=replayHand(source?ref:m,row,selected,playing);
    const name=source?'教练手柄':hand?.source==='coach'?'教练操作':hand?.source==='pad'?'我的手柄':'手柄映射';
    pad.replay(hand,name);
    put('trace-swap',source?'看我的输入':'看教练输入');
    put('trace-pad',pad.reviewVisible?'隐藏手柄':'显示手柄');
    put('trace-time',(own?.t??time).toFixed(2)+' s');
    put('trace-telemetry',!row?'此处没有示范数据':(source?'示范':'本次')+'　'+round(row.v)+' km/h　'+row.gear+
      ' 挡　'+round(row.rpm)+' rpm'+(row.auto?'　辅助制动':row.tc?'　牵引力控制':''));
    $('trace-swap').setAttribute('aria-pressed',String(source));
    $('trace-pad').setAttribute('aria-pressed',String(pad.reviewVisible));
  }
  function stop(){
    playing=false;last=0;
    put('trace-play','播放');
  }
  function move(d){
    if(d!=null){
      stop();selected=null;
      cursor=clamp(d,0,m.path);
      time=atDistance(m,cursor)?.t??0;
      const i=nearestIndex(events,m.start+cursor);
      if(i!==index){index=i;describe();}
    }
    render();
  }
  function jump(goal=false){
    stop();
    const e=events[index],at=goal?e.target:e.at;
    if(at==null)return;
    source=goal;
    cursor=clamp(at-m.start,0,m.path);
    selected=goal?[...ref.brakes,...ref.presses,...ref.down].find(p=>p.at===at):e;
    time=e.t??atDistance(m,cursor)?.t??0;
    if(goal)time=atDistance(m,cursor)?.t??0;
    describe();graph.draw(e.kind);render();
  }
  function tabs(on){
    detail=on;
    if(!on)stop();
    $('review-score').setAttribute('aria-pressed',String(!detail));
    $('review-ops').setAttribute('aria-pressed',String(detail));
    $('review-overview').hidden=detail;
    $('review-detail').hidden=!detail;
    $('academy-result').scrollTop=0;
    if(detail)render();
    hints(document.body.dataset.controller==='pad');
  }
  function open(at){
    if(at!=null){
      events=all;category='all';put('event-filter',categories.all);
      index=nearestIndex(events,at);jump();
      if(Math.abs(events[index].at-at)>3)move(at-m.start);
    }
    tabs(true);
    $('event-own').focus({preventScroll:true});
  }
  function step(sign) {
    if(!detail){open(focus);return;}
    index=(index+sign+events.length)%events.length;jump();
  }
  function playback(){
    if(!detail)open(focus);
    if(playing){stop();return;}
    if(cursor>=m.path-.5)move(0);
    selected=null;last=performance.now();playing=true;
    put('trace-play','暂停');
  }
  function swap(){
    if(!detail)open(focus);
    if(!ref)return;
    source=!source;
    selected=!source&&Math.abs(events[index].at-(cursor+m.start))<.2?events[index]:null;
    render();
  }
  function togglePad(){pad.toggle();render();}
  function hints(use){
    put('review-bindings',detail?use?'LB / RB 上下条　右摇杆 拖动　X 对照　Y 播放　B 返回':
      'Q / E 上下条　← / → 拖动游标　X 对照　V 播放　H 手柄　Esc 返回':
      use?'A 确认　RB 操作复盘　B 返回专项教程':'点击判定项查看对应位置，或按 E 进入操作复盘');
  }
  let lastPad=null;
  function tick(input){
    const now=performance.now();
    if(lastPad!==input.active){lastPad=input.active;hints(lastPad);}
    const x=input.active&&input.driver.visual?.rx;
    if(detail&&Math.abs(x)>.26&&now>scrubAt){
      scrubAt=now+38;
      move(cursor+Math.sign(x)*Math.max(1,round(Math.abs(x)**3*m.path/75)));
    }
    if(!playing)return;
    time+=Math.min(.1,(now-last)*.001)*rate;last=now;
    cursor=distanceAt(m,time);
    const i=nearestIndex(events,m.start+cursor);
    if(i!==index){index=i;describe();}
    if(time>=m.samples.at(-1).t){cursor=m.path;stop();}
    render();
  }
  $('review-score').onclick=()=>tabs(false);
  $('review-ops').onclick=()=>open();
  $('review-jump').onclick=()=>open(focus);
  $('event-own').onclick=()=>jump();
  $('event-goal').onclick=()=>jump(true);
  $('event-prev').onclick=()=>step(-1);
  $('event-next').onclick=()=>step(1);
  $('event-filter').onclick=()=>{
    category=filters[(filters.indexOf(category)+1)%filters.length];
    put('event-filter',categories[category]);
    events=category==='all'?all:all.filter(q=>q.kind===category);
    index=nearestIndex(events,cursor+m.start);jump();
  };
  $('trace-rate').onclick=()=>{
    rate=rate===.5?.25:rate===.25?1:.5;
    put('trace-rate',rate+'×');
  };
  $('trace-play').onclick=playback;
  $('trace-swap').onclick=swap;
  $('trace-pad').onclick=togglePad;
  index=nearestIndex(events,focus);
  jump();
  // Timed following drills finish after the same number of seconds at
  // different distances. Open on the nearest station both actually drove.
  // Seeking past the coach deliberately still displays an empty channel.
  if(training&&ref&&cursor>ref.path&&!m.resets.length)move(Math.min(ref.path,Math.max(0,focus-m.start)));
  tabs(!training);
  return {score,tick,stop,step,swap,playback,togglePad,
    back(){if(!detail||!training)return false;tabs(false);$('review-ops').focus();return true;}};
}
