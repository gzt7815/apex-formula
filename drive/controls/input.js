import {GamepadDriver} from '../../src/controls/gamepad.js';
import {buttonSounds} from '../audio/buttons.js';

const keyboard={go:'Enter',back:'Esc',gas:'W',brake:'S',steer:'A / D',down:'Q',up:'E',drs:'X',boost:'Shift',camera:'C',reset:'R',audio:'M',pause:'Esc',gear:'G',line:'L'};
const xbox={go:'A',back:'B',gas:'RT',brake:'LT',steer:'左摇杆',down:'LB',up:'RB',drs:'A',boost:'B',camera:'X',reset:'Y',audio:'十字键 ←',pause:'Menu',gear:'View',line:'十字键 →'};
const sony={...xbox,go:'×',back:'○',gas:'R2',brake:'L2',down:'L1',up:'R1',drs:'×',boost:'○',camera:'□',reset:'△',pause:'Options',gear:'Share'};
export function devices() {
  const driver=new GamepadDriver();
  addEventListener('pagehide',()=>{
    driver.stopFeedback();
    driver.dualsense.disconnect();
  });
  // Resizing a desktop window must never turn it into a phone. A touch
  // laptop follows the active input, a handset stays mobile in landscape.
  const compact=matchMedia('(pointer:coarse) and (max-width:1024px), (pointer:coarse) and (max-height:560px)');
  const handset=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let pad=false,previous=null,lastTouch=false,keyboardDrive=false;
  const sounds=buttonSounds();
  const state={driver,keys:keyboard,active:false,touch:false,change:()=>{},cue:sounds.play};
  // A redraw can replace the whole driving view. Keep listening for a
  // release during that gap, without carrying steering, brakes or shifts.
  const gas=new Set();
  state.heldThrottle=keys=>[...gas].filter(code=>keys.has(code));
  state.restoreThrottle=(held,keys)=>{
    for(const code of held)if(gas.has(code))keys.add(code);
  };
  addEventListener('keyup',e=>gas.delete(e.code),true);
  addEventListener('blur',()=>gas.clear());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)gas.clear();});
  function select(usePad) {
    const ps=/dualshock|dualsense|playstation|054c|sony|^wireless controller/i.test(driver.model);
    const keys=usePad?(ps?sony:xbox):keyboard;
    const touch=!usePad&&(handset||!keyboardDrive&&(compact.matches||lastTouch));
    if(previous===keys&&state.touch===touch) return;
    state.touch=touch;
    previous=state.keys=keys;
    pad=state.active=usePad;
    document.body.dataset.controller=pad?'pad':'keys';
    state.change();
  }
  let menuPointer=null;
  addEventListener('keydown',e=>{
    menuPointer=null;
    if(e.isComposing||e.target.type==='text'||e.target.closest?.('#dispatch'))return;
    if(e.target.type==='range'&&e.code.startsWith('Arrow'))return;
    if(e.code==='KeyW'||e.code==='ArrowUp')gas.add(e.code);
    // An instrument shortcut must not interrupt held triggers or disable
    // the controller's surface feedback on the next physics update.
    if(pad&&!document.getElementById('hud')?.hidden&&
      ['KeyV','KeyJ','KeyI','KeyT','BracketLeft','BracketRight','KeyC','KeyL','KeyM','KeyB'].includes(e.code))return;
    if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyG','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))keyboardDrive=true;
    select(false);
  },true);
  function fromPointer(kind){
    lastTouch=kind==='touch';
    if(lastTouch||compact.matches)keyboardDrive=false;
    select(false);
  }
  addEventListener('pointerdown',e=>{
    menuPointer=null;
    if(e.target.closest('#dispatch'))return;
    if(pad&&e.pointerType==='mouse'&&e.target.closest('#race-pits,.tools'))return;
    // Tilt controls resize the pause sheet. The device label on the hub
    // also changes width, shifting the neighbouring music button. Do not
    // move either during a tap. Pedals and sliders still react on down.
    if(e.target.closest('#menu,#home button')){
      menuPointer=e.pointerType;
      return;
    }
    fromPointer(e.pointerType);
  },true);
  addEventListener('pointercancel',()=>{menuPointer=null;},true);
  addEventListener('click',e=>{
    const kind=menuPointer;
    menuPointer=null;
    if(kind&&e.detail&&e.target.closest('#menu,#home button'))fromPointer(kind);
  });
  compact.addEventListener('change',()=>{keyboardDrive=false;select(pad);});
  select(false);
  let lastX=0,lastY=0,lastLT=0,lastRT=0,lastRX=0,lastRY=0,unsupported=false;
  let held=0,heldMs=0,lastSample=0,screen=null;
  state.releaseMenu=()=>{
    held=heldMs=lastSample=0;
    screen=null;
    state.change=()=>{};
    // A menu may remount in the click's microtask, before that click can
    // bubble to window. Hand off the pointer before creating new controls.
    if(menuPointer)fromPointer(menuPointer);
    menuPointer=null;
  };
  state.poll=()=>{
    const p=driver.poll();
    const {x=0,y=0,rx=0,ry=0,lt=0,rt=0}=driver.visual??{};
    const moved=(v,last,d=.14)=>Math.abs(v)>d && Math.abs(v-last)>.003;
    if(!p.connected){
      held=0;screen=null;select(false);
    }else if(driver.edges || (driver.fresh && driver.buttons) ||
      moved(x,lastX)||moved(y,lastY)||moved(rx,lastRX)||moved(ry,lastRY)||
      moved(lt,lastLT,.045)||moved(rt,lastRT,.045))select(true);
    if(unsupported!==driver.unsupported){unsupported=driver.unsupported;state.change();}
    lastX=x;lastY=y;lastRX=rx;lastRY=ry;lastLT=lt;lastRT=rt;
    return p;
  };
  state.configure=profile=>{
    driver.configure(profile);
    sounds.setLevel(profile.buttons);
  };
  state.press=i=>!!(driver.edges & (1<<i));
  // Menus use the physical stick, independent of the steering curve. Latch
  // one axis, rearm near centre, and repeat only after a deliberate hold.
  function direction(now) {
    const dt=Math.max(0,Math.min(44,now-lastSample));
    lastSample=now;
    const v=driver.visual;
    const buttons=driver.buttons;
    const x=(buttons&1<<14)?-1:(buttons&1<<15)?1:v?.x??0;
    const y=(buttons&1<<12)?-1:(buttons&1<<13)?1:v?.y??0;
    const ax=Math.abs(x),ay=Math.abs(y);
    if(Math.max(ax,ay)<.29){held=0;return 0;}
    if(Math.max(ax,ay)<.52)return 0;
    const vertical=ay>ax || (ay===ax && Math.abs(held)!==1);
    const next=vertical?Math.sign(y)*2:Math.sign(x);
    if(held && Math.abs(held)!==Math.abs(next) && Math.abs(ax-ay)<.18)return 0;
    // A shader compilation or a slow GPU can delay polling. A pause in
    // samples is not evidence of a long press; require a sustained input.
    if(next!==held){held=next;heldMs=410;return held;}
    heldMs-=dt;
    if(heldMs>0)return 0;
    heldMs=148;
    return next;
  }
  state.arrow=(event,panel,primary)=>{
    const move={ArrowUp:-2,ArrowDown:2,ArrowLeft:-1,ArrowRight:1}[event.code];
    if(!move || event.target.type==='range' && Math.abs(move)===1)return;
    event.preventDefault();
    const options=[...panel.querySelectorAll('button,input[type="range"],input[type="text"]')].filter(el=>
      !el.disabled&&!el.closest('[inert],[hidden]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
    if(!options.length)return;
    const current=options.includes(document.activeElement)?document.activeElement:options.includes(primary)?primary:options[0];
    const target=neighbour(options,current,move);
    if(target!==document.activeElement)sounds.play('move');
    target.focus();
  };
  state.navigate=(panel,primary,cancel)=>{
    if(!pad||panel.hidden)return;
    const change=screen!==panel;
    if(change){screen=panel;held=0;}
    const move=direction(performance.now());
    // Browsers may first expose the device on a button press. The menu
    // accepts that confirm edge. Vehicle controls still require a release.
    const accept=state.press(0)||(driver.fresh && (driver.buttons&1) && panel.id==='home');
    if(state.press(1)){
      // The dispatch dialog already activates its own close button.
      if(cancel&&panel.id!=='dispatch'&&panel.dataset.page!=='hub')sounds.play('back');
      cancel?.();return;
    }
    const active=document.activeElement;
    if(!move&&!accept&&!change&&panel.contains(active)&&!active.closest('[inert],[hidden],:disabled'))return;
    const options=[...panel.querySelectorAll('button,input[type="range"],input[type="text"]')].filter(el=>
      !el.disabled&&!el.closest('[inert],[hidden]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
    if(!options.length)return;
    const current=options.includes(active)?active:options.includes(primary)?primary:options[0];
    const focus=el=>{
      el.focus({preventScroll:true});
      el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    };
    if(move && Math.abs(move)===1 && current.type==='range'){
      if(move>0)current.stepUp();else current.stepDown();
      current.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    if(move){
      const target=neighbour(options,current,move);
      if(target!==active)sounds.play('move');
      focus(target);
    }
    else if(current!==active)focus(current);
    if(accept && !move)current.click();
  };
  return state;
}

// Match the visible layout, including wrapped rows and scrolling lists.
// When moving outside a row, wrap within it before falling back to tab order.
function neighbour(options,current,move) {
  const vertical=Math.abs(move)===2,sign=Math.sign(move);
  if(current.closest('#home[data-page="hub"]')){
    const groups=[
      ['choose-car','drive-open','rank-open','race-open','academy-open','settings-open'],
      ['driver-open','news-open','event-open','community-open','films-open']
    ].map(ids=>ids.map(id=>options.find(el=>el.id===id)).filter(Boolean));
    const group=groups.findIndex(items=>items.includes(current));
    if(group>=0){
      const chain=groups[group],i=chain.indexOf(current);
      if(vertical)return chain[(i+sign+chain.length)%chain.length];
      const others=groups[1-group];
      return others[Math.min(i,others.length-1)]??current;
    }
  }
  if(current.closest('#home[data-page="drive"]')){
    const row=['launch','track-open','practice-car','aids-open','lesson-open'];
    const i=row.indexOf(current.id);
    if(i>=0&&vertical)return options.find(el=>el.id===row[(i+sign+row.length)%row.length])??current;
  }
  if(current.closest('#cars')&&!vertical){
    const row=options.filter(el=>el.closest('#cars'));
    return row[(row.indexOf(current)+sign+row.length)%row.length];
  }
  const box=el=>{
    const r=el.getBoundingClientRect();
    return vertical?{a:r.top+r.height/2,b:r.left+r.width/2,size:r.width/2,along:r.height/2}:
      {a:r.left+r.width/2,b:r.top+r.height/2,size:r.height/2,along:r.width/2};
  };
  const from=box(current);
  let best,score=Infinity,wrap,edge=Infinity;
  for(const el of options){
    if(el===current)continue;
    const pos=box(el);
    const distance=(pos.a-from.a)*sign;
    const side=Math.abs(pos.b-from.b);
    const gap=Math.max(0,side-from.size-pos.size);
    const aligned=side<from.size+pos.size-1;
    if(distance<=Math.min(pos.along,from.along)){
      if(aligned&&distance<edge){wrap=el;edge=distance;}
      continue;
    }
    const cost=distance+side*.46+gap*2.7+(aligned?0:42);
    if(cost<score){best=el;score=cost;}
  }
  return best??wrap??options[(options.indexOf(current)+sign+options.length)%options.length];
}
