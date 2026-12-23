import { CAR } from '../physics/spec.js';
import { roadRPM } from '../physics/powertrain.js';
import { atDistance } from './coach-data.js';

// Compare controls at the same track station, without shifting the two
// traces in time. A ref value is an observed coach event, never a best split.
const metres=x=>Math.round(x)+' m';
const kph=x=>Math.round(x*3.6)+' km/h';
const distance=(m,d)=>atDistance(m,d-m.start);
function nearest(rows,station,window,matching=()=>true){
  let best=null;
  for(const r of rows){
    const delta=Math.abs(r.at-station);
    if(delta<=window && matching(r) && (!best||delta<Math.abs(best.at-station)))best=r;
  }
  return best;
}
function comparable(m,r,at){
  return r && at>=r.start && at<=r.start+r.path+r.spacing*.5 &&
    !(m.resets??[]).some(d=>d<=at);
}
function turnAt(m,d){
  const b=m.bends.find(b=>d<b.apex+7);
  return b?'T'+b.label:'直道';
}
function timing(q,goal){
  const delta=q.at-goal;
  const tolerance=Math.max(4,.105*q.speed);
  return {delta,close:Math.abs(delta)<=tolerance,text:Math.abs(delta)<=tolerance?
    '时机接近示范':(delta<0?'早了 ':'晚了 ')+metres(Math.abs(delta))};
}
function mark(m,q,kind,title,body,options={}){
  return {at:q.at,hand:q.hand,sample:q.sample,label:turnAt(m,q.at),t:q.t,kind,title,body,...options};
}
function brakeAdvice(m,r,q,target,auto=false){
  const title=auto?'辅助制动':'开始制动';
  const offset=target?timing(q,target.at):null;
  let body=auto?'制动由辅助系统先触发，不能据此判断你的刹车时机。':
    target?'':'这段没有相应的示范刹车点。确认是否可以先松油门，避免多踩一脚。';
  if(target&&!auto){
    const gap=q.speed-target.speed;
    if(Math.abs(gap)>6){
      body=gap>0?'你到达刹车点时更快，先提早减速，为松刹留出余量。':
        '你的接近速度更低，先检查上一弯的出弯油门，再比较刹车点。';
    }else if(offset.close)body='保持这个参照物。入弯时逐渐减轻制动，把抓地力留给转向。';
    else body=offset.delta<0?'相近车速下，可稍晚开始制动。先把标记向弯口挪一点，观察最低弯速。':
      '下次把刹车点往前移。先在直线上建立制动力，再边转向边渐松。';
  }
  const delta=auto||!target?'':offset.text;
  return mark(m,q,'b',title+(delta?' · '+delta:''),body,{auto,target:target?.at,delta:offset?.delta,
    key:!auto?'LT':null,detail:kph(q.speed)+(target?'　/　示范 '+kph(target.speed):'')});
}
function downAdvice(m,r,q,target){
  const failed=['bottom','rejected','cancelled','expired'].includes(q.status);
  const caption=q.status==='bottom'?'已在 1 挡':failed?'降挡未接合':q.status==='waiting'?'降挡等待中':
    q.target+1+' → '+q.target+' 挡';
  const offset=target?timing(q,target.at):null;
  const v=target?distance(m,target.at):null;
  const safe=v?roadRPM(q.target,v.v/3.6,m.spec)<(m.spec??CAR).cutRPM-250:false;
  let body,timingText=offset?.text;
  if(q.status==='bottom') {
    body='已在最低挡，继续拨片不会提供更多发动机制动。';timingText='';
  }else if(q.status==='rejected'||q.status==='expired'||q.estimated>=(m.spec??CAR).cutRPM){
    body='这次按下时车速或后轮转速偏高。先刹到转速回落，再逐挡拨低。';
    if(!failed&&q.delay>.01)body+='变速箱等了 '+Math.round(q.delay*1000)+' ms 才接合。';
  }else if(q.status==='cancelled'){
    body='请求被之后的操作取消，或已超出可降挡数。等当前挡接合再拨。';
  }else if(q.status==='waiting'){
    body='本段结束时还在等待接合，不能用这次按键判断最终挡位。';
  }else if(!target){
    body='这段示范没有同一目标挡的降挡，先比较弯速和挡位。';
  }else if(offset.close){
    body='降挡与示范位置接近。让转速自然回落，避免急着再拨一次。';
  }else if(offset.delta<0){
    body='可以晚一点拨。先稳定刹车，让车速降下来，避免入弯前后轴突然减速。';
  }else if(!v||!safe){
    body='到示范位置时你的车速还偏高。先提前刹车，等转速允许再降挡。';
  }else body='到示范位置时转速已有余量，可稍早拨低一挡，转向前完成主要降挡。';
  return mark(m,q,'gear',caption+(timingText?' · '+timingText:''),body,{target:target?.at,delta:offset?.delta,key:'LB',
    detail:'按下 '+metres(q.at)+(q.engaged!=null?'　接合 '+metres(q.engaged)+'　'+Math.round(q.delay*1000)+' ms':'　'+kph(q.speed))});
}
function apexAdvice(m,r,b){
  const at=b.apex,own=distance(m,at),other=r?distance(r,at):null;
  const diff=other&&own?own.v-other.v:null;
  const missed=(b.error??0)*b.side;
  const title=Math.abs(missed)>.9?(missed<0?'离弯心较远':'切入偏多')+' · '+Math.abs(missed).toFixed(1)+' m':'弯心位置稳定';
  const body=b.peakSlip>7?'车尾滑动明显。先减小转向与重刹的重叠，再尝试提高弯速。':
    b.overlap>.15?'重刹和大转角重叠。开始转向后逐渐减小制动力。':
    missed<-.9?'视线提前移到弯心，检查入弯速度和开始打方向的位置。':
    missed>.9?'不要过早切入。给出口留路宽，回正方向时再加大油门。':
    diff!=null&&diff< -14?'走线稳定，但弯速偏低。下次少拖一点刹车，把车速带到弯心。':
    '看向出弯方向，跟着方向盘回正的节奏逐渐加油。';
  return mark(m,{at},'v',title,body,{label:'T'+b.label,
    detail:'弯心 '+Math.round(own?.v??b.apexSpeed*3.6)+' km/h'+(other?'　示范 '+Math.round(other.v)+' km/h':'')});
}

export function analyseEvents(m,r) {
  const events=[],used=new Set();
  const refStops=r?.brakes??[];
  // Compare paddle to paddle when the lesson actually uses manual shifts.
  // In an automatic demonstration the engagement is the only reference.
  const refDown=(r?.down??[]).map(q=>{
    const press=r.presses?.find(p=>p.status==='engaged'&&p.engaged===q.at&&p.target===q.gear);
    return press?{...q,at:press.at,manual:true}:q;
  });
  const fits=(q,v)=>!used.has(v) && turnAt(m,q.at)===turnAt(m,v.at) &&
    comparable(m,r,q.at) && comparable(m,r,v.at) && v.at>=m.start && v.at<=m.start+m.path;
  for(const q of m.brakes??[]){
    const assisted=nearest(m.autoStops??[],q.at,26,v=>v.at<=q.at);
    const target=assisted?null:nearest(refStops,q.at,185,v=>fits(q,v));
    if(target)used.add(target);
    const e=brakeAdvice(m,r,q,target);
    if(!comparable(m,r,q.at))e.body='这里没有可对齐的示范，保留你的刹车位置与踏板深度，不判断早晚。';
    if(assisted)Object.assign(e,{auto:true,title:'辅助制动后接管',body:'系统已经开始刹车，本次只显示你接管的位置。'});
    if(q.hand?.source==='coach')Object.assign(e,{auto:true,title:'教练制动',key:null,body:'这是教练控制的刹车点，可观察松刹与转向的衔接。'});
    events.push(e);
  }
  for(const q of m.autoStops??[]){
    if(nearest(m.brakes,q.at,18,v=>v.at<=q.at))continue;
    const target=nearest(refStops,q.at,145,v=>fits(q,v));
    if(target)used.add(target);
    events.push(brakeAdvice(m,r,q,target,true));
  }
  for(const q of m.presses??[]){
    const target=nearest(refDown,q.at,140,v=>v.gear===q.target&&fits(q,v));
    if(target&&q.status==='engaged')used.add(target);
    const e=downAdvice(m,r,q,target);
    if(!comparable(m,r,q.at)&&q.status==='engaged'&&q.estimated<(m.spec??CAR).cutRPM)e.body='这里没有可对齐的示范，仅显示拨片和接合位置。';
    events.push(e);
  }
  for(const q of m.down){
    if(q.manual)continue;
    const target=nearest(refDown,q.at,145,v=>v.gear===q.gear&&fits(q,v));
    if(target)used.add(target);
    events.push(mark(m,q,'gear','自动降至 '+q.gear+' 挡',
      '换挡由变速箱完成，不计作手动拨片。可在同一位置比较车速和转速。',{
        auto:true,target:target?.at,detail:kph(q.speed)+'　'+Math.round(q.rpm)+' rpm'}));
  }
  for(const q of refStops){
    if(used.has(q)||q.at<m.start||q.at+14>m.start+m.path||!comparable(m,r,q.at))continue;
    const own=distance(m,q.at);
    if(!own||own.v<q.speed*3.6-24||own.b>.12||own.auto)continue;
    events.push(mark(m,{at:q.at},'b','示范制动点 · 未检测到制动',
      '你到这里时还没有建立制动。留意距离牌，核对入弯时是否冲离目标线。',{target:q.at,detail:'示范 '+kph(q.speed)}));
  }
  for(const b of m.bends)if(b.apexSpeed!=null&&b.apex<=m.start+m.path)
    events.push(apexAdvice(m,comparable(m,r,b.apex)?r:null,b));
  for(const q of m.up)if(q.manual)
    events.push(mark(m,q,'gear','升至 '+q.gear+' 挡',q.rpm<(m.spec??CAR).shiftRPM-1800?
      '转速比较低。若没有打滑，可等转速灯接近亮满再拨高挡。':'保持油门，留意下一次升挡灯。',{key:'RB',detail:Math.round(q.rpm)+' rpm'}));
  if(!events.length){
    const q=m.samples.at(-1);
    events.push({at:m.start+(q?.d??0),kind:'v',title:'本段行驶记录',label:'起步',detail:'',
      body:'这一段还没有可比较的刹车或降挡动作。移动游标查看车速和踏板行程。'});
  }
  return events.sort((a,b)=>a.at-b.at);
}
