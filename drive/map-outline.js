// Display polylines only. Keep the first and last point of each sector,
// and every bend outside a subpixel tolerance at the largest preview size.
// Measure against the finite 3D segment so a switchback cannot disappear
// even if its tip lies on the extension of the approach.
export function outlinePoints(points,tolerance){
  if(points.length<3)return points;
  const kept=[points[0]];
  function segment(i,j){
    const a=points[i],b=points[j];
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
    const length=x*x+y*y+z*z;
    let split=0,worst=tolerance*tolerance;
    for(let k=i+1;k<j;k++){
      const p=points[k],u=p.x-a.x,v=p.y-a.y,w=p.z-a.z;
      const t=length?Math.max(0,Math.min(1,(x*u+y*v+z*w)/length)):0;
      const d=(u-x*t)**2+(v-y*t)**2+(w-z*t)**2;
      if(d>worst){worst=d;split=k;}
    }
    if(split){
      segment(i,split);
      segment(split,j);
    }else kept.push(b);
  }
  segment(0,points.length-1);
  return kept;
}
