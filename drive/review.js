import { atDistance,evaluateRun } from '../src/coach-data.js';
import { DrivingSession } from '../src/session.js';
import { academyDemoControls,academyDemoStatus } from '../src/academy-demo.js';
import { clamp } from '../src/spec.js';

const $=id=>document.getElementById(id);
const put=(id,v)=>{$(id).textContent=v;};
const ticks=v=>'★'.repeat(v)+'☆'.repeat(3-v);
const round=v=>Math.round(v);

// Keep the actual coach samples. When the demo was skipped, prepare the
// same drive after the finish, in small batches and independent of the user.
export function coachRun(session) {
  let reference=null;
  let pending=null;
  return {
    remember(){reference=session.telemetry;},
    get(){
      if(reference)return Promise.resolve(reference);
      if(pending)return pending;
      pending=new Promise(resolve=>{
        const {track,vehicle,challenge}=session;
        const other=new DrivingSession('beginner',track,vehicle,challenge);
        other.demonstrating=true;
        let left=240*45;
        function continueDrive(){
          const until=performance.now()+5;
          do{
            for(let i=0;i<12 && left>0;i++,left--)other.step(academyDemoControls(other));
            const status=academyDemoStatus(other);
            if(status.done || left<=0){
              if(status.ok)reference=other.telemetry;
              resolve(reference);
              return;
            }
          }while(performance.now()<until);
          setTimeout(continueDrive,0);
        }
        continueDrive();
      });
      return pending;
    }
  };
}

const channels={
  v:{title:'车速',format:v=>round(v)+' km/h',min:0,max:0,color:'#7fe5ff'},
  b:{title:'制动',format:v=>round(100*v)+'%',min:0,max:1,color:'#ff7752'},
  g:{title:'油门',format:v=>round(100*v)+'%',min:0,max:1,color:'#54e4b1'},
  a:{title:'前轮转角',format:v=>Math.abs(v)<.05?'回正':(v<0?'右 ':'左 ')+Math.abs(v).toFixed(1)+'°',color:'#fad57c'},
  gear:{title:'挡位',format:v=>v+' 挡',min:0,max:8,color:'#c7b5ff'}
};

function chart(data,ref,start,pad){
  const graph=$('trace-plot'),pen=graph.getContext('2d');
  const {width:w,height:h}=graph;
  const cursor=$('trace-cursor');
  let active='v',far=Math.max(1,Math.floor(data.path)),selected=clamp(round(start),0,far);
  cursor.max=far;cursor.value=selected;
  const short=ref && ref.path<far-8;
  put('trace-origin',ref?(short?'虚线为示范片段':'虚线为教练示范'):'仅本次记录');
  const total=far+ ' m';
  put('trace-length',total);
  function position(){
    selected=Number(cursor.value);
    const {format}=channels[active];
    const own=atDistance(data,selected),r=atDistance(ref,selected);
    $('trace-reader').style.left=100*selected/far+'%';
    put('trace-place',selected+' m');
    pad?.replay(own?.hand);
    put('trace-own',own?format(own[active]):'—');
    put('trace-other',r?format(r[active]):'—');
    put('trace-delta',r&&own?(own.t-r.t>0?'+':'')+(own.t-r.t).toFixed(2)+' s':'—');
    cursor.setAttribute('aria-valuetext',selected+' 米，本次 '+(own?format(own[active]):'—')+'，示范 '+(r?format(r[active]):'—'));
  }
  function draw(k) {
    active=k;
    for(const b of $('trace-channels').children)b.setAttribute('aria-pressed',b.dataset.channel===k);
    const config=channels[k];
    const rows=[data,ref].filter(Boolean);
    const peak=Math.max(1,...rows.map(d=>d.samples.reduce((m,q)=>q.d>far?m:Math.max(m,Math.abs(q[k])),0)));
    const max=config.max||peak*1.04,min=config.min??-max;
    const y=v=>h-12-(h-24)*(v-min)/(max-min);
    pen.clearRect(0,0,w,h);
    pen.lineWidth=1.5;
    for(let i=1;i<5;i++){
      pen.strokeStyle=i===2&&min<0?'#778395':'#253546';
      pen.beginPath();pen.moveTo(0,h*i/5);pen.lineTo(w,h*i/5);pen.stroke();
    }
    for(const b of data.bends){
      const x=(b.apex-data.start)/far*w;
      if(x<0 || x>w)continue;
      pen.fillStyle='#ffffff16';pen.fillRect(x-2,0,4,h);
      pen.font='21px system-ui';pen.fillStyle='#99acbd';pen.fillText('T'+b.label,x+5,24);
    }
    function path(d,ghost) {
      if(!d)return;
      pen.lineJoin='round';pen.strokeStyle=ghost?'#ddedff':config.color;
      pen.setLineDash(ghost?[12,9]:[]);pen.lineWidth=ghost?3.5:5;
      pen.beginPath();
      let prev=null;
      for(const q of d.samples) {
        if(q.d>far+d.spacing)break;
        const x=q.d/far*w;
        if(k==='gear' && prev)pen.lineTo(x,y(prev[k]));
        pen.lineTo(x,y(q[k]));prev=q;
      }
      pen.stroke();pen.setLineDash([]);
    }
    path(data,false);path(ref,true);
    $('trace-panel').style.setProperty('--trace',config.color);
    position();
  }
  cursor.oninput=position;
  $('trace-channels').replaceChildren();
  for(const [k,{title}] of Object.entries(channels)){
    const b=document.createElement('button');
    b.textContent=title;b.dataset.channel=k;
    b.onclick=()=>draw(k);$('trace-channels').append(b);
  }
  draw('v');
  return at=>{
    selected=clamp(round(at-data.start),0,far);cursor.value=selected;position();
  };
}

export function showReview(session,ref,previous,pad) {
  const run=session.training,m=session.telemetry;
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
  const aided=m.autoTime>.1?'辅助制动 '+m.autoTime.toFixed(1)+' 秒':'自主制动';
  put('review-mode',aided+' · '+(session.gearbox==='auto'?'自动挡':'手动挡'));
  const seek=chart(m,ref,(focus??m.brakeAt??m.bends[0]?.apex??m.start+m.path*.5)-m.start,pad);
  const list=$('review-checks');list.replaceChildren();
  for(const r of rows){
    const row=document.createElement(r.at!=null?'button':'div');
    if(r.at!=null){
      row.title='查看此处数据';
      row.onclick=()=>{seek(r.at);$('trace-panel').scrollIntoView({block:'nearest'});};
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
  $('review-data').hidden=false;
  $('review-loading').hidden=true;
  return review;
}
