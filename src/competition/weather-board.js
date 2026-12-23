// This is a display preference only. No saved key, query parameter or
// leaderboard filter participates in the next draw.
export const weatherLabels={dry:'干地',wet:'雨战',damp:'地湿',light:'小雨',heavy:'大雨'};
const key='gzone.qualifying.rain';
let unlocked=false,returnBoard='dry';
export function revealBoard(weather){
  returnBoard=weather==='dry'?'dry':'wet';
  if(returnBoard==='dry')return;
  unlocked=true;
  try{localStorage.setItem(key,'1');}catch{}
}
export function weatherBoard(){
  try{unlocked||=localStorage.getItem(key)==='1';}catch{}
  return unlocked?returnBoard:null;
}
