// Approximate *clear* verge in metres beyond the white line. Interpolate
// the two sides independently in survey coordinates. Keep the paint,
// projected wall, fixed panel and catch fence on the same profile.
const margins={
  madrid:[
    [100,3,4.5],[200,2.55,7.6],[250,4.5,3],[380,3,2.38],[530,2.1,2.3],[940,2.5,2.14],
    [1220,2.25,3],[1290,2.35,10.5],[1321,3.2,9.5],[1360,2.1,4.5],[1384,2.05,2.16],
    [1476,2,2.05],[1585,2.14,2.24],[1680,5.1,2.4],[1755,2.25,4.4],[1930,2.4,2.6],
    [2130,3.4,5.4],[2230,2.5,5.2],[2350,1.91,5.5],[2525,1.88,4.6],[2600,2.02,3.25],
    [2690,2.1,2.65],[2810,2.17,2.4],[2965,2.9,2.48],[3070,2.45,6.7],[3180,3.35,2.1],
    [3490,3.2,2.8],[3690,2.35,3.5],[3790,7.45,2.25],[3860,2.24,2.09],[3995,2.1,2.12],
    [4035,2.3,4.8],[4170,2.36,2.48],[4250,2.5,3.55],[4330,2,2.08],[4490,2.1,2.2],
    [4575,2.52,6.52],[4660,3.36,3],[4740,5.5,2.4],[4890,2.35,2.05],[5040,5.1,2.13],
    [5120,3.8,2.4]]
};

const cache=new WeakMap();
export function marginAt(track,d,side){
  const survey=margins[track.id];
  if(!survey)return null;
  if(!cache.has(track)){
    cache.set(track,survey.map(([s,l,r])=>[track.fromSurvey(s),l,r]));
  }
  const row=cache.get(track),col=side>0?1:2;
  let lo=0,hi=row.length-1;
  if(d<=row[lo][0])return row[lo][col];
  if(d>=row[hi][0])return row[hi][col];
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(d>row[mid][0])lo=mid;
    else hi=mid;
  }
  const u=(d-row[lo][0])/(row[hi][0]-row[lo][0]);
  return row[lo][col]+(row[hi][col]-row[lo][col])*u*u*(3-2*u);
}
