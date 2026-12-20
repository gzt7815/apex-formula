// A complete lap alone won't catch a bridge abutment rendered across the
// road. Sweep five driver-eye paths through the static WebGL scenery. All
// coordinates come from the published track including its banking and slope.
export function eyePaths(track){
  const count=Math.ceil(track.length/2.4),step=track.length/count;
  return [-.8,-.4,0,.4,.8].map(lane=>{
    const path=[];
    for(let i=0;i<=count;i++){
      const d=i*step,p=track.at(d,lane*track.halfWidth(d));
      path.push([p.x,p.z+1.04,-p.y,d]);
    }
    return path;
  });
}

// Runs inside the real game tab, before inspectKerbs releases the arrays.
// Ignore vehicle space and overlays. World Batch has four consecutive
// positions, the same colour at all four corners and a UV rectangle.
export function inspectClearance(paths){
  const grid=new Map(),bin=x=>Math.floor(x/12),key=(x,y)=>x*32768+y;
  let batches=0,checked=0,crossings=0,segments=0;
  const examples=[],where=new Set();
  for(const [lane,path] of paths.entries())for(let j=1;j<path.length;j++){
    const [x,y,z,d]=path[j-1],[a,b,c]=path[j];
    const s={x,y,z,d,lane,u:a-x,v:b-y,w:c-z};
    segments++;
    const k=key(bin(x),bin(z));
    if(!grid.has(k))grid.set(k,[]);
    grid.get(k).push(s);
  }
  function face(v,i,j,k,no){
    const x=v[i],y=v[i+1],z=v[i+2];
    const a=v[j]-x,b=v[j+1]-y,c=v[j+2]-z;
    const p=v[k]-x,q=v[k+1]-y,r=v[k+2]-z;
    const nx=b*r-c*q,ny=c*p-a*r,nz=a*q-b*p;
    // Include segments starting just outside the face's ground footprint.
    const l=bin(Math.min(x,v[j],v[k])-5),h=bin(Math.max(x,v[j],v[k])+5);
    const t=bin(Math.min(z,v[j+2],v[k+2])-5),u=bin(Math.max(z,v[j+2],v[k+2])+5);
    const lo=Math.min(y,v[j+1],v[k+1])-.8,hi=Math.max(y,v[j+1],v[k+1])+.8;
    checked++;
    for(let m=l;m<=h;m++)for(let n=t;n<=u;n++){
      const list=grid.get(key(m,n));
      if(!list)continue;
      for(const s of list){
        if(s.y<lo||s.y>hi)continue;
        const det=nx*s.u+ny*s.v+nz*s.w;
        if(Math.abs(det)<1e-7)continue;
        const dx=s.x-x,dy=s.y-y,dz=s.z-z;
        const f=-(nx*dx+ny*dy+nz*dz)/det;
        if(f<0||f>1)continue;
        const X=dx+f*s.u,Y=dy+f*s.v,Z=dz+f*s.w;
        // Three inside-edge tests in the plane of either winding.
        const dot=(A,B,C,D,E,F)=>
          nx*(B*F-C*E)+ny*(C*D-A*F)+nz*(A*E-B*D);
        if(dot(a,b,c,X,Y,Z)<-1e-9||dot(X,Y,Z,p,q,r)<-1e-9||
           dot(p-a,q-b,r-c,X-a,Y-b,Z-c)<-1e-9)continue;
        crossings++;
        const d=Math.round(s.d);
        where.add(d);
        if(examples.length<6)examples.push([d,s.lane,no,i,
          ...[x,y,z,v[j],v[j+1],v[j+2],v[k],v[k+1],v[k+2]].map(t=>+t.toFixed(1))]);
      }
    }
  }
  const arrays=window.roadBatches;
  for(let n=0;n<arrays.length-2;n++){
    const v=arrays[n],c=arrays[n+1],uv=arrays[n+2];
    if(!(v instanceof Float32Array)||!(c instanceof Float16Array)||!(uv instanceof Float32Array))continue;
    if(!v.length||v.length%12||v.length!==c.length||v.length*2!==uv.length*3)continue;
    if(c[0]!==c[3]||c[1]!==c[4]||c[2]!==c[5]||c[0]!==c[9]||
      uv[1]!==uv[3]||uv[2]!==uv[4]||uv[0]!==uv[6]||uv[5]!==uv[7])continue;
    batches++;
    for(let i=0;i<v.length;i+=12){
      face(v,i,i+3,i+6,n);
      face(v,i,i+6,i+9,n);
    }
  }
  return {batches,checked,segments,crossings,stations:[...where].slice(0,60),examples};
}
