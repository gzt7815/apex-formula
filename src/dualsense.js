import {effects,outputReport,packet} from './dualsense-report.js';

const sony=0x054c,neutral=effects();
function webHid(){
  try{return globalThis.navigator?.hid;}catch{return null;}
}
export function dualSenseProduct(id=''){
  if(/054c\b/i.test(id)){
    if(/\b0ce6\b/i.test(id))return 0x0ce6;
    if(/\b0df2\b/i.test(id))return 0x0df2;
    return 0;
  }
  return /DualSense/i.test(id)?(/Edge/i.test(id)?0x0df2:0x0ce6):0;
}

// A slow transport must not accumulate a lap's worth of stale effects.
// Keep one write in flight and one latest frame. A stop invalidates that
// frame and a closing connection always finishes with the release report.
class Link {
  sequence=0;
  last=neutral;
  constructor(device,report,failed){
    this.device=device;
    this.report=report;
    this.failed=failed;
  }
  async write(frame){
    const {device,report}=this;
    const data=packet(frame,report,this.sequence++);
    let timer;
    try{
      await Promise.race([device.sendReport(report.id,data),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('HID timeout')),750);
      })]);
    }finally{clearTimeout(timer);}
  }
  async send(frame){
    if(this.closing)return;
    this.pending=frame;
    if(this.busy)return;
    this.busy=true;
    try{
      while(this.pending){
        const next=this.pending;
        this.pending=null;
        if(next.every((v,i)=>v===this.last[i]))continue;
        await this.write(next);
        this.last=next;
      }
    }catch{
      this.closing=true;
      this.failed();
      try{await this.write(neutral);}catch{ /* Device may be gone. */ }
    }finally{
      this.busy=false;
      if(this.closing)await close(this.device);
    }
  }
  close(){
    if(this.closing)return;
    this.closing=true;
    if(this.busy)this.pending=neutral;
    else if(this.last===neutral)close(this.device);
    else this.write(neutral).catch(()=>{}).then(()=>close(this.device));
  }
}

async function close(device){
  try{if(device?.opened)await device.close();}catch{ /* Disconnected. */ }
}

// Gamepad remains the sole input source. A WebHID grant is scoped to the
// selected physical controller and this page, never a stored preference.
export class DualSense {
  #link;
  #attempt=0;
  #timer;
  #disconnect;
  #product=0;
  #status='idle';
  get ready(){return !!this.#link;}
  get transport(){return this.#link?.report.name;}
  get status(){
    if(!webHid()?.requestDevice)return 'unsupported';
    if(!this.#product)return 'noPad';
    if(this.#product<0)return 'multiple';
    return this.#status;
  }
  bind(product,changed){
    if(!changed&&this.#product===product)return;
    this.disconnect();
    this.#product=product;
  }
  async connect(){
    const hid=webHid();
    if(this.ready||this.#status==='connecting'||this.#product<=0||!hid?.requestDevice)return false;
    const attempt=++this.#attempt;
    const productId=this.#product;
    this.#status='connecting';
    let device;
    try{
      [device]=await hid.requestDevice({filters:[{vendorId:sony,productId,usagePage:1,usage:5}]});
      if(attempt!==this.#attempt)return false;
      if(!device){this.#status='cancelled';return false;}
      const report=outputReport(device);
      if(!report||device.vendorId!==sony||device.productId!==productId||device.opened){
        this.#status='incompatible';return false;
      }
      await device.open();
      if(attempt!==this.#attempt){await close(device);return false;}
      const link=new Link(device,report,()=>{
        if(this.#link===link)this.disconnect('failed');
      });
      // Establish output capability without applying any force.
      await link.write(neutral);
      if(attempt!==this.#attempt){await close(device);return false;}
      const gone=e=>{if(e.device===device)this.disconnect('lost');};
      hid.addEventListener('disconnect',gone);
      this.#disconnect=()=>hid.removeEventListener('disconnect',gone);
      this.#link=link;
      this.#status='ready';
      return true;
    }catch(error){
      if(attempt===this.#attempt)this.#status=['NotAllowedError','SecurityError'].includes(error?.name)?'denied':'failed';
      await close(device);
      return false;
    }
  }
  drive(frame){
    if(!this.ready)return;
    if(globalThis.document?.hidden){this.stop();return;}
    this.#status='ready';
    this.#link.send(effects(frame));
    // Unlike Gamepad effects, HID output has no duration field.
    clearTimeout(this.#timer);
    this.#timer=setTimeout(()=>this.stop(),500);
  }
  test(key,gain){
    if(!this.ready||!gain||globalThis.document?.hidden)return;
    this.stop();
    this.#status=key;
    const motors=key==='vibration';
    this.#link.send(effects(motors?{strong:gain,weak:.84*gain}:{[key]:gain}));
    this.#timer=setTimeout(()=>this.stop(),motors?440:2500);
  }
  stop(){
    if(this.#timer==null)return;
    clearTimeout(this.#timer);
    this.#timer=null;
    if(this.ready){
      this.#link.send(neutral);
      this.#status='ready';
    }
  }
  disconnect(status='idle'){
    ++this.#attempt;
    clearTimeout(this.#timer);
    this.#timer=null;
    this.#disconnect?.();
    this.#disconnect=null;
    this.#link?.close();
    this.#link=null;
    this.#status=status;
  }
}
