// Adjacent paint bands must use the same seam stride. A tyre profile
// instead keeps every sampled shoulder point and closes around the axle.
export function spanCount({driving,tireProfile,compact},n){
  return driving&&!tireProfile&&n>5?Math.max(4,Math.round(n*(compact ? .24 : .32))):n;
}

export function ringCount({driving,tireProfile,compact},n,wrap){
  if(!driving)return n;
  if(tireProfile)return compact?48:64;
  if(n<=6)return n;
  return 2*Math.max(wrap?4:2,Math.round(n*(compact ? .12 : .16)));
}

// Fill the final WebGL buffers once. The two sides of a periodic surface
// share normals later, but need their own 0 and 1 texture coordinates.
export function surfaceGrid(nu,nv,point){
  const stride=nu+1,count=stride*(nv+1);
  const position=new Float32Array(count*3),uv=new Float32Array(count*2);
  const Index=count>65535?Uint32Array:Uint16Array;
  const index=new Index(nu*nv*6);
  let at=0;
  for(let j=0;j<=nv;j++){
    const v=j/nv;
    for(let i=0;i<=nu;i++){
      const u=i/nu,k=j*stride+i;
      const [x,y,z]=point(u,v);
      position[3*k]=x;position[3*k+1]=y;position[3*k+2]=z;
      uv[2*k]=u;uv[2*k+1]=v;
      if(i===nu||j===nv)continue;
      index[at++]=k;index[at++]=k+1;index[at++]=k+stride;
      index[at++]=k+1;index[at++]=k+stride+1;index[at++]=k+stride;
    }
  }
  return {position,uv,index,stride};
}
