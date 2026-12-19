// One browser audio session from the menu through to the grid. Muting a
// test visit must also suppress audio unlocks and late worker callbacks.
export const muted=new URLSearchParams(location.search).get('mute')==='1';
let context;
export function unlockContext(){
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(muted||!Audio||document.hidden)return;
  try{
    context??=new Audio({latencyHint:'interactive'});
    if(context.state!=='running')context.resume().catch(()=>{});
    return context;
  }catch{return null;}
}
export function closeContext(){
  // This context previously served the menu too. Retire the entire
  // graph, even if the engine was muted after switching off the music.
  const previous=context;
  context=null;
  if(previous&&previous.state!=='closed')previous.close().catch(()=>{});
}
