import {inputTester} from './controller.js';
import {tiltFields} from './tilt.js';
import {stickDefaults,stickDeadzones,stickCurves,stickOutput} from '../src/gamepad.js';
import { PRESETS, aidLevels } from '../src/spec.js';
import { levels } from '../src/garage.js';
import { drivingAids, guides, qualityNames, motionNames, cameraNames, padNames, musicNames, saveProfile } from '../src/preferences.js';
import { muted } from './audio-session.js';

const $=id=>document.getElementById(id);
const next=(values,current)=>values[(values.indexOf(current)+1)%values.length];
const labels=record=>v=>record[v];
const onOff=v=>v?'开':'关';
const percent=v=>Math.round(v*100)+'%';

export function preferences(input,profile,onChange) {
  const fields=[];
  let previousMusic=profile.music==='off'?'soft':profile.music;
  let tab='driving';
  const tester=inputTester();
  const rumble=input.driver.rumble;
  const test=$('rumble-test'),report=$('rumble-state');
  const messages={
    disconnected:'连接手柄后，在游戏里按一下手柄按键。',
    layout:'未识别手柄布局，请切换到 XInput 模式后重连。',
    off:'震动已关闭。调高震动强度后可测试。',
    unsupported:'已识别按键，浏览器未提供震动。可尝试用 USB 连接并切换到 XInput。',
    ready:'点「测试震动」可按当前强度短震一次。',
    testing:'正在发送震动信号…',
    complete:'浏览器已完成指令。没震感时，请先充电并检查手柄自身的震动档位，再拔下接收器、用 USB 数据线直连。',
    sent:'已发送指令，浏览器未确认结果。',
    interrupted:'震动被中断，请回到游戏后重试。',
    failed:'浏览器拒绝了震动指令。请重连手柄或换用 Chrome / Edge 后重试。',
    timeout:'未收到浏览器回应。请保持窗口在前台，重连后再试。'
  };
  function showRumble(){
    const state=!profile.vibration?'off':input.driver.unsupported?'layout':rumble.status;
    if(state===report.dataset.state)return;
    report.dataset.state=state;
    report.textContent=messages[state];
    test.disabled=['disconnected','layout','unsupported','off'].includes(state);
    test.textContent=state==='testing'?'测试中…':'测试震动';
  }
  test.onclick=()=>{rumble.test(profile.vibration);showRumble();};
  const stopTest=()=>{if(report.dataset.state==='testing')input.driver.stopFeedback();};
  const events=new AbortController(),{signal}=events;
  addEventListener('blur',stopTest,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTest();},{signal});
  function add(parent,id,key,name,values,text,detail='') {
    const b=document.createElement('button');
    b.id=id;
    const group=parent==='aids' && Object.hasOwn(PRESETS.beginner,key);
    const value=()=>group?drivingAids(profile)[key]:profile[key];
    const caption=document.createElement('span');
    const status=document.createElement('b');
    caption.textContent=name;
    if(detail){
      const note=document.createElement('small');
      note.textContent=detail;
      caption.append(note);
    }
    b.append(caption,status);
    b.onclick=()=>{
      const v=next(values,value());
      if(group){
        if(PRESETS[profile.mode][key]===v)delete profile.overrides[key];
        else profile.overrides[key]=v;
      }else profile[key]=v;
      commit();
    };
    $(parent).append(b);
    fields.push(()=>{
      status.textContent=text(value());
      b.dataset.custom=String(group&&profile.overrides[key]!=null);
    });
  }
  function update(){
    for(const b of document.querySelectorAll('[data-show-ghost]')){
      b.setAttribute('aria-pressed',String(profile.ghost));
      b.querySelector('b').textContent=profile.ghost?'开':'关';
    }
    for(const b of document.querySelectorAll('[data-ghost-source]')){
      b.setAttribute('aria-pressed',String(profile.ghost&&profile.ghostSource===b.dataset.ghostSource));
    }
    const music=$('music'),enabled=profile.music!=='off'&&!muted;
    if(enabled)previousMusic=profile.music;
    music.setAttribute('aria-pressed',enabled);
    music.title=muted?'本次访问已静音':(enabled?'关闭':'开启')+'主页音乐'+(input.touch?'':' (M)');
    music.disabled=muted;
    const custom=Object.keys(profile.overrides).length>0;
    for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.mode===profile.mode);
    $('levelName').textContent=levels[profile.mode][0]+(custom?' · 自定义':'');
    const note=levels[profile.mode][1];
    $('levelNote').textContent=custom?'下方标记了手动调整的项目。重新选择等级可恢复该预设。':input.touch?
      note.replace('推摇杆或按方向键','转动手机或按屏幕方向键').replace('默认手动换挡','自动换挡'):note;
    for(const refresh of fields)refresh();
    $('stick-zone').style.width=percent(profile.deadzone);
    $('stick-default').disabled=profile.deadzone===stickDefaults.deadzone&&profile.steeringCurve===stickDefaults.steeringCurve;
    $('stick-default').textContent=$('stick-default').disabled?'已用推荐值':'恢复摇杆推荐值';
  }
  function showSaved(saved){
    $('settings-state').textContent=saved?'已自动保存到此浏览器':'仅本次有效 · 浏览器未允许保存';
  }
  function commit(){
    input.configure(profile);
    showSaved(saveProfile(profile));
    update();onChange();
  }
  for(const b of document.querySelectorAll('[data-show-ghost]'))b.onclick=()=>{
    profile.ghost=!profile.ghost;commit();
  };
  for(const b of document.querySelectorAll('[data-ghost-source]'))b.onclick=()=>{
    profile.ghost=true;profile.ghostSource=b.dataset.ghostSource;commit();
  };
  function switchTab(page) {
    if(tab!==page){tester.close();stopTest();}
    tab=page;
    for(const el of document.querySelectorAll('[data-pref]'))el.setAttribute('aria-pressed',el.dataset.pref===page);
    for(const p of document.querySelectorAll('[data-pref-page]'))p.hidden=p.dataset.prefPage!==page;
  }
  for(const b of document.querySelectorAll('[data-pref]'))b.onclick=()=>switchTab(b.dataset.pref);
  for(const [mode,[name]] of Object.entries(levels)){
    const b=document.createElement('button');
    b.dataset.mode=mode;b.textContent=name;
    b.onclick=()=>{
      profile.mode=mode;profile.overrides={};commit();
    };
    $('modes').append(b);
  }
  const bool=[false,true],strength={off:'关',medium:'中',full:'强'};
  add('aids','brakeAid','braking','辅助制动',Object.keys(strength),labels(strength),'入弯或追近同一车道的前车时减速');
  add('aids','tractionAid','traction','牵引力控制',Object.keys(aidLevels),labels(aidLevels),'减少出弯给油时的空转');
  add('aids','stabilityAid','stability','防甩尾',Object.keys(aidLevels),labels(aidLevels),'帮助收住转动过快的车尾');
  add('aids','absAid','abs','防抱死 ABS',bool,onOff,'降低制动时的锁死风险');
  add('aids','gearChoice','gearbox','默认换挡',['auto','manual'],labels({auto:'自动',manual:'手动'}));
  add('aids','lineChoice','guide','动态赛车线',Object.keys(guides),labels(guides));
  add('aids','projectionChoice','projection','弯前投影',bool,onOff,'在前方显示刹车点和目标挡位');
  add('aids','wingChoice','drs','自动开翼 / 直道模式',bool,onOff);
  add('aids','energyChoice','ers','自动释放电能',bool,onOff);
  add('pad-settings','control-response','response','操控响应',['smooth','direct'],labels({smooth:'顺滑',direct:'直接'}),'转向与踏板响应');
  add('pad-settings','steeringAid','steering','转向幅度',[1,1.1,1.2],percent);
  add('pad-settings','pad-center','deadzone','左摇杆死区',stickDeadzones,percent);
  add('pad-settings','pad-curve','steeringCurve','中心响应',Object.keys(stickCurves).map(Number),labels(stickCurves));
  $('stick-default').onclick=()=>{
    Object.assign(profile,stickDefaults);commit();
    $('pad-center').focus({preventScroll:true});
  };
  add('pad-settings','rumble','vibration','震动强度',[0,.35,.72,1],percent,'仅接地压过路肩或草地触发，短触地也会发出一次脉冲');
  $('rumble').addEventListener('click',()=>{stopTest();showRumble();});
  add('pad-settings','show-controller','pad','手柄模型',Object.keys(padNames),labels(padNames),'示范时按 H 或十字键 ↑ 切换');
  add('graphics-settings','quality','quality','画质',Object.keys(qualityNames),labels(qualityNames));
  const hints={
    auto:'以 60 FPS 为目标，按负载调整三维画面。仪表保持清晰，暂停可查看近期帧率。',
    native:'按屏幕像素绘制。高分屏如果掉帧，可用自适应。',
    fine:'以较高分辨率绘制，边缘更细腻，显卡负担较重。',
    fast:'优先稳帧。降低远车和后视镜细节，关闭多重采样，持续掉帧时再降低三维分辨率。'
  };
  fields.push(()=>{$('quality-note').textContent=hints[profile.quality];});
  add('graphics-settings','camera-pref','camera','默认视角',[0,1,2,3],labels(cameraNames),'驾驶时可切换，轻量模式仅支持俯视');
  add('graphics-settings','motion-pref','motion','动态模糊',Object.keys(motionNames),labels(motionNames),'高速时护栏和路肩拉出拖影，增强档延长轨迹，弯心与仪表保持清晰');
  add('graphics-settings','chase-pref','chase','追尾距离',['close','wide'],labels({close:'近景',wide:'远景'}),'行驶中保持所选距离，加减速和转弯时不变焦');
  add('graphics-settings','hud-pref','instruments','赛道信息',['focus','full'],
    labels({focus:'精简',full:'完整'}),'精简只显示圈数、计时与当前动作。完整保留分段、最佳圈、投影引线和讲解');
  add('graphics-settings','ghost-pref','ghost','幽灵车',bool,onOff,'排位和练习分别记住本机最快有效圈，行驶中按 J 或十字键 ↓ 切换。');
  add('graphics-settings','ghost-source-pref','ghostSource','对比车手',['personal','coach'],v=>v==='coach'?'教练':'个人最佳','教练使用同一车型和起步调校。左上角显示同一位置的时间差、车速差和制动提示。');
  add('graphics-settings','status-pref','carStatus','实时赛车状态',bool,onOff,'查看四轮胎温、磨耗、动力与损伤，行驶中按 V 或十字键 ↑ 切换');
  const quietNote=muted?'本次访问已静音，设置下次生效':'';
  add('graphics-settings','audio-pref','sound','赛车声音',bool,onOff,quietNote);
  add('graphics-settings','music-pref','music','主页音乐',Object.keys(musicNames),labels(musicNames),quietNote);
  $('music').onclick=()=>{
    profile.music=profile.music==='off'?previousMusic:'off';
    commit();
  };
  function keys(){
    const k=input.keys;
    const previous=$('controls-tab').hidden;
    $('settings-title').textContent=input.touch?'手机版设置':'电脑版设置';
    $('tilt-tab').hidden=!input.touch;
    $('controls-tab').hidden=input.touch;
    if(!input.touch&&tab==='tilt'||input.touch&&tab==='controls')switchTab('driving');
    if(previous!==input.touch){
      $(input.touch?'touch-settings':'pad-settings').prepend($('control-response'),$('steeringAid'));
      document.querySelector(input.touch?'[data-pref-page="tilt"]':'[data-pref-page="controls"]').append($('control-map'));
      update();
    }
    $('driving-note').textContent=input.touch?'手机根据车速自动换挡，升降挡专项教程除外。':'三种模式共用。拨片接管只影响本次驾驶。';
    $('gearChoice').hidden=$('hud-pref').hidden=input.touch;
    $('control-map').replaceChildren();
    const bindings=input.touch?
      [['转向','体感 / 屏幕方向键'],['刹车','左手'],['油门','右手'],['换挡','随车速自动'],['开翼 / 超车','开翼 / 电能'],['预约进站','进站按钮']]:
      [['加速 / 制动',k.gas+' / '+k.brake],['转向',k.steer],['降挡 / 升挡',k.down+' / '+k.up],
       ['开翼 / 超车',k.drs+' / '+k.boost],['视角 / 复位',k.camera+' / '+k.reset],['暂停',k.pause]];
    if(!input.touch)bindings.push(['预约 / 取消进站',input.active?'按右摇杆 R3':'I'],['圈数 / 胎型',input.active?'右摇杆 ↔ / ↕':'[ ] / T'],
      ['赛车状态 / 幽灵车',input.active?'十字键 ↑ / ↓':'V / J']);
    for(const [name,key] of bindings){
      const row=document.createElement('div');
      const keycap=document.createElement('kbd');
      keycap.textContent=key;
      row.append(name,keycap);$('control-map').append(row);
    }
  }
  function monitor(p){
    if(tab!=='controls')return;
    showRumble();
    tester.update(input);
    const v=input.driver.visual;
    const raw=v?v.x:.25,output=v?-p.steer:stickOutput(raw,profile);
    const put=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
    const position=x=>50+x*50+'%';
    const describe=x=>!x?'0%':(x<0?'← ':'→ ')+(Math.abs(x)<.005?'<1%':percent(Math.abs(x)));
    put('stick-status',v?(Math.abs(raw)<=profile.deadzone?'死区内 · 无转向输入':'左摇杆 · 实时'):'示例 · 向右轻推 25%');
    put('stick-input',describe(raw));put('stick-output',describe(output));
    $('stick-raw').style.left=position(raw);
    $('stick-filtered').style.left=position(Math.min(0,output));
    $('stick-filtered').style.width=50*Math.abs(output)+'%';
    put('stick-hint',v?'橙色区域为死区。松手仍有输入时，调大死区。轻推转向太快时，调柔中心响应。':
      input.driver.unsupported?'未识别手柄布局，请切换为 XInput。':'连接手柄并按任意键，查看实际推量和死区过滤后的转向输入。');
  }
  $('settings-state').textContent='适用于所有赛道和课程';
  tiltFields($('home-tilt'),profile,showSaved);
  update();switchTab('driving');keys();
  const leave=()=>{tester.close();stopTest();};
  return {keys,monitor,leave,dispose(){events.abort();leave();}};
}
