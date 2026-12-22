// The exhibition photographs stay optically still. The daylight dust is
// projected from a slow, settling air current in front of the camera.
const $=id=>document.getElementById(id);
function daylight(canvas){
  const ctx=canvas.getContext('2d'),grains=[];
  for(let i=0;i<86;i++)grains.push({
    x:Math.random(),y:Math.random(),z:.63+Math.random()*1.4,
    speed:.001+Math.random()*.004,phase:i*2.17
  });
  return time=>{
    const w=Math.min(1560,innerWidth*devicePixelRatio),h=Math.round(w*canvas.clientHeight/Math.max(1,canvas.clientWidth));
    if(canvas.width!==Math.floor(w)||canvas.height!==h){canvas.width=w;canvas.height=h;}
    else ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#fff3dc';
    for(const grain of grains){
      const {x,y,z,speed,phase}=grain;
      const a=((x+.006*time+.018*Math.sin(time*.26+phase))%1-.5)*1.6/z+.57;
      const b=((y+speed*time+.022*Math.cos(time*.3+phase))%1-.5)*1.6/z+.43;
      const light=1-Math.abs(a+b*.47-.91)*3.45;
      if(light<0||b>.77||b<.1)continue;
      ctx.globalAlpha=light*Math.min(.23,b-.1,.77-b)*(.74+.26*Math.cos(time*.94+phase));
      ctx.beginPath();ctx.arc(a*w,h*b,.82/z,0,Math.PI*2);ctx.fill();
    }
  };
}

export function pavilion(home){
  const art=JSON.parse(document.querySelector('meta[name=art]').content);
  const film=$('feature'),keys=[...$('edition').querySelectorAll('[data-shot]')],play=$('playback');
  const shots=[...film.querySelectorAll('img[data-scene]')],loaded=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const render=daylight($('daylight')),stop=new AbortController(),listen={signal:stop.signal};
  // Each visit opens on a still composition. Only the playback button
  // can start the optional cover sequence, including on returning devices.
  let paused=true,index=0,requested=0,active=false,dispose=false,elapsed=0,previous=0,frame=0,time=0;
  const still=()=>paused||reduced.matches;
  const period=12600;
  function load(i){
    if(loaded[i])return loaded[i];
    const img=shots[i];
    const shot=art[img.dataset.scene];
    img.sizes=art.sizes;
    img.srcset=shot.srcset;
    img.src=shot.src;
    return loaded[i]=img.decode().then(()=>true,()=>img.naturalWidth>0);
  }
  async function select(i,attempt=0){
    requested=i;
    const ready=await load(i);
    if(dispose||requested!==i)return;
    if(!ready){
      keys[i].hidden=true;
      if(attempt+1<shots.length)return select((i+1)%shots.length,attempt+1);
      play.hidden=true;
      return;
    }
    elapsed=0;
    index=i;
    film.dataset.shot=i;
    for(const [n,key] of keys.entries()){
      key.setAttribute('aria-pressed',String(n===i));
      key.style.setProperty('--elapsed',n===i&&still()?1:0);
      shots[n].toggleAttribute('data-current',n===i);
    }
  }
  function step(now){
    if(!active||document.hidden||still()||dispose)return;
    frame=requestAnimationFrame(step);
    // No elapsed animation time is charged to playing, changing tabs or
    // the intro. On a phone, the concealed shots use no WebGL resources.
    if(home.inert||now-previous<42)return;
    const delta=previous?Math.min(110,now-previous):0;
    previous=now;time+=delta/1000;
    if(!film.hasAttribute('data-shot'))return;
    render(time);elapsed+=delta;
    keys[index].style.setProperty('--elapsed',Math.min(1,elapsed/period));
    if(elapsed>period*.62&&requested===index)load((index+1)%shots.length);
    if(elapsed>=period&&requested===index)select((index+1)%shots.length);
  }
  function schedule(){
    cancelAnimationFrame(frame);
    previous=0;
    const frozen=still();
    play.hidden=reduced.matches;
    play.setAttribute('aria-label',paused?'播放封面轮播':'暂停封面轮播');
    play.toggleAttribute('data-still',paused);
    film.toggleAttribute('data-still',frozen);
    keys[index].style.setProperty('--elapsed',frozen?1:elapsed/period);
    if(active&&!frozen&&!document.hidden)frame=requestAnimationFrame(step);
  }
  // At normal density the embedded sheet often already has enough pixels.
  // Measure the *cropped* image, including the two panels outside the frame.
  const cards=$('events');
  let firstPhoto,large;
  function sizeCards(){
    const face=cards.querySelector('.mode-image');
    if(!face||!active)return;
    const pixels=Math.max(face.clientWidth,3.1*face.clientHeight)*devicePixelRatio;
    if(pixels>510&&!navigator.connection?.saveData&&!large){
      const image=new Image();
      image.src='./art/events.webp?v='+art.events;
      large=image.decode().then(()=>{if(!dispose)cards.toggleAttribute('data-large',true);},()=>{});
    }
  }
  const sizes=new ResizeObserver(sizeCards);
  sizes.observe(cards);
  addEventListener('resize',sizeCards,listen);
  keys.forEach((key,i)=>key.onclick=()=>select(i));
  play.onclick=()=>{
    paused=!paused;
    schedule();
  };
  document.addEventListener('visibilitychange',schedule,listen);
  reduced.addEventListener('change',schedule,listen);
  return {
    activate(visible){
      active=visible;
      if(visible&&!film.hasAttribute('data-shot'))firstPhoto??=select(0);
      schedule();
    },
    ready(){
      sizeCards();
      return Promise.all([firstPhoto,large]);
    },
    dispose(){
      dispose=true;sizes.disconnect();stop.abort();cancelAnimationFrame(frame);
      for(const img of shots){
        img.removeAttribute('src');
        img.removeAttribute('srcset');
      }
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
    hub:['.collection','#events button','#edition'],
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
