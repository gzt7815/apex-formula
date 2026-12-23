// Physics and scenery use the same piecewise-linear outer edge. Most
// wheels are entirely inside or far outside; only a marginal infringement
// needs the tyre footprint and the adjacent painted segments.
export const edgeSteps=track=>Math.ceil(track.length/2);

export function touchesEdge(track,w,d,x,y,yaw,side){
  // Estimate contact area from normal load and gauge pressure. The width
  // test in offTrack stays inclusive, even for an unloaded inside tyre.
  const a=Math.min(.45*w.radius,w.load/(2*w.width*Math.max(1,w.pressure)*6894.76));
  const b=w.width*.5,c=Math.cos(yaw),s=Math.sin(yaw);
  const step=track.length/edgeSteps(track),i=Math.floor(d/step);
  let u,v;
  for(let j=i-1;j<=i+2;j++){
    const p=track.at(j*step),edge=side*(p.edge??track.halfWidth(p.d));
    const dx=p.x-edge*p.s-x,dy=p.y+edge*p.c-y;
    const r=dx*c+dy*s,t=dy*c-dx*s;
    // Separating axes for a line segment against the oriented tread.
    if(j!==i-1&&Math.min(u,r)<=a&&Math.max(u,r)>=-a&&Math.min(v,t)<=b&&Math.max(v,t)>=-b&&
        Math.abs(u*t-v*r)<=a*Math.abs(t-v)+b*Math.abs(r-u)+1e-8)return true;
    u=r;v=t;
  }
  return false;
}

export function offTrack(s){
  return s.wheels.every(w=>Math.abs(w.trackOffset)>w.trackEdge+w.width*.5&&!w.onPaint);
}
