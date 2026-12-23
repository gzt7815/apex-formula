import { PRESETS,settings } from '../physics/spec.js';
import { stickDefaults,stickDeadzones,stickCurves } from './gamepad.js';
import { tiltSettings } from './tilt-settings.js';

// One local driver profile for all cars, venues, retries and handovers.
// Changes to the gearbox made with paddles only last for the current drive.
export const preferenceKey='apex.driver';
export const modes=['beginner','training','standard','advanced','manual'];
export const guides={full:'全程',corners:'仅弯道',off:'关闭'};
export const cameraNames=['追尾','车顶','座舱','高位追尾'];
export const qualityNames={auto:'自适应',native:'原生',fine:'超采样',fast:'流畅'};
export const motionNames={standard:'标准',strong:'增强',off:'关闭'};
export const volumeNames={off:'关',soft:'轻柔',normal:'标准'};
export const qualifyingWeather={random:'随机天气',dry:'仅干地',wet:'仅雨战'};
export const padNames={auto:'示范与复盘',review:'仅复盘',off:'隐藏'};
export const feedbackLevels=Object.freeze([0,.35,.72,1]);
const gain=v=>feedbackLevels.includes(v)?v:.72;
export function driverProfile(raw={}) {
  const r=raw&&typeof raw==='object'?raw:{};
  const mode=modes.includes(r.mode)?r.mode:'beginner';
  const base=PRESETS[mode],overrides={};
  // Ignore an invalid preference independently. An old saved value must
  // neither crash the start screen nor erase the other preferences.
  for(const key of Object.keys(base)){
    const value=r.overrides?.[key];
    if(value==null||value===base[key])continue;
    try{settings({[key]:value},base);overrides[key]=value;}catch{}
  }
  const member=(obj,v,otherwise)=>typeof v==='string'&&Object.hasOwn(obj,v)?v:otherwise;
  return {mode,overrides,guide:member(guides,r.guide,'full'),projection:r.projection!==false,
    weatherMode:member(qualifyingWeather,r.weatherMode,'random'),
    ghost:r.ghost!==false,ghostSource:r.ghostSource==='coach'?'coach':'personal',carStatus:r.carStatus===true,
    response:r.response==='direct'?'direct':'smooth',
    steering:[1,1.1,1.2].includes(r.steering)?r.steering:1.1,
    chase:r.chase==='wide'?'wide':'close',
    instruments:r.instruments==='full'?'full':'focus',
    quality:member(qualityNames,r.quality,'auto'),sound:r.sound!==false,
    motion:member(motionNames,r.motion,globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'off':'standard'),
    music:member(volumeNames,r.music,r.sound===false?'off':'soft'),
    buttons:member(volumeNames,r.buttons,r.sound===false||r.music==='off'?'off':'normal'),
    pad:member(padNames,r.pad,'auto'),camera:[0,1,2,3].includes(r.camera)?r.camera:0,
    steeringCurve:typeof r.steeringCurve==='number'&&Object.hasOwn(stickCurves,r.steeringCurve)?
      r.steeringCurve:stickDefaults.steeringCurve,
    deadzone:stickDeadzones.includes(r.deadzone)?r.deadzone:stickDefaults.deadzone,
    ...tiltSettings(r),
    vibration:gain(r.vibration),brakeForce:gain(r.brakeForce),throttleForce:gain(r.throttleForce)};
}
export function readProfile(storage){
  try{
    const r=JSON.parse((storage??localStorage).getItem(preferenceKey));
    // Earlier profiles persisted the defaults even on unrelated changes.
    // Only migrate the old pair together. A custom pair or an explicit
    // return to the previous feel in this version must survive reload.
    if(r && r.stickRevision==null && r.deadzone===.05 && r.steeringCurve===1.4)Object.assign(r,stickDefaults);
    return driverProfile(r);
  }catch{return driverProfile();}
}
export function saveProfile(profile,storage){
  try{(storage??localStorage).setItem(preferenceKey,JSON.stringify({...driverProfile(profile),stickRevision:2}));return true;}catch{return false;}
}
export const drivingAids=profile=>settings(profile.overrides,PRESETS[profile.mode]);
export function setDriver(session,profile){
  const p=driverProfile(profile);
  session.gearChosen=false;
  session.setMode(p.mode);
  session.setSteering(p.steering);
  session.response=p.response;
  session.guide=p.guide;
  session.projection=p.projection;
  session.setGearbox(drivingAids(p).gearbox);
  for(const [key,v] of Object.entries(p.overrides))if(key!=='gearbox')session.setAid(key,v);
}
