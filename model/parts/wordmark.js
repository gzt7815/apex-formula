// One 470 × 100 outline for the start screen, menu and car graphics.
export const apexContours=[
  [[0,100],[42,0],[80,0],[118,100],[82,100],[61,32],[48,65],[62,65],[70,85],[40,85],[33,100]],
  [[123,100],[123,0],[203,0],[222,17],[222,55],[205,72],[155,72],[155,100]],
  [[155,25],[155,47],[183,47],[190,41],[190,31],[184,25]],
  [[235,0],[324,0],[324,24],[267,24],[267,38],[317,38],[317,61],[267,61],[267,76],[324,76],[324,100],[235,100]],
  [[331,0],[371,0],[391,28],[413,0],[451,0],[413,50],[451,100],[410,100],[391,72],[369,100],[331,100],[369,50]]
];

// A bespoke cut-through A / P / E / X wordmark.
export function apex(g,x,y,w,h,color) {
  g.save(); g.translate(x-w*.5,y-h*.5);
  g.scale(w/470,h/100); g.transform(1,0,-.19,1,19,0);
  g.fillStyle=color; g.beginPath();
  for (const path of apexContours) {
    g.moveTo(...path[0]);
    for (const p of path.slice(1)) g.lineTo(...p);
    g.closePath();
  }
  g.fill('evenodd'); g.restore();
}
