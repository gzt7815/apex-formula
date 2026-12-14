import {clamp} from './spec.js';

const rad=Math.PI/180;
const deadZone=1.5,fullLock=25; // degrees relative to the calibrated grip
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Project world up into the display plane using the Z-X'-Y'' device
// orientation matrix. Heading cancels. This also works near +/-90° gamma
// and in either landscape orientation. A positive roll lifts the right edge.
export function screenRoll(beta,gamma,orientation=0) {
  if(![beta,gamma,orientation].every(Number.isFinite))return null;
  const x=-Math.cos(beta*rad)*Math.sin(gamma*rad),y=Math.sin(beta*rad);
  if(Math.hypot(x,y)<.25)return null; // lying flat, gravity gives no useful roll
  return wrap(Math.atan2(x,y)-orientation*rad);
}

export class TiltWheel {
  center=null;
  steer=0;
  roll=0;
  target=0;
  reset(center=null){
    this.center=center;
    this.target=this.steer=this.roll=0;
  }
  sample(angle){
    if(angle==null){this.target=0;return;}
    this.center??=angle;
    this.target=clamp(wrap(angle-this.center)/rad,-48,48);
  }
  update(seconds){
    // Short time-based filter, independent of display and sensor refresh.
    // The horizon follows the hand, never the speed-sensitive steering rack.
    const gain=1-Math.exp(-Math.max(0,seconds)/.032);
    const a=Math.abs(this.target),sign=Math.sign(this.target);
    const amount=clamp((a-deadZone)/(fullLock-deadZone),0,1);
    const turn=sign*amount*(.62+.38*amount);
    const level=sign*(a<.4?0:a<=22?a:22+9*Math.tanh((a-22)/9))*rad;
    this.steer+=(turn-this.steer)*gain;
    this.roll+=(level-this.roll)*gain;
    if(Math.abs(this.steer-turn)<.0005)this.steer=turn;
    if(Math.abs(this.roll-level)<.0002)this.roll=level;
  }
}
