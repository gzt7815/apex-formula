import * as T from 'three';
import {texture} from '../model/parts/studio.js';
import {lessonAt,lessonZones,lessons,lessonNotes} from '../src/instructor.js';
import {wrap} from '../src/circuit.js';

const $=id=>document.getElementById(id);
function write(id,text){
  const node=$(id);
  if(node.textContent!==text)node.textContent=text;
}
export function mountLessonUI(session,input,change) {
  let previous='',lastGear=1,gearTime=-1,gearFrom=1,hold=0;
  $('lessonMenu').hidden=$('lessonHelp').hidden=!!session.challenge;
  const buttons=Object.entries(lessons).map(([id,label])=>{
    const b=document.createElement('button');
    b.textContent=label;b.dataset.lesson=id;
    b.onclick=()=>{if(id!==session.lesson)change(id);};
    $('lessonMenu').append(b);
    return b;
  });
  return ()=>{
    const {state:s,lesson,elapsed,started,pose:p}=session, k=input.keys;
    const demo=lesson==='demo',visible=lesson!=='free'&&!session.challenge;
    if(previous!==lesson) {
      for(const b of buttons)b.setAttribute('aria-pressed',lesson===b.dataset.lesson);
      for(const b of document.querySelectorAll('#modes button,#gearbox,#brakeAid,#stabilityAid,#absAid,#tractionAid'))b.disabled=demo ||
        (b.id==='gearbox' && !!session.challenge?.manual) || (b.id==='brakeAid' && session.challenge?.group==='controls');
      $('lineAid').disabled=session.assisted;
      if(session.challenge?.id==='brake'||session.challenge?.group==='controls')$('brakeAid').disabled=true;
      $('hud').dataset.lesson=lesson;
      previous=lesson;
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
    if(!s.tick){gearTime=-1;hold=0;}
    if(s.aids.stabilizing)hold=elapsed+.18;
    const tilt=Math.atan(p.cross||0)*180/Math.PI;
    const bank=Math.abs(tilt)>.45,shift=s.downQueue.length>0 || elapsed<gearTime;
    $('bank').hidden=!bank;
    $('paddle').hidden=!shift;
    $('stability').hidden=elapsed>=hold;
    $('telemetry').classList.toggle('raised',elapsed<hold);
    if(bank)write('bank',(p.k*(p.cross||0)>.00003?'反倾 ':'横坡 ')+(tilt>0?'右低 ':'左低 ')+Math.abs(tilt).toFixed(1)+'°');
    if(shift)write('paddle',s.downQueue.length?'待降 '+s.downQueue.length+' 挡':gearFrom+' → '+s.gear+' 挡');
    $('coach').hidden=!visible;
    if(!visible)return;
    $('call').hidden=true;
    const l=lessonAt(session);
    if(!l)return;
    const {z,phase,gap,gear,ready,turn}=l;
    const corner=phase==='turn'?turn.label:z.turn;
    const manual=session.gearbox==='manual';
    const kmh=Math.round(z.speed*3.6);
    const inZone=phase==='release'||phase==='brake'||phase==='balance';
    const pad=input.active,touch=!pad && matchMedia('(pointer:coarse)').matches;
    const steer=turn.side>0?(pad?'左摇杆向左':touch?'点左转':'A 左转'):(pad?'左摇杆向右':touch?'点右转':'D 右转');
    const gas=touch?'油门':k.gas,brake=touch?'制动':k.brake;
    const lead=demo?'示范':lesson==='follow'?'循线':'练习';
    let head='',tip='',badge='目标 '+gear+' 挡';
    if(!started){
      head=demo?'轻点 '+gas+' 观看示范':'按 '+gas+' 起步';
      tip=demo?'看红色刹车点和挡位变化，转向或制动接管':lessonNotes[lesson];
    }else if(phase==='prepare'){
      head='距刹车点 '+Math.ceil(gap/5)*5+' m';
      tip='对准红色横线，直线制动  ·  弯速约 '+kmh+' km/h';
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
    if(handover&&elapsed-handover.time<1.8){
      head=handover.reason+'接管';
      tip='现在由你控制转向、油门和刹车。赛车不复位。';
    }
    write('course',lead+'  T'+corner);
    write('stage',head);write('lessonGear',badge);write('lessonHint',tip);
    $('coach').dataset.phase=started?phase:'grid';
    $('approach').style.transform='scaleX('+(inZone?1:1-Math.min(1,gap/200))+')';
  };
}

// Only one upcoming braking board is shown at a time. The lateral stripe
// shares the physical surface and width of the track at the marker.
export function mountBoards(scene){
  const atlas=texture(512,160,(g,w,h)=>{
    g.fillStyle='#ed3b32';g.fillRect(0,0,w,h);
    g.strokeStyle='#ffffff';g.lineWidth=8;g.strokeRect(6,6,w-12,h-12);
    g.fillStyle='#fff';g.font='bold 85px system-ui';g.textAlign='center';g.textBaseline='middle';
    g.fillText('刹车点',w/2,h/2-3);
  });
  const sign=new T.Sprite(new T.SpriteMaterial({map:atlas,toneMapped:false,depthWrite:false}));
  sign.scale.set(4.5,1.41,1);
  const group=new T.Group();
  const stripes=['#ff3027','#fff6e7','#ff3027'].map((color,i)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(1,i===1?.25:.58),
      new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false,transparent:true,opacity:.87,depthWrite:false}));
    mesh.rotation.x=-Math.PI/2;mesh.rotation.z=Math.PI/2;
    mesh.position.x=(i-1)*.44;
    group.add(mesh);return mesh;
  });
  scene.add(group,sign);
  return game=>{
    group.visible=sign.visible=false;
    if(game.lesson==='free')return;
    const {track,pose}=game;
    const zones=lessonZones(game);
    const zone=zones.find(z=>wrap(z.start-pose.d+8,track.length)<245);
    if(!zone)return;
    const q=track.at(zone.start),edge=track.halfWidth(q.d);
    const b=track.at(q.d,-zone.side*(edge+1.8));
    group.position.set(q.x,q.z+.045,-q.y);
    group.rotation.set(Math.atan(q.cross||0),q.heading,Math.atan(q.slope),'YZX');
    for(const stripe of stripes)stripe.scale.x=2*edge-.4;
    sign.position.set(b.x,b.z+2.4,-b.y);
    group.visible=sign.visible=true;
  };
}
