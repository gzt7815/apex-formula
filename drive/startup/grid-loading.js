import {hostCountry} from '../../src/calendar.js';
import {assets} from './assets.js';

const $=id=>document.getElementById(id);
export const flag=id=>assets().emblems[hostCountry[id]];
// Give the progress caption a paint between expensive passes. Some
// compositors deliver one animation callback per second. A late decoration
// must not hold up a ready file, a scene or the actual first draw.
export async function stage(step,status,paint=true,batchStart){
  const screen=$('loading');
  screen.dataset.step=step;
  $('arrival-status').textContent=status;
  if(!paint)return;
  await new Promise(resolve=>{
    // After an expensive batch the browser already owes us a render
    // opportunity. Yield a task, without depending on both the animation
    // clock and short timers running at full speed. A short first caption
    // still gets its normal paint before any heavy work starts.
    const task=batchStart!=null&&performance.now()-batchStart>=32&&typeof MessageChannel==='function'
      ?new MessageChannel():null;
    let finished=false;
    const finish=()=>{
      if(finished)return;
      finished=true;
      clearTimeout(limit);
      cancelAnimationFrame(frame);
      task?.port1.close();task?.port2.close();
      resolve();
    };
    const frame=requestAnimationFrame(()=>{
      // Yield to a task after paint. Keep the deadline active until
      // that task actually runs, even if the browser throttles timers.
      if(globalThis.scheduler?.yield)globalThis.scheduler.yield().then(finish,finish);
      else setTimeout(finish,0);
    });
    const limit=setTimeout(finish,42);
    if(task){
      task.port1.onmessage=finish;
      task.port2.postMessage(null);
    }
  });
}

// The same destination for a normal return and a manual retry after
// stalled requests. Never restart the race or overwrite saved options.
export function eventURL(config,challenge=config.challenge?.id,drive=false,trackId=config.freeTrack??config.track.id){
  const next=new URL(location.href);
  next.searchParams.delete('fromTrack');
  next.searchParams.delete('lesson');
  next.searchParams.delete('academy');
  next.searchParams.delete('drive');
  for(const name of ['distance','size','level','grid','compound','settings'])next.searchParams.delete(name);
  if(config.race)next.searchParams.set('race','1');
  else next.searchParams.delete('race');
  if(config.ranked)next.searchParams.set('rank','1');
  else next.searchParams.delete('rank');
  next.searchParams.set('car',config.car.id);
  next.searchParams.set('track',trackId);
  next.searchParams.set('activity',config.activity??'free');
  if(challenge){
    next.searchParams.set('lesson',challenge);
    if(drive)next.searchParams.set('drive','1');
  }
  return next;
}

export function loadGrid(config,route){
  const {track,race,ranked,challenge}=config;
  const screen=$('loading');
  screen.dispatchEvent(new Event('arrival-dispose'));
  screen.removeAttribute('data-out');
  screen.removeAttribute('data-waiting');
  screen.removeAttribute('data-skipped');
  screen.dataset.scene='track';
  $('arrival-retry').hidden=true;
  $('arrival-mode').textContent=race?'生涯模式':ranked?'排位赛':challenge?'驾驶教程':'练习模式';
  $('arrival-name').textContent=track.name;
  $('road').setAttribute('aria-label',track.name);
  $('arrival-name').toggleAttribute('data-long',track.name.length>9);
  $('arrival-km').textContent=(track.length/1000).toFixed(3);
  $('arrival-turns').textContent=track.turnCount;
  const place=$('arrival-place'),src=flag(track.id);
  place.textContent=track.place??track.name;
  if(src){
    const emblem=new Image();
    emblem.alt='';
    emblem.src=src;
    place.prepend(emblem);
  }
  const map=$('arrival-map'),line=$('arrival-line'),start=track.at(0);
  map.setAttribute('viewBox',route.viewBox);
  for(const path of map.querySelectorAll('path'))path.setAttribute('d',route.d);
  line.setAttribute('cx',start.x);
  line.setAttribute('cy',-start.y);
  // Stroke, dash length and moving tip all live in circuit coordinates.
  // A non-scaling stroke would make a single lap repeat on small displays.
  const span=Math.max(...route.viewBox.split(' ').slice(2).map(Number));
  map.style.setProperty('--pen',span*.009+'px');
  line.setAttribute('r',span*.013);
  screen.hidden=false;
  // An active plan has both the driver and the survey in memory.
  // Paint its first caption together with setup, before building the
  // scene. The actual drawing and GPU completion checks are unchanged.
  return stage('grid','正在准备 '+config.car.name,!config.planned);
}

// The fade starts only after the selected renderer has delivered its first
// frame. No drive inputs or lap time can accrue behind the loading screen.
export async function enterGrid(){
  const screen=$('loading');
  screen.dataset.step='ready';
  $('arrival-status').textContent='赛道就绪';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    screen.dataset.out='';
    await new Promise(resolve=>setTimeout(resolve,96));
  }
  screen.remove();
}

export function failed(error){
  console.error(error);
  const screen=$('loading');
  screen.dispatchEvent(new Event('arrival-dispose'));
  screen.hidden=false;
  screen.removeAttribute('data-out');
  screen.dataset.scene='error';
  $('arrival-status').textContent='赛道画面无法载入，请重试或更换浏览器。';
  $('arrival-retry').hidden=false;
}
