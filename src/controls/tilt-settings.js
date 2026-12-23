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
