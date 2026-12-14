import {GamepadDriver} from '../src/gamepad.js';

const keyboard={go:'Enter',back:'Esc',gas:'W',brake:'S',steer:'A / D',down:'Q',up:'E',drs:'X',boost:'Shift',camera:'C',reset:'R',audio:'M',pause:'Esc',gear:'G',line:'L'};
const xbox={go:'A',back:'B',gas:'RT',brake:'LT',steer:'左摇杆',down:'LB',up:'RB',drs:'A',boost:'B',camera:'X',reset:'Y',audio:'十字键 ←',pause:'Menu',gear:'View',line:'十字键 →'};
const sony={...xbox,go:'×',back:'○',gas:'R2',brake:'L2',down:'L1',up:'R1',drs:'×',boost:'○',camera:'□',reset:'△',pause:'Options',gear:'Share'};
export function devices() {
  const driver=new GamepadDriver();
  let pad=false,previous=null;
  const state={driver,keys:keyboard,active:false,change:()=>{}};
  function select(usePad) {
    const ps=/dualshock|dualsense|playstation|054c|sony|^wireless controller/i.test(driver.model);
    const keys=usePad?(ps?sony:xbox):keyboard;
    if(previous===keys) return;
    previous=state.keys=keys;
    pad=state.active=usePad;
    document.body.dataset.controller=pad?'pad':'keys';
    state.change();
  }
  addEventListener('keydown',()=>select(false),true);
  addEventListener('pointerdown',()=>select(false),true);
  select(false);
  let oldAxis=0;
  state.poll=()=>{
    const p=driver.poll();
    const activity=Math.abs(p.steer)+p.throttle+p.brake;
    if(!p.connected) select(false);
    else if(driver.edges || (activity>.06 && Math.abs(oldAxis-activity)>.003)) select(true);
    oldAxis=activity;
    return p;
  };
  state.press=i=>!!(driver.edges & (1<<i));
  state.navigate=(panel,primary,cancel)=>{
    const buttons=Array.from(panel.querySelectorAll('button')).filter(el=>el.offsetWidth && !el.disabled && !el.closest('[inert]'));
    if(!buttons.length) return;
    const current=buttons.includes(document.activeElement)?document.activeElement:primary;
    if(state.press(1)){cancel?.();return;}
    if(state.press(0)){current.click();return;}
    const step=state.press(12)||state.press(14)?-1:state.press(13)||state.press(15)?1:0;
    if(step) buttons[(buttons.indexOf(current)+step+buttons.length)%buttons.length].focus();
  };
  return state;
}
