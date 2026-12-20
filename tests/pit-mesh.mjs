// Inspect the rendered static quads as submitted by the live WebGL page.
// The centreline tests can pass even if a terrain triangle, a stand or
// the back of a sign is drawn across a perfectly driveable pit lane.
export function checkPitMeshes(path){
  const buffers=window.roadBatches;
  delete window.roadBatches;
  const step=10,bin=x=>Math.floor(x/step),cells=new Map();
  const key=(i,j)=>i*32768+j;
  function ray(d,ax,ay,az,bx,by,bz,low=false){
    const r={d,ax,ay,az,dx:bx-ax,dy:by-ay,dz:bz-az,low};
    for(let i=bin(Math.min(ax,bx));i<=bin(Math.max(ax,bx));i++)
      for(let j=bin(Math.min(az,bz));j<=bin(Math.max(az,bz));j++){
        const k=key(i,j);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(r);
      }
  }
  let last;
  for(const point of path){
    if(!point){last=null;continue;}
    const [d,samples]=point;
    const row=[];
    for(const [a,y,b] of samples){
      const q=last?.[row.length];
      if(!Number.isFinite(a+y+b))throw Error('Invalid pit probe at '+d);
      ray(d,a,y-.015,b,a,y+1.51,b,true);
      if(q)for(const h of [.22,.89,1.45])
        ray(d,q.a,q.y+h,q.b,a,y+h,b);
      row.push({a,b,y});
    }
    last=row;
  }
  const seen=new Set(),hits=[];
  let triangles=0,groups=0,paintHeight=0;
  const greenStripes=new Set();
  function triangle(buf,color,i,j,k,strip){
    const x=buf[i],y=buf[i+1],z=buf[i+2];
    const l=bin(Math.min(x,buf[j],buf[k])),r=bin(Math.max(x,buf[j],buf[k]));
    const u=bin(Math.min(z,buf[j+2],buf[k+2])),v=bin(Math.max(z,buf[j+2],buf[k+2]));
    if((r-l+1)*(v-u+1)>2300)return;
    const ax=buf[j]-x,ay=buf[j+1]-y,az=buf[j+2]-z;
    const bx=buf[k]-x,by=buf[k+1]-y,bz=buf[k+2]-z;
    const floor=Math.min(y,buf[j+1],buf[k+1]),ceiling=Math.max(y,buf[j+1],buf[k+1]);
    for(let a=l;a<=r;a++)for(let b=u;b<=v;b++){
      const list=cells.get(key(a,b));
      if(!list)continue;
      triangles++;
      for(const ray of list){
        const {d,dx,dy,dz}=ray;
        if(ceiling<Math.min(ray.ay,ray.ay+dy)||floor>Math.max(ray.ay,ray.ay+dy))continue;
        const px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx;
        const det=ax*px+ay*py+az*pz;
        if(Math.abs(det)<1e-8)continue;
        const tx=ray.ax-x,ty=ray.ay-y,tz=ray.az-z;
        const uu=(tx*px+ty*py+tz*pz)/det;
        if(uu<0||uu>1)continue;
        const qx=ty*az-tz*ay,qy=tz*ax-tx*az,qz=tx*ay-ty*ax;
        const vv=(dx*qx+dy*qy+dz*qz)/det;
        if(vv<0||uu+vv>1)continue;
        const t=(bx*qx+by*qy+bz*qz)/det;
        if(t<0||t>1)continue;
        const green=color[i+1]>1.26*color[i]&&color[i+1]>1.48*color[i+2];
        const rise=dy*t-.015;
        if(ray.low){
          if(rise<.012)continue;
          // A green team stripe can cross the tyre path. Only allow a
          // narrow, untiled marking at paint height. A wider or raised
          // quad, grass verge or terrain tile must still fail this check.
          if(green&&strip){
            paintHeight=Math.max(paintHeight,rise);
            greenStripes.add(strip);
            if(rise<.055)continue;
          }
          if(!green&&rise<.139)continue;
        }
        const code=[color[i],color[i+1],color[i+2]].map(e=>Math.round(255*(e<.0031308?12.92*e:1.055*e**(1/2.4)-.055)));
        const label=Math.floor(d/12)+'-'+code.join(',');
        if(seen.has(label))continue;
        seen.add(label);
        if(hits.length<12)hits.push({d,color:code,rise:ray.low?+rise.toFixed(3):'side',
          point:[x,y,z].map(n=>+n.toFixed(2)),size:buf.length/12});
      }
    }
  }
  for(let n=0;n<buffers.length-2;n++){
    const buf=buffers[n],col=buffers[n+1],uv=buffers[n+2];
    // Batch submits groups of four vertices with RGB, UV and optionally UV1.
    if(!(buf instanceof Float32Array)||!(col instanceof Float16Array)||!(uv instanceof Float32Array))continue;
    if(buf.length%12!==0||col.length!==buf.length||uv.length*3!==buf.length*2)continue;
    if(col[0]!==col[3]||col[1]!==col[4]||col[2]!==col[5])continue;
    groups++;
    // Markings use the same 0..1 UV rectangle on every quad in a batch.
    // Grass follows the distance along the road, or tiles across the land.
    const unit=[0,0,1,0,1,1,0,1];
    const decals=uv.every((v,index)=>v===unit[index%8]);
    // Reconstruct a continuous stripe from the shared edges of its
    // grade-following quads. Check each triangle at its own elevation.
    const joined=j=>{
      for(let k=0;k<3;k++){
        if(col[j+k]!==col[j-12+k]||buf[j+k]!==buf[j-3+k]||buf[j+3+k]!==buf[j-6+k])return false;
      }
      return true;
    };
    for(let i=0;i<buf.length;){
      let end=i+12,strip=null;
      if(decals&&Math.hypot(buf[i+3]-buf[i],buf[i+5]-buf[i+2])<.8){
        while(end<buf.length&&joined(end))end+=12;
        if(Math.hypot(buf[end-3]-buf[i],buf[end-1]-buf[i+2])>5)strip=n+':'+i;
      }
      for(;i<end;i+=12){
        triangle(buf,col,i,i+3,i+6,strip);
        triangle(buf,col,i,i+6,i+9,strip);
      }
    }
  }
  return {groups,triangles,greenStripes:greenStripes.size,paintHeight,hits};
}
