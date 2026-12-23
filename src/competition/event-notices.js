// All times come from the live timing service. The result is a new notice
// even when the driver already read the invitation in the same game build.
export function eventNotice(event,now){
  const start=Date.parse(event.start),end=Date.parse(event.end);
  const state=now<start?'upcoming':now<end?'live':'ended';
  const final=state==='ended',pinned=final&&now<end+86400000;
  return {state,final,pinned,key:event.id+'.'+event.revision+(final?'.result':''),
    next:now<start?start:now<end?end:pinned?end+86400000:Infinity};
}
export function noticeKey(items,now){
  return items.map(i=>eventNotice(i,now).key).sort().join(',');
}
export function podiumText(rows,formatLap){
  return rows.length?rows.slice(0,3).map(({name,ms},i)=>
    ['冠军','亚军','季军'][i]+'　'+name+'　'+formatLap(ms)).join('\n'):'本场没有有效成绩，未产生冠军。';
}
