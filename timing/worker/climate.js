// Per qualifying departure, never per lap. These are game odds, not weather
// forecasts. The timing worker owns the draw. The browser uses the same
// distribution for an offline stint, which has no online weather pass.
export const rainChance=Object.freeze({
  bahrain:.012,jeddah:.014,melbourne:.10,suzuka:.14,shanghai:.10,miami:.12,
  montreal:.15,monaco:.09,portimao:.055,silverstone:.21,spielberg:.13,spa:.20,
  hungary:.08,monza:.075,madrid:.03,baku:.04,istanbul:.10,singapore:.16,
  austin:.04,mexico:.075,interlagos:.23,vegas:.02,lusail:.012,abudhabi:.01
});
export const wetTyres=Object.freeze({damp:'inter',light:'inter',heavy:'wet'});
export function drawWeather(id){
  const [chance,intensity]=crypto.getRandomValues(new Uint32Array(2));
  if(chance>=rainChance[id]*2**32)return 'dry';
  return intensity<.25*2**32?'damp':intensity<.75*2**32?'light':'heavy';
}
