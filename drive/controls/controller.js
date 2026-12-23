import {activeButtons,stickText,ButtonTrail,emptyPad,showingDemo,showController,controlFrame} from '../../src/controls/control-trace.js';
import {dualSenseProduct} from '../../src/controls/dualsense.js';
import {zoneForce} from '../../src/controls/dualsense-report.js';

const $=id=>document.getElementById(id);
const put=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
const pct=v=>Math.round(v*100)+'%';
function pedalChart(host,profile){
  host.classList.add('pedal-chart');
  host.innerHTML='<div><b>基础阻力</b><span>L2 刹车</span><span>R2 油门</span></div>'+
    '<div class="zones" aria-hidden="true">'+'<i><i></i><i></i></i>'.repeat(10)+'</div>'+
    '<div><span>松开</span><span>扳机行程</span><span>压到底</span></div>';
  const zones=[...host.querySelector('.zones').children];
  let previous='';
  return v=>{
    const settings=profile.brakeForce+'/'+profile.throttleForce;
    for(const [i,zone] of zones.entries()){
      for(const [side,key] of ['brakeForce','throttleForce'].entries()){
        const bar=zone.children[side];
        if(previous!==settings)bar.style.height=pct(zoneForce(key,i,profile[key])/8);
        const travel=side?v.rt:v.lt;
        bar.classList.toggle('pressed',travel>0&&Math.min(9,Math.floor(travel*10))===i);
      }
    }
    previous=settings;
  };
}

function make(parent,driver,profile){
  const el=document.createElement('aside');
  el.className='controller';el.setAttribute('aria-label','手柄操作');
  el.innerHTML='<div class="ctrl-title"><b></b><span></span></div>'+
    '<div class="triggers"><div class="ctrl-lt"><b>LT</b><i></i><span>0%</span></div>'+
    '<div class="ctrl-rt"><b>RT</b><i></i><span>0%</span></div></div>'+
    '<div class="shoulders"><span>LB 降挡</span><span>RB 升挡</span></div>'+
    '<div class="handset"></div><div class="sticks"><span></span><span></span></div>';
  parent.append(el);
  const find=css=>el.querySelector(css),title=find('.ctrl-title b'),buttons=find('.ctrl-title span');
  const bars=['.ctrl-lt','.ctrl-rt'].map(css=>[find(css+' i'),find(css+' span')]);
  const shoulders=[...el.querySelectorAll('.shoulders span')];
  const sticks=[...el.querySelectorAll('.sticks span')];
  let model,current,destroyed=false;
  const chart=profile&&pedalChart(find('.handset'),profile);
  if(!chart)import('../../model/controller.js').then(({gameSirModel})=>{
    if(destroyed)return;
    model=gameSirModel(find('.handset'));
    if(current)model.draw(current);
  }).catch(e=>console.warn('手柄模型未能加载，操作读数仍然可用',e));
  let before='';
  function show(v=emptyPad,label){
    const sony=!!dualSenseProduct(driver.model);
    const key=[sony,v.buttons,v.source,label,profile?.brakeForce,profile?.throttleForce,
      ...[v.x,v.y,v.rx,v.ry,v.lt,v.rt].map(n=>Math.round(n*100))].join('/');
    if(key===before)return;
    before=key;
    el.dataset.input=v.source;
    put(title,label??(v.source==='pad'?'手柄输入':v.source==='coach'?'教练操作':'按键映射'));
    put(buttons,activeButtons(v,sony));
    put(find('.ctrl-lt b'),sony?'L2':'LT');put(find('.ctrl-rt b'),sony?'R2':'RT');
    put(shoulders[0],sony?'L1 降挡':'LB 降挡');put(shoulders[1],sony?'R1 升挡':'RB 升挡');
    const pedals=[v.lt,v.rt];
    for(let i=0;i<2;i++){
      const p=pct(pedals[i]);
      put(bars[i][1],p);bars[i][0].style.setProperty('--amount',p);
      shoulders[i].classList.toggle('lit',!!(v.buttons&(1<<(i+4))));
    }
    put(sticks[0],'L '+stickText(v.x,v.y));
    put(sticks[1],'R '+stickText(v.rx,v.ry));
    current=v;model?.draw(v);chart?.(v);
  }
  return {el,show,destroy(){destroyed=true;model?.destroy();el.remove();}};
}

export function liveController(session,profile,blocked,driver) {
  const dock=$('driver-pad'),trail=new ButtonTrail();
  let widget=null,last=0,demoOverride=null,review=false,reviewVisible=profile.pad!=='off';
  const where=target=>{
    if(!widget)widget=make(target,driver);
    else if(widget.el.parentNode!==target)target.append(widget.el);
  };
  function live(force=false){
    const show=!review&&!blocked()&&showController(profile.pad,session,demoOverride);
    if(dock.hidden===show)dock.hidden=!show;
    if(!show)return;
    const now=performance.now();
    if(!force && now-last<30)return;
    last=now;
    where(dock);
    // A paused mode switch can leave one frame of player inputs in the
    // recorder. Wait for the first coach sample before animating the pad.
    const sample=session.lastCommand;
    const v={...(sample.source==='coach'?sample:emptyPad),source:'coach'};
    v.buttons|=trail.visible(now);
    if(sample.source==='coach' && session.elapsed-session.autoShiftTime<.17)
      v.buttons|=session.autoShiftUp?32:16;
    widget.show(v);
  }
  return {
    live,
    dispose(){widget?.destroy();widget=null;},
    remember(bits){if(bits)trail.remember(bits,performance.now());},
    reset(){trail.reset();last=0;dock.hidden=true;},
    toggle(){
      if(review)return reviewVisible=!reviewVisible;
      if(blocked()||!showingDemo(session))return null;
      demoOverride=!showController(profile.pad,session,demoOverride);
      live(true);return demoOverride;
    },
    hideForReport(){review=true;dock.hidden=true;},
    resume(){review=false;const report=$('review-pad');if(report)report.hidden=true;live(true);},
    get reviewVisible(){return reviewVisible;},
    replay(v,label){
      const report=$('review-pad');
      report.hidden=!reviewVisible||!v;
      if(report.hidden)return;
      where(report);widget.show(v,label);
    }
  };
}

// Settings have their own short-lived test view and never take over a race.
export function inputTester(profile){
  let widget,adaptive;
  return {
    update(input){
      if(adaptive!==input.driver.dualsense.ready){
        adaptive=input.driver.dualsense.ready;
        widget?.destroy();widget=null;
      }
      widget??=make($('pad-preview'),input.driver,adaptive?profile:null);
      const frame=input.driver.visual?controlFrame({hardware:input.driver.visual}):emptyPad;
      widget.show(frame,input.driver.visual?'实时输入':'手柄预览');
    },
    close(){if(widget){widget.destroy();widget=null;}}
  };
}
