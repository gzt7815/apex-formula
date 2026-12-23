// One browser audio session from the menu through to the grid. Muting a
// test visit must also suppress audio unlocks and late worker callbacks.
export const muted=new URLSearchParams(location.search).get('mute')==='1';
let context,retire;
export function unlockContext(){
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(muted||!Audio||document.hidden)return;
  try{
    retire?.();
    context??=new Audio({latencyHint:'interactive'});
    if(context.state!=='running')context.resume().catch(()=>{});
    return context;
  }catch{return null;}
}
export function closeContext(){
  // Give the return button its short tail, or close immediately on the
  // next gesture. A new drive needs a fresh worklet registration.
  const previous=context;
  if(!previous)return;
  context=null;
  const timer=setTimeout(close,160);
  retire=close;
  function close(){
    clearTimeout(timer);
    retire=null;
    if(previous.state!=='closed')previous.close().catch(()=>{});
  }
}
