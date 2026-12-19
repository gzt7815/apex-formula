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
async function drive(input,config){
  document.title='APEX Formula · '+config.track.name;
  // Resume audio in the original user gesture even on a slow first import.
  if(!config.check&&config.profile.sound&&!muted&&navigator.userActivation?.isActive)unlockContext();
  beginMaps(config.track);
  const [game]=await Promise.all([
    driver(),prepareSurvey(config.track),
    config.check?null:loadGrid(config,mapPath(config.track))
  ]);
  await game.start(input,config);
}

try{
  // No venue data is needed to paint asphalt and grass. Start after
  // the garage opens where a spare CPU core and memory are available.
  if((navigator.hardwareConcurrency??4)>=4&&(navigator.deviceMemory??4)>=4&&
     !/2g/.test(navigator.connection?.effectiveType))
    document.addEventListener('garage-open',()=>{
      if(document.getElementById('home')?.dataset.page==='hub'&&!document.hidden)beginRoad();
    },{once:true});
  const input=devices();
  lobby(input,config=>drive(input,config).catch(failed),warmGrid);
}catch(error){failed(error);}
