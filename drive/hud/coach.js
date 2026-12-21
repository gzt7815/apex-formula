import {lessonAt,lessons,lessonNotes} from '../../src/instructor.js';

const $=id=>document.getElementById(id);
function write(id,text){
  const node=$(id);
  if(node.textContent!==text)node.textContent=text;
}
export function mountLessonUI(session,input,change) {
  let previous='',lastGear=1,gearTime=-1,gearFrom=1,hold=0,straightSince=null;
  $('lessonMenu').hidden=$('lessonHelp').hidden=!!session.challenge;
  const buttons=Object.entries(lessons).map(([id,label])=>{
    const b=document.createElement('button');
    b.textContent=label;b.dataset.lesson=id;
    b.onclick=()=>{if(id!==session.lesson&&!session.runIn?.automatic)change(id);};
    $('lessonMenu').append(b);
    return b;
  });
  return suppress=>{
    const {state:s,lesson,elapsed,started,pose:p}=session, k=input.keys;
    const demo=lesson==='demo',visible=lesson!=='free'&&!session.challenge&&!session.guided;
    if(previous!==lesson) {
      for(const b of buttons)b.setAttribute('aria-pressed',lesson===b.dataset.lesson);
      $('gearbox').disabled=demo;
      $('hud').dataset.lesson=lesson;
      previous=lesson;straightSince=null;
    }
    const handover=session.lastHandover;
    write('lessonHelp',handover?handover.reason+'接管 · 已切换至自主练习。'+lessonNotes[lesson]:lessonNotes[lesson]);
    if(lastGear!==s.gear){
      if(s.gear<lastGear){
        if(elapsed>gearTime || lastGear>=gearFrom)gearFrom=lastGear;
        gearTime=elapsed+.48;
      }else gearTime=-1;
      lastGear=s.gear;
    }
    if(!s.tick||session.guided){gearTime=-1;hold=0;}
    if(s.aids.stabilizing)hold=elapsed+.18;
    const tilt=Math.atan(p.cross||0)*180/Math.PI;
    const bank=Math.abs(tilt)>.45,shift=s.downQueue.length>0 || elapsed<gearTime;
    $('bank').toggleAttribute('hidden',!bank||!!session.guided);
    $('paddle').toggleAttribute('hidden',!shift||!!session.guided);
    $('stability').toggleAttribute('hidden',elapsed>=hold||!!session.guided);
    $('telemetry').classList.toggle('raised',elapsed<hold);
    if(bank)write('bank',(p.k*(p.cross||0)>.00003?'反倾 ':'横坡 ')+(tilt>0?'右低 ':'左低 ')+Math.abs(tilt).toFixed(1)+'°');
    if(shift)write('paddle',s.downQueue.length?'待降 '+s.downQueue.length+' 挡':gearFrom+' → '+s.gear+' 挡');
    $('coach').toggleAttribute('hidden',!visible||!!suppress);
    if(!visible)return false;
    const l=lessonAt(session);
    if(!l)return true;
    const {z,phase,gap,gear,ready,turn}=l;
    const corner=phase==='turn'?turn.label:z.turn;
    const manual=session.gearbox==='manual';
    const kmh=Math.round(z.speed*3.6);
    const inZone=phase==='release'||phase==='brake'||phase==='balance';
    const pad=input.active,touch=input.touch,tiltSteering=touch&&$('hud').dataset.tilt==='active';
    const steer=turn.side>0?(pad?'左摇杆向左':tiltSteering?'向左转动手机':touch?'点左转':'A 左转'):
      (pad?'左摇杆向右':tiltSteering?'向右转动手机':touch?'点右转':'D 右转');
    const gas=touch?'油门':k.gas,brake=touch?'刹车':k.brake;
    const lead=demo?(session.lap===1?'示范 · 起步圈':'示范 · 飞驰圈'):lesson==='follow'?'循线':'练习';
    let head='',tip='',badge='目标 '+gear+' 挡';
    if(!started){
      head=demo?'轻点 '+gas+' 观看示范':'按 '+gas+' 起步';
      tip=demo?'看刹车点和挡位变化，转向或制动接管':lessonNotes[lesson];
    }else if(phase==='prepare'){
      head='距刹车点 '+Math.ceil(gap/5)*5+' m';
      tip=s.speed*s.speed+10*gap<=(z.speed+3)**2?'当前车速较低，留意弯心和出口':'对准红色横线，直线制动  ·  弯速约 '+kmh+' km/h';
    }else if(phase==='brake'){
      head=demo?'直线制动':'刹车 '+brake+'  ·  稳住方向';
      tip='车速降下来后逐挡降到 '+gear+' 挡，留意转速';
    }else if(phase==='balance'){
      head='低于参考车速';
      tip='减轻制动，保持车身平衡  ·  弯速约 '+kmh+' km/h';
    }else if(phase==='release'){
      head='逐渐松刹车';
      tip=(session.assisted?'看弯心':'看弯心，'+steer)+'  ·  留出转向抓地力';
    }else if(phase==='turn'){
      head=(turn.side>0?'左弯':'右弯')+'  ·  看向出口';
      tip=session.assisted?'保持平顺，回正方向后再加大油门':steer+'，过弯心后逐渐回正';
      badge='保持平衡';
    }else{
      head='直道  ·  加速';
      tip=demo?'观察油门与挡位，注意下一个刹车点':'方向回正后渐进给油 '+gas+'，观察下一个刹车点';
      badge=Math.round(gap)+' m';
    }
    if(started && inZone && manual && ready && !s.downQueue.length){
      tip='按 '+(touch?'−':k.down)+' 降至 '+(s.gear-1)+' 挡  ·  每次一挡，避免超转';
    }else if(started && inZone && !manual && s.gear>gear && phase==='brake'){
      tip='自动逐挡降挡  ·  '+s.gear+' → '+gear+' 挡  ·  目标 '+kmh+' km/h';
    }
    if(started && inZone && s.downQueue.length)tip='等待转速降低，再接合下一挡';
    if(started && inZone && !manual && elapsed<gearTime)badge=gearFrom+' → '+s.gear+' 挡';
    const takeover=handover&&elapsed-handover.time<1.8;
    if(!started||phase!=='exit'||takeover)straightSince=null;
    else if(straightSince===null||elapsed<straightSince)straightSince=elapsed;
    $('coach').toggleAttribute('data-quiet',straightSince!==null&&elapsed-straightSince>1.15);
    if(started&&lesson==='coach'&&$('hud').hasAttribute('data-focus')){
      if(phase==='turn'){
        head=session.assisted?'看向出口':steer;
        badge='逐渐回正';
      }else if(phase==='prepare'&&s.speed*s.speed+10*gap<=(z.speed+3)**2){
        head='看向弯心';
        badge='保持车速';
      }else if(inZone&&manual&&ready&&!s.downQueue.length&&!session.projection){
        head=tip.split('  ·  ')[0];
      }
    }
    if(started&&lesson==='follow'){
      if(phase==='turn'){
        head=turn.side>0?'自动循线 · 左弯':'自动循线 · 右弯';
        tip='握稳方向，过弯心后逐渐给油。打方向会接管。';
      }else if(phase==='exit'){
        head='自动回正 · 加速';
        tip='保持油门，转向时切换为自主练习。';
      }else if(session.car.assists.braking==='full'){
        head=phase==='prepare'?head:phase==='release'?'自动松刹':'辅助制动';
        if(!manual)tip='保持油门，观察弯心和出弯位置。';
      }
    }
    if(takeover){
      head=handover.reason+'接管';
      tip='现在由你控制转向、油门和刹车。赛车不复位。';
    }
    write('course',lead+'  T'+corner);
    write('stage',head);write('lessonGear',badge);write('lessonHint',tip);
    const status=started?phase:'grid';
    if($('coach').dataset.phase!==status)$('coach').dataset.phase=status;
    $('approach').style.transform='scaleX('+(inZone?1:1-Math.min(1,gap/200))+')';
    return true;
  };
}


