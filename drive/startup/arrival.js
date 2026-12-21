// Runs as the first inline script, without Three.js, fonts or a fetched module.
(()=>{
  const screen=document.getElementById('loading');
  if(location.hash==='#showroom'){screen.hidden=true;return;}
  const url=new URL(location.href),params=url.searchParams;
  let seen=false;
  try{seen=sessionStorage.getItem('apex.opened')==='1';}catch{}
  const returning=params.has('fromTrack')||params.has('benchmark')||params.get('drive')==='1'||params.get('settings')==='display';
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
  const car=document.getElementById('launch-car'),retry=document.getElementById('arrival-retry');
  const hint=document.getElementById('arrival-status');
  retry.onclick=()=>location.reload();
  const events=new AbortController(),{signal}=events;
  // Play the short welcome at most once in this tab. Menu hydration
  // and the welcome run concurrently. Await the selected garage image too.
  let ready=false,done=returning||seen||reduce.matches,leaving=false;
  const finish=()=>{
    if(leaving||!ready||!done)return;
    leaving=true;
    events.abort();
    clearTimeout(timer);
    clearTimeout(slow);
    const home=document.getElementById('home');
    try{sessionStorage.setItem('apex.opened','1');}catch{}
    home.inert=false;
    document.dispatchEvent(new Event('garage-open'));
    screen.dataset.out='';
    const dismiss=()=>{
      if(screen.dataset.scene==='track')return;
      screen.hidden=true;
      screen.removeAttribute('data-out');
      screen.querySelector('#launch-studio')?.remove();
      screen.querySelector('#launch-lights')?.remove();
      screen.querySelector('#skip-intro')?.remove();
    };
    if(returning||seen||reduce.matches)dismiss();
    else setTimeout(dismiss,screen.hasAttribute('data-skipped')?100:180);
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
  const timer=setTimeout(elapsed,Math.max(0,860-began));
  const slow=setTimeout(()=>{
    if(ready||screen.dataset.scene==='track')return;
    hint.textContent='载入较慢，可以继续等待或重试';
    retry.hidden=false;
  },18000);
  screen.addEventListener('garage-ready',()=>{ready=true;finish();},{signal});
  screen.addEventListener('arrival-dispose',()=>{
    clearTimeout(timer);clearTimeout(slow);events.abort();
  },{signal});
  if(returning||seen){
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
    if(performance.now()-began>360)screen.dataset.late='';
  };
  car.onerror=()=>{screen.dataset.noArt='';};
  if(!light){
    car.sizes='(min-aspect-ratio:134/129) 134vh, 129vw';
    car.srcset=art.intro.srcset;
  }
  car.src=light?art.light:art.intro.src;
  screen.addEventListener('click',e=>{if(e.target!==retry)skip();},{signal});
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(!['Enter','NumpadEnter','Space','Escape'].includes(e.code))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat)skip();
  },{capture:true,signal});
  reduce.addEventListener('change',e=>{if(e.matches)skip();},{signal});
})();
