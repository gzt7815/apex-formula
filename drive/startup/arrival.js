// Runs as the first inline script, without Three.js, fonts or a fetched module.
(()=>{
  const screen=document.getElementById('loading');
  if(location.hash==='#showroom'){screen.hidden=true;return;}
  const url=new URL(location.href),params=url.searchParams;
  const art=JSON.parse(document.querySelector('meta[name=art]').content);
  // A completed screening is scoped to this tab and this actual movie.
  // A previous title, a media error or a reload before the end cannot count.
  const ticket='gzone.track.intro';
  let seen=false;
  try{seen=sessionStorage.getItem(ticket)===art.intro;}catch{}
  const returning=seen||params.has('benchmark')||(params.get('drive')==='1'&&params.has('lesson'));
  // Network hints affect optional photography only, never the opening.
  const net=navigator.connection;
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
  const get=id=>document.getElementById(id);
  const film=get('launch-film'),audio=get('intro-audio'),retry=get('arrival-retry');
  retry.onclick=()=>location.reload();
  const events=new AbortController(),{signal}=events;
  const silent=params.get('mute')==='1';
  let ready=false,done=returning,leaving=false,timer,failed=false,attempt=0;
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
    get('home').inert=false;
    document.dispatchEvent(new Event('garage-open'));
    screen.dataset.out='';
    const dismiss=()=>{
      stop();film.remove();audio.remove();
      if(screen.dataset.scene==='track')return;
      screen.hidden=true;
      screen.removeAttribute('data-out');
    };
    if(returning)dismiss();
    else setTimeout(dismiss,180);
  }
  function complete(){
    if(done||signal.aborted)return;
    done=true;
    clearTimeout(timer);
    if(!ready){
      screen.dataset.waiting='';
      stop();
    }
    finish();
  }
  screen.addEventListener('garage-ready',()=>{ready=true;finish();},{signal});
  screen.addEventListener('arrival-dispose',dispose,{signal});
  if(returning){
    screen.dataset.scene='return';
    return;
  }
  // Do not pass keyboard actions through to the underlying, already
  // loaded garage. The only interactive control is for film audio.
  addEventListener('keydown',e=>{
    if(e.target===audio||e.target===retry||e.altKey||e.ctrlKey||e.metaKey)return;
    if(!['Enter','NumpadEnter','Space','Escape'].includes(e.code))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(screen.hasAttribute('data-blocked')&&e.code!=='Escape'&&!e.repeat)audio.click();
  },{capture:true,signal});
  function fallback(){
    if(done||failed||signal.aborted)return;
    failed=true;
    screen.dataset.still='';
    delete screen.dataset.blocked;
    stop();
    // Only a broken or genuinely stalled stream falls back to the static
    // title. Don't mark it as watched, so the next visit tries the movie.
    timer=setTimeout(complete,1800);
  }
  const watch=()=>{
    // Resetting a partially played video can queue one last timeupdate.
    // It must not cancel the timer that dismisses the fallback title.
    if(done||failed||signal.aborted)return;
    clearTimeout(timer);
    if(!document.hidden&&!screen.hasAttribute('data-blocked'))
      timer=setTimeout(fallback,10000);
  };
  let quiet=silent;
  try{quiet||=JSON.parse(localStorage.getItem('apex.driver'))?.sound===false;}catch{}
  function soundButton(blocked=false){
    screen.toggleAttribute('data-blocked',blocked);
    audio.hidden=silent&&!blocked;
    audio.setAttribute('aria-pressed',String(!film.muted));
    audio.lastElementChild.textContent=blocked?'播放片头':film.muted?'开启原声':'静音';
  }
  async function play(){
    if(done||failed||signal.aborted||document.hidden)return;
    const current=++attempt;
    delete screen.dataset.blocked;
    watch();
    try{
      await film.play();
    }catch(error){
      if(done||failed||signal.aborted||current!==attempt||document.hidden)return;
      if(error.name==='NotAllowedError'||error.name==='AbortError'){
        if(!film.muted){film.muted=true;return play();}
        clearTimeout(timer);
        soundButton(true);
      }else fallback();
    }
  }
  film.addEventListener('ended',()=>{
    if(failed||!film.ended)return;
    try{sessionStorage.setItem(ticket,art.intro);}catch{}
    complete();
  },{signal});
  film.addEventListener('error',fallback,{signal});
  film.addEventListener('playing',()=>{
    if(done||failed)return;
    screen.dataset.playing='';
    soundButton();
    watch();
  },{signal});
  film.addEventListener('timeupdate',watch,{signal});
  film.addEventListener('progress',watch,{signal});
  // A background tab must neither consume the one opening nor time out.
  document.addEventListener('visibilitychange',()=>{
    if(done||failed)return;
    if(document.hidden){
      ++attempt;
      clearTimeout(timer);
      film.pause();
    }else play();
  },{signal});
  audio.addEventListener('click',()=>{
    if(done||failed)return;
    if(screen.hasAttribute('data-blocked'))film.muted=quiet;
    else{
      film.muted=!film.muted;
      if(!film.muted)film.currentTime=0;
    }
    soundButton();
    play();
  },{signal});
  film.muted=quiet;
  film.src=art.intro;
  play();
})();
