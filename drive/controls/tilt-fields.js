import {tiltRanges,tiltSettings,tiltTravel} from '../../src/controls/tilt-settings.js';
import {saveProfile} from '../../src/controls/preferences.js';

export function tiltFields(panel,profile,onChange){
  panel.append(document.getElementById('tilt-fields').content.cloneNode(true));
  const sliders=panel.querySelectorAll('input'),reset=panel.querySelector('button');
  const result=panel.querySelector('.tilt-result');
  function refresh(saved=true){
    for(const slider of sliders){
      const v=profile[slider.name],value=v+(slider.name==='tiltSensitivity'?'%':'°');
      slider.value=v;
      slider.nextElementSibling.textContent=value;
      slider.setAttribute('aria-valuetext',value);
    }
    reset.disabled=Array.from(sliders).every(s=>profile[s.name]===tiltRanges[s.name].initial);
    const lock=profile.tiltDeadZone+tiltTravel(profile.tiltSensitivity);
    result.textContent='左右各 '+profile.tiltDeadZone+'° 内直行 · 转到 '+Math.round(lock*10)/10+'° 满舵'+
      (saved?'':' · 仅本次有效');
  }
  function change(){
    const saved=saveProfile(profile);
    refresh(saved);
    onChange(saved);
  }
  for(const slider of sliders){
    const {min,max,step}=tiltRanges[slider.name];
    Object.assign(slider,{min,max,step});
    slider.oninput=()=>{
      profile[slider.name]=slider.valueAsNumber;
      change();
    };
  }
  reset.onclick=()=>{Object.assign(profile,tiltSettings());change();};
  refresh();
}
