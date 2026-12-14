import {inputTester} from './controller.js';
import { PRESETS, aidLevels } from '../src/spec.js';
import { levels } from '../src/garage.js';
import { drivingAids, guides, qualityNames, cameraNames, padNames, saveProfile } from '../src/preferences.js';

const $=id=>document.getElementById(id);
const next=(values,current)=>values[(values.indexOf(current)+1)%values.length];
const labels=record=>v=>record[v];
const onOff=v=>v?'开':'关';
const percent=v=>Math.round(v*100)+'%';

export function preferences(input,profile,onChange) {
  const fields=[];
  let tab='driving';
  const tester=inputTester();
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
    const custom=Object.keys(profile.overrides).length>0;
    for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.mode===profile.mode);
    $('levelName').textContent=levels[profile.mode][0]+(custom?' · 自定义':'');
    $('levelNote').textContent=custom?'下方标记了手动调整的项目。重新选择等级可恢复该预设。':levels[profile.mode][1];
    for(const refresh of fields)refresh();
  }
  function commit(){
    input.configure(profile);
    $('settings-state').textContent=saveProfile(profile)?'已自动保存到此浏览器':'仅本次有效 · 浏览器未允许保存';
    update();onChange();
  }
  function switchTab(page) {
    if(tab!==page)tester.close();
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
  add('aids','brakeAid','braking','辅助制动',Object.keys(strength),labels(strength),'接近弯道时自动减速');
  add('aids','tractionAid','traction','牵引力控制',Object.keys(aidLevels),labels(aidLevels),'减少出弯给油时的空转');
  add('aids','stabilityAid','stability','防甩尾',Object.keys(aidLevels),labels(aidLevels),'帮助收住转动过快的车尾');
  add('aids','absAid','abs','防抱死 ABS',bool,onOff,'降低制动时的锁死风险');
  add('aids','gearChoice','gearbox','默认换挡',['auto','manual'],labels({auto:'自动',manual:'手动'}));
  add('aids','lineChoice','guide','动态赛车线',Object.keys(guides),labels(guides));
  add('aids','projectionChoice','projection','弯前投影',bool,onOff,'在前方显示刹车点和目标挡位');
  add('aids','wingChoice','drs','自动开翼 DRS',bool,onOff);
  add('aids','energyChoice','ers','自动用电 ERS',bool,onOff);
  add('pad-settings','control-response','response','操控响应',['smooth','direct'],labels({smooth:'顺滑',direct:'直接'}),'手柄、键盘和触屏的转向与踏板响应');
  add('pad-settings','steeringAid','steering','转向幅度',[1,1.1,1.2],percent);
  add('pad-settings','pad-center','deadzone','左摇杆死区',[.02,.05,.08,.12,.16],percent);
  add('pad-settings','pad-curve','steeringCurve','中心响应',[1,1.25,1.4,1.65,1.85],labels({1:'线性',1.25:'灵敏',1.4:'均衡',1.65:'细腻',1.85:'柔和'}));
  add('pad-settings','rumble','vibration','震动强度',[0,.35,.72,1],percent);
  add('pad-settings','show-controller','pad','手柄模型',Object.keys(padNames),labels(padNames),'教练示范时按 H 或十字键 ↑ 切换，自己开时隐藏');
  add('graphics-settings','quality','quality','画面采样',Object.keys(qualityNames),labels(qualityNames));
  add('graphics-settings','camera-pref','camera','默认视角',[0,1,2,3],labels(cameraNames),'驾驶时可切换，轻量模式仅支持俯视');
  add('graphics-settings','chase-pref','chase','追尾距离',['close','wide'],labels({close:'近景',wide:'远景'}),'仅影响追尾视角，远景保留原来的距离');
  add('graphics-settings','audio-pref','sound','赛车声音',bool,onOff);
  function keys(){
    const k=input.keys;
    $('control-map').replaceChildren();
    for(const [name,key] of [['加速 / 制动',k.gas+' / '+k.brake],['转向',k.steer],['降挡 / 升挡',k.down+' / '+k.up],
      ['开翼 / 超车',k.drs+' / '+k.boost],['视角 / 复位',k.camera+' / '+k.reset],['暂停',k.pause]]){
      const row=document.createElement('div');
      const keycap=document.createElement('kbd');
      keycap.textContent=key;
      row.append(name,keycap);$('control-map').append(row);
    }
  }
  function monitor(p){
    if(tab!=='controls')return;
    tester.update(input);
    const v=input.driver.visual;
    const text=v?'左摇杆 '+Math.round(100*v.x)+'%　转向输出 '+Math.round(-p.steer*100)+'%　LT '+percent(v.lt)+'　RT '+percent(v.rt):
      input.driver.unsupported?'未识别手柄布局，请切换为 XInput。':'连接手柄并按任意键，可查看输入。';
    if($('pad-monitor').textContent!==text)$('pad-monitor').textContent=text;
  }
  $('settings-state').textContent='适用于所有赛道和课程';
  update();switchTab('driving');keys();
  return {keys,monitor,leave:()=>tester.close()};
}
