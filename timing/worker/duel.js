// One schedule for the server, garage bulletin and qualifying screen.
// Use a new id for every edition, even at the same circuit.
export const duel={
  id:'bahrain-20261222',title:'决战巴林',track:'bahrain',model:'mp44',car:'MP4/4',
  start:'2026-12-22T12:00:00+08:00',end:'2026-12-29T12:00:00+08:00',
  detail:'驾驶 MP4/4 参加巴林排位赛。活动期间最快有效整圈获胜，同毫秒时先提交者优先。'
};
export const opens=Date.parse(duel.start),closes=Date.parse(duel.end);
export const phase=now=>now<opens?'upcoming':now<closes?'live':'ended';
