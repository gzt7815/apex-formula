// Monaco uses street furniture right behind the kerbs. The longer
// openings are at the escape roads, not on both sides of every corner.
// Estimated from onboard views, not surveyed barrier positions.
const monaco=[
    [0,1.12,1.24],[115,.85,1],[166,1.42,.92],[203,3.65,1.08],[245,1.36,.9],
    [319,.74,.66],[479,.63,.82],[641,.73,.61],[753,.95,1.28],[822,.8,.8],
    [895,1.46,1.02],[955,.8,.69],[1040,.64,.74],[1125,2.31,1.04],
    [1188,.82,.82],[1259,1.18,1.07],[1305,.83,.79],[1342,1.28,.93],
    [1394,.72,.72],[1431,1.82,1.04],[1498,1.6,1.6],[2260,1.6,1.6],
    [2330,1.21,1.24],[2375,.92,1.52],[2460,.72,.74],[2533,.96,1.27],
    [2571,1.21,.96],[2622,.76,.75],[2698,1.65,1.05],[2725,.97,1.46],
    [2790,.84,.79],[2834,1,1.33],[2918,1.88,1.12],[3012,1.74,.95],
    [3080,.92,.86],[3200,.83,1.03],[3337,1.12,1.24]];

const cache=new WeakMap();
export function vergeAt(track,d,side,survey=track.quay?monaco:null){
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
