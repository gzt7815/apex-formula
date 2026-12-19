export const sun=[5.4,8,8.8];

// Representative event light, independent of a player's time zone.
// No simulation of local weather or prediction of a future start time.
const afterDark=new Set(['bahrain','jeddah','singapore','vegas','lusail']);
export const raceLight=id=>afterDark.has(id)?'night':id==='abudhabi'?'dusk':'day';
