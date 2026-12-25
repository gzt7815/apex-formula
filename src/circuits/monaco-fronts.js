// Original, approximate street elevations. Positive offsets are driver's
// left. Leave gaps for the stands, the pit branches and the harbour view.
// [survey start, end, side, setback from barrier, storeys, treatment]
const blocks=[
  [327,426,1,3.2,6,'hill'],[432,545,1,3.5,8,'hill'],[549,647,1,3.6,5,'hill'],
  // Hôtel de Paris on the left and the Casino on the right on arrival.
  // Recess the opposite frontage beyond the palms across the square.
  [666,755,1,4.2,4,'palace'],[762,851,1,5.8,5,'palace'],
  [799,884,-1,6,4,'casino'],[865,945,1,14.2,3,'palace'],[978,1046,1,3.3,7,'flats'],
  [946,1058,-1,3.3,6,'flats'],[1062,1136,-1,4.5,9,'flats'],
  [1148,1196,1,3.3,4,'hill'],[1188,1306,-1,4.4,5,'hotel'],
  [1315,1382,-1,3.6,8,'flats'],[1398,1482,-1,3.1,3,'hill'],
  [2350,2422,-1,3.6,5,'flats'],[2430,2510,-1,4.2,6,'flats'],
  [2873,2964,-1,3.6,2,'cafe'],[3127,3300,1,3.6,7,'flats'],
  [92,165,1,4.1,10,'flats']
];

export function monacoFronts(track){
  if(!track.quay)return [];
  return blocks.map(([a,b,side,gap,levels,style])=>({
    start:track.fromSurvey(a),end:track.fromSurvey(b),side,gap,levels,style,seed:a
  }));
}
