const $=id=>document.getElementById(id);

export function pavilion(){
  const feature=$('feature'),photo=feature.querySelector('[data-scene=spa]');
  const {spa}=JSON.parse(document.querySelector('meta[name=art]').content);
  let pending,disposed=false;
  async function decode(){
    photo.sizes=spa.sizes;
    photo.srcset=spa.srcset;
    photo.src=spa.src;
    try{await photo.decode();}catch{if(!photo.naturalWidth)return;}
    if(!disposed)feature.setAttribute('data-ready','');
  }
  return {
    load(){return pending??=decode();},
    dispose(){
      disposed=true;
      photo.removeAttribute('srcset');
      photo.removeAttribute('src');
    }
  };
}

// Keep routing synchronous, even for several rapid shoulder-button presses.
// Only the incoming elements animate. This avoids frozen snapshots of live
// timers, competing controller focus changes and a second full-screen GPU copy.
export function pageMotion(home){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compact=matchMedia('(max-width:740px)');
  let running=[];
  function stop(){
    for(const animation of running)animation.cancel();
    running=[];
  }
  const groups={
    hub:['#events button','#driver-open','#bulletin-dock'],
    drive:['.practice-event','.practice-options'],
    garage:['.bay-head','#calibration','.bay-controls','#cars button'],
    // Put buttons at their final hit positions as soon as the list opens.
    tracks:['.pit-title','#circuit-brief'],
    tuning:['.pit-title','#tune-side','#tune-main'],
    rank:['.rank-setup','.rank-board'],race:['.race-left','.race-right'],
    lessons:['.pit-title','#lessons button'],school:['.pit-title','#academy-groups','.academy-body'],
    settings:['.pit-title','#settings-nav','#pref-pages']
  };
  return {
    enter(page,from,back){
      stop();
      if(reduced.matches||!from||page===from)return;
      let delay=0;
      // Narrow screens have only 5vw of padding per side. Fade panels
      // in place so the first frames cannot shift controls past that edge.
      const dx=compact.matches?0:back?-20:22;
      for(const group of groups[page]){
        for(const item of home.querySelectorAll(group)){
          if(item.hidden)continue;
          const vertical=group==='#events button'||group==='#cars button';
          running.push(item.animate([
            {opacity:0,translate:vertical?'0 13px':dx+'px 0'},
            {opacity:1,translate:'0 0'}
          ],{duration:page==='hub'?470:355,delay:Math.min(124,delay),easing:'cubic-bezier(.2,.68,.2,1)',fill:'backwards'}));
          delay+=group.includes('button')?19:36;
        }
      }
    },stop
  };
}
