// Share the same scale and outline in the event picker, loading screen
// and dashboard. Circuit objects also serve as the cache lifetime.
const paths=new WeakMap();
export function mapPath(track){
  if(paths.has(track))return paths.get(track);
  const pts=[];
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(let d=0;d<track.length;d+=6){
    const p=track.at(d),a=p.x,b=-p.y;
    x=Math.min(a,x);y=Math.min(b,y);right=Math.max(a,right);bottom=Math.max(b,bottom);
    pts.push({x:a,y:b,z:0});
  }
  const pad=Math.max(right-x,bottom-y)*.07;
  const points=outlinePoints(pts,Math.max(right-x,bottom-y)/9200);
  const d='M'+points.map(p=>p.x.toFixed(1)+' '+p.y.toFixed(1)).join('L')+'Z';
  const path={d,viewBox:[x-pad,y-pad,right-x+pad*2,bottom-y+pad*2].join(' ')};
  paths.set(track,path);
  return path;
}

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
