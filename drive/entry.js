import {beginRoad,beginMaps} from './atlas-loader.js';
import {devices} from './input.js';
import {prepareSurvey} from './survey-store.js';
import {lobby,mapPath} from './home.js';
import {loadGrid,failed} from './grid-loading.js';
import {muted,unlockContext} from './sound.js';

// Start fetching the driving code at event selection. Navigation should
// never have to create a WebGL context or wait for a race to initialise.
let driving;
const driver=()=>driving??=import('./main.js');
function warmGrid(track){
  if(navigator.connection?.saveData)return;
  driver().catch(()=>{driving=null;});
  if(track){
    prepareSurvey(track).catch(()=>{});
    beginMaps(track);
  }
}
async function drive(input,config,returnToMenu){
  document.title='APEX Formula · '+config.track.name;
  // Resume audio in the original user gesture even on a slow first import.
  if(!config.check&&config.profile.sound&&!muted&&navigator.userActivation?.isActive)unlockContext();
  beginMaps(config.track);
  const [game]=await Promise.all([
    driver(),prepareSurvey(config.track),
    config.check?null:loadGrid(config,mapPath(config.track))
  ]);
  await game.start(input,config,returnToMenu);
}

try{
  // No venue data is needed to paint asphalt and grass. Start after
  // the garage opens where a spare CPU core and memory are available.
  if((navigator.hardwareConcurrency??4)>=4&&(navigator.deviceMemory??4)>=4&&
     !/2g/.test(navigator.connection?.effectiveType))
    document.addEventListener('garage-open',()=>{
      if(document.getElementById('home')?.dataset.page==='hub'&&!document.hidden)beginRoad();
    },{once:true});
  // Keep the document, module cache, surveys and a single physical input
  // reader. A fresh set of controls belongs to each session, including
  // the direct hand-off to the next lesson. No navigation or HTTP hop.
  const input=devices(),layout=document.getElementById('game-layout');
  const screen=document.getElementById('loading');
  function showMenu(next){
    if(next){
      history.replaceState(null,'',next);
      // The lobby removes itself on departure. Never retain its controls
      // or its inspection meshes while a car is on track.
      document.getElementById('road').remove();
      document.getElementById('hud').remove();
      screen.hidden=true;
      screen.dataset.scene='return';
      for(const key of ['step','out','skipped','waiting'])delete screen.dataset[key];
      document.body.prepend(screen);
      input.releaseMenu();
    }
    const ui=layout.content.cloneNode(true);
    if(next)ui.getElementById('home').inert=false;
    document.body.append(ui);
    lobby(input,config=>drive(input,config,reopen).catch(failed),warmGrid);
  }
  function reopen(next){
    // Let the current key or pointer event finish against its original UI.
    queueMicrotask(()=>{
      try{showMenu(next);}
      catch(e){
        console.warn('恢复菜单失败，正在重新载入',e);
        next.searchParams.set('fromTrack','1');
        location.replace(next);
      }
    });
  }
  showMenu();
}catch(error){failed(error);}
