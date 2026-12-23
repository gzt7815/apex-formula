// Keep month and day explicit across browsers with different ICU patterns.
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hourCycle:'h23',
  month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
export function beijing(ms){
  const part=Object.fromEntries(clock.formatToParts(ms).map(({type,value})=>[type,value]));
  return part.month+'月'+part.day+'日 '+part.hour+':'+part.minute;
}
export function deadline(ms){
  const time=beijing(ms);
  return time.endsWith(' 00:00')?beijing(ms-60000).slice(0,-5)+'24:00':time;
}
