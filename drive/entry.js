import {devices} from './input.js';
import {lobby,mapPath} from './home.js';
import {loadGrid,failed} from './grid-loading.js';
import {muted,unlockContext} from './sound.js';

// Start fetching the driving code at event selection. Navigation should
// never have to create a WebGL context or wait for a race to initialise.
let driving;
const driver=()=>driving??=import('./main.js');
function warmGrid(){
  if(!navigator.connection?.saveData)driver().catch(()=>{driving=null;});
}
async function drive(input,config){
  document.title='APEX Formula · '+config.track.name;
  // Resume audio in the original user gesture even on a slow first import.
  if(!config.check&&config.profile.sound&&!muted&&navigator.userActivation?.isActive)unlockContext();
  const [game]=await Promise.all([
    driver(),
    config.check?null:loadGrid(config,mapPath(config.track))
  ]);
  await game.start(input,config);
}

try{
  const input=devices();
  lobby(input,config=>drive(input,config).catch(failed),warmGrid);
}catch(error){failed(error);}
