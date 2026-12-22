// Runs as the first inline script, without Three.js, fonts or a fetched module.
(()=>{
  const screen=document.getElementById('loading');
  if(location.hash==='#showroom'){screen.hidden=true;return;}
  const url=new URL(location.href),params=url.searchParams;
  let seen=false;
  try{seen=sessionStorage.getItem('apex.opened')==='1';}catch{}
  const returning=params.has('fromTrack')||params.has('benchmark')||params.get('drive')==='1'||params.has('settings');
  // An early round trip or an explicit data-saving preference is more
  // useful than a device label. Keep the full cover off the critical path.
  const net=navigator.connection;
  const art=JSON.parse(document.querySelector('meta[name=art]').content);
  const light=net?.saveData||/2g/.test(net?.effectiveType)||net?.downlink<=2.5||
    net?.rtt>=300||performance.getEntriesByType('navigation')[0]?.responseStart>=300;
  const cover=!params.has('car')||params.get('car')==='apex';
  if(cover&&!light&&!returning&&!['track','activity','rank','race','academy','lesson'].some(k=>params.has(k))){
    const image=document.createElement('link');
    image.rel='preload';image.as='image';image.fetchPriority='low';
    image.imageSizes=art.sizes;
    image.imageSrcset=art.pavilion.srcset;
    image.href=art.pavilion.src;
    document.head.append(image);
  }
  if(params.has('fromTrack')){
    params.delete('fromTrack');
    history.replaceState(history.state,'',url);
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const get=id=>document.getElementById(id);
  const film=get('launch-film'),audio=get('intro-audio'),retry=get('arrival-retry');
  retry.onclick=()=>location.reload();
  const events=new AbortController(),{signal}=events;
  const silent=params.get('mute')==='1';
  const still=returning||seen||reduce.matches;
  let ready=false,done=still,leaving=false,timer;
  const slow=setTimeout(()=>{
    if(ready)return;
    get('arrival-status').textContent='载入较慢，可以继续等待或重试';
    retry.hidden=false;
  },18000);
  function stop(){
    clearTimeout(timer);
    if(film.hasAttribute('src')){
      film.pause();
      film.removeAttribute('src');
      film.load();
    }
  }
  function dispose(){
    events.abort();
    clearTimeout(slow);
    stop();
  }
  function finish(){
    if(leaving||!ready||!done)return;
    leaving=true;
    events.abort();
    clearTimeout(timer);clearTimeout(slow);
    try{sessionStorage.setItem('apex.opened','1');}catch{}
    get('home').inert=false;
    document.dispatchEvent(new Event('garage-open'));
    screen.dataset.out='';
    const dismiss=()=>{
      stop();film.remove();audio.remove();get('skip-intro')?.remove();
      if(screen.dataset.scene==='track')return;
      screen.hidden=true;
      screen.removeAttribute('data-out');
    };
    if(still)dismiss();
    else setTimeout(dismiss,screen.hasAttribute('data-skipped')?100:180);
  }
  function elapsed(){
    if(done||signal.aborted)return;
    done=true;
    film.pause();
    if(!ready){
      screen.dataset.waiting='';
      stop();
    }
    finish();
  }
  function skip(){
    if(done)return;
    screen.dataset.skipped='';
    elapsed();
  }
  screen.addEventListener('garage-ready',()=>{ready=true;finish();},{signal});
  screen.addEventListener('arrival-dispose',dispose,{signal});
  if(still){
    screen.dataset.scene=returning||seen?'return':'still';
    return;
  }
  screen.addEventListener('click',e=>{
    if(!e.target.closest('#intro-audio,#arrival-retry'))skip();
  },{signal});
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(!['Enter','NumpadEnter','Space','Escape'].includes(e.code))return;
    if((e.target===audio||e.target===retry)&&e.code!=='Escape')return;
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat)skip();
  },{capture:true,signal});
  reduce.addEventListener('change',e=>{if(e.matches)skip();},{signal});
  // The static lockup is already in the document. No video request on
  // a metered connection, a repeat visit or with reduced motion enabled.
  function fallback(){
    if(done||signal.aborted||screen.hasAttribute('data-still'))return;
    screen.dataset.still='';
    stop();
    timer=setTimeout(elapsed,720);
  }
  if(net?.saveData||/2g/.test(net?.effectiveType)||net?.downlink<=2.5){
    fallback();return;
  }
  const guard=ms=>{clearTimeout(timer);timer=setTimeout(fallback,ms);};
  film.addEventListener('ended',elapsed,{signal});
  film.addEventListener('error',fallback,{signal});
  film.addEventListener('playing',()=>{
    if(done)return;
    screen.dataset.playing='';
    guard(5500);
  },{signal});
  film.addEventListener('waiting',()=>{if(!done)guard(2400);},{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)skip();},{signal});
  addEventListener('pagehide',skip,{signal});
  // Browsers can refuse autoplay with sound. Retry muted and let a real
  // gesture replay the entire mix, including the initial bass transient.
  let quiet=silent;
  try{quiet||=JSON.parse(localStorage.getItem('apex.driver'))?.sound===false;}catch{}
  function soundButton(){
    audio.hidden=silent;
    audio.setAttribute('aria-pressed',String(!film.muted));
    audio.lastElementChild.textContent=film.muted?'开启原声':'静音';
  }
  audio.addEventListener('click',()=>{
    if(done||silent)return;
    film.muted=!film.muted;
    if(!film.muted){
      film.currentTime=0;
      guard(6000);
      film.play().catch(fallback);
    }
    soundButton();
  },{signal});
  film.muted=quiet;
  film.src=art.intro;
  guard(2600);
  film.play().catch(()=>{
    if(done||signal.aborted)return;
    if(film.muted)return fallback();
    film.muted=true;
    return film.play();
  }).then(soundButton).catch(fallback);
})();
