import {clamp,unit} from '../physics/spec.js';

export const padButtons=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→','G'];
const sonyButtons=['×','○','□','△','L1','R1','L2','R2','Create','Options','L3','R3','↑','↓','←','→','PS'];
export const emptyPad=Object.freeze({x:0,y:0,rx:0,ry:0,lt:0,rt:0,buttons:0,source:'keys'});

// Axis coordinates match the physical device. Do not reverse-engineer the
// player's pedal effort from the vehicle after ABS / traction intervention.
export function controlFrame(input={},coach=false,output={}) {
  const hw=!coach&&input.hardware;
  output.source=coach?'coach':hw?'pad':'keys';
  output.x=hw?hw.x:clamp(-(input.axis??input.steer??0),-1,1);
  output.y=hw?hw.y:0;
  output.rx=hw?hw.rx:0;output.ry=hw?hw.ry:0;
  output.lt=hw?hw.lt:unit(input.brake||0);
  output.rt=hw?hw.rt:unit(input.throttle||0);
  output.buttons=(hw?.buttons??input.keyMask??0)|
    (input.drs?1:0)|(input.overtake?2:0)|(input.downshift?16:0)|(input.upshift?32:0);
  return output;
}

export function stickText(x,y){
  const label=(v,neg,pos)=>Math.abs(v)<.015?'':(v<0?neg:pos)+Math.round(100*Math.abs(v))+'%';
  return [label(x,'←','→'),label(y,'↑','↓')].filter(Boolean).join(' ')||'0%';
}

export function activeButtons(v,sony=false) {
  return (sony?sonyButtons:padButtons).filter((_,i)=>i!==6 && i!==7 && (v.buttons&1<<i)).join(' + ');
}

// The live model illustrates the instructor. Never let a saved preference,
// a connected pad or a temporary override put it in the player's view.
export function showingDemo(session) {
  return session.started && (session.lesson==='demo'||!!session.demonstrating);
}
export function showController(setting,session,override=null) {
  return showingDemo(session) && (override??(setting==='auto'||setting==='on'));
}

// A held button is drawn until release. Very short paddle/DRS presses also
// have a short visual tail so they remain legible between rendered frames.
// Recorded values stay instantaneous and do not contain the presentation tail.
export class ButtonTrail {
  until=new Float64Array(17);
  remember(bits,now,duration=145){
    for(let i=0;i<this.until.length;i++)if(bits&1<<i)this.until[i]=now+duration;
  }
  visible(now){
    let bits=0;
    for(let i=0;i<this.until.length;i++)if(now<this.until[i])bits|=1<<i;
    return bits;
  }
  reset(){this.until.fill(0);}
}
