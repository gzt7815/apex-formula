import {gameSirModel} from '../model/controller.js';
import {activeButtons,stickText,ButtonTrail,emptyPad,showController,controlFrame} from '../src/control-trace.js';

const $=id=>document.getElementById(id);
const put=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
const pct=v=>Math.round(v*100)+'%';
function make(parent){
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
  const model=gameSirModel(find('.handset'));
  let before='';
  function show(v=emptyPad,label){
    const key=[v.buttons,v.source,label,...[v.x,v.y,v.rx,v.ry,v.lt,v.rt].map(n=>Math.round(n*100))].join('/');
    if(key===before)return;
    before=key;
    el.dataset.input=v.source;
    put(title,label??(v.source==='pad'?'手柄输入':v.source==='coach'?'教练操作':'按键映射'));
    put(buttons,activeButtons(v));
    const pedals=[v.lt,v.rt];
    for(let i=0;i<2;i++){
      const p=pct(pedals[i]);
      put(bars[i][1],p);bars[i][0].style.setProperty('--amount',p);
      shoulders[i].classList.toggle('lit',!!(v.buttons&(1<<(i+4))));
    }
    put(sticks[0],'L '+stickText(v.x,v.y));
    put(sticks[1],'R '+stickText(v.rx,v.ry));
    model.draw(v);
  }
  return {el,show,destroy(){model.destroy();el.remove();}};
}

export function liveController(input,session,profile) {
  const dock=$('driver-pad'),trail=new ButtonTrail();
  let widget=null,last=0,override=null,review=false;
  const active=()=>override??showController(profile.pad,!!session.training||session.lesson!=='free',input.active);
  const where=target=>{
    if(!widget)widget=make(target);
    else if(widget.el.parentNode!==target)target.append(widget.el);
  };
  function live(force=false){
    if(review)return;
    const show=active();dock.hidden=!show;
    if(!show)return;
    const now=performance.now();
    if(!force && now-last<30)return;
    last=now;
    where(dock);
    const coach=session.demonstrating||session.lesson==='demo';
    const v=coach?{...session.lastCommand,source:'coach'}:input.active&&input.driver.visual?
      controlFrame({hardware:input.driver.visual}):{...session.lastCommand};
    v.buttons|=trail.visible(now);
    // A coach may use the automatic gearbox. Indicate its on-track
    // shifts separately from any physical paddle press made by the player.
    if(coach && session.elapsed-session.autoShiftTime<.17)
      v.buttons|=session.autoShiftUp?32:16;
    widget.show(v);
  }
  return {
    live,
    remember(bits){if(bits)trail.remember(bits,performance.now());},
    reset(){trail.reset();last=0;},
    toggle(){override=!active();live(true);return active();},
    hideForReport(){review=true;dock.hidden=true;},
    resume(){review=false;live(true);},
    get reviewVisible(){return override??profile.pad!=='off';},
    replay(v,label){
      const parent=$('review-pad');
      parent.hidden=override===false || (override==null && profile.pad==='off') || !v;
      if(parent.hidden)return;
      where(parent);widget.show(v,label);
    }
  };
}

// Settings have their own short-lived test view and never take over a race.
export function inputTester(){
  let widget;
  return {
    update(input){
      widget??=make($('pad-preview'));
      const frame=input.driver.visual?controlFrame({hardware:input.driver.visual}):emptyPad;
      widget.show(frame,input.driver.visual?'实时输入':'手柄预览');
    },
    close(){if(widget){widget.destroy();widget=null;}}
  };
}
