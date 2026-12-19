// Runs as the first inline script, without Three.js, fonts or a fetched module.
(()=>{
  const screen=document.getElementById('loading');
  if(location.hash==='#showroom'){screen.hidden=true;return;}
  const url=new URL(location.href),params=url.searchParams;
  const returning=params.has('fromTrack')||params.has('benchmark')||params.get('drive')==='1'||params.get('settings')==='display';
  if(!returning&&!['track','activity','rank','race','academy'].some(k=>params.has(k))){
    const art=document.querySelector('meta[name=art]').content;
    for(const shot of ['pavilion','events']){
      const image=document.createElement('link');
      image.rel='preload';image.as='image';
      image.href='./art/'+shot+'.webp?v='+art;
      document.head.append(image);
    }
  }
  if(params.has('fromTrack')){
    params.delete('fromTrack');
    history.replaceState(history.state,'',url);
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const car=document.getElementById('launch-car'),retry=document.getElementById('arrival-retry');
  const hint=document.getElementById('arrival-status');
  retry.onclick=()=>location.reload();
  const events=new AbortController(),{signal}=events;
  let ready=false,done=returning||reduce.matches,leaving=false;
  const finish=()=>{
    if(leaving||!ready||!done)return;
    leaving=true;
    events.abort();
    clearTimeout(timer);
    clearTimeout(slow);
    const home=document.getElementById('home');
    home.inert=false;
    screen.dataset.out='';
    const dismiss=()=>{
      if(screen.dataset.scene==='track')return;
      screen.hidden=true;
      screen.removeAttribute('data-out');
      screen.querySelector('#launch-studio')?.remove();
      screen.querySelector('#launch-lights')?.remove();
      screen.querySelector('#skip-intro')?.remove();
    };
    if(returning||reduce.matches)dismiss();
    else setTimeout(dismiss,screen.hasAttribute('data-skipped')?140:360);
  };
  const elapsed=()=>{
    done=true;
    if(!ready)screen.setAttribute('data-waiting','');
    finish();
  };
  const skip=()=>{
    if(leaving)return;
    screen.dataset.skipped='';
    elapsed();
  };
  const began=performance.now();
  let timer=setTimeout(elapsed,2500);
  const slow=setTimeout(()=>{
    if(ready||screen.dataset.scene==='track')return;
    hint.textContent='载入较慢，可以继续等待或重试';
    retry.hidden=false;
  },18000);
  screen.addEventListener('garage-ready',()=>{ready=true;finish();},{signal});
  screen.addEventListener('arrival-dispose',()=>{
    clearTimeout(timer);clearTimeout(slow);events.abort();
  },{signal});
  if(returning){
    screen.dataset.scene='return';
    return;
  }
  if(reduce.matches){
    screen.dataset.scene='still';
    return;
  }
  // The shot is decorative. A missed request must not block a drive.
  car.onload=()=>{
    if(leaving)return;
    screen.dataset.lit='';
    const age=performance.now()-began;
    if(age>950){
      // Keep the reveal visible on a slower connection without adding a
      // second wait to the normal sequence or delaying a requested skip.
      screen.dataset.late='';
      if(!done&&age>1800){clearTimeout(timer);timer=setTimeout(elapsed,700);}
    }
  };
  car.onerror=()=>{screen.dataset.noArt='';};
  car.src='./apex-27.jpg?revision='+document.querySelector('meta[name=revision]').content;
  screen.addEventListener('click',e=>{if(e.target!==retry)skip();},{signal});
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(!['Enter','NumpadEnter','Space','Escape'].includes(e.code))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat)skip();
  },{capture:true,signal});
  reduce.addEventListener('change',e=>{if(e.matches)skip();},{signal});
})();
