import {clamp} from '../physics/spec.js';

const rad=Math.PI/180;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export const tiltRanges={
  tiltSensitivity:{min:50,max:200,step:5,initial:100},
  tiltDeadZone:{min:0,max:6,step:.5,initial:2.5}
};
export function tiltSettings(profile={}){
  const result={};
  for(const [key,{min,max,step,initial}] of Object.entries(tiltRanges)){
    const v=profile[key];
    result[key]=Number.isFinite(v)&&v>=min&&v<=max&&Number.isInteger((v-min)/step)?v:initial;
  }
  return result;
}
// Sensitivity controls the slope after the dead zone. Widening the centre
// moves the start of the turn without changing the gain per degree.
export const tiltTravel=sensitivity=>15.5*100/sensitivity;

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
  constructor(profile){
    this.configure(profile);
  }
  configure(profile){
    const {tiltDeadZone,tiltSensitivity}=tiltSettings(profile);
    this.deadZone=tiltDeadZone;
    this.travel=tiltTravel(tiltSensitivity);
  }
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
    const dt=Math.max(0,seconds);
    const a=Math.abs(this.target),sign=Math.sign(this.target);
    const turn=sign*clamp((a-this.deadZone)/this.travel,0,1);
    const level=sign*(a<.4?0:a<=22?a:22+9*Math.tanh((a-22)/9))*rad;
    this.steer+=(turn-this.steer)*(1-Math.exp(-dt/.022));
    this.roll+=(level-this.roll)*(1-Math.exp(-dt/.032));
    if(Math.abs(this.steer-turn)<.0005)this.steer=turn;
    if(Math.abs(this.roll-level)<.0002)this.roll=level;
  }
}
