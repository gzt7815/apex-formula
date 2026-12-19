import {hostCountry} from '../src/calendar.js';

const $=id=>document.getElementById(id);
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));

// Yield a complete paint before each expensive construction pass. A promise
// microtask in the frame callback alone would still run before that paint.
export async function stage(step,status){
  const screen=$('loading');
  screen.dataset.step=step;
  $('arrival-status').textContent=status;
  await nextFrame();
  await new Promise(resolve=>setTimeout(resolve,0));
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
  $('arrival-name').toggleAttribute('data-long',track.name.length>9);
  $('arrival-km').textContent=(track.length/1000).toFixed(3);
  $('arrival-turns').textContent=track.turnCount;
  const place=$('arrival-place'),country=hostCountry[track.id];
  place.textContent=track.place??track.name;
  if(country){
    const flag=new Image();
    flag.alt='';
    flag.onerror=()=>flag.remove();
    flag.src='./flags/'+country+'.svg?revision='+document.querySelector('meta[name=revision]').content;
    place.prepend(flag);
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
  return stage('grid','正在准备 '+config.car.name);
}

// The fade starts only after the selected renderer has delivered its first
// frame. No drive inputs or lap time can accrue behind the loading screen.
export async function enterGrid(){
  const screen=$('loading');
  screen.dataset.step='ready';
  $('arrival-status').textContent='赛道就绪';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    screen.dataset.out='';
    await new Promise(resolve=>setTimeout(resolve,260));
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
