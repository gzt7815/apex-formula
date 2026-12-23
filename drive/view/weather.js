import * as T from 'three';

export function exposed(session){
  const tunnel=session.track.tunnel;
  return !(tunnel&&session.pose.d>tunnel[0]&&session.pose.d<tunnel[1])&&!(session.guided?.pose.depth>2);
}

// Start the optional shaders while the track is assembled. A lost request
// must never reroll the weather, change grip, or block the driver on the grid.
export function loadRain(){
  return new Promise(resolve=>{
    const timer=setTimeout(()=>resolve(null),3500);
    import('./rain.js').then(module=>resolve(module.rainScene),error=>{
      console.warn('雨滴与反光暂不可用，保留阴天光照和湿地驾驶',error);
      resolve(null);
    }).finally(()=>clearTimeout(timer));
  });
}

export function overcast(surface,sky,weather,compact,render){
  const {scene,lighting,key}=surface;
  const heavy=weather==='heavy',damp=weather==='damp',night=lighting==='night';
  const shade=heavy?.70:damp?.91:.81;
  const water=heavy?1:damp?.32:.63;
  const horizon=new T.Color(night?0x354358:heavy?0x8393a4:damp?0xa9bdcd:0x94a9bc);
  scene.fog.color.copy(horizon);
  scene.fog.density=heavy?.006:damp?.0036:.0046;
  key.color.lerp(new T.Color(0xd7e7ff),.77);
  return render?render(scene,sky,{heavy,damp,shade,horizon,water},compact):{shade};
}
