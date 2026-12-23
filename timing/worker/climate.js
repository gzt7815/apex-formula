// 1991–2020 normals. Local 2027 qualifying month and mean days with
// precipitation >= 1 mm. Sources and station IDs are in the README.
// Baku and Lusail retain the full 30-year ERA5 counts until rounding.
export const normals=Object.freeze({
  bahrain:[3,2.5],jeddah:[3,.4],melbourne:[4,7],suzuka:[4,8.9],
  shanghai:[4,8],miami:[5,8.5],montreal:[5,10.3],monaco:[6,3.8],
  portimao:[6,.7],silverstone:[7,9],spielberg:[7,11.4],spa:[7,12.4],
  hungary:[7,7.6],monza:[9,5.3],madrid:[9,2.9],baku:[9,95/30],
  istanbul:[10,8.5],singapore:[10,12],austin:[10,5.2],mexico:[10,8.5],
  interlagos:[11,11],vegas:[11,1.1],lusail:[12,58/30],abudhabi:[12,2.4]
});
const days=[0,31,28,31,30,31,30,31,31,30,31,30,31];
export const baseline=Object.freeze(Object.fromEntries(Object.entries(normals).map(([id,[month,wet]])=>
  [id,Math.max(1,Math.min(99,Math.round(1000*wet/days[month])/10))]
)));
// Per-circuit percentages apply only to drivers choosing random weather.
export const validPercent=p=>Number.isFinite(p)&&p>=1&&p<=99&&Number.isInteger(p*10);

// Validate the whole patch before writing anything. A null change releases
// that circuit back to its current (and future) calendar baseline.
export function editRates(current,changes){
  if(!changes||typeof changes!=='object'||Array.isArray(changes))return null;
  const entries=Object.entries(changes);
  if(!entries.length)return null;
  const next={...current};
  for(const [id,p] of entries){
    if(!Object.hasOwn(baseline,id)||p!==null&&!validPercent(p))return null;
    if(p===null||p===baseline[id])delete next[id];
    else next[id]=p;
  }
  return next;
}

export const wetTyres=Object.freeze({damp:'inter',light:'inter',heavy:'wet'});
export function classifyWeather(percent,chance,intensity){
  if(chance*100>=percent*2**32)return 'dry';
  return intensity<.25*2**32?'damp':intensity<.75*2**32?'light':'heavy';
}
export const validWeatherMode=mode=>mode==='random'||mode==='dry'||mode==='wet';
export function drawWeather(id,percent=baseline[id],mode='random'){
  if(!Object.hasOwn(baseline,id)||!validPercent(percent)||!validWeatherMode(mode))
    throw new RangeError('Invalid circuit climate');
  if(mode==='dry')return {weather:'dry',percent:0};
  // A wet preference guarantees a wet session, never a specific intensity.
  if(mode==='wet')percent=100;
  const [chance,intensity]=crypto.getRandomValues(new Uint32Array(2));
  return {weather:classifyWeather(percent,chance,intensity),percent};
}
