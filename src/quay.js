// The mouth of the harbour chicane is a junction, not two parallel
// guard rails. Coordinates here are metres along / left of the approach on
// Quai Kennedy. See PLACES-LICENSE.md. A single registration carries the
// road, paint, escape road, solid parapets and their contact normals.
const lon0=7.426349,lat0=43.737332,theta=-169.7435686*Math.PI/180;
const cos=Math.cos(theta),sin=Math.sin(theta);
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));

// Fit tangent arcs to the mapped road through (75.7,10.6), (86,21),
// (97.3,20.6) and (115.1,9.4). The right is in two parts, with a
// short straight parallel to the pier between the two rotations.
function alignment(distance){
  let x=63.15,y=0,a=0,remaining=distance-2083.15;
  if(remaining<=0)return [x+remaining,y];
  const arc=(r,degrees)=>{
    const turn=degrees*Math.PI/180;
    const h=Math.min(remaining,Math.abs(turn*r)),b=a+h/r;
    x+=r*(Math.sin(b)-Math.sin(a));y+=r*(Math.cos(a)-Math.cos(b));
    remaining-=h;a=b;
  };
  const tangent=l=>{
    const h=Math.min(remaining,l);
    x+=Math.cos(a)*h;y+=Math.sin(a)*h;remaining-=h;
  };
  arc(11.95,76);tangent(3.08);arc(-11.95,-76);
  tangent(6.6);
  arc(-13.6,-41.5);tangent(6.1);arc(13.6,38.74);
  tangent(remaining);
  return [x,y];
}

export function fitQuay(points,step,geo){
  const ox=(lon0-geo.lon)*geo.mx,oy=(lat0-geo.lat)*111319;
  for(let i=0;i<points.length;i++){
    const d=i*step;
    if(d<=2022||d>=2220)continue;
    // Only soften the curvature changes. Do not smooth the left and the
    // first right into one broad diagonal across the junction.
    let u=0,v=0;
    for(let k=-3;k<=3;k++){
      const [a,b]=alignment(d+k*1.5),w=(4-Math.abs(k))/16;
      u+=a*w;v+=b*w;
    }
    const w=ease(Math.min((d-2022)/43,(2220-d)/60));
    const p=points[i];
    p.x+=(ox+u*cos-v*sin-p.x)*w;
    p.y+=(oy+u*sin+v*cos-p.y)*w;
  }
}

// Edge lines and safety rails leave a connected sheet of pavement on
// driver's right. The blunt end of the escape road points left towards
// the return. Neither an invisible diagonal nor a wall hidden by asphalt
// joins the two right-hand apexes.
export function harbourPlan(track,measure){
  const g=track.geo,scale=g.scale;
  const dx=(lon0-g.lon)*g.mx*scale,dy=(lat0-g.lat)*111319*scale;
  const ox=dx*g.c+dy*g.s,oy=dy*g.c-dx*g.s;
  const c=cos*g.c+sin*g.s,s=sin*g.c-cos*g.s;
  const world=(u,v)=>({x:ox+(u*c-v*s)*scale,y:oy+(u*s+v*c)*scale,z:-1.7});
  const local=p=>[((p.x-ox)*c+(p.y-oy)*s)/scale,((p.y-oy)*c-(p.x-ox)*s)/scale];
  const snap=d=>Math.round(measure(d)/track.step)*track.step;
  const start=snap(2060),end=snap(2200);
  const endPoint=(d,side)=>local(track.at(d,side*7.35));
  const left=[endPoint(start,1),[61.7,7.12],[64,7.45],[66.2,8.6],[67.65,10.7],
    [68.6,13.9],[69.25,21.75],[70.48,24.5],[72.9,26.74],[76.3,27.85],
    [97.1,27.85],[101,27.32],[104.75,25.55],[113.4,18.48],[116.5,17.11],
    [119.2,16.55],[143,15.83],endPoint(end,1)];
  const right=[endPoint(start,-1),[68,-7.17],[97,-7.4],[124,-7.66],
    [129,-7.67],[129.6,-4.6],[131.85,-.5],[134.1,1.72],
    [142.3,1.3],endPoint(end,-1)];
  const rails=[];
  for(const side of [1,-1]){
    const row=side>0?left:right;
    for(let i=1;i<row.length;i++){
      const [x,y]=row[i-1],[u,v]=row[i];
      const count=Math.ceil(Math.hypot(u-x,v-y)/2);
      const at=j=>world(x+(u-x)*j/count,y+(v-y)*j/count);
      const type=side<0&&i>=5&&i<=8?'blocks':'rail';
      for(let j=0;j<count;j++)rails.push({a:at(j),b:at(j+1),side,type});
    }
  }
  return {start,end,entry:measure(2083.15),first:measure(2091),inside:measure(2110),
    second:measure(2129),last:measure(2145),local,world,c,s,scale,left,right,rails};
}

// There is one narrow shoulder from the portal to the intersection.
// Match both parallel rails to the surveyed joins, and stop the paint
// just inside the slightly angled right-hand face of the plaza.
export function quayMargin(track,d){
  const gap=d-track.quay.start;
  if(gap<=-36)return 1.6;
  return 1.6+ease((gap+36)/36)*(7.35-track.halfWidth(d)-1.6)
    -.23*clamp(gap/24);
}

export function quayKerb(plan,d,side){
  const left=Math.abs(d-plan.first)<10.3||Math.abs(d-plan.last)<8.7;
  const right=d>plan.inside-9&&d<plan.second+7.4;
  if(side>0?!left:side<0?!right:!left&&!right)return null;
  if(!right)return {width:1.06,rise:.028,rib:.18};
  const atTip=Math.min(Math.abs(d-plan.inside),Math.abs(d-plan.second));
  const tip=ease((7-atTip)/5);
  return {width:1.46,rise:.036,rib:.11,second:tip*.051};
}
